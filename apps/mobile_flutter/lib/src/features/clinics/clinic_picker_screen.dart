import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/covet_theme.dart';
import '../../core/models/mobile_context.dart';
import '../../core/providers/app_providers.dart';
import '../../shared/widgets/covet_brand_mark.dart';

class ClinicPickerScreen extends ConsumerWidget {
  const ClinicPickerScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final contextState = ref.watch(mobileContextControllerProvider);

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 16,
        title: const CoVetBrandMark(
          size: 36,
          subtitle: 'Selecionar clínica',
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: IconButton(
              tooltip: 'Sair',
              onPressed: () async {
                await ref.read(supabaseClientProvider)?.auth.signOut();
                ref.invalidate(mobileContextControllerProvider);
                if (context.mounted) {
                  context.go('/login');
                }
              },
              icon: const Icon(Icons.logout),
            ),
          ),
        ],
      ),
      body: SafeArea(
        top: false,
        child: contextState.when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (error, _) => _ClinicError(message: error.toString()),
          data: (appContext) {
            if (appContext == null || appContext.memberships.isEmpty) {
              return const _ClinicError(
                message: 'Sua conta ainda não possui uma clínica ativa.',
              );
            }

            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 18, 16, 24),
              children: [
                Text(
                  'Escolha onde deseja trabalhar agora.',
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                        color: covetInk,
                        fontWeight: FontWeight.w900,
                        height: 1.08,
                        letterSpacing: 0,
                      ),
                ),
                const SizedBox(height: 8),
                Text(
                  'A clínica ativa define agenda, clientes, permissões e notificações.',
                  style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                        color: covetMuted,
                        height: 1.35,
                        letterSpacing: 0,
                      ),
                ),
                const SizedBox(height: 22),
                for (final membership in appContext.memberships) ...[
                  _ClinicCard(
                    membership: membership,
                    selected: membership.clinicId ==
                        appContext.activeMembership.clinicId,
                    onTap: () async {
                      if (membership.clinicId ==
                          appContext.activeMembership.clinicId) {
                        if (context.mounted) {
                          context.go('/app');
                        }
                        return;
                      }

                      try {
                        await ref
                            .read(mobileContextControllerProvider.notifier)
                            .selectClinic(membership.clinicId);
                      } catch (error) {
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(content: Text(error.toString())),
                          );
                        }
                        return;
                      }

                      if (context.mounted) {
                        context.go('/app');
                      }
                    },
                  ),
                  const SizedBox(height: 10),
                ],
              ],
            );
          },
        ),
      ),
    );
  }
}

class _ClinicCard extends StatelessWidget {
  const _ClinicCard({
    required this.membership,
    required this.selected,
    required this.onTap,
  });

  final MobileMembership membership;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(8),
        side: BorderSide(
          color: selected ? covetPrimary : covetLine,
          width: selected ? 1.4 : 1,
        ),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(8),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              Container(
                width: 48,
                height: 48,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: selected ? covetPrimary : covetSurfaceAlt,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Icon(
                  Icons.local_hospital_outlined,
                  color: selected ? Colors.white : covetPrimary,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      membership.clinicName,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: covetInk,
                        fontWeight: FontWeight.w900,
                        letterSpacing: 0,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${membership.roleName} · ${membership.themeId}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: covetMuted,
                        fontWeight: FontWeight.w600,
                        letterSpacing: 0,
                      ),
                    ),
                  ],
                ),
              ),
              Icon(
                selected ? Icons.check_circle : Icons.chevron_right,
                color: selected ? covetPrimary : covetMuted,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ClinicError extends StatelessWidget {
  const _ClinicError({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Text(
          message,
          textAlign: TextAlign.center,
          style: const TextStyle(
            color: covetMuted,
            fontWeight: FontWeight.w800,
            height: 1.35,
            letterSpacing: 0,
          ),
        ),
      ),
    );
  }
}
