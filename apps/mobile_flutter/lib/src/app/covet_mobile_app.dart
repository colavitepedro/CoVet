import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/providers/app_providers.dart';
import 'covet_router.dart';
import 'covet_theme.dart';

class CoVetMobileApp extends ConsumerWidget {
  const CoVetMobileApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final router = ref.watch(covetRouterProvider);
    ref.watch(deviceTokenRegistrationProvider);

    return MaterialApp.router(
      title: 'CoVet Mobile',
      debugShowCheckedModeBanner: false,
      theme: buildCoVetTheme(),
      routerConfig: router,
    );
  }
}
