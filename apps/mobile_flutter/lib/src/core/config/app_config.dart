class AppConfig {
  const AppConfig({
    required this.supabaseUrl,
    required this.supabaseAnonKey,
    required this.apiBaseUrl,
    required this.enableFirebase,
  });

  factory AppConfig.fromEnvironment() {
    return const AppConfig(
      supabaseUrl: String.fromEnvironment('COVET_SUPABASE_URL'),
      supabaseAnonKey: String.fromEnvironment('COVET_SUPABASE_ANON_KEY'),
      apiBaseUrl: String.fromEnvironment('COVET_API_BASE_URL'),
      enableFirebase: bool.fromEnvironment('COVET_ENABLE_FIREBASE'),
    );
  }

  final String supabaseUrl;
  final String supabaseAnonKey;
  final String apiBaseUrl;
  final bool enableFirebase;

  bool get hasSupabase => supabaseUrl.isNotEmpty && supabaseAnonKey.isNotEmpty;
  bool get hasApi => apiBaseUrl.isNotEmpty;
  bool get isReady => hasSupabase && hasApi;
}
