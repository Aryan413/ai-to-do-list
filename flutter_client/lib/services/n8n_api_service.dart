import 'dart:convert';
import 'package:http/http.dart' as http;
import '../core/config/app_config.dart';
import 'supabase_service.dart';

/// Client for n8n automation & AI workflows.
/// Sends the authenticated user's Supabase JWT in `Authorization: Bearer ...`.
class N8nApiService {
  N8nApiService({http.Client? httpClient})
      : _http = httpClient ?? http.Client();

  final http.Client _http;

  Map<String, String> _authHeaders() => {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ${SupabaseService.instance.accessToken}',
      };

  Future<Map<String, dynamic>> _postJson(
    String url,
    Map<String, dynamic> body,
  ) async {
    final response = await _http.post(
      Uri.parse(url),
      headers: _authHeaders(),
      body: jsonEncode(body),
    );

    final decoded =
        response.body.isNotEmpty ? jsonDecode(response.body) : <String, dynamic>{};

    if (response.statusCode < 200 || response.statusCode >= 300) {
      final errMsg = decoded is Map && decoded['error'] != null
          ? decoded['error'].toString()
          : 'Request failed with HTTP ${response.statusCode}';
      throw Exception(errMsg);
    }

    if (decoded is Map<String, dynamic>) {
      return decoded;
    }
    return {'data': decoded};
  }

  /// POST /generate-plan — Generates structured draft phases & tasks.
  Future<Map<String, dynamic>> generatePlan({
    required String projectId,
    required String title,
    required String ideaSynopsis,
    String? description,
  }) {
    return _postJson(AppConfig.generatePlanUrl, {
      'project_id': projectId,
      'title': title,
      'description': description ?? '',
      'idea': ideaSynopsis,
    });
  }

  /// POST /confirm-plan — Promotes reviewed draft tasks to active project tasks.
  Future<Map<String, dynamic>> confirmPlan({
    required String projectId,
    required List<Map<String, dynamic>> phases,
  }) {
    return _postJson(AppConfig.confirmPlanUrl, {
      'project_id': projectId,
      'phases': phases,
    });
  }

  /// POST /ingest — Indexes a PDF/TXT file already uploaded to `project-docs`.
  Future<Map<String, dynamic>> ingestDocument({
    required String projectId,
    required String storagePath,
    required String fileName,
  }) {
    return _postJson(AppConfig.ingestDocUrl, {
      'project_id': projectId,
      'bucket': AppConfig.storageBucket,
      'storage_path': storagePath,
      'file_name': fileName,
    });
  }

  /// POST /ask — Grounded project Q&A returning answer and source document names.
  Future<Map<String, dynamic>> askProject({
    required String projectId,
    required String question,
  }) {
    return _postJson(AppConfig.askProjectUrl, {
      'project_id': projectId,
      'question': question,
    });
  }
}
