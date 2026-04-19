import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/covet_theme.dart';
import '../../core/cache/mobile_read_cache.dart';
import '../../core/models/mobile_context.dart';
import '../../core/models/clinical_models.dart';
import '../../core/models/clinic_records_models.dart';
import '../../core/providers/app_providers.dart';
import '../../core/services/clinic_records_repository.dart';
import '../../shared/widgets/covet_app_bar.dart';
import '../../shared/widgets/entity_autocomplete_field.dart';
import '../../shared/widgets/status_pill.dart';

class ExamsScreen extends ConsumerStatefulWidget {
  const ExamsScreen({super.key});

  @override
  ConsumerState<ExamsScreen> createState() => _ExamsScreenState();
}

class _ExamsScreenState extends ConsumerState<ExamsScreen> {
  final _search = TextEditingController();
  Timer? _debounce;
  List<ExamRecord> _records = const [];
  List<CustomerRecord> _customers = const [];
  List<PetRecord> _pets = const [];
  String _status = 'all';
  bool _loading = true;
  bool _refreshing = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _search.addListener(_scheduleSearch);
    Future.microtask(() => _load(forceServer: false));
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  void _scheduleSearch() {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 250), () {
      if (mounted) setState(() {});
    });
  }

  Future<void> _load({required bool forceServer}) async {
    setState(() {
      _loading = _records.isEmpty;
      _refreshing = _records.isNotEmpty;
      _error = null;
    });

    try {
      final appContext = await ref.read(mobileContextControllerProvider.future);
      final repository = ref.read(clinicRecordsRepositoryProvider);
      final cache = ref.read(mobileReadCacheProvider);
      if (appContext == null || repository == null) {
        throw const ClinicRecordsRepositoryException('Sessão indisponível.');
      }
      if (!appContext.hasAnyPermission(['exams.read', 'exams.write'])) {
        throw const ClinicRecordsRepositoryException(
            'Sem permissão para visualizar exames.');
      }

      final values = await Future.wait([
        _readList<ExamRecord>(
          cache: cache,
          context: appContext,
          keySuffix: 'clinic_records.exams',
          forceServer: forceServer,
          fromJson: ExamRecord.fromJson,
          toJson: (item) => item.toJson(),
          loadFresh: () =>
              repository.loadExams(appContext.activeMembership.clinicId),
        ),
        _readList<CustomerRecord>(
          cache: cache,
          context: appContext,
          keySuffix: 'clinic_records.customers',
          forceServer: forceServer,
          fromJson: CustomerRecord.fromJson,
          toJson: (item) => item.toJson(),
          loadFresh: () =>
              repository.loadCustomers(appContext.activeMembership.clinicId),
        ),
        _readList<PetRecord>(
          cache: cache,
          context: appContext,
          keySuffix: 'clinic_records.pets',
          forceServer: forceServer,
          fromJson: PetRecord.fromJson,
          toJson: (item) => item.toJson(),
          loadFresh: () =>
              repository.loadPets(appContext.activeMembership.clinicId),
        ),
      ]);

      if (!mounted) return;
      setState(() {
        _records = values[0] as List<ExamRecord>;
        _customers = values[1] as List<CustomerRecord>;
        _pets = values[2] as List<PetRecord>;
        _loading = false;
        _refreshing = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error.toString();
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

  Future<void> _create() async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    final repository = ref.read(clinicRecordsRepositoryProvider);
    if (appContext == null ||
        repository == null ||
        !appContext.hasPermission('exams.write') ||
        !mounted) {
      return;
    }

    final input = await showModalBottomSheet<ExamInput>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => _ExamFormSheet(
          appContext: appContext, customers: _customers, pets: _pets),
    );
    if (input == null) return;

    try {
      await repository.createExam(input);
      await _invalidateAndReload();
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(const SnackBar(content: Text('Exame cadastrado.')));
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.toString())));
      }
    }
  }

  Future<void> _statusChange(ExamRecord record, String status) async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    final repository = ref.read(clinicRecordsRepositoryProvider);
    if (appContext == null || repository == null) return;
    await repository.updateExamStatus(
      clinicId: appContext.activeMembership.clinicId,
      exam: record,
      status: status,
    );
    await _invalidateAndReload();
  }

  List<ExamRecord> get _visible {
    final text = _search.text.trim().toLowerCase();
    return _records.where((record) {
      final statusMatches = _status == 'all' || record.status == _status;
      final searchMatches =
          text.length < 2 || record.searchIndex.contains(text);
      return statusMatches && searchMatches;
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final appContext = ref.watch(mobileContextControllerProvider).asData?.value;
    final canWrite = appContext?.hasPermission('exams.write') ?? false;
    final visible = _visible;

    return Scaffold(
      appBar: CoVetAppBar(
        title: 'Exames',
        subtitle: appContext?.activeMembership.clinicName ??
            'Solicitações e resultados',
      ),
      floatingActionButton: canWrite
          ? FloatingActionButton.extended(
              onPressed: _create,
              backgroundColor: covetPrimary,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add),
              label: const Text('Novo'),
            )
          : null,
      body: SafeArea(
        top: false,
        child: RefreshIndicator(
          onRefresh: () => _load(forceServer: true),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 96),
            children: [
              _FilterCard(
                  controller: _search,
                  selected: _status,
                  refreshing: _refreshing,
                  onChanged: (value) => setState(() => _status = value)),
              const SizedBox(height: 14),
              if (_loading)
                const Center(child: CircularProgressIndicator())
              else if (_error != null)
                _InlineState(message: _error!)
              else if (visible.isEmpty)
                const _InlineState(message: 'Nenhum exame encontrado.')
              else
                for (final record in visible) ...[
                  _ExamCard(
                      record: record,
                      canWrite: canWrite,
                      onStatus: (status) => _statusChange(record, status)),
                  const SizedBox(height: 10),
                ],
            ],
          ),
        ),
      ),
    );
  }
}

Future<List<T>> _readList<T>({
  required MobileReadCache cache,
  required MobileAppContext context,
  required String keySuffix,
  required bool forceServer,
  required T Function(Map<String, dynamic>) fromJson,
  required Map<String, dynamic> Function(T) toJson,
  required Future<List<T>> Function() loadFresh,
}) async {
  final clinicId = context.activeMembership.clinicId;
  final userId = context.user.id;
  final key = '$userId:$clinicId:$keySuffix';
  if (!forceServer) {
    final cached =
        await cache.readList(key: key, clinicId: clinicId, userId: userId);
    if (cached != null) return cached.map(fromJson).toList();
  }
  final fresh = await loadFresh();
  await cache.writeList(
      key: key,
      clinicId: clinicId,
      userId: userId,
      payload: fresh.map(toJson).toList(),
      ttl: const Duration(minutes: 3));
  return fresh;
}

class _FilterCard extends StatelessWidget {
  const _FilterCard(
      {required this.controller,
      required this.selected,
      required this.refreshing,
      required this.onChanged});

  final TextEditingController controller;
  final String selected;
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
                controller: controller,
                decoration: const InputDecoration(
                    prefixIcon: Icon(Icons.search),
                    hintText: 'Buscar exame, pet ou tutor')),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _Chip(
                    label: 'Todos',
                    value: 'all',
                    selected: selected,
                    onChanged: onChanged),
                _Chip(
                    label: 'Solicitados',
                    value: 'requested',
                    selected: selected,
                    onChanged: onChanged),
                _Chip(
                    label: 'Coletados',
                    value: 'collected',
                    selected: selected,
                    onChanged: onChanged),
                _Chip(
                    label: 'Em análise',
                    value: 'processing',
                    selected: selected,
                    onChanged: onChanged),
                _Chip(
                    label: 'Concluídos',
                    value: 'completed',
                    selected: selected,
                    onChanged: onChanged),
                _Chip(
                    label: 'Cancelados',
                    value: 'cancelled',
                    selected: selected,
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

class _Chip extends StatelessWidget {
  const _Chip(
      {required this.label,
      required this.value,
      required this.selected,
      required this.onChanged});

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
          fontWeight: FontWeight.w800),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      onSelected: (_) => onChanged(value),
    );
  }
}

class _ExamCard extends StatelessWidget {
  const _ExamCard(
      {required this.record, required this.canWrite, required this.onStatus});

  final ExamRecord record;
  final bool canWrite;
  final ValueChanged<String> onStatus;

  @override
  Widget build(BuildContext context) {
    final dateLabel = record.resultDate != null
        ? 'Resultado em ${formatLongDateLabel(record.resultDate!)}'
        : record.resultDueDate != null
            ? 'Previsão em ${formatLongDateLabel(record.resultDueDate!)}'
            : 'Solicitado em ${formatLongDateLabel(record.requestedDate)}';
    return Card(
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        leading: CircleAvatar(
            backgroundColor: covetPrimary.withValues(alpha: 0.1),
            child: const Icon(Icons.biotech_outlined, color: covetPrimary)),
        title: Text(record.examName,
            style: const TextStyle(fontWeight: FontWeight.w900)),
        subtitle:
            Text('${record.petName} · ${record.customerName}\n$dateLabel'),
        isThreeLine: true,
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            StatusPill(label: record.statusLabel),
            if (canWrite)
              PopupMenuButton<String>(
                onSelected: onStatus,
                itemBuilder: (context) => const [
                  PopupMenuItem(value: 'requested', child: Text('Solicitado')),
                  PopupMenuItem(value: 'collected', child: Text('Coletado')),
                  PopupMenuItem(value: 'processing', child: Text('Em análise')),
                  PopupMenuItem(value: 'completed', child: Text('Concluído')),
                  PopupMenuItem(value: 'cancelled', child: Text('Cancelar')),
                ],
              ),
          ],
        ),
      ),
    );
  }
}

class _ExamFormSheet extends StatefulWidget {
  const _ExamFormSheet(
      {required this.appContext, required this.customers, required this.pets});

  final MobileAppContext appContext;
  final List<CustomerRecord> customers;
  final List<PetRecord> pets;

  @override
  State<_ExamFormSheet> createState() => _ExamFormSheetState();
}

class _ExamFormSheetState extends State<_ExamFormSheet> {
  late String? _customerId =
      widget.customers.isEmpty ? null : widget.customers.first.id;
  late String? _petId =
      _petsForCustomer.isEmpty ? null : _petsForCustomer.first.id;
  final _name = TextEditingController();
  final _category = TextEditingController();
  final _laboratory = TextEditingController();
  final _requestedDate = TextEditingController(text: isoDate(DateTime.now()));
  final _dueDate = TextEditingController();
  final _notes = TextEditingController();

  List<EntityAutocompleteOption> get _customerOptions => [
        for (final customer in widget.customers)
          EntityAutocompleteOption(
            value: customer.id,
            label: customer.fullName,
            description: customer.email ?? customer.phone,
          ),
      ];

  List<EntityAutocompleteOption> get _petOptions => [
        for (final pet in _petsForCustomer)
          EntityAutocompleteOption(
            value: pet.id,
            label: pet.name,
            description: pet.customerName,
          ),
      ];

  List<PetRecord> get _petsForCustomer {
    if (_customerId == null) return widget.pets;
    final filtered =
        widget.pets.where((pet) => pet.customerId == _customerId).toList();
    return filtered.isEmpty ? widget.pets : filtered;
  }

  @override
  void dispose() {
    _name.dispose();
    _category.dispose();
    _laboratory.dispose();
    _requestedDate.dispose();
    _dueDate.dispose();
    _notes.dispose();
    super.dispose();
  }

  void _submit() {
    if (_customerId == null || _petId == null) {
      ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Selecione tutor e pet.')));
      return;
    }
    Navigator.of(context).pop(
      ExamInput(
        clinicId: widget.appContext.activeMembership.clinicId,
        currentUserId: widget.appContext.user.id,
        customerId: _customerId!,
        petId: _petId!,
        examName: _name.text,
        examCategory: _category.text,
        laboratoryName: _laboratory.text,
        requestedDate: _parseDate(_requestedDate.text) ?? DateTime.now(),
        resultDueDate: _parseDate(_dueDate.text),
        notes: _notes.text,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return _Sheet(
      title: 'Novo exame',
      children: [
        EntityAutocompleteField(
          label: 'Tutor',
          hintText: 'Digite o nome do tutor',
          helperText: 'Cliente responsável pelo pet.',
          options: _customerOptions,
          selectedValue: _customerId,
          emptyStateText: 'Nenhum tutor encontrado',
          onChanged: (value) => setState(() {
            _customerId = value?.value;
            _petId =
                _petsForCustomer.isEmpty ? null : _petsForCustomer.first.id;
          }),
        ),
        const SizedBox(height: 10),
        EntityAutocompleteField(
          label: 'Pet',
          hintText: _customerId == null
              ? 'Selecione o tutor primeiro'
              : 'Digite o nome do pet',
          helperText: _customerId == null
              ? 'Selecione o tutor para buscar pets.'
              : 'Pet vinculado ao tutor selecionado.',
          options: _petOptions,
          selectedValue: _petId,
          emptyStateText: _customerId == null
              ? 'Selecione o tutor para buscar pets'
              : 'Nenhum pet encontrado',
          onChanged: (value) => setState(() => _petId = value?.value),
        ),
        const SizedBox(height: 10),
        TextField(
            controller: _name,
            decoration: const InputDecoration(labelText: 'Exame')),
        const SizedBox(height: 10),
        TextField(
            controller: _category,
            decoration: const InputDecoration(labelText: 'Categoria')),
        const SizedBox(height: 10),
        TextField(
            controller: _laboratory,
            decoration: const InputDecoration(labelText: 'Laboratório')),
        const SizedBox(height: 10),
        TextField(
            controller: _requestedDate,
            decoration: const InputDecoration(
                labelText: 'Solicitação', hintText: 'AAAA-MM-DD')),
        const SizedBox(height: 10),
        TextField(
            controller: _dueDate,
            decoration: const InputDecoration(
                labelText: 'Previsão', hintText: 'AAAA-MM-DD')),
        const SizedBox(height: 10),
        TextField(
            controller: _notes,
            minLines: 3,
            maxLines: 5,
            decoration: const InputDecoration(labelText: 'Observações')),
        const SizedBox(height: 16),
        FilledButton.icon(
            onPressed: _submit,
            icon: const Icon(Icons.check),
            label: const Text('Salvar')),
      ],
    );
  }
}

class _Sheet extends StatelessWidget {
  const _Sheet({required this.title, required this.children});

  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.9,
      maxChildSize: 0.98,
      minChildSize: 0.5,
      builder: (context, controller) => Material(
        color: covetSurface,
        child: ListView(
          controller: controller,
          padding: EdgeInsets.fromLTRB(
              16, 14, 16, MediaQuery.of(context).viewInsets.bottom + 24),
          children: [
            Center(
              child: Container(
                  width: 42,
                  height: 4,
                  margin: const EdgeInsets.only(bottom: 16),
                  decoration: BoxDecoration(
                      color: covetLine,
                      borderRadius: BorderRadius.circular(8))),
            ),
            Text(title,
                style: Theme.of(context)
                    .textTheme
                    .headlineSmall
                    ?.copyWith(fontWeight: FontWeight.w900)),
            const SizedBox(height: 16),
            ...children,
          ],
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
            padding: const EdgeInsets.all(18),
            child: Text(message,
                style: const TextStyle(
                    color: covetMuted, fontWeight: FontWeight.w700))));
  }
}

DateTime? _parseDate(String raw) {
  final value = raw.trim();
  if (value.isEmpty) return null;
  return DateTime.tryParse(value);
}
