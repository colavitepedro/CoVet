import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/covet_theme.dart';
import '../../core/cache/mobile_read_cache.dart';
import '../../core/models/mobile_context.dart';
import '../../core/models/clinic_records_models.dart';
import '../../core/providers/app_providers.dart';
import '../../core/services/clinic_records_repository.dart';
import '../../shared/widgets/covet_app_bar.dart';
import '../../shared/widgets/entity_autocomplete_field.dart';
import '../../shared/widgets/status_pill.dart';

class PetsScreen extends ConsumerStatefulWidget {
  const PetsScreen({super.key});

  @override
  ConsumerState<PetsScreen> createState() => _PetsScreenState();
}

class _PetsScreenState extends ConsumerState<PetsScreen> {
  final _searchController = TextEditingController();
  Timer? _debounce;
  List<PetRecord> _pets = const [];
  List<CustomerRecord> _customers = const [];
  bool _loading = true;
  bool _refreshing = false;
  String _statusFilter = 'active';
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _searchController.addListener(_scheduleSearch);
    Future.microtask(() => _load(forceServer: false));
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _searchController.dispose();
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
      _loading = _pets.isEmpty;
      _refreshing = _pets.isNotEmpty;
      _errorMessage = null;
    });

    try {
      final appContext = await ref.read(mobileContextControllerProvider.future);
      final repository = ref.read(clinicRecordsRepositoryProvider);
      if (appContext == null || repository == null) {
        throw const ClinicRecordsRepositoryException('Sessão indisponível.');
      }
      if (!appContext.hasAnyPermission(['pets.read', 'pets.write'])) {
        throw const ClinicRecordsRepositoryException(
            'Sem permissão para visualizar pets.');
      }

      final results = await Future.wait([
        _readPets(
            cache: ref.read(mobileReadCacheProvider),
            repository: repository,
            context: appContext,
            forceServer: forceServer),
        _readCustomers(
            cache: ref.read(mobileReadCacheProvider),
            repository: repository,
            context: appContext,
            forceServer: forceServer),
      ]);

      if (!mounted) return;
      setState(() {
        _pets = results[0] as List<PetRecord>;
        _customers = results[1] as List<CustomerRecord>;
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
    ref.invalidate(petsProvider);
    await _load(forceServer: true);
  }

  Future<void> _openForm([PetRecord? pet]) async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    if (appContext == null ||
        !appContext.hasPermission('pets.write') ||
        !mounted) {
      return;
    }

    final input = await showModalBottomSheet<PetInput>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => _PetFormSheet(
          appContext: appContext, pet: pet, customers: _customers),
    );
    if (input == null) return;

    final repository = ref.read(clinicRecordsRepositoryProvider);
    if (repository == null) return;
    try {
      await repository.savePet(input);
      await _invalidateAndReload();
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(const SnackBar(content: Text('Pet salvo.')));
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.toString())));
      }
    }
  }

  Future<void> _toggle(PetRecord pet) async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    final repository = ref.read(clinicRecordsRepositoryProvider);
    if (appContext == null || repository == null) return;
    await repository.setPetActive(
      clinicId: appContext.activeMembership.clinicId,
      petId: pet.id,
      isActive: !pet.isActive,
    );
    await _invalidateAndReload();
  }

  List<PetRecord> get _visible {
    final search = _searchController.text.trim().toLowerCase();
    return _pets.where((pet) {
      final statusMatches = switch (_statusFilter) {
        'active' => pet.isActive,
        'inactive' => !pet.isActive,
        _ => true,
      };
      final searchMatches =
          search.length < 2 || pet.searchIndex.contains(search);
      return statusMatches && searchMatches;
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final appContext = ref.watch(mobileContextControllerProvider).asData?.value;
    final canWrite = appContext?.hasPermission('pets.write') ?? false;
    final visible = _visible;

    return Scaffold(
      appBar: CoVetAppBar(
        title: 'Pets',
        subtitle: appContext?.activeMembership.clinicName ??
            'Cadastro e vínculo com tutores',
      ),
      floatingActionButton: canWrite
          ? FloatingActionButton.extended(
              onPressed: () => _openForm(),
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
              _PetFilters(
                controller: _searchController,
                statusFilter: _statusFilter,
                refreshing: _refreshing,
                onStatusChanged: (value) =>
                    setState(() => _statusFilter = value),
              ),
              const SizedBox(height: 14),
              if (_loading)
                const Center(child: CircularProgressIndicator())
              else if (_errorMessage != null)
                _InlineState(message: _errorMessage!)
              else if (visible.isEmpty)
                const _InlineState(message: 'Nenhum pet encontrado.')
              else
                for (final pet in visible) ...[
                  _PetCard(
                    pet: pet,
                    canWrite: canWrite,
                    onEdit: () => _openForm(pet),
                    onToggle: () => _toggle(pet),
                  ),
                  const SizedBox(height: 10),
                ],
            ],
          ),
        ),
      ),
    );
  }
}

Future<List<PetRecord>> _readPets({
  required MobileReadCache cache,
  required ClinicRecordsRepository repository,
  required MobileAppContext context,
  required bool forceServer,
}) async {
  final clinicId = context.activeMembership.clinicId;
  final userId = context.user.id;
  final key = '$userId:$clinicId:clinic_records.pets';
  if (!forceServer) {
    final cached =
        await cache.readList(key: key, clinicId: clinicId, userId: userId);
    if (cached != null) return cached.map(PetRecord.fromJson).toList();
  }
  final fresh = await repository.loadPets(clinicId);
  await cache.writeList(
    key: key,
    clinicId: clinicId,
    userId: userId,
    payload: fresh.map((item) => item.toJson()).toList(),
    ttl: const Duration(minutes: 3),
  );
  return fresh;
}

Future<List<CustomerRecord>> _readCustomers({
  required MobileReadCache cache,
  required ClinicRecordsRepository repository,
  required MobileAppContext context,
  required bool forceServer,
}) async {
  final clinicId = context.activeMembership.clinicId;
  final userId = context.user.id;
  final key = '$userId:$clinicId:clinic_records.customers';
  if (!forceServer) {
    final cached =
        await cache.readList(key: key, clinicId: clinicId, userId: userId);
    if (cached != null) return cached.map(CustomerRecord.fromJson).toList();
  }
  final fresh = await repository.loadCustomers(clinicId);
  await cache.writeList(
    key: key,
    clinicId: clinicId,
    userId: userId,
    payload: fresh.map((item) => item.toJson()).toList(),
    ttl: const Duration(minutes: 3),
  );
  return fresh;
}

class _PetFilters extends StatelessWidget {
  const _PetFilters({
    required this.controller,
    required this.statusFilter,
    required this.refreshing,
    required this.onStatusChanged,
  });

  final TextEditingController controller;
  final String statusFilter;
  final bool refreshing;
  final ValueChanged<String> onStatusChanged;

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
                  hintText: 'Buscar pet, espécie ou tutor'),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              children: [
                _Choice(
                    label: 'Ativos',
                    value: 'active',
                    selected: statusFilter,
                    onChanged: onStatusChanged),
                _Choice(
                    label: 'Inativos',
                    value: 'inactive',
                    selected: statusFilter,
                    onChanged: onStatusChanged),
                _Choice(
                    label: 'Todos',
                    value: 'all',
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
  const _Choice(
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

class _PetCard extends StatelessWidget {
  const _PetCard(
      {required this.pet,
      required this.canWrite,
      required this.onEdit,
      required this.onToggle});

  final PetRecord pet;
  final bool canWrite;
  final VoidCallback onEdit;
  final VoidCallback onToggle;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        leading: CircleAvatar(
          backgroundColor: covetPrimary.withValues(alpha: 0.1),
          child: Icon(
              pet.species.toLowerCase().contains('fel')
                  ? Icons.cruelty_free
                  : Icons.pets,
              color: covetPrimary),
        ),
        title:
            Text(pet.name, style: const TextStyle(fontWeight: FontWeight.w900)),
        subtitle: Text(
            '${pet.species}${pet.breed == null ? '' : ' · ${pet.breed}'}\nTutor: ${pet.customerName}'),
        isThreeLine: true,
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            StatusPill(label: pet.statusLabel),
            if (canWrite)
              PopupMenuButton<String>(
                onSelected: (value) {
                  if (value == 'edit') onEdit();
                  if (value == 'toggle') onToggle();
                },
                itemBuilder: (context) => [
                  const PopupMenuItem(value: 'edit', child: Text('Editar')),
                  PopupMenuItem(
                      value: 'toggle',
                      child: Text(pet.isActive ? 'Inativar' : 'Reativar')),
                ],
              ),
          ],
        ),
      ),
    );
  }
}

class _PetFormSheet extends StatefulWidget {
  const _PetFormSheet(
      {required this.appContext, required this.customers, this.pet});

  final MobileAppContext appContext;
  final List<CustomerRecord> customers;
  final PetRecord? pet;

  @override
  State<_PetFormSheet> createState() => _PetFormSheetState();
}

class _PetFormSheetState extends State<_PetFormSheet> {
  late String? _customerId = widget.pet?.customerId ??
      (widget.customers.isEmpty ? null : widget.customers.first.id);
  late final _name = TextEditingController(text: widget.pet?.name ?? '');
  late final _species =
      TextEditingController(text: widget.pet?.species ?? 'Canino');
  late final _breed = TextEditingController(text: widget.pet?.breed ?? '');
  late final _sex =
      TextEditingController(text: widget.pet?.sex ?? 'Não informado');
  late final _birthDate = TextEditingController(
      text:
          widget.pet?.birthDate == null ? '' : isoDate(widget.pet!.birthDate!));
  late final _weight = TextEditingController(
      text: widget.pet?.weightKg?.toString().replaceAll('.', ',') ?? '');
  late final _notes = TextEditingController(text: widget.pet?.notes ?? '');

  List<EntityAutocompleteOption> get _customerOptions => [
        for (final customer in widget.customers)
          EntityAutocompleteOption(
            value: customer.id,
            label: customer.fullName,
            description: customer.email ?? customer.phone,
          ),
      ];

  @override
  void dispose() {
    _name.dispose();
    _species.dispose();
    _breed.dispose();
    _sex.dispose();
    _birthDate.dispose();
    _weight.dispose();
    _notes.dispose();
    super.dispose();
  }

  void _submit() {
    if (_customerId == null) {
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Selecione o tutor.')));
      return;
    }
    Navigator.of(context).pop(
      PetInput(
        id: widget.pet?.id,
        clinicId: widget.appContext.activeMembership.clinicId,
        currentUserId: widget.appContext.user.id,
        customerId: _customerId!,
        name: _name.text,
        species: _species.text,
        breed: _breed.text,
        sex: _sex.text,
        birthDate: _parseDate(_birthDate.text),
        weightKg: _parseNumber(_weight.text),
        notes: _notes.text,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return _FormShell(
      title: widget.pet == null ? 'Novo pet' : 'Editar pet',
      children: [
        EntityAutocompleteField(
          label: 'Tutor',
          hintText: 'Digite o nome do tutor',
          helperText:
              'Cliente responsável por este pet. O vínculo define histórico e perfil do tutor.',
          options: _customerOptions,
          selectedValue: _customerId,
          emptyStateText: 'Nenhum tutor encontrado',
          onChanged: (value) => setState(() => _customerId = value?.value),
        ),
        const SizedBox(height: 10),
        TextField(
            controller: _name,
            decoration: const InputDecoration(labelText: 'Nome')),
        const SizedBox(height: 10),
        TextField(
            controller: _species,
            decoration: const InputDecoration(labelText: 'Espécie')),
        const SizedBox(height: 10),
        TextField(
            controller: _breed,
            decoration: const InputDecoration(labelText: 'Raça')),
        const SizedBox(height: 10),
        TextField(
            controller: _sex,
            decoration: const InputDecoration(labelText: 'Sexo')),
        const SizedBox(height: 10),
        TextField(
            controller: _birthDate,
            decoration: const InputDecoration(
                labelText: 'Nascimento', hintText: 'AAAA-MM-DD')),
        const SizedBox(height: 10),
        TextField(
            controller: _weight,
            keyboardType: TextInputType.number,
            decoration: const InputDecoration(labelText: 'Peso em kg')),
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

class _FormShell extends StatelessWidget {
  const _FormShell({required this.title, required this.children});

  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.9,
      maxChildSize: 0.97,
      minChildSize: 0.45,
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
                    color: covetLine, borderRadius: BorderRadius.circular(8)),
              ),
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
                color: covetMuted, fontWeight: FontWeight.w700)),
      ),
    );
  }
}

DateTime? _parseDate(String raw) {
  final value = raw.trim();
  if (value.isEmpty) return null;
  return DateTime.tryParse(value);
}

double? _parseNumber(String raw) {
  final value = raw.trim().replaceAll(',', '.');
  if (value.isEmpty) return null;
  return double.tryParse(value);
}
