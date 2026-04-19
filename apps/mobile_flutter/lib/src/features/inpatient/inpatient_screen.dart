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
import '../appointments/clinical_notes_sheet.dart';

class InpatientScreen extends ConsumerStatefulWidget {
  const InpatientScreen({super.key});

  @override
  ConsumerState<InpatientScreen> createState() => _InpatientScreenState();
}

Future<List<InpatientSummary>> _readInpatients({
  required MobileReadCache cache,
  required ClinicalRepository repository,
  required MobileAppContext context,
  required DateTime start,
  required DateTime end,
  required bool forceServer,
}) async {
  final clinicId = context.activeMembership.clinicId;
  final userId = context.user.id;
  final key =
      'inpatient:$userId:$clinicId:${start.toIso8601String()}:${end.toIso8601String()}';

  if (!forceServer) {
    final cached =
        await cache.readList(key: key, clinicId: clinicId, userId: userId);
    if (cached != null) {
      return cached.map(InpatientSummary.fromJson).toList();
    }
  }

  final fresh = await repository.loadInpatientSummaries(
      clinicId: clinicId, start: start, end: end);
  await cache.writeList(
    key: key,
    clinicId: clinicId,
    userId: userId,
    payload: fresh.map((item) => item.toJson()).toList(),
    ttl: const Duration(minutes: 3),
  );
  await cache.pruneExpired();
  return fresh;
}

class _InpatientScreenState extends ConsumerState<InpatientScreen> {
  final _searchController = TextEditingController();
  Timer? _searchDebounce;
  RealtimeChannel? _appointmentsChannel;
  RealtimeChannel? _notesChannel;
  List<InpatientSummary> _summaries = const [];
  String _statusFilter = 'active';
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
    _appointmentsChannel?.unsubscribe();
    _notesChannel?.unsubscribe();
    _searchDebounce?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  void _scheduleSearch() {
    _searchDebounce?.cancel();
    _searchDebounce = Timer(const Duration(milliseconds: 300), () {
      if (mounted) {
        setState(() {});
      }
    });
  }

  void _subscribeRealtime(MobileAppContext context) {
    final supabase = ref.read(supabaseClientProvider);
    if (supabase == null || _appointmentsChannel != null) {
      return;
    }

    final clinicId = context.activeMembership.clinicId;
    _appointmentsChannel = supabase
        .channel('mobile-inpatient-appointments-$clinicId')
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
              _invalidateAndReload();
            }
          },
        )
        .subscribe();

    _notesChannel = supabase
        .channel('mobile-inpatient-notes-$clinicId')
        .onPostgresChanges(
          event: PostgresChangeEvent.all,
          schema: 'public',
          table: 'appointment_clinical_notes',
          filter: PostgresChangeFilter(
            type: PostgresChangeFilterType.eq,
            column: 'clinic_id',
            value: clinicId,
          ),
          callback: (_) {
            if (mounted) {
              _invalidateAndReload();
            }
          },
        )
        .subscribe();
  }

  Future<void> _load({required bool forceServer}) async {
    setState(() {
      if (_summaries.isEmpty) {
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
            'Sem permissão para visualizar internações.');
      }

      final now = DateTime.now();
      _subscribeRealtime(appContext);
      final summaries = await _readInpatients(
        cache: cache,
        repository: repository,
        context: appContext,
        start: startOfDay(now).subtract(const Duration(days: 30)),
        end: endOfDay(now).add(const Duration(days: 30)),
        forceServer: forceServer,
      );

      if (!mounted) return;
      setState(() {
        _summaries = summaries
            .where((item) => item.appointment.type != 'grooming')
            .toList();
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

  List<InpatientSummary> get _visible {
    final search = _searchController.text.trim().toLowerCase();
    return _summaries.where((summary) {
      final appointment = summary.appointment;
      final statusMatches = switch (_statusFilter) {
        'active' => appointment.status == 'in_progress',
        'recent' => appointment.status == 'completed',
        'scheduled' => appointment.status == 'scheduled',
        _ => true,
      };
      final searchMatches = search.length < 2 ||
          '${appointment.petName} ${appointment.customerName} ${appointment.typeLabel} ${summary.latestNote?.note ?? ''}'
              .toLowerCase()
              .contains(search);
      return statusMatches && searchMatches;
    }).toList();
  }

  Future<void> _open(InpatientSummary summary) async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    final repository = ref.read(clinicalRepositoryProvider);
    if (appContext == null || repository == null || !mounted) return;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => AppointmentClinicalSheet(
        appointment: summary.appointment,
        appContext: appContext,
        repository: repository,
        inpatientMode: true,
        onChanged: _invalidateAndReload,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final appContext = ref.watch(mobileContextControllerProvider).asData?.value;
    final visible = _visible;

    return Scaffold(
      appBar: CoVetAppBar(
        title: 'Internação',
        subtitle: appContext?.activeMembership.clinicName ?? 'Evolução e alta',
      ),
      body: SafeArea(
        top: false,
        child: RefreshIndicator(
          onRefresh: () => _load(forceServer: true),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
            children: [
              _InpatientFilters(
                searchController: _searchController,
                statusFilter: _statusFilter,
                refreshing: _refreshing,
                onChanged: (value) => setState(() => _statusFilter = value),
              ),
              const SizedBox(height: 14),
              if (_loading)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 24),
                  child: Center(child: CircularProgressIndicator()),
                )
              else if (_errorMessage != null)
                _InpatientState(message: _errorMessage!)
              else if (visible.isEmpty)
                const _InpatientState(
                    message: 'Nenhum paciente encontrado para este filtro.')
              else
                Column(
                  children: [
                    for (final summary in visible) ...[
                      _InpatientCard(
                          summary: summary, onTap: () => _open(summary)),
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

class _InpatientFilters extends StatelessWidget {
  const _InpatientFilters({
    required this.searchController,
    required this.statusFilter,
    required this.refreshing,
    required this.onChanged,
  });

  final TextEditingController searchController;
  final String statusFilter;
  final bool refreshing;
  final ValueChanged<String> onChanged;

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
                hintText: 'Buscar paciente, tutor ou evolução',
              ),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _FilterChipButton(
                    label: 'Internados',
                    value: 'active',
                    selected: statusFilter,
                    onChanged: onChanged),
                _FilterChipButton(
                    label: 'Agendados',
                    value: 'scheduled',
                    selected: statusFilter,
                    onChanged: onChanged),
                _FilterChipButton(
                    label: 'Altas recentes',
                    value: 'recent',
                    selected: statusFilter,
                    onChanged: onChanged),
                _FilterChipButton(
                    label: 'Todos',
                    value: 'all',
                    selected: statusFilter,
                    onChanged: onChanged),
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

class _FilterChipButton extends StatelessWidget {
  const _FilterChipButton({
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

class _InpatientCard extends StatelessWidget {
  const _InpatientCard({required this.summary, required this.onTap});

  final InpatientSummary summary;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final appointment = summary.appointment;
    return Card(
      child: InkWell(
        borderRadius: BorderRadius.circular(8),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      appointment.petName,
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                            color: covetInk,
                            fontWeight: FontWeight.w900,
                          ),
                    ),
                  ),
                  StatusPill(
                      label: appointment.status == 'completed'
                          ? 'Alta'
                          : appointment.statusLabel),
                ],
              ),
              const SizedBox(height: 6),
              Text('${appointment.customerName} · ${appointment.typeLabel}',
                  style: const TextStyle(
                      color: covetMuted, fontWeight: FontWeight.w700)),
              const SizedBox(height: 8),
              Text(
                summary.latestNote == null
                    ? 'Sem evolução registrada.'
                    : '${summary.latestNote!.noteTypeLabel}: ${compactText(summary.latestNote!.note, maxLength: 110)}',
                style: const TextStyle(color: covetInk, height: 1.35),
              ),
              const SizedBox(height: 8),
              Text(
                '${summary.noteCount} nota(s) · ${formatDateTimeLabel(appointment.scheduledStart)}',
                style: const TextStyle(
                    color: covetMuted, fontWeight: FontWeight.w700),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _InpatientState extends StatelessWidget {
  const _InpatientState({required this.message});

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
