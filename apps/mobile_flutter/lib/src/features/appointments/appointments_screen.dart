import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:realtime_client/realtime_client.dart';

import '../../app/covet_theme.dart';
import '../../core/cache/mobile_read_cache.dart';
import '../../core/models/mobile_context.dart';
import '../../core/models/clinical_models.dart';
import '../../core/providers/app_providers.dart';
import '../../core/services/clinical_repository.dart';
import '../../shared/widgets/covet_app_bar.dart';
import '../../shared/widgets/status_pill.dart';
import 'clinical_notes_sheet.dart';

class AppointmentsScreen extends ConsumerStatefulWidget {
  const AppointmentsScreen({super.key});

  @override
  ConsumerState<AppointmentsScreen> createState() => _AppointmentsScreenState();
}

Future<List<AppointmentRecord>> _readAppointmentsForFeature({
  required MobileReadCache cache,
  required ClinicalRepository repository,
  required MobileAppContext context,
  required AppointmentQuery query,
  required String feature,
  required bool forceServer,
}) async {
  final clinicId = context.activeMembership.clinicId;
  final userId = context.user.id;
  final cacheKey = '$feature:$userId:$clinicId:${query.cacheKey}';

  if (!forceServer) {
    final cached =
        await cache.readList(key: cacheKey, clinicId: clinicId, userId: userId);
    if (cached != null) {
      return cached.map(AppointmentRecord.fromJson).toList();
    }
  }

  final fresh =
      await repository.loadAppointments(clinicId: clinicId, query: query);
  await cache.writeList(
    key: cacheKey,
    clinicId: clinicId,
    userId: userId,
    payload: fresh.map((item) => item.toJson()).toList(),
    ttl: const Duration(minutes: 3),
  );
  await cache.pruneExpired();
  return fresh;
}

class _AppointmentsScreenState extends ConsumerState<AppointmentsScreen> {
  final _searchController = TextEditingController();
  Timer? _searchDebounce;
  RealtimeChannel? _channel;
  List<AppointmentRecord> _appointments = const [];
  String _statusFilter = 'all';
  String _typeFilter = 'all';
  bool _loading = true;
  bool _refreshing = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _searchController.addListener(_scheduleSearch);
    Future.microtask(() => _load(forceServer: false));
  }

  @override
  void dispose() {
    _channel?.unsubscribe();
    _searchDebounce?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  void _scheduleSearch() {
    _searchDebounce?.cancel();
    _searchDebounce = Timer(const Duration(milliseconds: 350), () {
      if (mounted) {
        _load(forceServer: true);
      }
    });
  }

  AppointmentQuery _query() {
    final now = DateTime.now();
    return AppointmentQuery(
      start: startOfDay(now).subtract(const Duration(days: 90)),
      end: endOfDay(now).add(const Duration(days: 120)),
      type: _typeFilter == 'all' ? null : _typeFilter,
      status: _statusFilter == 'all' ? null : _statusFilter,
      search: _searchController.text,
      limit: 450,
      descending: true,
    );
  }

  void _subscribeRealtime(MobileAppContext context) {
    final supabase = ref.read(supabaseClientProvider);
    if (supabase == null || _channel != null) {
      return;
    }

    final clinicId = context.activeMembership.clinicId;
    _channel = supabase
        .channel('mobile-appointments-$clinicId')
        .onPostgresChanges(
          event: PostgresChangeEvent.all,
          schema: 'public',
          table: 'appointments',
          filter: PostgresChangeFilter(
            type: PostgresChangeFilterType.eq,
            column: 'clinic_id',
            value: clinicId,
          ),
          callback: (_) {
            if (mounted) {
              _load(forceServer: true);
            }
          },
        )
        .subscribe();
  }

  Future<void> _load({required bool forceServer}) async {
    setState(() {
      if (_appointments.isEmpty) {
        _loading = true;
      } else {
        _refreshing = true;
      }
      _errorMessage = null;
    });

    try {
      final appContext = await ref.read(mobileContextControllerProvider.future);
      final repository = ref.read(clinicalRepositoryProvider);
      final cache = ref.read(mobileReadCacheProvider);
      if (appContext == null || repository == null) {
        throw const ClinicalRepositoryException('Sessão indisponível.');
      }
      if (!appContext.hasPermission('agenda.read')) {
        throw const ClinicalRepositoryException(
            'Sem permissão para visualizar atendimentos.');
      }

      _subscribeRealtime(appContext);
      final appointments = await _readAppointmentsForFeature(
        cache: cache,
        repository: repository,
        context: appContext,
        query: _query(),
        feature: 'appointments',
        forceServer: forceServer,
      );

      if (!mounted) return;
      setState(() {
        _appointments = appointments;
        _loading = false;
        _refreshing = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _errorMessage = error.toString();
        _loading = false;
        _refreshing = false;
      });
    }
  }

  Future<void> _invalidateAndReload() async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    if (appContext != null) {
      await ref.read(mobileReadCacheProvider).invalidateScope(
            clinicId: appContext.activeMembership.clinicId,
            userId: appContext.user.id,
          );
    }
    await _load(forceServer: true);
  }

  Future<void> _open(AppointmentRecord appointment) async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    final repository = ref.read(clinicalRepositoryProvider);
    if (appContext == null || repository == null || !mounted) return;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => AppointmentClinicalSheet(
        appointment: appointment,
        appContext: appContext,
        repository: repository,
        onChanged: _invalidateAndReload,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final appContext = ref.watch(mobileContextControllerProvider).asData?.value;

    return Scaffold(
      appBar: CoVetAppBar(
        title: 'Atendimentos',
        subtitle:
            appContext?.activeMembership.clinicName ?? 'Prontuário e status',
      ),
      body: SafeArea(
        top: false,
        child: RefreshIndicator(
          onRefresh: () => _load(forceServer: true),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
            children: [
              _AppointmentsFilterCard(
                searchController: _searchController,
                statusFilter: _statusFilter,
                typeFilter: _typeFilter,
                refreshing: _refreshing,
                onStatusChanged: (value) {
                  setState(() => _statusFilter = value);
                  _load(forceServer: true);
                },
                onTypeChanged: (value) {
                  setState(() => _typeFilter = value);
                  _load(forceServer: true);
                },
              ),
              const SizedBox(height: 14),
              if (_loading)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 24),
                  child: Center(child: CircularProgressIndicator()),
                )
              else if (_errorMessage != null)
                _AppointmentsState(message: _errorMessage!)
              else if (_appointments.isEmpty)
                const _AppointmentsState(
                    message: 'Nenhum atendimento encontrado.')
              else
                Column(
                  children: [
                    for (final appointment in _appointments) ...[
                      _AppointmentRecordCard(
                          appointment: appointment,
                          onTap: () => _open(appointment)),
                      const SizedBox(height: 10),
                    ],
                  ],
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _AppointmentsFilterCard extends StatelessWidget {
  const _AppointmentsFilterCard({
    required this.searchController,
    required this.statusFilter,
    required this.typeFilter,
    required this.refreshing,
    required this.onStatusChanged,
    required this.onTypeChanged,
  });

  final TextEditingController searchController;
  final String statusFilter;
  final String typeFilter;
  final bool refreshing;
  final ValueChanged<String> onStatusChanged;
  final ValueChanged<String> onTypeChanged;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          children: [
            TextField(
              controller: searchController,
              decoration: const InputDecoration(
                prefixIcon: Icon(Icons.search),
                hintText: 'Buscar tutor, pet, tipo ou observação',
              ),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _Chip(
                    label: 'Todos',
                    value: 'all',
                    selected: statusFilter,
                    onChanged: onStatusChanged),
                _Chip(
                    label: 'Agendado',
                    value: 'scheduled',
                    selected: statusFilter,
                    onChanged: onStatusChanged),
                _Chip(
                    label: 'Em atendimento',
                    value: 'in_progress',
                    selected: statusFilter,
                    onChanged: onStatusChanged),
                _Chip(
                    label: 'Concluído',
                    value: 'completed',
                    selected: statusFilter,
                    onChanged: onStatusChanged),
              ],
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _Chip(
                    label: 'Todos',
                    value: 'all',
                    selected: typeFilter,
                    onChanged: onTypeChanged),
                _Chip(
                    label: 'Consulta',
                    value: 'consultation',
                    selected: typeFilter,
                    onChanged: onTypeChanged),
                _Chip(
                    label: 'Vacina',
                    value: 'vaccine',
                    selected: typeFilter,
                    onChanged: onTypeChanged),
                _Chip(
                    label: 'Exame',
                    value: 'exam',
                    selected: typeFilter,
                    onChanged: onTypeChanged),
                _Chip(
                    label: 'Cirurgia',
                    value: 'surgery',
                    selected: typeFilter,
                    onChanged: onTypeChanged),
              ],
            ),
            if (refreshing) ...[
              const SizedBox(height: 10),
              const LinearProgressIndicator(minHeight: 2),
            ],
          ],
        ),
      ),
    );
  }
}

class _Chip extends StatelessWidget {
  const _Chip({
    required this.label,
    required this.value,
    required this.selected,
    required this.onChanged,
  });

  final String label;
  final String value;
  final String selected;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    return ChoiceChip(
      label: Text(label),
      selected: selected == value,
      selectedColor: covetPrimary,
      labelStyle: TextStyle(
        color: selected == value ? Colors.white : covetPrimaryDark,
        fontWeight: FontWeight.w800,
      ),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      onSelected: (_) => onChanged(value),
    );
  }
}

class _AppointmentRecordCard extends StatelessWidget {
  const _AppointmentRecordCard(
      {required this.appointment, required this.onTap});

  final AppointmentRecord appointment;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        onTap: onTap,
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        leading: CircleAvatar(
          backgroundColor: covetPrimary.withValues(alpha: 0.1),
          child: const Icon(Icons.monitor_heart_outlined, color: covetPrimary),
        ),
        title: Text(appointment.petName,
            style: const TextStyle(fontWeight: FontWeight.w900)),
        subtitle: Text(
            '${appointment.customerName} · ${appointment.typeLabel} · ${formatDateTimeLabel(appointment.scheduledStart)}'),
        trailing: StatusPill(label: appointment.statusLabel),
      ),
    );
  }
}

class _AppointmentsState extends StatelessWidget {
  const _AppointmentsState({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Row(
          children: [
            const Icon(Icons.info_outline, color: covetPrimary),
            const SizedBox(width: 12),
            Expanded(
                child: Text(message,
                    style: const TextStyle(
                        color: covetMuted, fontWeight: FontWeight.w700))),
          ],
        ),
      ),
    );
  }
}
