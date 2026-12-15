/// TeamFlow AI — Flutter client configuration.
///
/// SECURITY: Only the public Supabase URL, publishable anon key, and n8n base
/// webhook URL belong in the Flutter app. Never place SUPABASE_SERVICE_ROLE_KEY,
/// GITHUB_SECRET, or LLM API keys inside Flutter source code.
class AppConfig {
  static const String supabaseUrl = String.fromEnvironment(
    'SUPABASE_URL',
    defaultValue: 'https://puxxntpotgzjtqbhqzlw.supabase.co',
  );

  static const String supabaseAnonKey = String.fromEnvironment(
    'SUPABASE_ANON_KEY',
    defaultValue: 'sb_publishable_CKys5YwbxVRQoip7H5nENw_w6zod-dp',
  );

  /// Fixed base URL (no trailing slash and no `/generate-plan` suffix so
  /// endpoint getters below do not double-append the path).
  static const String n8nBaseUrl = String.fromEnvironment(
    'N8N_BASE_URL',
    defaultValue: 'https://skipz07.app.n8n.cloud/webhook',
  );

  static String get generatePlanUrl => '$n8nBaseUrl/generate-plan';
  static String get confirmPlanUrl => '$n8nBaseUrl/confirm-plan';
  static String get ingestDocUrl => '$n8nBaseUrl/ingest';
  static String get askProjectUrl => '$n8nBaseUrl/ask';

  static const String storageBucket = 'project-docs';
}
