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
  }) {
    return client.auth.signUp(
      email: email,
      password: password,
      data: {'display_name': displayName},
    );
  }

  Future<void> resetPassword(String email) {
    return client.auth.resetPasswordForEmail(email);
  }

  Future<void> signOut() => client.auth.signOut();

  // --- Projects & `project_progress` View ---
  Future<List<Map<String, dynamic>>> fetchProjects() async {
    final rows = await client
        .from('projects')
        .select(
          'project_id, owner_id, title, description, idea_text, repository_owner, repository_name',
        )
        .order('created_at', ascending: false);
    return List<Map<String, dynamic>>.from(rows);
  }

  Future<Map<String, dynamic>> createProject({
    required String title,
    String? description,
    String? ideaText,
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
          'idea_text': ideaText,
          'repository_owner': repositoryOwner,
          'repository_name': repositoryName,
        })
        .select(
          'project_id, owner_id, title, description, idea_text, repository_owner, repository_name',
        )
        .single();

    final projectId = project['project_id'];
    await client.from('project_members').upsert({
      'project_id': projectId,
      'user_id': uid,
      'role': 'owner',
    });

    return Map<String, dynamic>.from(project);
  }

  /// Reads progress directly from the `project_progress(project_id, total, completed, percent)` view.
  Future<Map<String, dynamic>?> fetchProjectProgress(String projectId) async {
    final row = await client
        .from('project_progress')
        .select('project_id, total, completed, percent')
        .eq('project_id', projectId)
        .maybeSingle();
    return row == null ? null : Map<String, dynamic>.from(row);
  }

  // --- Active Tasks & Draft Plan Review ---
  Future<List<Map<String, dynamic>>> fetchProjectTasks(String projectId) async {
    final rows = await client
        .from('tasks')
        .select(
          'task_id, project_id, phase_id, task_code, title, description, assigned_to, priority, status, due_date, estimated_effort, task_order, is_draft',
        )
        .eq('project_id', projectId)
        .eq('is_draft', false)
        .order('task_order', ascending: true);
    return List<Map<String, dynamic>>.from(rows);
  }

  /// Loads `is_draft = true` phases & tasks strictly for the Plan Review screen.
  Future<Map<String, List<Map<String, dynamic>>>> fetchDraftPlan(
    String projectId,
  ) async {
    final phases = await client
        .from('project_phases')
        .select('phase_id, project_id, phase_name, phase_order, is_draft')
        .eq('project_id', projectId)
        .eq('is_draft', true)
        .order('phase_order', ascending: true);

    final tasks = await client
        .from('tasks')
        .select(
          'task_id, project_id, phase_id, task_code, title, description, assigned_to, priority, status, due_date, estimated_effort, task_order, is_draft',
        )
        .eq('project_id', projectId)
        .eq('is_draft', true)
        .order('task_order', ascending: true);

    return {
      'phases': List<Map<String, dynamic>>.from(phases),
      'tasks': List<Map<String, dynamic>>.from(tasks),
    };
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

  // --- Realtime on `tasks` and `task_activity` ---
  RealtimeChannel subscribeToProjectFeed({
    required String projectId,
    required void Function(PostgresChangePayload payload) onChange,
  }) {
    return client
        .channel('project-feed-$projectId')
        .onPostgresChanges(
          event: PostgresChangeEvent.all,
          schema: 'public',
          table: 'tasks',
          filter: PostgresChangeFilter(
            type: PostgresChangeFilterType.eq,
            column: 'project_id',
            value: projectId,
          ),
          callback: onChange,
        )
        .onPostgresChanges(
          event: PostgresChangeEvent.insert,
          schema: 'public',
          table: 'task_activity',
          filter: PostgresChangeFilter(
            type: PostgresChangeFilterType.eq,
            column: 'project_id',
            value: projectId,
          ),
          callback: onChange,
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
          callback: onChange,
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
    final filePath =
        '$projectId/${DateTime.now().millisecondsSinceEpoch}_$safeName';

    await client.storage.from(AppConfig.storageBucket).uploadBinary(
          filePath,
          bytes,
          fileOptions: FileOptions(contentType: contentType, upsert: true),
        );

    return filePath;
  }
}
