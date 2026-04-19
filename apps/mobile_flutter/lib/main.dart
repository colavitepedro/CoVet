import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'src/app/covet_mobile_app.dart';
import 'src/core/config/app_config.dart';
import 'src/core/providers/app_providers.dart';
import 'src/core/services/mobile_notifications.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  final config = AppConfig.fromEnvironment();
  if (config.hasSupabase) {
    await Supabase.initialize(
      url: config.supabaseUrl,
      anonKey: config.supabaseAnonKey,
    );
  }

  final fcmToken = await MobileNotifications.initialize(config);

  runApp(
    ProviderScope(
      overrides: [
        appConfigProvider.overrideWithValue(config),
        fcmTokenProvider.overrideWithValue(fcmToken),
      ],
      child: const CoVetMobileApp(),
    ),
  );
}
