import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/covet_theme.dart';
import '../../core/providers/app_providers.dart';
import '../../shared/widgets/covet_brand_mark.dart';

class SetupRequiredScreen extends ConsumerWidget {
  const SetupRequiredScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final config = ref.watch(appConfigProvider);

    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(24, 28, 24, 24),
          children: [
            const CoVetBrandMark(subtitle: 'Ambiente mobile'),
            const SizedBox(height: 64),
            Container(
              width: 64,
              height: 64,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: covetSurfaceAlt,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: covetLine),
              ),
              child: const Icon(
                Icons.cloud_off_outlined,
                size: 32,
                color: covetPrimaryDark,
              ),
            ),
            const SizedBox(height: 20),
            Text(
              'Ambiente não conectado',
              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    color: covetInk,
                    fontWeight: FontWeight.w900,
                    height: 1.08,
                    letterSpacing: 0,
                  ),
            ),
            const SizedBox(height: 10),
            Text(
              'O app precisa de uma configuração válida para acessar a clínica com segurança.',
              style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                    color: covetMuted,
                    height: 1.35,
                    letterSpacing: 0,
                  ),
            ),
            const SizedBox(height: 24),
            _SetupLine(
              label: 'Endereço do Supabase',
              ready: config.supabaseUrl.isNotEmpty,
            ),
            _SetupLine(
              label: 'Chave pública do Supabase',
              ready: config.supabaseAnonKey.isNotEmpty,
            ),
            _SetupLine(
              label: 'Endereço da API CoVet',
              ready: config.apiBaseUrl.isNotEmpty,
            ),
          ],
        ),
      ),
    );
  }
}

class _SetupLine extends StatelessWidget {
  const _SetupLine({
    required this.label,
    required this.ready,
  });

  final String label;
  final bool ready;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: covetLine),
      ),
      child: Row(
        children: [
          Icon(
            ready ? Icons.check_circle : Icons.error_outline,
            color: ready ? covetSuccess : Theme.of(context).colorScheme.error,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              label,
              style: const TextStyle(
                color: covetInk,
                fontWeight: FontWeight.w800,
                letterSpacing: 0,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
