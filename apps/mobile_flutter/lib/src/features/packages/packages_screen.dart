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
import '../../shared/widgets/status_pill.dart';

class PackagesScreen extends ConsumerStatefulWidget {
  const PackagesScreen({super.key});

  @override
  ConsumerState<PackagesScreen> createState() => _PackagesScreenState();
}

class _PackagesScreenState extends ConsumerState<PackagesScreen> {
  final _search = TextEditingController();
  Timer? _debounce;
  List<CustomerPackageRecord> _records = const [];
  String _status = 'active';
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
      if (!appContext.hasAnyPermission(
          ['packages.manage', 'customers.read', 'customers.write'])) {
        throw const ClinicRecordsRepositoryException(
            'Sem permissão para visualizar pacotes.');
      }

      final records = await _readPackages(
        cache: cache,
        context: appContext,
        repository: repository,
        forceServer: forceServer,
      );
      if (!mounted) return;
      setState(() {
        _records = records;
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

  List<CustomerPackageRecord> get _visible {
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
    final visible = _visible;

    return Scaffold(
      appBar: CoVetAppBar(
        title: 'Pacotes',
        subtitle:
            appContext?.activeMembership.clinicName ?? 'Pacotes atribuídos',
      ),
      body: SafeArea(
        top: false,
        child: RefreshIndicator(
          onRefresh: () => _load(forceServer: true),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
            children: [
              _PackageFilters(
                controller: _search,
                selected: _status,
                refreshing: _refreshing,
                onChanged: (value) => setState(() => _status = value),
              ),
              const SizedBox(height: 14),
              if (_loading)
                const Center(child: CircularProgressIndicator())
              else if (_error != null)
                _InlineState(message: _error!)
              else if (visible.isEmpty)
                const _InlineState(message: 'Nenhum pacote encontrado.')
              else
                for (final record in visible) ...[
                  _PackageCard(record: record),
                  const SizedBox(height: 10),
                ],
            ],
          ),
        ),
      ),
    );
  }
}

Future<List<CustomerPackageRecord>> _readPackages({
  required MobileReadCache cache,
  required MobileAppContext context,
  required ClinicRecordsRepository repository,
  required bool forceServer,
}) async {
  final clinicId = context.activeMembership.clinicId;
  final userId = context.user.id;
  final key = '$userId:$clinicId:clinic_records.customer-packages';
  if (!forceServer) {
    final cached =
        await cache.readList(key: key, clinicId: clinicId, userId: userId);
    if (cached != null) {
      return cached.map(CustomerPackageRecord.fromJson).toList();
    }
  }
  final fresh = await repository.loadCustomerPackages(clinicId);
  await cache.writeList(
    key: key,
    clinicId: clinicId,
    userId: userId,
    payload: fresh.map((item) => item.toJson()).toList(),
    ttl: const Duration(minutes: 3),
  );
  return fresh;
}

class _PackageFilters extends StatelessWidget {
  const _PackageFilters(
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
                    hintText: 'Buscar pacote, tutor ou pet')),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _Chip(
                    label: 'Ativos',
                    value: 'active',
                    selected: selected,
                    onChanged: onChanged),
                _Chip(
                    label: 'Pausados',
                    value: 'paused',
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
                _Chip(
                    label: 'Todos',
                    value: 'all',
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

class _PackageCard extends StatelessWidget {
  const _PackageCard({required this.record});

  final CustomerPackageRecord record;

  @override
  Widget build(BuildContext context) {
    final petText = record.petName == null || record.petName!.trim().isEmpty
        ? 'Todos os pets'
        : record.petName!;
    final expiryText = record.expiresAt == null
        ? 'Sem expiração'
        : 'Expira em ${formatLongDateLabel(record.expiresAt!)}';
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(record.packageName,
                      style: Theme.of(context)
                          .textTheme
                          .titleMedium
                          ?.copyWith(fontWeight: FontWeight.w900)),
                ),
                StatusPill(label: record.statusLabel),
              ],
            ),
            const SizedBox(height: 6),
            Text('${record.customerName} · $petText',
                style: const TextStyle(
                    color: covetMuted, fontWeight: FontWeight.w700)),
            const SizedBox(height: 8),
            Text(
                '${formatCurrency(record.totalPrice)} · Início ${formatLongDateLabel(record.startDate)} · $expiryText',
                style: const TextStyle(
                    color: covetInk, fontWeight: FontWeight.w700)),
            if ((record.notes ?? '').trim().isNotEmpty) ...[
              const SizedBox(height: 8),
              Text(record.notes!.trim(),
                  style: const TextStyle(color: covetMuted)),
            ],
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
