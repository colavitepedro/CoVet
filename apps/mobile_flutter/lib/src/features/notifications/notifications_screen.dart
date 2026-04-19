import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/covet_theme.dart';
import '../../core/providers/app_providers.dart';
import '../../shared/widgets/covet_app_bar.dart';
import '../../shared/widgets/metric_tile.dart';
import '../../shared/widgets/section_header.dart';

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final overviewState = ref.watch(shellOverviewProvider);
    final fcmToken = ref.watch(fcmTokenProvider);

    return Scaffold(
      appBar: const CoVetAppBar(
        title: 'Notificações',
        subtitle: 'Alertas da clínica e push',
      ),
      body: SafeArea(
        top: false,
        child: RefreshIndicator(
          onRefresh: () async => ref.invalidate(shellOverviewProvider),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 20),
            children: [
              overviewState.when(
                loading: () => const Padding(
                  padding: EdgeInsets.symmetric(vertical: 28),
                  child: Center(child: CircularProgressIndicator()),
                ),
                error: (error, _) => _InlineState(message: error.toString()),
                data: (overview) {
                  return GridView.count(
                    crossAxisCount: 2,
                    mainAxisSpacing: 10,
                    crossAxisSpacing: 10,
                    childAspectRatio: 1.5,
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    children: [
                      MetricTile(
                        label: 'Pendências',
                        value: '${overview?.attentionTotal ?? 0}',
                        icon: Icons.assignment_late_outlined,
                      ),
                      MetricTile(
                        label: 'Na fila',
                        value: '${overview?.queuedNotifications ?? 0}',
                        icon: Icons.schedule_send_outlined,
                      ),
                      MetricTile(
                        label: 'Falhas',
                        value: '${overview?.failedNotifications ?? 0}',
                        icon: Icons.error_outline,
                      ),
                      MetricTile(
                        label: 'Convites',
                        value: '${overview?.pendingInvites ?? 0}',
                        icon: Icons.mark_email_unread_outlined,
                      ),
                    ],
                  );
                },
              ),
              const SizedBox(height: 22),
              const SectionHeader(title: 'Push neste aparelho'),
              const SizedBox(height: 10),
              Card(
                child: ListTile(
                  contentPadding:
                      const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                  leading: Icon(
                    fcmToken == null
                        ? Icons.notifications_off_outlined
                        : Icons.notifications_active_outlined,
                    color: fcmToken == null ? covetMuted : covetPrimary,
                  ),
                  title: Text(
                    fcmToken == null
                        ? 'Push aguardando configuração'
                        : 'Push registrado',
                    style: const TextStyle(fontWeight: FontWeight.w900),
                  ),
                  subtitle: Text(
                    fcmToken == null
                        ? 'Adicione os arquivos Firebase do app para registrar o token FCM.'
                        : 'Este aparelho pode receber notificações da clínica ativa.',
                  ),
                ),
              ),
              const SizedBox(height: 10),
              const _InlineState(
                message:
                    'O envio usa o dispatcher do backend. Nenhuma chave secreta do Firebase é empacotada no app.',
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _InlineState extends StatelessWidget {
  const _InlineState({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Text(message, style: const TextStyle(color: covetMuted)),
      ),
    );
  }
}
