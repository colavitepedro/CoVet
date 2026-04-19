import 'package:covet_mobile/src/app/covet_mobile_app.dart';
import 'package:covet_mobile/src/core/config/app_config.dart';
import 'package:covet_mobile/src/core/providers/app_providers.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('mostra a tela de configuração quando o ambiente não está pronto',
      (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          appConfigProvider.overrideWithValue(
            const AppConfig(
              supabaseUrl: '',
              supabaseAnonKey: '',
              apiBaseUrl: '',
              enableFirebase: false,
              allowLocalApi: false,
            ),
          ),
          fcmTokenProvider.overrideWithValue(null),
        ],
        child: const CoVetMobileApp(),
      ),
    );

    expect(find.text('Ambiente não conectado'), findsOneWidget);
  });
}
