class AppConfig {
  const AppConfig({
    required this.supabaseUrl,
    required this.supabaseAnonKey,
    required this.apiBaseUrl,
    required this.enableFirebase,
    required this.allowLocalApi,
  });

  factory AppConfig.fromEnvironment() {
    return const AppConfig(
      supabaseUrl: String.fromEnvironment('COVET_SUPABASE_URL'),
      supabaseAnonKey: String.fromEnvironment('COVET_SUPABASE_ANON_KEY'),
      apiBaseUrl: String.fromEnvironment('COVET_API_BASE_URL'),
      enableFirebase: bool.fromEnvironment('COVET_ENABLE_FIREBASE'),
      allowLocalApi: bool.fromEnvironment('COVET_ALLOW_LOCAL_API'),
    );
  }

  final String supabaseUrl;
  final String supabaseAnonKey;
  final String apiBaseUrl;
  final bool enableFirebase;
  final bool allowLocalApi;

  bool get hasSupabase => supabaseUrl.isNotEmpty && supabaseAnonKey.isNotEmpty;
  bool get hasApi => apiBaseUrl.isNotEmpty;
  bool get isLocalApi => _isLocalApiUrl(apiBaseUrl);
  bool get requiresPublicApi => hasApi && isLocalApi && !allowLocalApi;
  bool get isReady => hasSupabase && hasApi && !requiresPublicApi;

  AppConfig copyWith({
    String? supabaseUrl,
    String? supabaseAnonKey,
    String? apiBaseUrl,
    bool? enableFirebase,
    bool? allowLocalApi,
  }) {
    return AppConfig(
      supabaseUrl: supabaseUrl ?? this.supabaseUrl,
      supabaseAnonKey: supabaseAnonKey ?? this.supabaseAnonKey,
      apiBaseUrl: apiBaseUrl ?? this.apiBaseUrl,
      enableFirebase: enableFirebase ?? this.enableFirebase,
      allowLocalApi: allowLocalApi ?? this.allowLocalApi,
    );
  }
}

bool _isLocalApiUrl(String value) {
  final uri = Uri.tryParse(value.trim());
  if (uri == null) return false;
  final host = uri.host.toLowerCase();
  return host == 'localhost' ||
      host == '127.0.0.1' ||
      host == '10.0.2.2' ||
      host.startsWith('192.168.') ||
      host.startsWith('10.') ||
      RegExp(r'^172\.(1[6-9]|2\d|3[0-1])\.').hasMatch(host);
}
