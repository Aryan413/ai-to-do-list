import 'dart:convert';
import 'package:http/http.dart' as http;
import '../core/config/app_config.dart';
import 'supabase_service.dart';

class N8nApiException implements Exception {
  N8nApiException(this.statusCode, this.message);

  final int statusCode;
  final String message;

  @override
  String toString() => message;
}

/// Client for n8n automation & AI workflows.
/// Always forwards the signed-in user's Supabase JWT as `Authorization: Bearer <token>`.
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
    final response = await _http
        .post(
          Uri.parse(url),
          headers: _authHeaders(),
          body: jsonEncode(body),
        )
        .timeout(const Duration(seconds: 60));

    final decoded = response.body.isNotEmpty
        ? jsonDecode(response.body)
        : <String, dynamic>{};
    final map = decoded is Map<String, dynamic>
        ? decoded
        : <String, dynamic>{'data': decoded};

    if (response.statusCode == 401) {
      await SupabaseService.instance.signOut();
      final msg = map['error']?.toString() ?? 'Session expired. Please sign in again.';
      throw N8nApiException(401, msg);
    }

    if (response.statusCode == 403) {
      final detail = map['error'] != null ? ' (${map['error']})' : '';
      throw N8nApiException(403, 'Not allowed$detail');
    }

    if (response.statusCode < 200 ||
        response.statusCode >= 300 ||
        map['ok'] == false) {
      final errMsg = map['error']?.toString() ??
          'Request failed with HTTP ${response.statusCode}';
      throw N8nApiException(response.statusCode, errMsg);
    }

    return map;
  }

  /// POST /generate-plan -> { ok: true, phases, tasks }
  Future<Map<String, dynamic>> generatePlan({
    required String projectId,
    required String ideaText,
  }) {
    return _postJson(AppConfig.generatePlanUrl, {
      'project_id': projectId,
      'idea_text': ideaText,
    });
  }

  /// POST /confirm-plan -> { ok: true }
  Future<Map<String, dynamic>> confirmPlan({
    required String projectId,
  }) {
    return _postJson(AppConfig.confirmPlanUrl, {
      'project_id': projectId,
    });
  }

  /// POST /ingest -> indexes a file uploaded to Supabase Storage.
  Future<Map<String, dynamic>> ingestDocument({
    required String projectId,
    required String filePath,
  }) {
    return _postJson(AppConfig.ingestDocUrl, {
      'project_id': projectId,
      'file_path': filePath,
    });
  }

  /// POST /ask -> answers project questions from indexed documents.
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
