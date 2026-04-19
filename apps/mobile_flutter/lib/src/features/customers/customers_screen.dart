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
import '../../shared/widgets/status_pill.dart';

class CustomersScreen extends ConsumerStatefulWidget {
  const CustomersScreen({super.key});

  @override
  ConsumerState<CustomersScreen> createState() => _CustomersScreenState();
}

class _CustomersScreenState extends ConsumerState<CustomersScreen> {
  final _searchController = TextEditingController();
  Timer? _debounce;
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
      _loading = _customers.isEmpty;
      _refreshing = _customers.isNotEmpty;
      _errorMessage = null;
    });

    try {
      final appContext = await ref.read(mobileContextControllerProvider.future);
      final repository = ref.read(clinicRecordsRepositoryProvider);
      if (appContext == null || repository == null) {
        throw const ClinicRecordsRepositoryException('Sessão indisponível.');
      }
      if (!appContext.hasAnyPermission(['customers.read', 'customers.write'])) {
        throw const ClinicRecordsRepositoryException(
            'Sem permissão para visualizar clientes.');
      }

      final customers = await _readCustomers(
        cache: ref.read(mobileReadCacheProvider),
        repository: repository,
        context: appContext,
        forceServer: forceServer,
      );
      if (!mounted) return;
      setState(() {
        _customers = customers;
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
    ref.invalidate(customersProvider);
    await _load(forceServer: true);
  }

  Future<void> _save(CustomerInput input) async {
    final repository = ref.read(clinicRecordsRepositoryProvider);
    if (repository == null) return;
    try {
      await repository.saveCustomer(input);
      await _invalidateAndReload();
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(const SnackBar(content: Text('Cliente salvo.')));
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.toString())));
      }
    }
  }

  Future<void> _toggle(CustomerRecord customer) async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    final repository = ref.read(clinicRecordsRepositoryProvider);
    if (appContext == null || repository == null) return;
    await repository.setCustomerActive(
      clinicId: appContext.activeMembership.clinicId,
      customerId: customer.id,
      isActive: !customer.isActive,
    );
    await _invalidateAndReload();
  }

  Future<void> _openForm([CustomerRecord? customer]) async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    if (appContext == null ||
        !appContext.hasPermission('customers.write') ||
        !mounted) {
      return;
    }

    final input = await showModalBottomSheet<CustomerInput>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) =>
          _CustomerFormSheet(appContext: appContext, customer: customer),
    );
    if (input != null) await _save(input);
  }

  Future<void> _openDetails(CustomerRecord customer) async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    final repository = ref.read(clinicRecordsRepositoryProvider);
    if (appContext == null || repository == null || !mounted) return;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => _CustomerProfileSheet(
        customer: customer,
        future: _loadCustomerProfileData(
          repository: repository,
          clinicId: appContext.activeMembership.clinicId,
          customerId: customer.id,
        ),
      ),
    );
  }

  List<CustomerRecord> get _visible {
    final search = _searchController.text.trim().toLowerCase();
    return _customers.where((customer) {
      final statusMatches = switch (_statusFilter) {
        'active' => customer.isActive,
        'inactive' => !customer.isActive,
        _ => true,
      };
      final searchMatches =
          search.length < 2 || customer.searchIndex.contains(search);
      return statusMatches && searchMatches;
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final appContext = ref.watch(mobileContextControllerProvider).asData?.value;
    final canWrite = appContext?.hasPermission('customers.write') ?? false;
    final visible = _visible;

    return Scaffold(
      appBar: CoVetAppBar(
        title: 'Clientes',
        subtitle:
            appContext?.activeMembership.clinicName ?? 'Tutores da clínica',
      ),
      floatingActionButton: canWrite
          ? FloatingActionButton.extended(
              onPressed: () => _openForm(),
              backgroundColor: covetPrimary,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.person_add_alt_1),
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
              _CustomerFilters(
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
                const _InlineState(message: 'Nenhum cliente encontrado.')
              else
                for (final customer in visible) ...[
                  _CustomerCard(
                    customer: customer,
                    canWrite: canWrite,
                    onOpen: () => _openDetails(customer),
                    onEdit: () => _openForm(customer),
                    onToggle: () => _toggle(customer),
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

Future<_CustomerProfileData> _loadCustomerProfileData({
  required ClinicRecordsRepository repository,
  required String clinicId,
  required String customerId,
}) async {
  final pets = await repository.loadPets(clinicId);
  final packages = await repository.loadCustomerPackages(clinicId);
  return _CustomerProfileData(
    pets: pets.where((pet) => pet.customerId == customerId).toList(),
    packages:
        packages.where((package) => package.customerId == customerId).toList(),
  );
}

Future<List<CustomerRecord>> _readCustomers({
  required MobileReadCache cache,
  required ClinicRecordsRepository repository,
  required MobileAppContext context,
  required bool forceServer,
}) async {
  final clinicId = context.activeMembership.clinicId;
  final userId = context.user.id;
  const keySuffix = 'clinic_records.customers';
  final key = '$userId:$clinicId:$keySuffix';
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

class _CustomerFilters extends StatelessWidget {
  const _CustomerFilters({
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
                  hintText: 'Buscar nome, telefone ou e-mail'),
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

class _CustomerCard extends StatelessWidget {
  const _CustomerCard({
    required this.customer,
    required this.canWrite,
    required this.onOpen,
    required this.onEdit,
    required this.onToggle,
  });

  final CustomerRecord customer;
  final bool canWrite;
  final VoidCallback onOpen;
  final VoidCallback onEdit;
  final VoidCallback onToggle;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        onTap: onOpen,
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        leading: CircleAvatar(
          backgroundColor: covetPrimary.withValues(alpha: 0.1),
          foregroundColor: covetPrimary,
          child: Text(customer.initials),
        ),
        title: Text(customer.fullName,
            style: const TextStyle(fontWeight: FontWeight.w900)),
        subtitle: Text(customer.contact),
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            StatusPill(label: customer.isActive ? 'Ativo' : 'Inativo'),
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
                      child: Text(customer.isActive ? 'Inativar' : 'Reativar')),
                ],
              ),
          ],
        ),
      ),
    );
  }
}

class _CustomerProfileData {
  const _CustomerProfileData({
    required this.pets,
    required this.packages,
  });

  final List<PetRecord> pets;
  final List<CustomerPackageRecord> packages;
}

class _CustomerProfileSheet extends StatelessWidget {
  const _CustomerProfileSheet({
    required this.customer,
    required this.future,
  });

  final CustomerRecord customer;
  final Future<_CustomerProfileData> future;

  @override
  Widget build(BuildContext context) {
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.82,
      minChildSize: 0.5,
      maxChildSize: 0.95,
      builder: (context, controller) => ListView(
        controller: controller,
        padding: EdgeInsets.fromLTRB(
          16,
          14,
          16,
          MediaQuery.of(context).viewInsets.bottom + 24,
        ),
        children: [
          Align(
            alignment: Alignment.center,
            child: Container(
              width: 42,
              height: 4,
              margin: const EdgeInsets.only(bottom: 16),
              decoration: BoxDecoration(
                color: covetLine,
                borderRadius: BorderRadius.circular(8),
              ),
            ),
          ),
          Row(
            children: [
              CircleAvatar(
                radius: 25,
                backgroundColor: covetPrimary.withValues(alpha: 0.1),
                foregroundColor: covetPrimary,
                child: Text(customer.initials),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      customer.fullName,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.titleLarge?.copyWith(
                            color: covetInk,
                            fontWeight: FontWeight.w900,
                            letterSpacing: 0,
                          ),
                    ),
                    const SizedBox(height: 4),
                    StatusPill(label: customer.isActive ? 'Ativo' : 'Inativo'),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          _ProfileInfoBlock(
            icon: Icons.contact_phone_outlined,
            title: 'Contato',
            lines: [
              customer.phone,
              customer.email,
              customer.document == null
                  ? null
                  : 'Documento: ${customer.document}',
            ],
          ),
          if ((customer.notes ?? '').trim().isNotEmpty) ...[
            const SizedBox(height: 10),
            _ProfileInfoBlock(
              icon: Icons.notes_outlined,
              title: 'Observações',
              lines: [customer.notes],
            ),
          ],
          const SizedBox(height: 16),
          FutureBuilder<_CustomerProfileData>(
            future: future,
            builder: (context, snapshot) {
              if (snapshot.connectionState != ConnectionState.done) {
                return const Center(
                  child: Padding(
                    padding: EdgeInsets.all(24),
                    child: CircularProgressIndicator(),
                  ),
                );
              }
              if (snapshot.hasError) {
                return _ProfileInfoBlock(
                  icon: Icons.error_outline,
                  title: 'Não foi possível carregar vínculos',
                  lines: [snapshot.error.toString()],
                );
              }
              final data = snapshot.data ??
                  const _CustomerProfileData(pets: [], packages: []);
              return Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _ProfileSectionTitle(
                    title: 'Pets',
                    count: data.pets.length,
                    icon: Icons.pets_outlined,
                  ),
                  const SizedBox(height: 8),
                  if (data.pets.isEmpty)
                    const _ProfileEmptyLine(text: 'Nenhum pet vinculado.')
                  else
                    for (final pet in data.pets) ...[
                      _PetMiniCard(pet: pet),
                      const SizedBox(height: 8),
                    ],
                  const SizedBox(height: 14),
                  _ProfileSectionTitle(
                    title: 'Pacotes',
                    count: data.packages.length,
                    icon: Icons.card_giftcard_outlined,
                  ),
                  const SizedBox(height: 8),
                  if (data.packages.isEmpty)
                    const _ProfileEmptyLine(text: 'Nenhum pacote vinculado.')
                  else
                    for (final package in data.packages) ...[
                      _PackageMiniCard(record: package),
                      const SizedBox(height: 8),
                    ],
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}

class _ProfileInfoBlock extends StatelessWidget {
  const _ProfileInfoBlock({
    required this.icon,
    required this.title,
    required this.lines,
  });

  final IconData icon;
  final String title;
  final List<String?> lines;

  @override
  Widget build(BuildContext context) {
    final visibleLines = lines
        .whereType<String>()
        .map((line) => line.trim())
        .where((line) => line.isNotEmpty)
        .toList();

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: covetLine),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: covetPrimaryDark),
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
                  visibleLines.isEmpty
                      ? 'Não informado.'
                      : visibleLines.join('\n'),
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
        ],
      ),
    );
  }
}

class _ProfileSectionTitle extends StatelessWidget {
  const _ProfileSectionTitle({
    required this.title,
    required this.count,
    required this.icon,
  });

  final String title;
  final int count;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, color: covetPrimaryDark, size: 20),
        const SizedBox(width: 8),
        Expanded(
          child: Text(
            title,
            style: const TextStyle(
              color: covetInk,
              fontWeight: FontWeight.w900,
              letterSpacing: 0,
            ),
          ),
        ),
        StatusPill(label: '$count'),
      ],
    );
  }
}

class _ProfileEmptyLine extends StatelessWidget {
  const _ProfileEmptyLine({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Text(
      text,
      style: const TextStyle(
        color: covetMuted,
        fontWeight: FontWeight.w700,
        letterSpacing: 0,
      ),
    );
  }
}

class _PetMiniCard extends StatelessWidget {
  const _PetMiniCard({required this.pet});

  final PetRecord pet;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
        leading: const Icon(Icons.pets_outlined, color: covetPrimaryDark),
        title:
            Text(pet.name, style: const TextStyle(fontWeight: FontWeight.w900)),
        subtitle: Text(
          [pet.species, pet.breed, pet.sex].whereType<String>().join(' · '),
        ),
        trailing: StatusPill(label: pet.statusLabel),
      ),
    );
  }
}

class _PackageMiniCard extends StatelessWidget {
  const _PackageMiniCard({required this.record});

  final CustomerPackageRecord record;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
        leading:
            const Icon(Icons.card_giftcard_outlined, color: covetPrimaryDark),
        title: Text(record.packageName,
            style: const TextStyle(fontWeight: FontWeight.w900)),
        subtitle: Text(
          [record.petName, 'Valor ${record.totalPrice.toStringAsFixed(2)}']
              .whereType<String>()
              .join(' · '),
        ),
        trailing: StatusPill(label: record.statusLabel),
      ),
    );
  }
}

class _CustomerFormSheet extends StatefulWidget {
  const _CustomerFormSheet({required this.appContext, this.customer});

  final MobileAppContext appContext;
  final CustomerRecord? customer;

  @override
  State<_CustomerFormSheet> createState() => _CustomerFormSheetState();
}

class _CustomerFormSheetState extends State<_CustomerFormSheet> {
  late final _name =
      TextEditingController(text: widget.customer?.fullName ?? '');
  late final _document =
      TextEditingController(text: widget.customer?.document ?? '');
  late final _email = TextEditingController(text: widget.customer?.email ?? '');
  late final _phone = TextEditingController(text: widget.customer?.phone ?? '');
  late final _notes = TextEditingController(text: widget.customer?.notes ?? '');

  @override
  void dispose() {
    _name.dispose();
    _document.dispose();
    _email.dispose();
    _phone.dispose();
    _notes.dispose();
    super.dispose();
  }

  void _submit() {
    Navigator.of(context).pop(
      CustomerInput(
        id: widget.customer?.id,
        clinicId: widget.appContext.activeMembership.clinicId,
        currentUserId: widget.appContext.user.id,
        fullName: _name.text,
        document: _document.text,
        email: _email.text,
        phone: _phone.text,
        notes: _notes.text,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return _FormShell(
      title: widget.customer == null ? 'Novo cliente' : 'Editar cliente',
      children: [
        TextField(
            controller: _name,
            decoration: const InputDecoration(labelText: 'Nome completo')),
        const SizedBox(height: 10),
        TextField(
            controller: _document,
            decoration: const InputDecoration(labelText: 'Documento')),
        const SizedBox(height: 10),
        TextField(
            controller: _phone,
            decoration: const InputDecoration(labelText: 'Telefone')),
        const SizedBox(height: 10),
        TextField(
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            decoration: const InputDecoration(labelText: 'E-mail')),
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
      initialChildSize: 0.86,
      maxChildSize: 0.96,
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
