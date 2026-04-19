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

class CalendarScreen extends ConsumerStatefulWidget {
  const CalendarScreen({super.key});

  @override
  ConsumerState<CalendarScreen> createState() => _CalendarScreenState();
}

Future<List<CalendarEventRecord>> _readCalendarEvents({
  required MobileReadCache cache,
  required ClinicalRepository repository,
  required MobileAppContext context,
  required CalendarQuery query,
  required bool forceServer,
}) async {
  final clinicId = context.activeMembership.clinicId;
  final userId = context.user.id;
  final cacheKey = '$userId:$clinicId:${query.cacheKey}';

  if (!forceServer) {
    final cached =
        await cache.readList(key: cacheKey, clinicId: clinicId, userId: userId);
    if (cached != null) {
      return cached.map(CalendarEventRecord.fromJson).toList();
    }
  }

  final fresh =
      await repository.loadCalendarEvents(clinicId: clinicId, query: query);
  await cache.writeList(
    key: cacheKey,
    clinicId: clinicId,
    userId: userId,
    payload: fresh.map((item) => item.toJson()).toList(),
    ttl: const Duration(minutes: 5),
  );
  await cache.pruneExpired();
  return fresh;
}

class _CalendarScreenState extends ConsumerState<CalendarScreen> {
  final _searchController = TextEditingController();
  Timer? _searchDebounce;
  RealtimeChannel? _appointmentsChannel;
  RealtimeChannel? _notesChannel;
  List<CalendarEventRecord> _events = const [];
  DateTime _month = DateTime(DateTime.now().year, DateTime.now().month, 1);
  DateTime _selectedDate = startOfDay(DateTime.now());
  String _sourceFilter = 'all';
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

  CalendarQuery _buildQuery(MobileAppContext context) {
    return CalendarQuery(
      month: _month,
      canReadAgenda: context.hasPermission('agenda.read'),
      canReadVaccines: context.hasPermission('vaccines.read'),
      canReadExams: context.hasPermission('exams.read'),
      canReadPackages: context.hasPermission('packages.manage'),
    );
  }

  void _subscribeRealtime(MobileAppContext context) {
    final supabase = ref.read(supabaseClientProvider);
    if (supabase == null || _appointmentsChannel != null) {
      return;
    }

    final clinicId = context.activeMembership.clinicId;
    _appointmentsChannel = supabase
        .channel('mobile-calendar-appointments-$clinicId')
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

    _notesChannel = supabase
        .channel('mobile-calendar-notes-$clinicId')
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
              _load(forceServer: true);
            }
          },
        )
        .subscribe();
  }

  Future<void> _load({required bool forceServer}) async {
    setState(() {
      if (_events.isEmpty) {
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

      final query = _buildQuery(appContext);
      if (!query.canReadAgenda &&
          !query.canReadVaccines &&
          !query.canReadExams &&
          !query.canReadPackages) {
        throw const ClinicalRepositoryException(
            'Sem permissão para visualizar o calendário.');
      }

      _subscribeRealtime(appContext);
      final events = await _readCalendarEvents(
        cache: cache,
        repository: repository,
        context: appContext,
        query: query,
        forceServer: forceServer,
      );

      if (!mounted) return;
      setState(() {
        _events = events;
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

  void _changeMonth(int delta) {
    setState(() {
      _month = DateTime(_month.year, _month.month + delta, 1);
      _selectedDate = clampDate(
          _selectedDate, _month, DateTime(_month.year, _month.month + 1, 0));
    });
    _load(forceServer: false);
  }

  List<CalendarEventRecord> get _visibleEvents {
    final search = _searchController.text.trim().toLowerCase();
    return _events.where((event) {
      final sourceMatches =
          _sourceFilter == 'all' || event.source == _sourceFilter;
      final searchMatches = search.length < 2 ||
          '${event.title} ${event.subtitle} ${event.statusLabel} ${event.sourceLabel}'
              .toLowerCase()
              .contains(search);
      return sourceMatches && searchMatches;
    }).toList();
  }

  List<CalendarEventRecord> get _selectedEvents {
    final key = CalendarEventRecord(
      id: '',
      recordId: '',
      source: '',
      date: _selectedDate,
      title: '',
      subtitle: '',
      statusLabel: '',
      sourceLabel: '',
    ).dateKey;
    return _visibleEvents.where((event) => event.dateKey == key).toList();
  }

  int _eventsOnDay(DateTime day) {
    final key = CalendarEventRecord(
      id: '',
      recordId: '',
      source: '',
      date: day,
      title: '',
      subtitle: '',
      statusLabel: '',
      sourceLabel: '',
    ).dateKey;
    return _visibleEvents.where((event) => event.dateKey == key).length;
  }

  @override
  Widget build(BuildContext context) {
    final appContext = ref.watch(mobileContextControllerProvider).asData?.value;
    final selectedEvents = _selectedEvents;

    return Scaffold(
      appBar: CoVetAppBar(
        title: 'Calendário',
        subtitle:
            appContext?.activeMembership.clinicName ?? 'Eventos da clínica',
      ),
      body: SafeArea(
        top: false,
        child: RefreshIndicator(
          onRefresh: () => _load(forceServer: true),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
            children: [
              _CalendarFilters(
                searchController: _searchController,
                sourceFilter: _sourceFilter,
                refreshing: _refreshing,
                onSourceChanged: (value) =>
                    setState(() => _sourceFilter = value),
              ),
              const SizedBox(height: 14),
              _MonthCard(
                month: _month,
                selectedDate: _selectedDate,
                eventsOnDay: _eventsOnDay,
                onPrevious: () => _changeMonth(-1),
                onNext: () => _changeMonth(1),
                onDaySelected: (day) => setState(() => _selectedDate = day),
              ),
              const SizedBox(height: 14),
              if (_loading)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 24),
                  child: Center(child: CircularProgressIndicator()),
                )
              else if (_errorMessage != null)
                _CalendarState(message: _errorMessage!)
              else if (selectedEvents.isEmpty)
                const _CalendarState(
                    message: 'Nenhum evento para o dia selecionado.')
              else
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Eventos de ${formatLongDateLabel(_selectedDate)}',
                      style: Theme.of(context)
                          .textTheme
                          .titleMedium
                          ?.copyWith(fontWeight: FontWeight.w900),
                    ),
                    const SizedBox(height: 10),
                    for (final event in selectedEvents) ...[
                      _CalendarEventCard(event: event),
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

class _CalendarFilters extends StatelessWidget {
  const _CalendarFilters({
    required this.searchController,
    required this.sourceFilter,
    required this.refreshing,
    required this.onSourceChanged,
  });

  final TextEditingController searchController;
  final String sourceFilter;
  final bool refreshing;
  final ValueChanged<String> onSourceChanged;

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
                hintText: 'Buscar evento, tutor, pet ou status',
              ),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _SourceChip(
                    label: 'Todos',
                    value: 'all',
                    selected: sourceFilter,
                    onChanged: onSourceChanged),
                _SourceChip(
                    label: 'Agenda',
                    value: 'appointment',
                    selected: sourceFilter,
                    onChanged: onSourceChanged),
                _SourceChip(
                    label: 'Vacinas',
                    value: 'vaccine',
                    selected: sourceFilter,
                    onChanged: onSourceChanged),
                _SourceChip(
                    label: 'Exames',
                    value: 'exam',
                    selected: sourceFilter,
                    onChanged: onSourceChanged),
                _SourceChip(
                    label: 'Pacotes',
                    value: 'package',
                    selected: sourceFilter,
                    onChanged: onSourceChanged),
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

class _SourceChip extends StatelessWidget {
  const _SourceChip({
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

class _MonthCard extends StatelessWidget {
  const _MonthCard({
    required this.month,
    required this.selectedDate,
    required this.eventsOnDay,
    required this.onPrevious,
    required this.onNext,
    required this.onDaySelected,
  });

  final DateTime month;
  final DateTime selectedDate;
  final int Function(DateTime day) eventsOnDay;
  final VoidCallback onPrevious;
  final VoidCallback onNext;
  final ValueChanged<DateTime> onDaySelected;

  @override
  Widget build(BuildContext context) {
    final first = DateTime(month.year, month.month, 1);
    final daysInMonth = DateTime(month.year, month.month + 1, 0).day;
    final leading = (first.weekday + 6) % 7;
    final cells = <DateTime?>[
      for (var i = 0; i < leading; i++) null,
      for (var day = 1; day <= daysInMonth; day++)
        DateTime(month.year, month.month, day),
    ];

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          children: [
            Row(
              children: [
                IconButton(
                    onPressed: onPrevious,
                    icon: const Icon(Icons.chevron_left)),
                Expanded(
                  child: Center(
                    child: Text(
                      '${month.month.toString().padLeft(2, '0')}/${month.year}',
                      style: Theme.of(context)
                          .textTheme
                          .titleMedium
                          ?.copyWith(fontWeight: FontWeight.w900),
                    ),
                  ),
                ),
                IconButton(
                    onPressed: onNext, icon: const Icon(Icons.chevron_right)),
              ],
            ),
            const SizedBox(height: 8),
            GridView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: cells.length,
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 7,
                mainAxisSpacing: 6,
                crossAxisSpacing: 6,
              ),
              itemBuilder: (context, index) {
                final day = cells[index];
                if (day == null) {
                  return const SizedBox.shrink();
                }
                final selected = startOfDay(day) == startOfDay(selectedDate);
                final count = eventsOnDay(day);
                return InkWell(
                  borderRadius: BorderRadius.circular(8),
                  onTap: () => onDaySelected(day),
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: selected ? covetPrimary : covetSurface,
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(
                          color: selected ? covetPrimary : covetLine),
                    ),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text(
                          day.day.toString(),
                          style: TextStyle(
                            color: selected ? Colors.white : covetInk,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                        if (count > 0)
                          Container(
                            width: 6,
                            height: 6,
                            margin: const EdgeInsets.only(top: 4),
                            decoration: BoxDecoration(
                              color: selected ? Colors.white : covetAccent,
                              shape: BoxShape.circle,
                            ),
                          ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _CalendarEventCard extends StatelessWidget {
  const _CalendarEventCard({required this.event});

  final CalendarEventRecord event;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        leading: CircleAvatar(
          backgroundColor: covetPrimary.withValues(alpha: 0.1),
          child: Icon(_sourceIcon(event.source), color: covetPrimary),
        ),
        title: Text(event.title,
            style: const TextStyle(fontWeight: FontWeight.w900)),
        subtitle: Text('${event.timeLabel} · ${event.subtitle}'),
        trailing: StatusPill(
            label: event.statusLabel.isEmpty
                ? event.sourceLabel
                : event.statusLabel),
      ),
    );
  }
}

class _CalendarState extends StatelessWidget {
  const _CalendarState({required this.message});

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

IconData _sourceIcon(String source) {
  return switch (source) {
    'vaccine' => Icons.vaccines_outlined,
    'exam' => Icons.biotech_outlined,
    'package' => Icons.card_giftcard_outlined,
    _ => Icons.event_note_outlined,
  };
}
