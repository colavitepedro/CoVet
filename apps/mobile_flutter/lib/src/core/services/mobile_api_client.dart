import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';

import '../config/app_config.dart';
import '../models/mobile_context.dart';
import '../models/search_models.dart';

const _jsonTimeout = Duration(seconds: 25);
const _fileTimeout = Duration(seconds: 45);

class MobileFileResponse {
  const MobileFileResponse({
    required this.filename,
    required this.contentType,
    required this.bytes,
  });

  final String filename;
  final String contentType;
  final Uint8List bytes;
}

class MobileApiException implements Exception {
  const MobileApiException(this.message);

  final String message;

  @override
  String toString() => message;
}

class MobileApiClient {
  MobileApiClient({
    required this.config,
    required this.supabase,
    http.Client? httpClient,
  }) : httpClient = httpClient ?? http.Client();

  final AppConfig config;
  final SupabaseClient supabase;
  final http.Client httpClient;

  void close() {
    httpClient.close();
  }

  Future<MobileAppContext> loadContext({String? clinicId}) async {
    final json = await _getJson('/api/mobile/context', clinicId: clinicId);
    return MobileAppContext.fromJson(json);
  }

  Future<MobileAppContext> setActiveClinic(String clinicId) async {
    final json = await _postJson(
      '/api/mobile/active-clinic',
      body: {'clinicId': clinicId},
      clinicId: clinicId,
    );
    return MobileAppContext.fromJson(
        json['context'] as Map<String, dynamic>? ?? {});
  }

  Future<ShellOverview> loadShellOverview({required String clinicId}) async {
    final json =
        await _getJson('/api/mobile/shell/overview', clinicId: clinicId);
    return ShellOverview.fromJson(json);
  }

  Future<MobileSearchResponse> search({
    required String clinicId,
    required String query,
  }) async {
    final json = await _getJson(
      '/api/mobile/search',
      clinicId: clinicId,
      queryParameters: {'q': query},
    );
    return MobileSearchResponse.fromJson(json);
  }

  Future<void> registerDeviceToken({
    required String clinicId,
    required String fcmToken,
    required String platform,
    String? deviceLabel,
  }) async {
    await _postJson(
      '/api/mobile/device-tokens',
      clinicId: clinicId,
      body: {
        'clinicId': clinicId,
        'fcmToken': fcmToken,
        'platform': platform,
        'deviceLabel': deviceLabel,
      },
    );
  }

  Future<Map<String, dynamic>> loadQuoteDetail({
    required String clinicId,
    required String quoteId,
  }) {
    return _getJson('/api/mobile/quotes/$quoteId', clinicId: clinicId);
  }

  Future<String> shareQuote({
    required String clinicId,
    required String quoteId,
    required String channel,
  }) async {
    final json = await _postJson(
      '/api/mobile/quotes/share',
      clinicId: clinicId,
      body: {
        'clinicId': clinicId,
        'quoteId': quoteId,
        'channel': channel,
      },
    );
    return json['message'] as String? ?? 'Orçamento enviado.';
  }

  Future<String> acceptQuote({
    required String clinicId,
    required String quoteId,
    required String signerName,
    required String signatureSvg,
    String? signerDocument,
    String? deviceLabel,
  }) async {
    final json = await _postJson(
      '/api/mobile/quotes/accept',
      clinicId: clinicId,
      body: {
        'clinicId': clinicId,
        'quoteId': quoteId,
        'signerName': signerName,
        'signerDocument': signerDocument,
        'signatureSvg': signatureSvg,
        'deviceLabel': deviceLabel,
      },
    );
    return json['message'] as String? ?? 'Aceite registrado.';
  }

  Future<MobileFileResponse> exportQuote({
    required String clinicId,
    required String quoteId,
    String layout = 'complete',
  }) {
    return _postFile(
      '/api/mobile/quotes/export',
      clinicId: clinicId,
      body: {
        'clinicId': clinicId,
        'quoteId': quoteId,
        'layout': layout,
      },
      fallbackFilename: 'orcamento-$quoteId.pdf',
    );
  }

  Future<Map<String, dynamic>> loadReports({
    required String clinicId,
    required DateTime startDate,
    required DateTime endDate,
  }) {
    return _getJson(
      '/api/mobile/reports',
      clinicId: clinicId,
      queryParameters: {
        'startDate': _isoDate(startDate),
        'endDate': _isoDate(endDate),
      },
    );
  }

  Future<MobileFileResponse> exportReport({
    required String clinicId,
    required String report,
    required DateTime startDate,
    required DateTime endDate,
    String format = 'csv',
  }) {
    return _postFile(
      '/api/mobile/reports/export',
      clinicId: clinicId,
      body: {
        'clinicId': clinicId,
        'report': report,
        'format': format,
        'startDate': _isoDate(startDate),
        'endDate': _isoDate(endDate),
      },
      fallbackFilename: 'relatorio-$report.${format == 'pdf' ? 'pdf' : 'csv'}',
    );
  }

  Future<Map<String, dynamic>> _getJson(
    String path, {
    String? clinicId,
    Map<String, String>? queryParameters,
  }) async {
    try {
      final response = await httpClient
          .get(
            _uri(path, clinicId: clinicId, queryParameters: queryParameters),
            headers: await _headers(clinicId: clinicId),
          )
          .timeout(_jsonTimeout);
      return _decode(response);
    } on MobileApiException {
      rethrow;
    } on TimeoutException {
      throw const MobileApiException(
        'A API CoVet não respondeu a tempo. Verifique se o app aponta para a URL pública da Vercel e tente novamente.',
      );
    } catch (_) {
      throw const MobileApiException(
        'API CoVet indisponível. Verifique se o painel web está rodando.',
      );
    }
  }

  Future<Map<String, dynamic>> _postJson(
    String path, {
    required Map<String, dynamic> body,
    String? clinicId,
  }) async {
    try {
      final response = await httpClient
          .post(
            _uri(path),
            headers: await _headers(clinicId: clinicId),
            body: jsonEncode(body),
          )
          .timeout(_jsonTimeout);
      return _decode(response);
    } on MobileApiException {
      rethrow;
    } on TimeoutException {
      throw const MobileApiException(
        'A API CoVet não respondeu a tempo. Verifique se o app aponta para a URL pública da Vercel e tente novamente.',
      );
    } catch (_) {
      throw const MobileApiException(
        'API CoVet indisponível. Verifique se o painel web está rodando.',
      );
    }
  }

  Future<MobileFileResponse> _postFile(
    String path, {
    required Map<String, dynamic> body,
    required String fallbackFilename,
    String? clinicId,
  }) async {
    try {
      final response = await httpClient
          .post(
            _uri(path),
            headers: await _headers(clinicId: clinicId),
            body: jsonEncode(body),
          )
          .timeout(_fileTimeout);
      if (response.statusCode < 200 || response.statusCode >= 300) {
        _decode(response);
      }
      return MobileFileResponse(
        filename: _filenameFromDisposition(
          response.headers['content-disposition'],
          fallbackFilename,
        ),
        contentType:
            response.headers['content-type'] ?? 'application/octet-stream',
        bytes: response.bodyBytes,
      );
    } on MobileApiException {
      rethrow;
    } on TimeoutException {
      throw const MobileApiException(
        'A API CoVet demorou para gerar o arquivo. Tente novamente.',
      );
    } catch (_) {
      throw const MobileApiException(
        'API CoVet indisponível. Verifique se o painel web está rodando.',
      );
    }
  }

  Uri _uri(
    String path, {
    String? clinicId,
    Map<String, String>? queryParameters,
  }) {
    final base = Uri.parse(config.apiBaseUrl);
    final uri = base.resolve(path);
    if ((clinicId == null || clinicId.isEmpty) &&
        (queryParameters == null || queryParameters.isEmpty)) {
      return uri;
    }

    final parameters = <String, String>{
      ...uri.queryParameters,
      ...?queryParameters,
      if (clinicId != null && clinicId.isNotEmpty) 'clinicId': clinicId,
    };

    return uri.replace(
      queryParameters: parameters,
    );
  }

  Future<Map<String, String>> _headers({String? clinicId}) async {
    final token = supabase.auth.currentSession?.accessToken;
    if (token == null || token.isEmpty) {
      throw const MobileApiException('Sessão expirada. Entre novamente.');
    }

    return {
      'Authorization': 'Bearer $token',
      'Content-Type': 'application/json',
      if (clinicId != null && clinicId.isNotEmpty)
        'x-covet-clinic-id': clinicId,
    };
  }

  Map<String, dynamic> _decode(http.Response response) {
    final Object? decoded;
    try {
      decoded = jsonDecode(response.body.isEmpty ? '{}' : response.body);
    } catch (_) {
      throw const MobileApiException(
        'A API CoVet respondeu em um formato inesperado.',
      );
    }

    final json =
        decoded is Map<String, dynamic> ? decoded : <String, dynamic>{};

    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw MobileApiException(
        json['error'] as String? ?? 'Falha ao comunicar com o CoVet.',
      );
    }

    return json;
  }
}

String _isoDate(DateTime value) {
  return '${value.year.toString().padLeft(4, '0')}-${value.month.toString().padLeft(2, '0')}-${value.day.toString().padLeft(2, '0')}';
}

String _filenameFromDisposition(String? disposition, String fallback) {
  if (disposition == null || disposition.isEmpty) return fallback;
  final match = RegExp('filename="?([^";]+)"?').firstMatch(disposition);
  final filename = match?.group(1)?.trim();
  if (filename == null || filename.isEmpty) return fallback;
  return filename;
}
