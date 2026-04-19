import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/covet_theme.dart';
import '../../core/cache/mobile_read_cache.dart';
import '../../core/models/mobile_context.dart';
import '../../core/models/operational_models.dart';
import '../../core/models/clinical_models.dart';
import '../../core/providers/app_providers.dart';
import '../../core/services/clinical_repository.dart';
import '../../shared/widgets/covet_app_bar.dart';
import '../../shared/widgets/entity_autocomplete_field.dart';
import '../../shared/widgets/status_pill.dart';

class AgendaScreen extends ConsumerStatefulWidget {
  const AgendaScreen({super.key, this.groomingOnly = false});

  final bool groomingOnly;

  @override
  ConsumerState<AgendaScreen> createState() => _AgendaScreenState();
}

Future<List<AppointmentRecord>> _readAppointments({
  required MobileReadCache cache,
  required ClinicalRepository repository,
  required MobileAppContext context,
  required AppointmentQuery query,
  required bool forceServer,
}) async {
  final clinicId = context.activeMembership.clinicId;
  final userId = context.user.id;
  final cacheKey = '$userId:$clinicId:${query.cacheKey}';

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

class _FilterPanel extends StatelessWidget {
  const _FilterPanel({
    required this.searchController,
    required this.dateFilter,
    required this.statusFilter,
    required this.refreshing,
    required this.onDateChanged,
    required this.onStatusChanged,
  });

  final TextEditingController searchController;
  final String dateFilter;
  final String statusFilter;
  final bool refreshing;
  final ValueChanged<String> onDateChanged;
  final ValueChanged<String> onStatusChanged;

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
                _Choice(
                    label: 'Hoje',
                    value: 'today',
                    selected: dateFilter,
                    onChanged: onDateChanged),
                _Choice(
                    label: 'Janela',
                    value: 'week',
                    selected: dateFilter,
                    onChanged: onDateChanged),
                _Choice(
                    label: 'Mês',
                    value: 'month',
                    selected: dateFilter,
                    onChanged: onDateChanged),
                _Choice(
                    label: 'Histórico',
                    value: 'history',
                    selected: dateFilter,
                    onChanged: onDateChanged),
              ],
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _Choice(
                    label: 'Todos',
                    value: 'all',
                    selected: statusFilter,
                    onChanged: onStatusChanged),
                _Choice(
                    label: 'Agendado',
                    value: 'scheduled',
                    selected: statusFilter,
                    onChanged: onStatusChanged),
                _Choice(
                    label: 'Em atendimento',
                    value: 'in_progress',
                    selected: statusFilter,
                    onChanged: onStatusChanged),
                _Choice(
                    label: 'Concluído',
                    value: 'completed',
                    selected: statusFilter,
                    onChanged: onStatusChanged),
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

class _Choice extends StatelessWidget {
  const _Choice({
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
      onSelected: (_) => onChanged(value),
      selectedColor: covetPrimary,
      labelStyle: TextStyle(
        color: selected == value ? Colors.white : covetPrimaryDark,
        fontWeight: FontWeight.w800,
      ),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
    );
  }
}

class _AppointmentCard extends StatelessWidget {
  const _AppointmentCard({required this.appointment, required this.onTap});

  final AppointmentRecord appointment;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: InkWell(
        borderRadius: BorderRadius.circular(8),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                width: 54,
                child: Column(
                  children: [
                    Text(
                      appointment.timeLabel,
                      style: const TextStyle(
                        color: covetPrimaryDark,
                        fontWeight: FontWeight.w900,
                        fontSize: 16,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Container(width: 2, height: 56, color: covetLine),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            appointment.petName,
                            style: Theme.of(context)
                                .textTheme
                                .titleMedium
                                ?.copyWith(
                                  color: covetInk,
                                  fontWeight: FontWeight.w900,
                                ),
                          ),
                        ),
                        StatusPill(label: appointment.statusLabel),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(appointment.typeLabel,
                        style: const TextStyle(
                            color: covetInk, fontWeight: FontWeight.w700)),
                    const SizedBox(height: 4),
                    Text(
                        '${appointment.customerName} · ${appointment.timeRangeLabel}',
                        style: const TextStyle(color: covetMuted)),
                    if (appointment.isGrooming &&
                        appointment.groomingTotal > 0) ...[
                      const SizedBox(height: 6),
                      Text(
                        '${groomingModeLabel(appointment.groomingMode ?? 'bath_trim')} · ${formatCurrency(appointment.groomingTotal)}',
                        style: const TextStyle(
                            color: covetPrimaryDark,
                            fontWeight: FontWeight.w800),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class GroomingScreen extends StatelessWidget {
  const GroomingScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return const AgendaScreen(groomingOnly: true);
  }
}

class _AgendaScreenState extends ConsumerState<AgendaScreen> {
  final _searchController = TextEditingController();
  Timer? _searchDebounce;
  List<AppointmentRecord> _appointments = const [];
  List<ProfessionalOption> _professionals = const [];
  bool _loading = true;
  bool _refreshing = false;
  String? _errorMessage;
  String _dateFilter = 'week';
  String _statusFilter = 'all';

  bool get _isGrooming => widget.groomingOnly;

  @override
  void initState() {
    super.initState();
    _searchController.addListener(_scheduleSearch);
    Future.microtask(() => _load(forceServer: false));
  }

  @override
  void dispose() {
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

  AppointmentQuery _buildQuery() {
    final now = DateTime.now();
    final range = switch (_dateFilter) {
      'today' => (startOfDay(now), endOfDay(now)),
      'month' => (
          DateTime(now.year, now.month, 1),
          DateTime(now.year, now.month + 1, 0, 23, 59, 59),
        ),
      'history' => (
          startOfDay(now).subtract(const Duration(days: 30)),
          endOfDay(now).add(const Duration(days: 90)),
        ),
      _ => (startOfWeekWindow(), endOfWeekWindow()),
    };

    return AppointmentQuery(
      start: range.$1,
      end: range.$2,
      type: _isGrooming ? 'grooming' : null,
      status: _statusFilter == 'all' ? null : _statusFilter,
      search: _searchController.text,
      limit: _dateFilter == 'history' ? 350 : 220,
      descending: _dateFilter == 'history',
    );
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
            'Sem permissão para visualizar a agenda.');
      }

      final query = _buildQuery();
      final appointments = await _readAppointments(
        cache: cache,
        repository: repository,
        context: appContext,
        query: query,
        forceServer: forceServer,
      );
      final professionals = await repository
          .loadProfessionals(appContext.activeMembership.clinicId);

      if (!mounted) return;
      setState(() {
        _appointments = appointments;
        _professionals = professionals;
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

  Future<void> _mutate(
      Future<void> Function() mutation, String successMessage) async {
    try {
      await mutation();
      final appContext = await ref.read(mobileContextControllerProvider.future);
      if (appContext != null) {
        await ref.read(mobileReadCacheProvider).invalidateScope(
              clinicId: appContext.activeMembership.clinicId,
              userId: appContext.user.id,
            );
      }
      await _load(forceServer: true);
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(successMessage)));
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.toString())));
      }
    }
  }

  Future<void> _openCreateSheet() async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    final repository = ref.read(clinicalRepositoryProvider);
    if (appContext == null ||
        repository == null ||
        !appContext.hasPermission('agenda.write')) {
      return;
    }
    final customers = await ref.read(customersProvider.future);
    final pets = await ref.read(petsProvider.future);
    if (!mounted) return;

    final input = await showModalBottomSheet<CreateAppointmentInput>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => _AppointmentFormSheet(
        title: _isGrooming ? 'Novo banho e tosa' : 'Novo agendamento',
        appContext: appContext,
        customers: customers,
        pets: pets,
        professionals: _professionals,
        groomingOnly: _isGrooming,
      ),
    );
    if (input == null) return;

    await _mutate(
      () => repository.createAppointment(input),
      _isGrooming ? 'Banho e tosa criado.' : 'Agendamento criado.',
    );
  }

  Future<void> _openDetail(AppointmentRecord appointment) async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    final repository = ref.read(clinicalRepositoryProvider);
    if (appContext == null || repository == null || !mounted) return;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => _AppointmentDetailSheet(
        appointment: appointment,
        appContext: appContext,
        professionals: _professionals,
        onStatus: (status, reason) => _mutate(
          () => repository.setAppointmentStatus(
            appointmentId: appointment.id,
            status: status,
            cancellationReason: reason,
          ),
          'Status atualizado.',
        ),
        onReschedule: (input) => _mutate(
          () => repository.rescheduleAppointment(input),
          'Horário atualizado.',
        ),
        onDelete: () => _mutate(
          () => repository.deleteAppointment(
            clinicId: appContext.activeMembership.clinicId,
            appointmentId: appointment.id,
          ),
          'Registro excluído.',
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final appContext = ref.watch(mobileContextControllerProvider).asData?.value;
    final canWrite = appContext?.hasPermission('agenda.write') ?? false;

    return Scaffold(
      appBar: CoVetAppBar(
        title: _isGrooming ? 'Banho e Tosa' : 'Agenda',
        subtitle:
            appContext?.activeMembership.clinicName ?? 'Rotina operacional',
      ),
      floatingActionButton: canWrite
          ? FloatingActionButton.extended(
              onPressed: _openCreateSheet,
              backgroundColor: covetPrimary,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add),
              label: Text(_isGrooming ? 'Novo serviço' : 'Novo'),
            )
          : null,
      body: SafeArea(
        top: false,
        child: RefreshIndicator(
          onRefresh: () => _load(forceServer: true),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 96),
            children: [
              _FilterPanel(
                searchController: _searchController,
                dateFilter: _dateFilter,
                statusFilter: _statusFilter,
                refreshing: _refreshing,
                onDateChanged: (value) {
                  setState(() => _dateFilter = value);
                  _load(forceServer: true);
                },
                onStatusChanged: (value) {
                  setState(() => _statusFilter = value);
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
                _InlineState(message: _errorMessage!)
              else if (_appointments.isEmpty)
                _InlineState(
                  message: _isGrooming
                      ? 'Nenhum serviço de banho e tosa encontrado.'
                      : 'Nenhum agendamento encontrado.',
                )
              else
                Column(
                  children: [
                    for (final appointment in _appointments) ...[
                      _AppointmentCard(
                        appointment: appointment,
                        onTap: () => _openDetail(appointment),
                      ),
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

class _AppointmentDetailSheet extends StatefulWidget {
  const _AppointmentDetailSheet({
    required this.appointment,
    required this.appContext,
    required this.professionals,
    required this.onStatus,
    required this.onReschedule,
    required this.onDelete,
  });

  final AppointmentRecord appointment;
  final MobileAppContext appContext;
  final List<ProfessionalOption> professionals;
  final Future<void> Function(String status, String? reason) onStatus;
  final Future<void> Function(RescheduleAppointmentInput input) onReschedule;
  final Future<void> Function() onDelete;

  @override
  State<_AppointmentDetailSheet> createState() =>
      _AppointmentDetailSheetState();
}

class _AppointmentDetailSheetState extends State<_AppointmentDetailSheet> {
  late DateTime _start = widget.appointment.scheduledStart;
  late DateTime _end = widget.appointment.scheduledEnd;
  late String? _professionalId = widget.appointment.professionalId;
  bool _saving = false;

  bool get _canWrite => widget.appContext.hasPermission('agenda.write');

  Future<void> _run(Future<void> Function() action) async {
    setState(() => _saving = true);
    try {
      await action();
      if (mounted) {
        Navigator.of(context).pop();
      }
    } finally {
      if (mounted) {
        setState(() => _saving = false);
      }
    }
  }

  Future<void> _cancel() async {
    final reason = await _textPrompt(
      context,
      title: 'Motivo do cancelamento',
      hint: 'Ex.: tutor solicitou remarcação',
      minLength: 3,
    );
    if (reason == null) return;
    await _run(() => widget.onStatus('cancelled', reason));
  }

  Future<void> _delete() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Excluir registro?'),
        content: const Text('Essa ação remove o agendamento da clínica.'),
        actions: [
          TextButton(
              onPressed: () => Navigator.of(context).pop(false),
              child: const Text('Voltar')),
          FilledButton(
              onPressed: () => Navigator.of(context).pop(true),
              child: const Text('Excluir')),
        ],
      ),
    );
    if (confirmed != true) return;
    await _run(widget.onDelete);
  }

  Future<void> _reschedule() async {
    await _run(
      () => widget.onReschedule(
        RescheduleAppointmentInput(
          clinicId: widget.appContext.activeMembership.clinicId,
          appointmentId: widget.appointment.id,
          scheduledStart: _start,
          scheduledEnd: _end,
          professionalId: _professionalId,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final appointment = widget.appointment;
    final status = appointment.status;

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.9,
      maxChildSize: 0.96,
      minChildSize: 0.5,
      builder: (context, controller) => Material(
        color: covetSurface,
        child: ListView(
          controller: controller,
          padding: EdgeInsets.fromLTRB(
              16, 10, 16, MediaQuery.of(context).viewInsets.bottom + 24),
          children: [
            const _SheetHandle(),
            Text(
              appointment.petName,
              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    color: covetInk,
                    fontWeight: FontWeight.w900,
                  ),
            ),
            const SizedBox(height: 6),
            Row(
              children: [
                StatusPill(label: appointment.statusLabel),
                const SizedBox(width: 8),
                Text(appointment.typeLabel,
                    style: const TextStyle(
                        color: covetMuted, fontWeight: FontWeight.w700)),
              ],
            ),
            const SizedBox(height: 16),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  children: [
                    _InfoRow(label: 'Tutor', value: appointment.customerName),
                    _InfoRow(
                        label: 'Horário',
                        value:
                            '${formatDateTimeLabel(appointment.scheduledStart)} - ${appointment.timeRangeLabel.split(' - ').last}'),
                    _InfoRow(
                        label: 'Cobrança',
                        value: appointment.billingMode == 'grooming'
                            ? 'Banho e tosa'
                            : appointment.billingMode),
                    if (appointment.isGrooming)
                      _InfoRow(
                        label: 'Serviço',
                        value:
                            '${groomingModeLabel(appointment.groomingMode ?? 'bath_trim')} · ${formatCurrency(appointment.groomingTotal)}',
                      ),
                    if ((appointment.notes ?? '').trim().isNotEmpty)
                      _InfoRow(
                          label: 'Observação',
                          value: appointment.notes!.trim()),
                    if ((appointment.cancellationReason ?? '')
                        .trim()
                        .isNotEmpty)
                      _InfoRow(
                          label: 'Cancelamento',
                          value: appointment.cancellationReason!.trim()),
                  ],
                ),
              ),
            ),
            if (!_canWrite) ...[
              const SizedBox(height: 14),
              const _InlineState(
                  message:
                      'Você pode visualizar, mas não possui permissão para alterar a agenda.'),
            ] else ...[
              const SizedBox(height: 16),
              Text('Ações rápidas',
                  style: Theme.of(context)
                      .textTheme
                      .titleMedium
                      ?.copyWith(fontWeight: FontWeight.w900)),
              const SizedBox(height: 10),
              if (status == 'scheduled')
                FilledButton.icon(
                  onPressed: _saving
                      ? null
                      : () => _run(() => widget.onStatus('in_progress', null)),
                  icon: const Icon(Icons.play_arrow),
                  label: const Text('Iniciar atendimento'),
                ),
              if (status == 'in_progress') ...[
                FilledButton.icon(
                  onPressed: _saving
                      ? null
                      : () => _run(() => widget.onStatus('completed', null)),
                  icon: const Icon(Icons.check),
                  label: const Text('Concluir atendimento'),
                ),
              ],
              if (status != 'cancelled') ...[
                const SizedBox(height: 10),
                OutlinedButton.icon(
                  onPressed: _saving ? null : _cancel,
                  icon: const Icon(Icons.cancel_outlined),
                  label: const Text('Cancelar com motivo'),
                ),
              ],
              const SizedBox(height: 16),
              Text('Remarcar',
                  style: Theme.of(context)
                      .textTheme
                      .titleMedium
                      ?.copyWith(fontWeight: FontWeight.w900)),
              const SizedBox(height: 10),
              _DateTile(
                label: 'Início',
                value: formatDateTimeLabel(_start),
                onTap: _saving
                    ? null
                    : () async {
                        final picked = await _pickDateTime(context, _start);
                        if (picked != null) {
                          setState(() {
                            final duration = _end.difference(_start);
                            _start = picked;
                            _end = picked.add(duration);
                          });
                        }
                      },
              ),
              const SizedBox(height: 10),
              _DateTile(
                label: 'Fim',
                value: formatDateTimeLabel(_end),
                onTap: _saving
                    ? null
                    : () async {
                        final picked = await _pickDateTime(context, _end);
                        if (picked != null) {
                          setState(() => _end = picked);
                        }
                      },
              ),
              const SizedBox(height: 10),
              DropdownButtonFormField<String?>(
                initialValue: _professionalId,
                decoration: const InputDecoration(labelText: 'Profissional'),
                items: [
                  const DropdownMenuItem<String?>(
                      value: null, child: Text('Equipe CoVet')),
                  for (final professional in widget.professionals)
                    DropdownMenuItem<String?>(
                      value: professional.userId,
                      child: Text(professional.fullName),
                    ),
                ],
                onChanged: _saving
                    ? null
                    : (value) => setState(() => _professionalId = value),
              ),
              const SizedBox(height: 10),
              OutlinedButton.icon(
                onPressed: _saving ? null : _reschedule,
                icon: const Icon(Icons.schedule),
                label: const Text('Salvar remarcação'),
              ),
              const SizedBox(height: 16),
              OutlinedButton.icon(
                onPressed: _saving ? null : _delete,
                icon: const Icon(Icons.delete_outline),
                label: const Text('Excluir registro'),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _AppointmentFormSheet extends StatefulWidget {
  const _AppointmentFormSheet({
    required this.title,
    required this.appContext,
    required this.customers,
    required this.pets,
    required this.professionals,
    required this.groomingOnly,
  });

  final String title;
  final MobileAppContext appContext;
  final List<CustomerSummary> customers;
  final List<PetSummary> pets;
  final List<ProfessionalOption> professionals;
  final bool groomingOnly;

  @override
  State<_AppointmentFormSheet> createState() => _AppointmentFormSheetState();
}

class _AppointmentFormSheetState extends State<_AppointmentFormSheet> {
  final _notesController = TextEditingController();
  final _bathLabelController = TextEditingController(text: 'Banho');
  final _bathPriceController = TextEditingController();
  final _trimLabelController = TextEditingController(text: 'Tosa');
  final _trimPriceController = TextEditingController();

  String? _customerId;
  String? _petId;
  String? _professionalId;
  String _type = 'consultation';
  String _groomingMode = 'bath_trim';
  DateTime _start = DateTime.now().add(const Duration(hours: 1));
  DateTime _end = DateTime.now().add(const Duration(hours: 2));

  @override
  void initState() {
    super.initState();
    if (widget.groomingOnly) {
      _type = 'grooming';
    }
    if (widget.customers.isNotEmpty) {
      _customerId = widget.customers.first.id;
      _selectFirstPetForCustomer();
    }
  }

  @override
  void dispose() {
    _notesController.dispose();
    _bathLabelController.dispose();
    _bathPriceController.dispose();
    _trimLabelController.dispose();
    _trimPriceController.dispose();
    super.dispose();
  }

  List<PetSummary> get _availablePets {
    if (_customerId == null) {
      return widget.pets;
    }
    final filtered =
        widget.pets.where((pet) => pet.customerId == _customerId).toList();
    return filtered.isEmpty ? widget.pets : filtered;
  }

  List<EntityAutocompleteOption> get _customerOptions => [
        for (final customer in widget.customers)
          EntityAutocompleteOption(
            value: customer.id,
            label: customer.name,
            description: customer.contact,
          ),
      ];

  List<EntityAutocompleteOption> get _petOptions => [
        for (final pet in _availablePets)
          EntityAutocompleteOption(
            value: pet.id,
            label: pet.name,
            description: '${pet.species} · ${pet.customerName}',
          ),
      ];

  void _selectFirstPetForCustomer() {
    final pets = _availablePets;
    _petId = pets.isEmpty ? null : pets.first.id;
  }

  Future<void> _pickStart() async {
    final picked = await _pickDateTime(context, _start);
    if (picked == null) return;
    setState(() {
      final duration = _end.difference(_start);
      _start = picked;
      _end = picked.add(duration);
    });
  }

  Future<void> _pickEnd() async {
    final picked = await _pickDateTime(context, _end);
    if (picked == null) return;
    setState(() => _end = picked);
  }

  void _submit() {
    if (_customerId == null || _petId == null) {
      ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Selecione tutor e pet.')));
      return;
    }
    if (!_end.isAfter(_start)) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
          content: Text('O horário final deve ser depois do início.')));
      return;
    }

    final bathPrice = _parseMoney(_bathPriceController.text);
    final trimPrice = _parseMoney(_trimPriceController.text);
    if (_type == 'grooming' && (bathPrice == null && trimPrice == null)) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
          content: Text('Informe ao menos um valor para banho ou tosa.')));
      return;
    }

    Navigator.of(context).pop(
      CreateAppointmentInput(
        clinicId: widget.appContext.activeMembership.clinicId,
        currentUserId: widget.appContext.user.id,
        customerId: _customerId!,
        petId: _petId!,
        type: _type,
        scheduledStart: _start,
        scheduledEnd: _end,
        professionalId: _professionalId,
        notes: _notesController.text,
        billingMode: _type == 'grooming' ? 'grooming' : 'none',
        groomingMode: _type == 'grooming' ? _groomingMode : null,
        groomingBathLabel:
            _type == 'grooming' ? _bathLabelController.text : null,
        groomingBathPrice: _type == 'grooming' ? bathPrice : null,
        groomingTrimLabel:
            _type == 'grooming' ? _trimLabelController.text : null,
        groomingTrimPrice: _type == 'grooming' ? trimPrice : null,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.92,
      maxChildSize: 0.97,
      minChildSize: 0.55,
      builder: (context, controller) => Material(
        color: covetSurface,
        child: ListView(
          controller: controller,
          padding: EdgeInsets.fromLTRB(
              16, 10, 16, MediaQuery.of(context).viewInsets.bottom + 24),
          children: [
            const _SheetHandle(),
            Text(
              widget.title,
              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    color: covetInk,
                    fontWeight: FontWeight.w900,
                  ),
            ),
            const SizedBox(height: 16),
            EntityAutocompleteField(
              label: 'Tutor',
              hintText: 'Digite o nome do tutor',
              helperText: 'Cliente responsável pelo atendimento.',
              options: _customerOptions,
              selectedValue: _customerId,
              emptyStateText: 'Nenhum tutor encontrado',
              onChanged: (value) {
                setState(() {
                  _customerId = value?.value;
                  _selectFirstPetForCustomer();
                });
              },
            ),
            const SizedBox(height: 10),
            EntityAutocompleteField(
              label: 'Pet',
              hintText: _customerId == null
                  ? 'Selecione o tutor primeiro'
                  : 'Digite o nome do pet',
              helperText: _customerId == null
                  ? 'Selecione o tutor para listar pets.'
                  : 'Pet vinculado ao tutor selecionado.',
              options: _petOptions,
              selectedValue: _petId,
              emptyStateText: _customerId == null
                  ? 'Selecione o tutor para buscar pets'
                  : 'Nenhum pet encontrado',
              onChanged: (value) => setState(() => _petId = value?.value),
            ),
            if (!widget.groomingOnly) ...[
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _type,
                decoration: const InputDecoration(labelText: 'Tipo'),
                items: const [
                  DropdownMenuItem(
                      value: 'consultation', child: Text('Consulta')),
                  DropdownMenuItem(value: 'vaccine', child: Text('Vacina')),
                  DropdownMenuItem(value: 'exam', child: Text('Exame')),
                  DropdownMenuItem(value: 'surgery', child: Text('Cirurgia')),
                  DropdownMenuItem(
                      value: 'grooming', child: Text('Banho e tosa')),
                ],
                onChanged: (value) =>
                    setState(() => _type = value ?? 'consultation'),
              ),
            ],
            const SizedBox(height: 10),
            DropdownButtonFormField<String?>(
              initialValue: _professionalId,
              decoration: const InputDecoration(labelText: 'Profissional'),
              items: [
                const DropdownMenuItem<String?>(
                    value: null, child: Text('Equipe CoVet')),
                for (final professional in widget.professionals)
                  DropdownMenuItem<String?>(
                      value: professional.userId,
                      child: Text(professional.fullName)),
              ],
              onChanged: (value) => setState(() => _professionalId = value),
            ),
            const SizedBox(height: 10),
            _DateTile(
                label: 'Início',
                value: formatDateTimeLabel(_start),
                onTap: _pickStart),
            const SizedBox(height: 10),
            _DateTile(
                label: 'Fim',
                value: formatDateTimeLabel(_end),
                onTap: _pickEnd),
            if (_type == 'grooming') ...[
              const SizedBox(height: 16),
              Text('Composição do serviço',
                  style: Theme.of(context)
                      .textTheme
                      .titleMedium
                      ?.copyWith(fontWeight: FontWeight.w900)),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _groomingMode,
                decoration: const InputDecoration(labelText: 'Modalidade'),
                items: const [
                  DropdownMenuItem(value: 'bath', child: Text('Banho')),
                  DropdownMenuItem(value: 'trim', child: Text('Tosa')),
                  DropdownMenuItem(
                      value: 'bath_trim', child: Text('Banho e tosa')),
                ],
                onChanged: (value) =>
                    setState(() => _groomingMode = value ?? 'bath_trim'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _bathLabelController,
                decoration:
                    const InputDecoration(labelText: 'Descrição do banho'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _bathPriceController,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Valor do banho'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _trimLabelController,
                decoration:
                    const InputDecoration(labelText: 'Descrição da tosa'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _trimPriceController,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Valor da tosa'),
              ),
            ],
            const SizedBox(height: 10),
            TextField(
              controller: _notesController,
              minLines: 3,
              maxLines: 5,
              decoration: const InputDecoration(labelText: 'Observações'),
            ),
            const SizedBox(height: 16),
            FilledButton.icon(
              onPressed: _submit,
              icon: const Icon(Icons.check),
              label: const Text('Salvar'),
            ),
          ],
        ),
      ),
    );
  }
}

class _SheetHandle extends StatelessWidget {
  const _SheetHandle();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Container(
        width: 42,
        height: 4,
        margin: const EdgeInsets.only(bottom: 16),
        decoration: BoxDecoration(
          color: covetLine,
          borderRadius: BorderRadius.circular(8),
        ),
      ),
    );
  }
}

class _DateTile extends StatelessWidget {
  const _DateTile({
    required this.label,
    required this.value,
    required this.onTap,
  });

  final String label;
  final String value;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(8),
      onTap: onTap,
      child: InputDecorator(
        decoration: InputDecoration(labelText: label),
        child: Row(
          children: [
            Expanded(
                child: Text(value,
                    style: const TextStyle(fontWeight: FontWeight.w800))),
            const Icon(Icons.calendar_today_outlined, size: 18),
          ],
        ),
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 7),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 104,
            child: Text(label,
                style: const TextStyle(
                    color: covetMuted, fontWeight: FontWeight.w800)),
          ),
          Expanded(
              child: Text(value,
                  style: const TextStyle(
                      color: covetInk, fontWeight: FontWeight.w700))),
        ],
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
        padding: const EdgeInsets.all(18),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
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

Future<DateTime?> _pickDateTime(BuildContext context, DateTime initial) async {
  final date = await showDatePicker(
    context: context,
    initialDate: initial,
    firstDate: DateTime.now().subtract(const Duration(days: 365)),
    lastDate: DateTime.now().add(const Duration(days: 730)),
  );
  if (date == null || !context.mounted) {
    return null;
  }

  final time = await showTimePicker(
    context: context,
    initialTime: TimeOfDay.fromDateTime(initial),
  );
  if (time == null) {
    return null;
  }

  return DateTime(date.year, date.month, date.day, time.hour, time.minute);
}

Future<String?> _textPrompt(
  BuildContext context, {
  required String title,
  required String hint,
  int minLength = 1,
}) async {
  final controller = TextEditingController();
  final result = await showDialog<String>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(title),
      content: TextField(
        controller: controller,
        autofocus: true,
        minLines: 2,
        maxLines: 4,
        decoration: InputDecoration(hintText: hint),
      ),
      actions: [
        TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Voltar')),
        FilledButton(
          onPressed: () {
            final value = controller.text.trim();
            if (value.length < minLength) {
              return;
            }
            Navigator.of(context).pop(value);
          },
          child: const Text('Confirmar'),
        ),
      ],
    ),
  );
  controller.dispose();
  return result;
}

double? _parseMoney(String raw) {
  final normalized = raw.trim().replaceAll('.', '').replaceAll(',', '.');
  if (normalized.isEmpty) {
    return null;
  }
  return double.tryParse(normalized);
}
