import 'dart:typed_data';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../core/config/app_config.dart';

class SupabaseService {
  SupabaseService._();
  static final SupabaseService instance = SupabaseService._();

  SupabaseClient get client => Supabase.instance.client;
  User? get currentUser => client.auth.currentUser;

  /// Returns the active Supabase JWT for authenticating n8n webhook calls.
  String get accessToken {
    final token = client.auth.currentSession?.accessToken;
    if (token == null || token.isEmpty) {
      throw StateError('User is not authenticated. Sign in first.');
    }
    return token;
  }

  static Future<void> initialize() async {
    await Supabase.initialize(
      url: AppConfig.supabaseUrl,
      anonKey: AppConfig.supabaseAnonKey,
    );
  }

  // --- Authentication ---
  Future<AuthResponse> signIn({
    required String email,
    required String password,
  }) {
    return client.auth.signInWithPassword(email: email, password: password);
  }

  Future<AuthResponse> signUp({
    required String email,
    required String password,
    required String displayName,
    String role = 'member',
  }) {
    return client.auth.signUp(
      email: email,
      password: password,
      data: {'display_name': displayName, 'role': role},
    );
  }

  Future<void> resetPassword(String email) {
    return client.auth.resetPasswordForEmail(email);
  }

  Future<void> signOut() => client.auth.signOut();

  // --- Projects & Progress View ---
  Future<List<Map<String, dynamic>>> fetchProjects() async {
    final rows = await client
        .from('projects')
        .select()
        .order('created_at', ascending: false);
    return List<Map<String, dynamic>>.from(rows);
  }

  Future<Map<String, dynamic>> createProject({
    required String title,
    required String description,
    String? repositoryOwner,
    String? repositoryName,
  }) async {
    final uid = currentUser?.id;
    if (uid == null) throw StateError('Not signed in');

    final project = await client
        .from('projects')
        .insert({
          'owner_id': uid,
          'title': title,
          'description': description,
          'repository_owner': repositoryOwner,
          'repository_name': repositoryName,
        })
        .select()
        .single();

    final projectId = project['project_id'] ?? project['id'];
    await client.from('project_members').upsert({
      'project_id': projectId,
      'user_id': uid,
      'role': 'leader',
    });

    return Map<String, dynamic>.from(project);
  }

  /// Reads progress from the PostgreSQL view rather than computing in Dart.
  Future<Map<String, dynamic>?> fetchProjectProgress(String projectId) async {
    final row = await client
        .from('project_progress_view')
        .select()
        .eq('project_id', projectId)
        .maybeSingle();
    return row == null ? null : Map<String, dynamic>.from(row);
  }

  // --- Tasks & Realtime ---
  Future<List<Map<String, dynamic>>> fetchProjectTasks(String projectId) async {
    final rows = await client
        .from('tasks')
        .select()
        .eq('project_id', projectId)
        .eq('is_draft', false)
        .order('task_order', ascending: true);
    return List<Map<String, dynamic>>.from(rows);
  }

  Future<void> updateTaskStatus({
    required String taskId,
    required String newStatus,
  }) async {
    await client
        .from('tasks')
        .update({'status': newStatus})
        .eq('task_id', taskId);
  }

  RealtimeChannel subscribeToProjectFeed({
    required String projectId,
    required void Function(PostgresChangePayload payload) onActivity,
  }) {
    return client
        .channel('project-feed-$projectId')
        .onPostgresChanges(
          event: PostgresChangeEvent.insert,
          schema: 'public',
          table: 'task_activity',
          callback: onActivity,
        )
        .onPostgresChanges(
          event: PostgresChangeEvent.insert,
          schema: 'public',
          table: 'github_commits',
          filter: PostgresChangeFilter(
            type: PostgresChangeFilterType.eq,
            column: 'project_id',
            value: projectId,
          ),
          callback: onActivity,
        )
        .subscribe();
  }

  // --- Supabase Storage Upload (bucket: project-docs) ---
  Future<String> uploadProjectDocument({
    required String projectId,
    required String fileName,
    required Uint8List bytes,
    required String contentType,
  }) async {
    final safeName = fileName.replaceAll(RegExp(r'[^a-zA-Z0-9._-]'), '_');
    final storagePath =
        '$projectId/${DateTime.now().millisecondsSinceEpoch}_$safeName';

    await client.storage.from(AppConfig.storageBucket).uploadBinary(
          storagePath,
          bytes,
          fileOptions: FileOptions(contentType: contentType, upsert: true),
        );

    return storagePath;
  }
}
