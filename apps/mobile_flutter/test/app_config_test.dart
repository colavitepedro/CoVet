import 'package:covet_mobile/src/core/config/app_config.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('AppConfig vem pronto para produção sem dart-define obrigatório', () {
    final config = AppConfig.fromEnvironment();

    expect(config.supabaseUrl, 'https://seu-projeto.supabase.co');
    expect(config.apiBaseUrl, 'https://co-vet.vercel.app');
    expect(config.hasSupabase, true);
    expect(config.hasApi, true);
    expect(config.isReady, true);
    expect(config.enableApiOverride, false);
  });

  test('AppConfig bloqueia override local em build de produção', () {
    final config = AppConfig.fromEnvironment();

    expect(config.acceptsApiOverride('http://10.0.2.2:3000'), false);
    expect(config.acceptsApiOverride('https://co-vet.vercel.app'), true);
  });
}
