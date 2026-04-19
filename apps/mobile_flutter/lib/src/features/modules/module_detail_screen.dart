import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/covet_theme.dart';
import '../../core/providers/app_providers.dart';
import '../../shared/widgets/covet_app_bar.dart';
import 'mobile_module_registry.dart';

class ModuleDetailScreen extends ConsumerWidget {
  const ModuleDetailScreen({
    super.key,
    required this.moduleId,
  });

  final String moduleId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final module = findMobileModule(moduleId);
    final appContext = ref.watch(mobileContextControllerProvider).asData?.value;

    if (module == null) {
      return const Scaffold(
        appBar: CoVetAppBar(
          title: 'Área indisponível',
          subtitle: 'CoVet Mobile',
        ),
        body: _StatePanel(
          icon: Icons.search_off,
          title: 'Área não encontrada',
          body: 'Confira o acesso pelo menu principal.',
        ),
      );
    }

    final allowed = module.isAllowedFor(appContext);

    if (!allowed) {
      return Scaffold(
        appBar: CoVetAppBar(
          title: module.title,
          subtitle: module.group,
        ),
        body: const _StatePanel(
          icon: Icons.lock_outline,
          title: 'Acesso restrito',
          body:
              'Seu perfil atual não possui permissão para abrir esta área nesta clínica.',
        ),
      );
    }

    return Scaffold(
      appBar: CoVetAppBar(
        title: module.title,
        subtitle: module.group,
      ),
      body: _StatePanel(
        icon: module.icon,
        title: 'Disponível no painel web',
        body:
            'Este fluxo continua acessível pelo painel principal enquanto a experiência mobile é liberada para a clínica.',
      ),
    );
  }
}

class _StatePanel extends StatelessWidget {
  const _StatePanel({
    required this.icon,
    required this.title,
    required this.body,
  });

  final IconData icon;
  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 360),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 64,
                  height: 64,
                  decoration: BoxDecoration(
                    color: covetSurfaceAlt,
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: covetLine),
                  ),
                  child: Icon(icon, color: covetPrimaryDark, size: 30),
                ),
                const SizedBox(height: 18),
                Text(
                  title,
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.titleLarge?.copyWith(
                        color: covetInk,
                        fontWeight: FontWeight.w900,
                        letterSpacing: 0,
                      ),
                ),
                const SizedBox(height: 8),
                Text(
                  body,
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                        color: covetMuted,
                        height: 1.35,
                        fontWeight: FontWeight.w600,
                        letterSpacing: 0,
                      ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
