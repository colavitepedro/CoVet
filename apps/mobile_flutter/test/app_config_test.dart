import 'package:covet_mobile/src/core/config/app_config.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('AppConfig exige o Supabase informado por dart-define', () {
    final config = AppConfig.fromEnvironment();

    expect(config.supabaseUrl, isEmpty);
    expect(config.apiBaseUrl, 'https://co-vet.vercel.app');
    expect(config.hasSupabase, false);
    expect(config.hasApi, true);
    expect(config.isReady, false);
    expect(config.enableApiOverride, false);
  });

  test('AppConfig bloqueia override local em build de produção', () {
    final config = AppConfig.fromEnvironment();

    expect(config.acceptsApiOverride('http://10.0.2.2:3000'), false);
    expect(config.acceptsApiOverride('https://co-vet.vercel.app'), true);
  });
}
