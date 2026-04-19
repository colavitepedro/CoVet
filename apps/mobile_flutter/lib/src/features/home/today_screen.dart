import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/covet_theme.dart';
import '../../core/models/operational_models.dart';
import '../../core/providers/app_providers.dart';
import '../../shared/widgets/covet_app_bar.dart';
import '../../shared/widgets/metric_tile.dart';
import '../../shared/widgets/section_header.dart';
import '../../shared/widgets/status_pill.dart';

class TodayScreen extends ConsumerWidget {
  const TodayScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final appContext = ref.watch(mobileContextControllerProvider).asData?.value;
    final appointmentsState = ref.watch(upcomingAppointmentsProvider);
    final overview = ref.watch(shellOverviewProvider).asData?.value;
    final appointments =
        appointmentsState.asData?.value ?? const <AppointmentSummary>[];
    final nextAppointments = appointments.take(4).toList();
    final inProgressCount =
        appointments.where((item) => item.status == 'Em atendimento').length;
    final attentionTotal = overview?.attentionTotal ?? 0;

    return Scaffold(
      appBar: CoVetAppBar(
        title: 'Hoje',
        subtitle: appContext?.activeMembership.clinicName ?? 'CoVet',
      ),
      body: SafeArea(
        top: false,
        child: RefreshIndicator(
          onRefresh: () async {
            ref.invalidate(upcomingAppointmentsProvider);
            ref.invalidate(shellOverviewProvider);
          },
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
            children: [
              _OperationsBrief(
                appointmentsCount: appointments.length,
                inProgressCount: inProgressCount,
                attentionTotal: attentionTotal,
              ),
              const SizedBox(height: 16),
              GridView.count(
                crossAxisCount: 2,
                mainAxisSpacing: 10,
                crossAxisSpacing: 10,
                childAspectRatio: 1.55,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                children: [
                  MetricTile(
                    label: 'Agenda',
                    value: '${appointments.length}',
                    icon: Icons.calendar_today_outlined,
                  ),
                  MetricTile(
                    label: 'Em atendimento',
                    value: '$inProgressCount',
                    icon: Icons.monitor_heart_outlined,
                    accentColor: const Color(0xFF2456A6),
                  ),
                  MetricTile(
                    label: 'Notificações',
                    value: '${overview?.queuedNotifications ?? 0}',
                    icon: Icons.notifications_active_outlined,
                    accentColor: covetAccent,
                  ),
                  MetricTile(
                    label: 'Atenção',
                    value: '$attentionTotal',
                    icon: Icons.priority_high_rounded,
                    accentColor:
                        attentionTotal > 0 ? covetDanger : covetSuccess,
                  ),
                ],
              ),
              const SizedBox(height: 22),
              SectionHeader(
                title: 'Próximos atendimentos',
                actionLabel: 'Ver agenda',
                onAction: () => context.push('/module/agenda'),
              ),
              const SizedBox(height: 10),
              appointmentsState.when(
                loading: () => const _LoadingBlock(),
                error: (error, _) => _InlineState(
                  title: 'Não foi possível carregar a agenda',
                  message: error.toString(),
                  onRetry: () => ref.invalidate(upcomingAppointmentsProvider),
                ),
                data: (_) {
                  if (nextAppointments.isEmpty) {
                    return _InlineState(
                      title: 'Agenda livre',
                      message: 'Nenhum atendimento futuro encontrado.',
                      onRetry: () =>
                          ref.invalidate(upcomingAppointmentsProvider),
                    );
                  }

                  return DecoratedBox(
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: covetLine),
                    ),
                    child: Column(
                      children: [
                        for (var index = 0;
                            index < nextAppointments.length;
                            index++) ...[
                          _AppointmentRow(
                            appointment: nextAppointments[index],
                            onTap: () => context.push('/module/agenda'),
                          ),
                          if (index != nextAppointments.length - 1)
                            const Divider(indent: 82),
                        ],
                      ],
                    ),
                  );
                },
              ),
              const SizedBox(height: 22),
              const SectionHeader(title: 'Ações rápidas'),
              const SizedBox(height: 10),
              _QuickActions(
                canWriteAgenda:
                    appContext?.hasPermission('agenda.write') ?? false,
                canWriteCustomers:
                    appContext?.hasPermission('customers.write') ?? false,
                canWritePets: appContext?.hasPermission('pets.write') ?? false,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _OperationsBrief extends StatelessWidget {
  const _OperationsBrief({
    required this.appointmentsCount,
    required this.inProgressCount,
    required this.attentionTotal,
  });

  final int appointmentsCount;
  final int inProgressCount;
  final int attentionTotal;

  @override
  Widget build(BuildContext context) {
    final hasAttention = attentionTotal > 0;

    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: covetPrimaryDark,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 10,
                height: 10,
                decoration: BoxDecoration(
                  color: hasAttention ? covetAccent : const Color(0xFF8BE0C0),
                  shape: BoxShape.circle,
                ),
              ),
              const SizedBox(width: 8),
              Text(
                hasAttention ? 'Pendências abertas' : 'Operação em dia',
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 13,
                  fontWeight: FontWeight.w900,
                  letterSpacing: 0,
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Text(
            hasAttention
                ? '$attentionTotal item(ns) precisam de revisão.'
                : 'Agenda monitorada, equipe disponível e dados sincronizados.',
            style: Theme.of(context).textTheme.titleLarge?.copyWith(
                  color: Colors.white,
                  fontWeight: FontWeight.w900,
                  height: 1.12,
                  letterSpacing: 0,
                ),
          ),
          const SizedBox(height: 16),
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: [
              _BriefChip(label: '$appointmentsCount agendados'),
              _BriefChip(label: '$inProgressCount em atendimento'),
            ],
          ),
        ],
      ),
    );
  }
}

class _BriefChip extends StatelessWidget {
  const _BriefChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: Colors.white.withValues(alpha: 0.18)),
      ),
      child: Text(
        label,
        style: const TextStyle(
          color: Colors.white,
          fontSize: 12,
          fontWeight: FontWeight.w800,
          letterSpacing: 0,
        ),
      ),
    );
  }
}

class _AppointmentRow extends StatelessWidget {
  const _AppointmentRow({
    required this.appointment,
    required this.onTap,
  });

  final AppointmentSummary appointment;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(8),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 12, 12, 12),
        child: Row(
          children: [
            Container(
              width: 54,
              height: 54,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: covetSurfaceAlt,
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                appointment.time,
                style: const TextStyle(
                  color: covetPrimaryDark,
                  fontWeight: FontWeight.w900,
                  letterSpacing: 0,
                ),
              ),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    appointment.petName,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: covetInk,
                      fontWeight: FontWeight.w900,
                      letterSpacing: 0,
                    ),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    '${appointment.service} · ${appointment.customerName}',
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
            const SizedBox(width: 8),
            StatusPill(label: appointment.status),
          ],
        ),
      ),
    );
  }
}

class _LoadingBlock extends StatelessWidget {
  const _LoadingBlock();

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 88,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: covetLine),
      ),
      child: const SizedBox(
        width: 22,
        height: 22,
        child: CircularProgressIndicator(strokeWidth: 2.4),
      ),
    );
  }
}

class _InlineState extends StatelessWidget {
  const _InlineState({
    required this.title,
    required this.message,
    required this.onRetry,
  });

  final String title;
  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: covetLine),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.info_outline, color: covetPrimary),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(
                    color: covetInk,
                    fontWeight: FontWeight.w900,
                    letterSpacing: 0,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  message,
                  style: const TextStyle(
                    color: covetMuted,
                    fontWeight: FontWeight.w600,
                    height: 1.35,
                    letterSpacing: 0,
                  ),
                ),
              ],
            ),
          ),
          TextButton(onPressed: onRetry, child: const Text('Atualizar')),
        ],
      ),
    );
  }
}

class _QuickActions extends StatelessWidget {
  const _QuickActions({
    required this.canWriteAgenda,
    required this.canWriteCustomers,
    required this.canWritePets,
  });

  final bool canWriteAgenda;
  final bool canWriteCustomers;
  final bool canWritePets;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: _QuickActionButton(
            icon: Icons.add_circle_outline,
            label: 'Agendar',
            enabled: canWriteAgenda,
            onTap: () => context.push('/module/agenda'),
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: _QuickActionButton(
            icon: Icons.person_add_alt_1_outlined,
            label: 'Cliente',
            enabled: canWriteCustomers,
            onTap: () => context.push('/module/customers'),
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: _QuickActionButton(
            icon: Icons.pets_outlined,
            label: 'Pet',
            enabled: canWritePets,
            onTap: () => context.push('/module/pets'),
          ),
        ),
      ],
    );
  }
}

class _QuickActionButton extends StatelessWidget {
  const _QuickActionButton({
    required this.icon,
    required this.label,
    required this.enabled,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final bool enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: enabled ? Colors.white : covetSurfaceAlt,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(8),
        side: const BorderSide(color: covetLine),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(8),
        onTap: enabled ? onTap : null,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 8),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, color: enabled ? covetPrimaryDark : covetMuted),
              const SizedBox(height: 6),
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: enabled ? covetPrimaryDark : covetMuted,
                  fontWeight: FontWeight.w900,
                  letterSpacing: 0,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
