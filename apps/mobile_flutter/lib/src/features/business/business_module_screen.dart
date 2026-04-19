import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../app/covet_theme.dart';
import '../../core/models/business_models.dart';
import '../../core/models/clinical_models.dart' as clinical;
import '../../core/models/mobile_context.dart';
import '../../core/providers/app_providers.dart';
import '../../core/services/business_repository.dart';
import '../../core/services/mobile_api_client.dart';
import '../../shared/widgets/covet_app_bar.dart';
import '../../shared/widgets/entity_autocomplete_field.dart';
import '../../shared/widgets/metric_tile.dart';
import '../../shared/widgets/section_header.dart';
import '../../shared/widgets/status_pill.dart';
import '../modules/mobile_module_registry.dart';

class BusinessModuleScreen extends ConsumerStatefulWidget {
  const BusinessModuleScreen({super.key, required this.moduleId});

  final String moduleId;

  @override
  ConsumerState<BusinessModuleScreen> createState() =>
      _BusinessModuleScreenState();
}

class _BusinessModuleScreenState extends ConsumerState<BusinessModuleScreen> {
  final _search = TextEditingController();
  Timer? _debounce;
  Object? _data;
  bool _loading = true;
  bool _refreshing = false;
  String? _error;
  String _filter = 'all';
  String _reportTab = 'comercial';

  @override
  void initState() {
    super.initState();
    _search.addListener(_scheduleSearch);
    Future.microtask(_load);
  }

  @override
  void didUpdateWidget(covariant BusinessModuleScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.moduleId != widget.moduleId) {
      _search.clear();
      _filter = 'all';
      _data = null;
      Future.microtask(_load);
    }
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

  Future<void> _load() async {
    setState(() {
      _loading = _data == null;
      _refreshing = _data != null;
      _error = null;
    });

    try {
      final appContext = await ref.read(mobileContextControllerProvider.future);
      final repository = ref.read(businessRepositoryProvider);
      if (appContext == null || repository == null) {
        throw const BusinessRepositoryException('Sessão indisponível.');
      }
      final data = await _loadModuleData(repository, appContext);
      if (!mounted) return;
      setState(() {
        _data = data;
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

  Future<Object?> _loadModuleData(
    BusinessRepository repository,
    MobileAppContext appContext,
  ) async {
    final clinicId = appContext.activeMembership.clinicId;
    final api = ref.read(mobileApiClientProvider);
    return switch (widget.moduleId) {
      'catalog' => repository.loadCatalogItems(clinicId),
      'stock' => _loadStockData(repository, clinicId),
      'quotes' => repository.loadQuotes(clinicId),
      'loyalty' => _loadLoyaltyData(repository, clinicId),
      'finance' => repository.loadFinanceSummary(clinicId),
      'reports' when api != null => api
          .loadReports(
            clinicId: clinicId,
            startDate: DateTime.now().subtract(const Duration(days: 30)),
            endDate: DateTime.now(),
          )
          .then(MobileReportsData.fromJson),
      'reports' || 'indicators' => repository.loadReportSummary(
          clinicId: clinicId,
          start: DateTime.now().subtract(const Duration(days: 30)),
        ),
      'audit' => repository.loadAuditEvents(clinicId),
      'settings' => repository.loadSettings(clinicId),
      'profile' => Future<Object?>.value(appContext),
      'guide' => Future<Object?>.value(_guideSections),
      _ => Future<Object?>.value(null),
    };
  }

  Future<_StockData> _loadStockData(
    BusinessRepository repository,
    String clinicId,
  ) async {
    final results = await Future.wait<dynamic>([
      repository.loadCatalogItems(clinicId),
      repository.loadStockMovements(clinicId),
    ]);
    final items = results[0] as List<CatalogItemRecord>;
    final movements = results[1] as List<StockMovementRecord>;
    return _StockData(
      items: items.where((item) => item.trackStock).toList(),
      movements: movements,
    );
  }

  Future<_LoyaltyData> _loadLoyaltyData(
    BusinessRepository repository,
    String clinicId,
  ) async {
    final results = await Future.wait<dynamic>([
      repository.loadLoyaltyRules(clinicId),
      repository.loadLoyaltyRewards(clinicId),
      repository.loadLoyaltyAccounts(clinicId),
    ]);
    final rules = results[0] as List<LoyaltyRuleRecord>;
    final rewards = results[1] as List<LoyaltyRewardRecord>;
    final accounts = results[2] as List<LoyaltyAccountRecord>;
    return _LoyaltyData(rules: rules, rewards: rewards, accounts: accounts);
  }

  Future<void> _withMutation(Future<void> Function() action) async {
    try {
      await action();
      await _load();
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(const SnackBar(content: Text('Alteração salva.')));
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.toString())));
      }
    }
  }

  Future<void> _shareMobileFile(MobileFileResponse file) async {
    final directory = await getTemporaryDirectory();
    final target =
        File('${directory.path}${Platform.pathSeparator}${file.filename}');
    await target.writeAsBytes(file.bytes, flush: true);
    await SharePlus.instance.share(
      ShareParams(
        files: [XFile(target.path, mimeType: file.contentType)],
        text: file.filename,
      ),
    );
  }

  Future<void> _exportCurrentReport(MobileReportsData report) async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    final api = ref.read(mobileApiClientProvider);
    if (appContext == null || api == null) return;
    try {
      final file = await api.exportReport(
        clinicId: appContext.activeMembership.clinicId,
        report: _reportTab,
        startDate: report.startDate,
        endDate: report.endDate,
        format: 'csv',
      );
      await _shareMobileFile(file);
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(error.toString())));
    }
  }

  Future<void> _exportQuote(QuoteRecord quote) async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    final api = ref.read(mobileApiClientProvider);
    if (appContext == null || api == null) return;
    try {
      final file = await api.exportQuote(
        clinicId: appContext.activeMembership.clinicId,
        quoteId: quote.id,
      );
      await _shareMobileFile(file);
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(error.toString())));
    }
  }

  @override
  Widget build(BuildContext context) {
    final appContext = ref.watch(mobileContextControllerProvider).asData?.value;
    final module = findMobileModule(widget.moduleId);

    return Scaffold(
      appBar: CoVetAppBar(
        title: module?.title ?? 'CoVet',
        subtitle: appContext?.activeMembership.clinicName ?? 'Módulo mobile',
      ),
      floatingActionButton: _buildFab(appContext),
      body: SafeArea(
        top: false,
        child: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 96),
            children: [
              _SearchAndFilter(
                search: _search,
                filter: _filter,
                filters: _filtersForModule,
                refreshing: _refreshing,
                onFilterChanged: (value) => setState(() => _filter = value),
              ),
              const SizedBox(height: 14),
              if (_loading)
                const Center(child: CircularProgressIndicator())
              else if (_error != null)
                _InlineState(message: _error!)
              else
                ..._buildContent(appContext),
            ],
          ),
        ),
      ),
    );
  }

  List<_FilterOption> get _filtersForModule {
    return switch (widget.moduleId) {
      'catalog' => const [
          _FilterOption('all', 'Todos'),
          _FilterOption('product', 'Produtos'),
          _FilterOption('service', 'Serviços'),
          _FilterOption('grooming', 'Banho e tosa'),
          _FilterOption('inactive', 'Inativos'),
        ],
      'stock' => const [
          _FilterOption('all', 'Todos'),
          _FilterOption('low', 'Baixo'),
          _FilterOption('in', 'Entradas'),
          _FilterOption('out', 'Saídas'),
        ],
      'quotes' || 'finance' => const [
          _FilterOption('all', 'Todos'),
          _FilterOption('draft', 'Rascunho'),
          _FilterOption('sent', 'Enviados'),
          _FilterOption('approved', 'Aprovados'),
          _FilterOption('converted', 'Convertidos'),
          _FilterOption('rejected', 'Rejeitados'),
        ],
      'audit' => const [
          _FilterOption('all', 'Todos'),
          _FilterOption('quote', 'Orçamentos'),
          _FilterOption('catalog', 'Catálogo'),
          _FilterOption('membership', 'Usuários'),
          _FilterOption('appointment', 'Atendimentos'),
        ],
      _ => const [_FilterOption('all', 'Todos')],
    };
  }

  Widget? _buildFab(MobileAppContext? appContext) {
    if (appContext == null) return null;
    return switch (widget.moduleId) {
      'catalog' when appContext.hasPermission('catalog.manage') =>
        _Fab(label: 'Novo', icon: Icons.add, onPressed: _openCatalogForm),
      'stock' when appContext.hasPermission('stock.manage') => _Fab(
          label: 'Movimento',
          icon: Icons.swap_vert,
          onPressed: _openStockMovementForm,
        ),
      'quotes' when appContext.hasPermission('quotes.write') =>
        _Fab(label: 'Novo', icon: Icons.add, onPressed: _openQuoteForm),
      'loyalty' when appContext.hasPermission('loyalty.manage') => _Fab(
          label: 'Pontos',
          icon: Icons.stars,
          onPressed: _openLoyaltyAdjustForm,
        ),
      'settings' when appContext.hasPermission('clinic.manage') => _Fab(
          label: 'Editar',
          icon: Icons.edit,
          onPressed: _openClinicSettingsForm),
      'profile' => _Fab(
          label: 'Perfil',
          icon: Icons.person,
          onPressed: _openProfileForm,
        ),
      _ => null,
    };
  }

  List<Widget> _buildContent(MobileAppContext? appContext) {
    return switch (widget.moduleId) {
      'catalog' => _buildCatalog(appContext),
      'stock' => _buildStock(appContext),
      'quotes' => _buildQuotes(appContext, _data as List<QuoteRecord>?),
      'loyalty' => _buildLoyalty(),
      'finance' => _buildFinance(appContext),
      'reports' => _buildReportsV2(),
      'indicators' => _buildIndicators(),
      'audit' => _buildAudit(),
      'settings' => _buildSettings(),
      'profile' => _buildProfile(appContext),
      'guide' => _buildGuide(),
      _ => const [_InlineState(message: 'Módulo não encontrado.')],
    };
  }

  List<Widget> _buildCatalog(MobileAppContext? appContext) {
    final items = _data as List<CatalogItemRecord>? ?? const [];
    final visible = items.where(_catalogMatches).toList();
    final canManage = appContext?.hasPermission('catalog.manage') ?? false;
    return [
      _MetricGrid(children: [
        MetricTile(
          label: 'Itens ativos',
          value: '${items.where((item) => item.isActive).length}',
          icon: Icons.check_circle_outline,
        ),
        MetricTile(
          label: 'Com estoque',
          value: '${items.where((item) => item.trackStock).length}',
          icon: Icons.inventory_2_outlined,
          accentColor: covetAccent,
        ),
      ]),
      const SizedBox(height: 16),
      const SectionHeader(title: 'Produtos e serviços'),
      const SizedBox(height: 10),
      if (visible.isEmpty)
        const _InlineState(message: 'Nenhum item encontrado.')
      else
        for (final item in visible) ...[
          _CatalogCard(
            item: item,
            canManage: canManage,
            onEdit: () => _openCatalogForm(item),
            onToggle: () => _withMutation(() {
              final repository = ref.read(businessRepositoryProvider)!;
              return repository.setCatalogItemActive(
                clinicId: appContext!.activeMembership.clinicId,
                itemId: item.id,
                isActive: !item.isActive,
              );
            }),
          ),
          const SizedBox(height: 10),
        ],
    ];
  }

  bool _catalogMatches(CatalogItemRecord item) {
    final search = _search.text.trim().toLowerCase();
    final textMatches = search.length < 2 || item.searchIndex.contains(search);
    final filterMatches = switch (_filter) {
      'product' => item.kind == 'product' && item.isActive,
      'service' => item.kind == 'service' && item.isActive,
      'grooming' => item.kind == 'grooming' && item.isActive,
      'inactive' => !item.isActive,
      _ => true,
    };
    return textMatches && filterMatches;
  }

  List<Widget> _buildStock(MobileAppContext? appContext) {
    final data = _data as _StockData?;
    final items = data?.items ?? const <CatalogItemRecord>[];
    final movements = data?.movements ?? const <StockMovementRecord>[];
    final visibleItems = items.where(_stockItemMatches).toList();
    final visibleMovements = movements.where(_stockMovementMatches).toList();
    final lowStock = items.where((item) => item.currentStock <= 0).length;
    return [
      _MetricGrid(children: [
        MetricTile(
          label: 'Itens rastreados',
          value: '${items.length}',
          icon: Icons.warehouse_outlined,
        ),
        MetricTile(
          label: 'Baixo estoque',
          value: '$lowStock',
          icon: Icons.warning_amber_outlined,
          accentColor: lowStock > 0 ? covetDanger : covetSuccess,
        ),
        MetricTile(
          label: 'Movimentos',
          value: '${movements.length}',
          icon: Icons.swap_vert,
          accentColor: covetAccent,
        ),
      ]),
      const SizedBox(height: 16),
      const SectionHeader(title: 'Posição atual'),
      const SizedBox(height: 10),
      if (visibleItems.isEmpty)
        const _InlineState(message: 'Nenhum item rastreado encontrado.')
      else
        for (final item in visibleItems.take(35)) ...[
          _StockItemCard(item: item),
          const SizedBox(height: 10),
        ],
      const SizedBox(height: 16),
      const SectionHeader(title: 'Histórico recente'),
      const SizedBox(height: 10),
      if (visibleMovements.isEmpty)
        const _InlineState(message: 'Nenhuma movimentação encontrada.')
      else
        for (final movement in visibleMovements.take(45)) ...[
          _StockMovementCard(movement: movement),
          const SizedBox(height: 10),
        ],
    ];
  }

  bool _stockItemMatches(CatalogItemRecord item) {
    final search = _search.text.trim().toLowerCase();
    final textMatches = search.length < 2 || item.searchIndex.contains(search);
    return textMatches && (_filter != 'low' || item.currentStock <= 0);
  }

  bool _stockMovementMatches(StockMovementRecord movement) {
    if (_filter == 'in') {
      return movement.movementType == 'in' ||
          movement.movementType == 'adjustment_plus';
    }
    if (_filter == 'out') {
      return movement.movementType == 'out' ||
          movement.movementType == 'adjustment_minus';
    }
    return true;
  }

  List<Widget> _buildQuotes(
    MobileAppContext? appContext,
    List<QuoteRecord>? quotes,
  ) {
    final list = quotes ?? const <QuoteRecord>[];
    final visible = list.where(_quoteMatches).toList();
    final canWrite = appContext?.hasPermission('quotes.write') ?? false;
    final canConvert = appContext?.hasPermission('quotes.convert') ?? false;
    return [
      _MetricGrid(children: [
        MetricTile(
          label: 'Abertos',
          value:
              '${list.where((q) => q.status != 'converted' && q.status != 'rejected').length}',
          icon: Icons.pending_actions_outlined,
        ),
        MetricTile(
          label: 'Convertidos',
          value: '${list.where((q) => q.status == 'converted').length}',
          icon: Icons.check_circle_outline,
          accentColor: covetSuccess,
        ),
      ]),
      const SizedBox(height: 16),
      const SectionHeader(title: 'Orçamentos'),
      const SizedBox(height: 10),
      if (visible.isEmpty)
        const _InlineState(message: 'Nenhum orçamento encontrado.')
      else
        for (final quote in visible) ...[
          _QuoteCard(
            quote: quote,
            canWrite: canWrite,
            canConvert: canConvert,
            onOpen: () => _openQuoteDetails(quote),
            onStatus: (status) => _changeQuoteStatus(quote, status),
          ),
          const SizedBox(height: 10),
        ],
    ];
  }

  bool _quoteMatches(QuoteRecord quote) {
    final search = _search.text.trim().toLowerCase();
    final textMatches = search.length < 2 || quote.searchIndex.contains(search);
    final filterMatches = _filter == 'all' || quote.status == _filter;
    return textMatches && filterMatches;
  }

  List<Widget> _buildLoyalty() {
    final data = _data as _LoyaltyData?;
    final rules = data?.rules ?? const <LoyaltyRuleRecord>[];
    final rewards = data?.rewards ?? const <LoyaltyRewardRecord>[];
    final accounts = data?.accounts ?? const <LoyaltyAccountRecord>[];
    final totalPoints =
        accounts.fold<int>(0, (total, item) => total + item.pointsBalance);
    final defaultRules = rules.where((rule) => rule.isDefault).toList();
    final defaultRule = defaultRules.isEmpty ? null : defaultRules.first;
    return [
      _MetricGrid(children: [
        MetricTile(
          label: 'Pontos ativos',
          value: '$totalPoints',
          icon: Icons.stars_outlined,
          accentColor: covetAccent,
        ),
        MetricTile(
          label: 'Regras ativas',
          value: '${rules.where((rule) => rule.isActive).length}',
          icon: Icons.rule_outlined,
        ),
      ]),
      const SizedBox(height: 16),
      const SectionHeader(title: 'Regra padrão'),
      const SizedBox(height: 10),
      if (defaultRule == null)
        const _InlineState(message: 'Nenhuma regra padrão configurada.')
      else
        _InfoPanel(
          icon: Icons.rule_outlined,
          title: defaultRule.name,
          body:
              '${defaultRule.pointsFactor.toStringAsFixed(2)} ponto(s) por R\$ 1,00 · ${defaultRule.redeemPercentCap.toStringAsFixed(0)}% máximo de resgate.',
        ),
      const SizedBox(height: 16),
      const SectionHeader(title: 'Clientes com saldo'),
      const SizedBox(height: 10),
      if (accounts.isEmpty)
        const _InlineState(message: 'Nenhum saldo encontrado.')
      else
        for (final account in accounts.take(35)) ...[
          _LoyaltyAccountCard(account: account),
          const SizedBox(height: 10),
        ],
      const SizedBox(height: 16),
      const SectionHeader(title: 'Recompensas'),
      const SizedBox(height: 10),
      if (rewards.isEmpty)
        const _InlineState(message: 'Nenhuma recompensa cadastrada.')
      else
        for (final reward in rewards.take(35)) ...[
          _LoyaltyRewardCard(reward: reward),
          const SizedBox(height: 10),
        ],
    ];
  }

  List<Widget> _buildFinance(MobileAppContext? appContext) {
    final summary = _data as FinanceSummary?;
    if (summary == null) {
      return const [_InlineState(message: 'Resumo financeiro indisponível.')];
    }
    return [
      _MetricGrid(children: [
        MetricTile(
          label: 'Realizado',
          value: clinical.formatCurrency(summary.realizedTotal),
          icon: Icons.payments_outlined,
          accentColor: covetSuccess,
        ),
        MetricTile(
          label: 'Em aberto',
          value: clinical.formatCurrency(summary.openTotal),
          icon: Icons.account_balance_wallet_outlined,
          accentColor: covetAccent,
        ),
      ]),
      const SizedBox(height: 16),
      ..._buildQuotes(appContext, summary.quotes).skip(3),
    ];
  }

  List<Widget> _buildReports() {
    final report = _data as ReportSummary?;
    if (report == null) {
      return const [_InlineState(message: 'Relatório indisponível.')];
    }
    return [
      _MetricGrid(children: [
        MetricTile(
          label: 'Atendimentos',
          value: '${report.appointmentsTotal}',
          icon: Icons.monitor_heart_outlined,
        ),
        MetricTile(
          label: 'Concluídos',
          value: '${report.completedAppointments}',
          icon: Icons.check_circle_outline,
          accentColor: covetSuccess,
        ),
        MetricTile(
          label: 'Receita convertida',
          value: clinical.formatCurrency(report.convertedRevenue),
          icon: Icons.payments_outlined,
          accentColor: covetAccent,
        ),
        MetricTile(
          label: 'Orçamentos',
          value: '${report.quotesTotal}',
          icon: Icons.receipt_long_outlined,
        ),
      ]),
      const SizedBox(height: 16),
      _InfoPanel(
        icon: Icons.description_outlined,
        title: 'Últimos 30 dias',
        body:
            '${report.stockMovements} movimentações de estoque e ${report.auditEvents} eventos auditáveis no período.',
      ),
    ];
  }

  List<Widget> _buildReportsV2() {
    final report = _data;
    if (report is! MobileReportsData) {
      return _buildReports();
    }

    final visibleTabs = <_FilterOption>[
      if (report.permissions['agenda'] == true)
        const _FilterOption('agenda', 'Agenda'),
      if (report.permissions['quotes'] == true)
        const _FilterOption('comercial', 'Comercial'),
      if (report.permissions['stock'] == true)
        const _FilterOption('estoque', 'Estoque'),
      if (report.permissions['audit'] == true)
        const _FilterOption('auditoria', 'Auditoria'),
    ];
    if (visibleTabs.isNotEmpty &&
        !visibleTabs.any((tab) => tab.value == _reportTab)) {
      _reportTab = visibleTabs.first.value;
    }

    return [
      _MetricGrid(children: [
        MetricTile(
          label: 'Atendimentos',
          value: '${report.appointments.length}',
          icon: Icons.monitor_heart_outlined,
        ),
        MetricTile(
          label: 'Receita',
          value: clinical.formatCurrency(report.convertedRevenue),
          icon: Icons.payments_outlined,
          accentColor: covetAccent,
        ),
        MetricTile(
          label: 'Orçamentos',
          value: '${report.quotes.length}',
          icon: Icons.receipt_long_outlined,
        ),
        MetricTile(
          label: 'Auditoria',
          value: '${report.auditEvents.length}',
          icon: Icons.manage_search_outlined,
        ),
      ]),
      const SizedBox(height: 16),
      if (report.error != null) ...[
        _InlineState(message: report.error!),
        const SizedBox(height: 12),
      ],
      Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          for (final tab in visibleTabs)
            ChoiceChip(
              label: Text(tab.label),
              selected: _reportTab == tab.value,
              onSelected: (_) => setState(() => _reportTab = tab.value),
            ),
        ],
      ),
      const SizedBox(height: 14),
      Row(
        children: [
          Expanded(
            child: Text(
              '${clinical.formatLongDateLabel(report.startDate)} a ${clinical.formatLongDateLabel(report.endDate)}',
              style: const TextStyle(
                color: covetMuted,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          TextButton.icon(
            onPressed: () => _exportCurrentReport(report),
            icon: const Icon(Icons.ios_share),
            label: const Text('Exportar'),
          ),
        ],
      ),
      const SizedBox(height: 10),
      ..._buildReportTab(report),
    ];
  }

  List<Widget> _buildReportTab(MobileReportsData report) {
    final search = _search.text.trim().toLowerCase();
    bool matches(List<String> values) {
      return search.length < 2 ||
          values.join(' ').toLowerCase().contains(search);
    }

    return switch (_reportTab) {
      'agenda' => [
          const SectionHeader(title: 'Agenda'),
          const SizedBox(height: 10),
          for (final row in report.appointments
              .where((row) => matches([
                    row.customerName,
                    row.petName,
                    row.appointmentType,
                    row.status,
                  ]))
              .take(80)) ...[
            _InfoPanel(
              icon: Icons.event_available_outlined,
              title: '${row.customerName} · ${row.petName}',
              body:
                  '${clinical.formatDateTimeLabel(row.scheduledStart)}\n${row.appointmentType} · ${row.status}',
            ),
            const SizedBox(height: 10),
          ],
          if (report.appointments.isEmpty)
            const _InlineState(message: 'Nenhum agendamento no período.'),
        ],
      'estoque' => [
          const SectionHeader(title: 'Estoque'),
          const SizedBox(height: 10),
          for (final row in report.movements
              .where((row) => matches([
                    row.itemName,
                    row.movementType,
                    row.reason ?? '',
                  ]))
              .take(80)) ...[
            _InfoPanel(
              icon: Icons.inventory_2_outlined,
              title: row.itemName,
              body:
                  '${clinical.formatDateTimeLabel(row.createdAt)}\n${stockMovementLabel(row.movementType)} · ${row.quantity.toStringAsFixed(3)}${row.reason == null ? '' : '\n${row.reason}'}',
            ),
            const SizedBox(height: 10),
          ],
          if (report.movements.isEmpty)
            const _InlineState(message: 'Nenhuma movimentação no período.'),
        ],
      'auditoria' => [
          const SectionHeader(title: 'Auditoria'),
          const SizedBox(height: 10),
          for (final event in report.auditEvents
              .where((event) => matches([
                    event.eventType,
                    event.entityType,
                    event.actorUserId,
                    event.payloadPreview,
                  ]))
              .take(80)) ...[
            _AuditEventCard(event: event),
            const SizedBox(height: 10),
          ],
          if (report.auditEvents.isEmpty)
            const _InlineState(message: 'Nenhum evento no período.'),
        ],
      _ => [
          const SectionHeader(title: 'Comercial'),
          const SizedBox(height: 10),
          for (final quote in report.quotes
              .where((quote) => matches([
                    quote.quoteNumber,
                    quote.title,
                    quote.customerName,
                    quote.petName,
                    quoteStatusLabel(quote.status),
                  ]))
              .take(80)) ...[
            _InfoPanel(
              icon: Icons.receipt_long_outlined,
              title: '#${quote.quoteNumber} · ${quote.customerName}',
              body:
                  '${quote.petName}\n${quoteStatusLabel(quote.status)} · ${clinical.formatCurrency(quote.total)}',
            ),
            const SizedBox(height: 10),
          ],
          if (report.quotes.isEmpty)
            const _InlineState(message: 'Nenhum orçamento no período.'),
        ],
    };
  }

  List<Widget> _buildIndicators() {
    final report = _data as ReportSummary?;
    if (report == null) {
      return const [_InlineState(message: 'Indicadores indisponíveis.')];
    }

    final completionRate = report.appointmentsTotal == 0
        ? 0
        : (report.completedAppointments / report.appointmentsTotal * 100)
            .round();
    final conversionRate = report.quotesTotal == 0
        ? 0
        : (report.convertedQuotes / report.quotesTotal * 100).round();

    return [
      _MetricGrid(children: [
        MetricTile(
          label: 'Conclusão',
          value: '$completionRate%',
          icon: Icons.task_alt_outlined,
          accentColor: covetSuccess,
        ),
        MetricTile(
          label: 'Conversão',
          value: '$conversionRate%',
          icon: Icons.trending_up,
          accentColor: covetAccent,
        ),
        MetricTile(
          label: 'Clientes ativos',
          value: '${report.activeCustomers}',
          icon: Icons.people_outline,
        ),
        MetricTile(
          label: 'Pets ativos',
          value: '${report.activePets}',
          icon: Icons.pets_outlined,
        ),
      ]),
      const SizedBox(height: 16),
      _InfoPanel(
        icon: Icons.monitor_heart_outlined,
        title: 'Rotina clínica',
        body:
            '${report.clinicalAppointments} atendimentos clínicos, ${report.groomingAppointments} serviços de banho e tosa, ${report.inProgressAppointments} em andamento e ${report.cancelledAppointments} cancelados nos últimos 30 dias.',
      ),
      const SizedBox(height: 10),
      _InfoPanel(
        icon: Icons.receipt_long_outlined,
        title: 'Pipeline comercial',
        body:
            '${report.openQuotes} orçamentos em aberto, ${report.convertedQuotes} convertidos e ${report.rejectedQuotes} rejeitados. Receita convertida: ${clinical.formatCurrency(report.convertedRevenue)}.',
      ),
      const SizedBox(height: 10),
      _InfoPanel(
        icon: Icons.health_and_safety_outlined,
        title: 'Alertas clínicos',
        body:
            '${report.overdueVaccinations} vacinas exigem atenção. ${report.pendingExams} exames seguem pendentes e ${report.completedExams} foram concluídos no período.',
      ),
    ];
  }

  List<Widget> _buildAudit() {
    final events = _data as List<AuditEventRecord>? ?? const [];
    final visible = events.where((event) {
      final search = _search.text.trim().toLowerCase();
      final text = [
        event.eventType,
        event.entityType,
        event.actorUserId,
        event.payloadPreview,
      ].join(' ').toLowerCase();
      final textMatches = search.length < 2 || text.contains(search);
      final filterMatches = _filter == 'all' ||
          event.eventType.toLowerCase().contains(_filter) ||
          event.entityType.toLowerCase().contains(_filter);
      return textMatches && filterMatches;
    }).toList();
    return [
      _MetricGrid(children: [
        MetricTile(
          label: 'Eventos',
          value: '${events.length}',
          icon: Icons.manage_search_outlined,
        ),
        MetricTile(
          label: 'Hoje',
          value:
              '${events.where((e) => clinical.startOfDay(e.createdAt) == clinical.startOfDay(DateTime.now())).length}',
          icon: Icons.today_outlined,
          accentColor: covetAccent,
        ),
      ]),
      const SizedBox(height: 16),
      const SectionHeader(title: 'Trilha recente'),
      const SizedBox(height: 10),
      if (visible.isEmpty)
        const _InlineState(message: 'Nenhum evento de auditoria encontrado.')
      else
        for (final event in visible.take(80)) ...[
          _AuditEventCard(event: event),
          const SizedBox(height: 10),
        ],
    ];
  }

  List<Widget> _buildSettings() {
    final settings = _data as SettingsSummary?;
    if (settings == null) {
      return const [_InlineState(message: 'Configurações indisponíveis.')];
    }
    final activeUsers = settings.memberships
        .where((membership) => membership.status == 'active')
        .length;
    return [
      _MetricGrid(children: [
        MetricTile(
          label: 'Usuários ativos',
          value: '$activeUsers',
          icon: Icons.group_outlined,
        ),
        MetricTile(
          label: 'Tema',
          value: settings.clinic.themeId,
          icon: Icons.palette_outlined,
          accentColor: covetAccent,
        ),
      ]),
      const SizedBox(height: 16),
      _InfoPanel(
        icon: Icons.local_hospital_outlined,
        title: settings.clinic.name,
        body: [
          settings.clinic.legalName,
          settings.clinic.taxId,
          settings.clinic.email,
          settings.clinic.phone,
          'Fuso: ${settings.clinic.timezone}',
        ]
            .whereType<String>()
            .where((item) => item.trim().isNotEmpty)
            .join('\n'),
      ),
      const SizedBox(height: 16),
      const SectionHeader(title: 'Equipe'),
      const SizedBox(height: 10),
      if (settings.memberships.isEmpty)
        const _InlineState(message: 'Nenhum usuário encontrado.')
      else
        for (final membership in settings.memberships.take(80)) ...[
          _MembershipCard(membership: membership),
          const SizedBox(height: 10),
        ],
    ];
  }

  List<Widget> _buildProfile(MobileAppContext? appContext) {
    if (appContext == null) {
      return const [_InlineState(message: 'Perfil indisponível.')];
    }
    return [
      _InfoPanel(
        icon: Icons.person_outline,
        title: appContext.user.displayName,
        body:
            '${appContext.user.email}\n${appContext.activeMembership.roleName} em ${appContext.activeMembership.clinicName}',
      ),
      const SizedBox(height: 12),
      _InfoPanel(
        icon: Icons.local_hospital_outlined,
        title: 'Clínica ativa',
        body:
            '${appContext.activeMembership.clinicName}\nTema ${appContext.activeMembership.themeId} · ${appContext.permissions.length} permissões.',
      ),
      const SizedBox(height: 12),
      OutlinedButton.icon(
        onPressed: _openPasswordForm,
        icon: const Icon(Icons.lock_outline),
        label: const Text('Alterar senha'),
      ),
    ];
  }

  List<Widget> _buildGuide() {
    return [
      for (final section in _guideSections) ...[
        _InfoPanel(
            icon: section.icon, title: section.title, body: section.body),
        const SizedBox(height: 12),
      ],
    ];
  }

  Future<void> _openCatalogForm([CatalogItemRecord? item]) async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    if (appContext == null || !mounted) return;
    final input = await showModalBottomSheet<CatalogItemInput>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) =>
          _CatalogFormSheet(appContext: appContext, item: item),
    );
    final repository = ref.read(businessRepositoryProvider);
    if (input == null || repository == null) return;
    await _withMutation(() => repository.saveCatalogItem(input));
  }

  Future<void> _openStockMovementForm() async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    final data = _data as _StockData?;
    if (appContext == null || data == null || !mounted) return;
    final input = await showModalBottomSheet<StockMovementInput>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => _StockMovementSheet(
        appContext: appContext,
        items: data.items
            .where((item) => item.kind == 'product' && item.isActive)
            .toList(),
      ),
    );
    final repository = ref.read(businessRepositoryProvider);
    if (input == null || repository == null) return;
    await _withMutation(() => repository.createStockMovement(input));
  }

  Future<void> _openQuoteForm() async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    final repository = ref.read(businessRepositoryProvider);
    if (appContext == null || repository == null || !mounted) return;
    final clinicId = appContext.activeMembership.clinicId;
    final options = await Future.wait<dynamic>([
      repository.loadCustomerOptions(clinicId),
      repository.loadPetOptions(clinicId),
    ]);
    final customers = options[0] as List<BusinessOption>;
    final pets = options[1] as List<BusinessOption>;
    if (!mounted) return;
    final input = await showModalBottomSheet<QuoteInput>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => _QuoteFormSheet(
        appContext: appContext,
        customers: customers,
        pets: pets,
      ),
    );
    if (input == null) return;
    await _withMutation(() => repository.createQuote(input));
  }

  Future<void> _openQuoteDetails(QuoteRecord quote) async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    final repository = ref.read(businessRepositoryProvider);
    final api = ref.read(mobileApiClientProvider);
    if (appContext == null || repository == null || !mounted) return;
    final clinicId = appContext.activeMembership.clinicId;
    final options = await Future.wait<dynamic>([
      repository.loadCatalogItems(clinicId),
      repository.loadPackageOptions(clinicId),
      repository.loadVaccinationOptions(clinicId),
    ]);
    final catalogItems = options[0] as List<CatalogItemRecord>;
    final packages = options[1] as List<BusinessOption>;
    final vaccinations = options[2] as List<BusinessOption>;
    if (!mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => _QuoteDetailsSheetV2(
        quote: quote,
        appContext: appContext,
        catalogItems: catalogItems.where((item) => item.isActive).toList(),
        packages: packages,
        vaccinations: vaccinations,
        detailFuture: api == null
            ? repository
                .loadQuoteItems(clinicId: clinicId, quoteId: quote.id)
                .then((items) => QuoteDetailRecord(
                      quote: quote,
                      items: items,
                      shares: const [],
                      redemptions: const [],
                    ))
            : api
                .loadQuoteDetail(clinicId: clinicId, quoteId: quote.id)
                .then(QuoteDetailRecord.fromJson),
        onAddItem: (input) => _withMutation(
          () => repository.saveQuoteItem(
            input: input,
            currentUserId: appContext.user.id,
          ),
        ),
        onDeleteItem: (item) => _withMutation(
          () => repository.deleteQuoteItem(
            clinicId: clinicId,
            quoteId: quote.id,
            itemId: item.id,
          ),
        ),
        onExport: () => _exportQuote(quote),
        onShare: (channel) async {
          if (api == null) return;
          final messenger = ScaffoldMessenger.of(context);
          final message = await api.shareQuote(
            clinicId: clinicId,
            quoteId: quote.id,
            channel: channel,
          );
          if (mounted) messenger.showSnackBar(SnackBar(content: Text(message)));
          await _load();
        },
        onAccept: (input) async {
          if (api == null) return;
          final messenger = ScaffoldMessenger.of(context);
          final message = await api.acceptQuote(
            clinicId: clinicId,
            quoteId: quote.id,
            signerName: input.signerName,
            signerDocument: input.signerDocument,
            signatureSvg: input.signatureSvg,
            deviceLabel: 'CoVet Android',
          );
          if (mounted) messenger.showSnackBar(SnackBar(content: Text(message)));
          await _load();
        },
      ),
    );
  }

  Future<void> _changeQuoteStatus(QuoteRecord quote, String status) async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    final repository = ref.read(businessRepositoryProvider);
    if (appContext == null || repository == null) return;
    String? reason;
    if (status == 'rejected') {
      if (!mounted) return;
      reason = await showModalBottomSheet<String>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        builder: (context) => const _ReasonSheet(),
      );
      if (reason == null) return;
    }
    await _withMutation(
      () => repository.updateQuoteStatus(
        clinicId: appContext.activeMembership.clinicId,
        quoteId: quote.id,
        status: status,
        rejectionReason: reason,
      ),
    );
  }

  Future<void> _openLoyaltyAdjustForm() async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    final repository = ref.read(businessRepositoryProvider);
    if (appContext == null || repository == null || !mounted) return;
    final customers = await repository
        .loadCustomerOptions(appContext.activeMembership.clinicId);
    if (!mounted) return;
    final input = await showModalBottomSheet<_LoyaltyAdjustInput>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => _LoyaltyAdjustSheet(customers: customers),
    );
    if (input == null) return;
    await _withMutation(
      () => repository.adjustLoyaltyPoints(
        customerId: input.customerId,
        points: input.points,
        reason: input.reason,
      ),
    );
  }

  Future<void> _openClinicSettingsForm() async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    final settings = _data as SettingsSummary?;
    if (appContext == null || settings == null || !mounted) return;
    final input = await showModalBottomSheet<ClinicSettingsRecord>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => _ClinicSettingsSheet(clinic: settings.clinic),
    );
    final repository = ref.read(businessRepositoryProvider);
    if (input == null || repository == null) return;
    await _withMutation(
      () => repository.updateClinicBasics(
        clinicId: appContext.activeMembership.clinicId,
        name: input.name,
        legalName: input.legalName,
        taxId: input.taxId,
        email: input.email,
        phone: input.phone,
        themeId: input.themeId,
      ),
    );
    ref.invalidate(mobileContextControllerProvider);
  }

  Future<void> _openProfileForm() async {
    final appContext = await ref.read(mobileContextControllerProvider.future);
    if (appContext == null || !mounted) return;
    final name = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => _ProfileSheet(name: appContext.user.displayName),
    );
    final repository = ref.read(businessRepositoryProvider);
    if (name == null || repository == null) return;
    await _withMutation(() => repository.updateProfileName(name));
    ref.invalidate(mobileContextControllerProvider);
  }

  Future<void> _openPasswordForm() async {
    final repository = ref.read(businessRepositoryProvider);
    if (repository == null || !mounted) return;
    final password = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => const _PasswordSheet(),
    );
    if (password == null) return;
    await _withMutation(() => repository.updatePassword(password));
  }
}

class _Fab extends StatelessWidget {
  const _Fab({
    required this.label,
    required this.icon,
    required this.onPressed,
  });

  final String label;
  final IconData icon;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return FloatingActionButton.extended(
      onPressed: onPressed,
      backgroundColor: covetPrimary,
      foregroundColor: Colors.white,
      icon: Icon(icon),
      label: Text(label),
    );
  }
}

class _MetricGrid extends StatelessWidget {
  const _MetricGrid({required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return GridView.count(
      crossAxisCount: 2,
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      crossAxisSpacing: 10,
      mainAxisSpacing: 10,
      childAspectRatio: 1.55,
      children: children,
    );
  }
}

class _SearchAndFilter extends StatelessWidget {
  const _SearchAndFilter({
    required this.search,
    required this.filter,
    required this.filters,
    required this.refreshing,
    required this.onFilterChanged,
  });

  final TextEditingController search;
  final String filter;
  final List<_FilterOption> filters;
  final bool refreshing;
  final ValueChanged<String> onFilterChanged;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          children: [
            TextField(
              controller: search,
              decoration: const InputDecoration(
                prefixIcon: Icon(Icons.search),
                hintText: 'Buscar neste módulo',
              ),
            ),
            if (filters.length > 1) ...[
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final option in filters)
                    ChoiceChip(
                      label: Text(option.label),
                      selected: filter == option.value,
                      selectedColor: covetPrimary,
                      labelStyle: TextStyle(
                        color: filter == option.value
                            ? Colors.white
                            : covetPrimaryDark,
                        fontWeight: FontWeight.w800,
                      ),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(8),
                      ),
                      onSelected: (_) => onFilterChanged(option.value),
                    ),
                ],
              ),
            ],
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

class _CatalogCard extends StatelessWidget {
  const _CatalogCard({
    required this.item,
    required this.canManage,
    required this.onEdit,
    required this.onToggle,
  });

  final CatalogItemRecord item;
  final bool canManage;
  final VoidCallback onEdit;
  final VoidCallback onToggle;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    item.name,
                    style: const TextStyle(
                      color: covetInk,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                ),
                StatusPill(label: item.statusLabel),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              '${item.kindLabel} · ${clinical.formatCurrency(item.salePrice)}',
              style: const TextStyle(
                color: covetMuted,
                fontWeight: FontWeight.w700,
              ),
            ),
            if (item.trackStock) ...[
              const SizedBox(height: 6),
              Text(
                'Estoque: ${item.currentStock.toStringAsFixed(3)} ${item.unit}',
                style: const TextStyle(
                  color: covetInk,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
            if (canManage) ...[
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: onEdit,
                      child: const Text('Editar'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: OutlinedButton(
                      onPressed: onToggle,
                      child: Text(item.isActive ? 'Inativar' : 'Reativar'),
                    ),
                  ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _StockItemCard extends StatelessWidget {
  const _StockItemCard({required this.item});

  final CatalogItemRecord item;

  @override
  Widget build(BuildContext context) {
    final low = item.currentStock <= 0;
    return Card(
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        leading: Icon(
          low ? Icons.warning_amber_outlined : Icons.inventory_2_outlined,
          color: low ? covetDanger : covetPrimary,
        ),
        title: Text(item.name,
            style: const TextStyle(fontWeight: FontWeight.w900)),
        subtitle: Text('${item.sku ?? item.kindLabel} · ${item.unit}'),
        trailing: Text(
          item.currentStock.toStringAsFixed(3),
          style: TextStyle(
            color: low ? covetDanger : covetInk,
            fontWeight: FontWeight.w900,
          ),
        ),
      ),
    );
  }
}

class _StockMovementCard extends StatelessWidget {
  const _StockMovementCard({required this.movement});

  final StockMovementRecord movement;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(movement.itemName,
                      style: const TextStyle(fontWeight: FontWeight.w900)),
                ),
                StatusPill(label: movement.typeLabel),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              '${movement.quantity.toStringAsFixed(3)} ${movement.unit} · ${clinical.formatDateTimeLabel(movement.createdAt)}',
              style: const TextStyle(
                  color: covetMuted, fontWeight: FontWeight.w700),
            ),
            if ((movement.reason ?? movement.referenceType ?? '')
                .trim()
                .isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text(movement.reason ?? movement.referenceType!),
              ),
          ],
        ),
      ),
    );
  }
}

class _QuoteCard extends StatelessWidget {
  const _QuoteCard({
    required this.quote,
    required this.canWrite,
    required this.canConvert,
    required this.onOpen,
    required this.onStatus,
  });

  final QuoteRecord quote;
  final bool canWrite;
  final bool canConvert;
  final VoidCallback onOpen;
  final ValueChanged<String> onStatus;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    '#${quote.quoteNumber} · ${quote.title}',
                    style: const TextStyle(fontWeight: FontWeight.w900),
                  ),
                ),
                StatusPill(label: quote.statusLabel),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              '${quote.customerName} · ${quote.petName}',
              style: const TextStyle(
                  color: covetMuted, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 8),
            Text(
              clinical.formatCurrency(quote.total),
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    color: covetInk,
                    fontWeight: FontWeight.w900,
                  ),
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: onOpen,
                    child: const Text('Detalhes'),
                  ),
                ),
                if (canWrite && quote.status != 'converted') ...[
                  const SizedBox(width: 10),
                  PopupMenuButton<String>(
                    onSelected: onStatus,
                    itemBuilder: (context) => [
                      const PopupMenuItem(
                          value: 'sent', child: Text('Marcar enviado')),
                      const PopupMenuItem(
                          value: 'approved', child: Text('Aprovar')),
                      if (canConvert)
                        const PopupMenuItem(
                            value: 'converted', child: Text('Converter')),
                      const PopupMenuItem(
                          value: 'rejected', child: Text('Rejeitar')),
                    ],
                    child: const SizedBox(
                      height: 48,
                      width: 48,
                      child: Icon(Icons.more_horiz),
                    ),
                  ),
                ],
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _LoyaltyAccountCard extends StatelessWidget {
  const _LoyaltyAccountCard({required this.account});

  final LoyaltyAccountRecord account;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        leading: const Icon(Icons.stars_outlined, color: covetAccent),
        title: Text(account.customerName,
            style: const TextStyle(fontWeight: FontWeight.w900)),
        subtitle: Text(
          'Acumulado ${account.lifetimeEarned} · resgatado ${account.lifetimeRedeemed}',
        ),
        trailing: Text(
          '${account.pointsBalance} pts',
          style: const TextStyle(fontWeight: FontWeight.w900),
        ),
      ),
    );
  }
}

class _LoyaltyRewardCard extends StatelessWidget {
  const _LoyaltyRewardCard({required this.reward});

  final LoyaltyRewardRecord reward;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        title: Text(reward.name,
            style: const TextStyle(fontWeight: FontWeight.w900)),
        subtitle: Text(
          '${reward.pointsCost} pontos · ${clinical.formatCurrency(reward.discountValue)}',
        ),
        trailing: StatusPill(label: reward.isActive ? 'Ativo' : 'Inativo'),
      ),
    );
  }
}

class _AuditEventCard extends StatelessWidget {
  const _AuditEventCard({required this.event});

  final AuditEventRecord event;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(event.eventType,
                style: const TextStyle(fontWeight: FontWeight.w900)),
            const SizedBox(height: 6),
            Text(
              '${event.entityType} · ${clinical.formatDateTimeLabel(event.createdAt)}',
              style: const TextStyle(
                  color: covetMuted, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 6),
            Text(event.payloadPreview),
          ],
        ),
      ),
    );
  }
}

class _MembershipCard extends StatelessWidget {
  const _MembershipCard({required this.membership});

  final MembershipRecord membership;

  @override
  Widget build(BuildContext context) {
    final email = membership.invitedEmail ?? _shortId(membership.userId);
    return Card(
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        title: Text(email, style: const TextStyle(fontWeight: FontWeight.w900)),
        subtitle: Text('${membership.roleName} · ${membership.roleCode}'),
        trailing: StatusPill(label: membership.statusLabel),
      ),
    );
  }
}

class _InfoPanel extends StatelessWidget {
  const _InfoPanel({
    required this.icon,
    required this.title,
    required this.body,
  });

  final IconData icon;
  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 42,
              height: 42,
              decoration: BoxDecoration(
                color: covetSurfaceAlt,
                borderRadius: BorderRadius.circular(8),
              ),
              child: Icon(icon, color: covetPrimaryDark),
            ),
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
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    body,
                    style: const TextStyle(
                      color: covetMuted,
                      height: 1.35,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _CatalogFormSheet extends StatefulWidget {
  const _CatalogFormSheet({required this.appContext, this.item});

  final MobileAppContext appContext;
  final CatalogItemRecord? item;

  @override
  State<_CatalogFormSheet> createState() => _CatalogFormSheetState();
}

class _CatalogFormSheetState extends State<_CatalogFormSheet> {
  late final _name = TextEditingController(text: widget.item?.name ?? '');
  late final _sku = TextEditingController(text: widget.item?.sku ?? '');
  late final _description =
      TextEditingController(text: widget.item?.description ?? '');
  late final _price = TextEditingController(
      text:
          widget.item == null ? '' : widget.item!.salePrice.toStringAsFixed(2));
  late final _stock = TextEditingController(
      text: widget.item == null
          ? ''
          : widget.item!.currentStock.toStringAsFixed(3));
  late final _unit = TextEditingController(text: widget.item?.unit ?? 'un');
  late var _kind = widget.item?.kind ?? 'product';
  late var _groomingKind = widget.item?.groomingServiceKind ?? 'bath';
  late var _trackStock = widget.item?.trackStock ?? true;

  @override
  void dispose() {
    _name.dispose();
    _sku.dispose();
    _description.dispose();
    _price.dispose();
    _stock.dispose();
    _unit.dispose();
    super.dispose();
  }

  void _submit() {
    Navigator.of(context).pop(
      CatalogItemInput(
        id: widget.item?.id,
        clinicId: widget.appContext.activeMembership.clinicId,
        currentUserId: widget.appContext.user.id,
        name: _name.text,
        kind: _kind,
        groomingServiceKind: _groomingKind,
        sku: _sku.text,
        description: _description.text,
        salePrice: _decimal(_price.text),
        trackStock: _trackStock,
        initialStock: _decimal(_stock.text),
        unit: _unit.text,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return _FormShell(
      title: widget.item == null ? 'Novo item' : 'Editar item',
      children: [
        TextField(
          controller: _name,
          decoration: const InputDecoration(labelText: 'Nome'),
        ),
        const SizedBox(height: 10),
        DropdownButtonFormField<String>(
          initialValue: _kind,
          decoration: const InputDecoration(labelText: 'Tipo'),
          items: const [
            DropdownMenuItem(value: 'product', child: Text('Produto')),
            DropdownMenuItem(value: 'service', child: Text('Serviço')),
            DropdownMenuItem(value: 'grooming', child: Text('Banho e tosa')),
          ],
          onChanged: (value) => setState(() => _kind = value ?? 'product'),
        ),
        if (_kind == 'grooming') ...[
          const SizedBox(height: 10),
          DropdownButtonFormField<String>(
            initialValue: _groomingKind,
            decoration:
                const InputDecoration(labelText: 'Serviço de banho e tosa'),
            items: const [
              DropdownMenuItem(value: 'bath', child: Text('Banho')),
              DropdownMenuItem(value: 'trim', child: Text('Tosa')),
              DropdownMenuItem(value: 'bath_trim', child: Text('Banho e tosa')),
            ],
            onChanged: (value) =>
                setState(() => _groomingKind = value ?? 'bath'),
          ),
        ],
        const SizedBox(height: 10),
        TextField(
            controller: _sku,
            decoration: const InputDecoration(labelText: 'SKU')),
        const SizedBox(height: 10),
        TextField(
          controller: _price,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'Preço de venda'),
        ),
        const SizedBox(height: 10),
        TextField(
            controller: _unit,
            decoration: const InputDecoration(labelText: 'Unidade')),
        if (_kind == 'product') ...[
          const SizedBox(height: 10),
          SwitchListTile(
            value: _trackStock,
            onChanged: (value) => setState(() => _trackStock = value),
            title: const Text('Controlar estoque'),
            contentPadding: EdgeInsets.zero,
          ),
          if (_trackStock)
            TextField(
              controller: _stock,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Saldo atual'),
            ),
        ],
        const SizedBox(height: 10),
        TextField(
          controller: _description,
          minLines: 3,
          maxLines: 5,
          decoration: const InputDecoration(labelText: 'Descrição'),
        ),
        const SizedBox(height: 16),
        FilledButton.icon(
          onPressed: _submit,
          icon: const Icon(Icons.check),
          label: const Text('Salvar'),
        ),
      ],
    );
  }
}

class _StockMovementSheet extends StatefulWidget {
  const _StockMovementSheet({required this.appContext, required this.items});

  final MobileAppContext appContext;
  final List<CatalogItemRecord> items;

  @override
  State<_StockMovementSheet> createState() => _StockMovementSheetState();
}

class _StockMovementSheetState extends State<_StockMovementSheet> {
  String? _itemId;
  String _type = 'in';
  final _quantity = TextEditingController(text: '1');
  final _unitCost = TextEditingController();
  final _reason = TextEditingController();
  final _reference = TextEditingController();

  @override
  void dispose() {
    _quantity.dispose();
    _unitCost.dispose();
    _reason.dispose();
    _reference.dispose();
    super.dispose();
  }

  void _submit() {
    Navigator.of(context).pop(
      StockMovementInput(
        clinicId: widget.appContext.activeMembership.clinicId,
        currentUserId: widget.appContext.user.id,
        catalogItemId: _itemId ?? '',
        movementType: _type,
        quantity: _decimal(_quantity.text),
        unitCost:
            _unitCost.text.trim().isEmpty ? null : _decimal(_unitCost.text),
        reason: _reason.text,
        referenceType: _reference.text,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return _FormShell(
      title: 'Nova movimentação',
      children: [
        DropdownButtonFormField<String>(
          initialValue: _itemId,
          decoration: const InputDecoration(labelText: 'Item'),
          items: [
            for (final item in widget.items)
              DropdownMenuItem(value: item.id, child: Text(item.name)),
          ],
          onChanged: (value) => setState(() => _itemId = value),
        ),
        const SizedBox(height: 10),
        DropdownButtonFormField<String>(
          initialValue: _type,
          decoration: const InputDecoration(labelText: 'Movimento'),
          items: const [
            DropdownMenuItem(value: 'in', child: Text('Entrada')),
            DropdownMenuItem(value: 'out', child: Text('Saída')),
            DropdownMenuItem(value: 'adjustment_plus', child: Text('Ajuste +')),
            DropdownMenuItem(
                value: 'adjustment_minus', child: Text('Ajuste -')),
          ],
          onChanged: (value) => setState(() => _type = value ?? 'in'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _quantity,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'Quantidade'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _unitCost,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'Custo unitário'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _reference,
          decoration: const InputDecoration(labelText: 'Referência'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _reason,
          minLines: 3,
          maxLines: 5,
          decoration: const InputDecoration(labelText: 'Motivo'),
        ),
        const SizedBox(height: 16),
        FilledButton.icon(
          onPressed: _submit,
          icon: const Icon(Icons.check),
          label: const Text('Registrar'),
        ),
      ],
    );
  }
}

class _QuoteFormSheet extends StatefulWidget {
  const _QuoteFormSheet({
    required this.appContext,
    required this.customers,
    required this.pets,
  });

  final MobileAppContext appContext;
  final List<BusinessOption> customers;
  final List<BusinessOption> pets;

  @override
  State<_QuoteFormSheet> createState() => _QuoteFormSheetState();
}

class _QuoteFormSheetState extends State<_QuoteFormSheet> {
  String? _customerId;
  String? _petId;
  final _title = TextEditingController();
  final _notes = TextEditingController();
  final _validityDays = TextEditingController(text: '7');

  List<EntityAutocompleteOption> get _customerOptions => [
        for (final customer in widget.customers)
          EntityAutocompleteOption(
            value: customer.id,
            label: customer.label,
            description: customer.description,
          ),
      ];

  List<EntityAutocompleteOption> get _petOptions => [
        for (final pet in widget.pets)
          EntityAutocompleteOption(
            value: pet.id,
            label: pet.label,
            description: pet.description,
          ),
      ];

  @override
  void dispose() {
    _title.dispose();
    _notes.dispose();
    _validityDays.dispose();
    super.dispose();
  }

  void _submit() {
    if (_customerId == null || _customerId!.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Selecione o cliente.')),
      );
      return;
    }

    final days = int.tryParse(_validityDays.text.trim()) ?? 7;
    if (days < 1) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
            content: Text('A validade precisa ser de pelo menos 1 dia.')),
      );
      return;
    }

    Navigator.of(context).pop(
      QuoteInput(
        clinicId: widget.appContext.activeMembership.clinicId,
        currentUserId: widget.appContext.user.id,
        customerId: _customerId!,
        petId: _petId,
        title: _title.text,
        notes: _notes.text,
        expiresAt: DateTime.now().add(Duration(days: days)),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return _FormShell(
      title: 'Novo orçamento',
      children: [
        EntityAutocompleteField(
          label: 'Cliente',
          hintText: 'Digite o nome do cliente',
          helperText: 'Tutor responsável pelo orçamento.',
          options: _customerOptions,
          selectedValue: _customerId,
          emptyStateText: 'Nenhum cliente encontrado',
          onChanged: (value) => setState(() => _customerId = value?.value),
        ),
        const SizedBox(height: 10),
        EntityAutocompleteField(
          label: 'Pet',
          hintText: 'Digite o nome do pet (opcional)',
          helperText:
              'Campo opcional para orçamento vinculado a um pet específico.',
          options: _petOptions,
          selectedValue: _petId,
          emptyStateText: 'Nenhum pet encontrado',
          onChanged: (value) => setState(() => _petId = value?.value),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _title,
          decoration: const InputDecoration(labelText: 'Título'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _validityDays,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'Validade em dias'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _notes,
          minLines: 3,
          maxLines: 5,
          decoration: const InputDecoration(labelText: 'Observações'),
        ),
        const SizedBox(height: 16),
        FilledButton.icon(
          onPressed: _submit,
          icon: const Icon(Icons.check),
          label: const Text('Criar orçamento'),
        ),
      ],
    );
  }
}

// Mantido por compatibilidade com testes e leituras antigas de detalhe.
// ignore: unused_element
class _QuoteDetailsSheet extends StatelessWidget {
  const _QuoteDetailsSheet({required this.quote, required this.itemsFuture});

  final QuoteRecord quote;
  final Future<List<QuoteItemRecord>> itemsFuture;

  @override
  Widget build(BuildContext context) {
    return _FormShell(
      title: '#${quote.quoteNumber} · ${quote.title}',
      children: [
        _InfoPanel(
          icon: Icons.receipt_long_outlined,
          title: quote.customerName,
          body:
              '${quote.petName}\nTotal ${clinical.formatCurrency(quote.total)} · ${quote.statusLabel}',
        ),
        const SizedBox(height: 14),
        FutureBuilder<List<QuoteItemRecord>>(
          future: itemsFuture,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }
            final items = snapshot.data ?? const <QuoteItemRecord>[];
            if (items.isEmpty) {
              return const _InlineState(
                message:
                    'Este orçamento ainda não possui itens. Use o painel web para compor itens avançados.',
              );
            }
            return Column(
              children: [
                for (final item in items) ...[
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(item.description),
                    subtitle: Text(
                      '${item.quantity.toStringAsFixed(3)} × ${clinical.formatCurrency(item.unitPrice)}',
                    ),
                    trailing: Text(clinical.formatCurrency(item.lineTotal)),
                  ),
                  const Divider(),
                ],
              ],
            );
          },
        ),
      ],
    );
  }
}

class _QuoteDetailsSheetV2 extends StatefulWidget {
  const _QuoteDetailsSheetV2({
    required this.quote,
    required this.appContext,
    required this.catalogItems,
    required this.packages,
    required this.vaccinations,
    required this.detailFuture,
    required this.onAddItem,
    required this.onDeleteItem,
    required this.onExport,
    required this.onShare,
    required this.onAccept,
  });

  final QuoteRecord quote;
  final MobileAppContext appContext;
  final List<CatalogItemRecord> catalogItems;
  final List<BusinessOption> packages;
  final List<BusinessOption> vaccinations;
  final Future<QuoteDetailRecord> detailFuture;
  final Future<void> Function(QuoteItemInput input) onAddItem;
  final Future<void> Function(QuoteItemRecord item) onDeleteItem;
  final Future<void> Function() onExport;
  final Future<void> Function(String channel) onShare;
  final Future<void> Function(_QuoteAcceptanceInput input) onAccept;

  @override
  State<_QuoteDetailsSheetV2> createState() => _QuoteDetailsSheetV2State();
}

class _QuoteDetailsSheetV2State extends State<_QuoteDetailsSheetV2> {
  bool _busy = false;

  bool get _canWrite => widget.appContext.hasPermission('quotes.write');
  bool get _canConvert => widget.appContext.hasPermission('quotes.convert');

  Future<void> _run(Future<void> Function() action) async {
    setState(() => _busy = true);
    try {
      await action();
      if (mounted) Navigator.of(context).pop();
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.toString())));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _openItemSheet(QuoteRecord quote) async {
    final input = await showModalBottomSheet<QuoteItemInput>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => _QuoteItemSheet(
        clinicId: widget.appContext.activeMembership.clinicId,
        quoteId: quote.id,
        catalogItems: widget.catalogItems,
        packages: widget.packages,
        vaccinations: widget.vaccinations,
      ),
    );
    if (input == null) return;
    await _run(() => widget.onAddItem(input));
  }

  Future<void> _deleteItem(QuoteItemRecord item) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Remover item?'),
        content: Text(item.description),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Cancelar'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Remover'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    await _run(() => widget.onDeleteItem(item));
  }

  Future<void> _openAcceptance() async {
    final input = await showModalBottomSheet<_QuoteAcceptanceInput>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => const _QuoteAcceptanceSheet(),
    );
    if (input == null) return;
    await _run(() => widget.onAccept(input));
  }

  @override
  Widget build(BuildContext context) {
    return _FormShell(
      title: '#${widget.quote.quoteNumber} · ${widget.quote.title}',
      children: [
        FutureBuilder<QuoteDetailRecord>(
          future: widget.detailFuture,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }
            final detail = snapshot.data;
            if (detail == null) {
              return const _InlineState(
                message: 'Não foi possível carregar o orçamento.',
              );
            }
            final quote = detail.quote;
            final canEditComposition = _canWrite && quote.status == 'draft';
            final canShare = _canWrite || _canConvert;
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                _InfoPanel(
                  icon: Icons.receipt_long_outlined,
                  title: quote.customerName,
                  body:
                      '${quote.petName}\n${quote.statusLabel} · ${clinical.formatCurrency(quote.total)}',
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    ActionChip(
                      avatar: const Icon(Icons.picture_as_pdf_outlined),
                      label: const Text('PDF'),
                      onPressed: _busy ? null : () => _run(widget.onExport),
                    ),
                    if (canShare)
                      ActionChip(
                        avatar: const Icon(Icons.mail_outline),
                        label: const Text('E-mail'),
                        onPressed: _busy
                            ? null
                            : () => _run(() => widget.onShare('email')),
                      ),
                    if (canShare)
                      ActionChip(
                        avatar: const Icon(Icons.chat_outlined),
                        label: const Text('WhatsApp'),
                        onPressed: _busy
                            ? null
                            : () => _run(() => widget.onShare('whatsapp')),
                      ),
                    if ((_canWrite || _canConvert) &&
                        quote.status != 'converted' &&
                        quote.status != 'rejected' &&
                        detail.acceptance == null)
                      ActionChip(
                        avatar: const Icon(Icons.draw_outlined),
                        label: const Text('Aceite'),
                        onPressed: _busy ? null : _openAcceptance,
                      ),
                  ],
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    const Expanded(child: SectionHeader(title: 'Itens')),
                    if (canEditComposition)
                      TextButton.icon(
                        onPressed: _busy ? null : () => _openItemSheet(quote),
                        icon: const Icon(Icons.add),
                        label: const Text('Adicionar'),
                      ),
                  ],
                ),
                const SizedBox(height: 8),
                if (detail.items.isEmpty)
                  const _InlineState(
                    message: 'Este orçamento ainda não possui itens.',
                  )
                else
                  for (final item in detail.items) ...[
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(item.description),
                      subtitle: Text(
                        '${quoteItemTypeLabel(item.itemType)} · ${item.quantity.toStringAsFixed(3)} × ${clinical.formatCurrency(item.unitPrice)}',
                      ),
                      trailing: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(clinical.formatCurrency(item.lineTotal)),
                          if (canEditComposition)
                            IconButton(
                              onPressed: _busy ? null : () => _deleteItem(item),
                              icon: const Icon(Icons.delete_outline),
                            ),
                        ],
                      ),
                    ),
                    const Divider(),
                  ],
                const SizedBox(height: 12),
                _InfoPanel(
                  icon: Icons.calculate_outlined,
                  title: 'Totais',
                  body:
                      'Subtotal ${clinical.formatCurrency(quote.subtotal)}\nDescontos ${clinical.formatCurrency(quote.discountTotal + quote.loyaltyDiscount)}\nTotal ${clinical.formatCurrency(quote.total)}',
                ),
                if (detail.acceptance != null) ...[
                  const SizedBox(height: 10),
                  _InfoPanel(
                    icon: Icons.verified_outlined,
                    title: 'Aceito por ${detail.acceptance!.signerName}',
                    body:
                        '${clinical.formatDateTimeLabel(detail.acceptance!.acceptedAt)}${detail.acceptance!.deviceLabel == null ? '' : '\n${detail.acceptance!.deviceLabel}'}',
                  ),
                ],
                if (detail.shares.isNotEmpty) ...[
                  const SizedBox(height: 16),
                  const SectionHeader(title: 'Envios'),
                  const SizedBox(height: 8),
                  for (final share in detail.shares.take(5))
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: Icon(
                        share.channel == 'whatsapp'
                            ? Icons.chat_outlined
                            : Icons.mail_outline,
                      ),
                      title: Text(share.recipient ?? share.channel),
                      subtitle: Text(
                        '${share.deliveryStatus} · ${clinical.formatDateTimeLabel(share.sentAt)}',
                      ),
                    ),
                ],
              ],
            );
          },
        ),
      ],
    );
  }
}

class _QuoteItemSheet extends StatefulWidget {
  const _QuoteItemSheet({
    required this.clinicId,
    required this.quoteId,
    required this.catalogItems,
    required this.packages,
    required this.vaccinations,
  });

  final String clinicId;
  final String quoteId;
  final List<CatalogItemRecord> catalogItems;
  final List<BusinessOption> packages;
  final List<BusinessOption> vaccinations;

  @override
  State<_QuoteItemSheet> createState() => _QuoteItemSheetState();
}

class _QuoteItemSheetState extends State<_QuoteItemSheet> {
  String _itemType = 'service';
  String? _catalogItemId;
  String? _packageId;
  String? _vaccinationId;
  final _description = TextEditingController();
  final _quantity = TextEditingController(text: '1');
  final _unitPrice = TextEditingController(text: '0');
  final _discount = TextEditingController(text: '0');

  @override
  void dispose() {
    _description.dispose();
    _quantity.dispose();
    _unitPrice.dispose();
    _discount.dispose();
    super.dispose();
  }

  List<EntityAutocompleteOption> get _catalogOptions => [
        for (final item in widget.catalogItems.where((item) =>
            (_itemType == 'product' && item.kind == 'product') ||
            (_itemType == 'service' && item.kind == 'service') ||
            (_itemType == 'grooming' && item.kind == 'grooming')))
          EntityAutocompleteOption(
            value: item.id,
            label: item.name,
            description:
                '${item.kindLabel} · ${clinical.formatCurrency(item.salePrice)}',
          ),
      ];

  List<EntityAutocompleteOption> get _packageOptions => [
        for (final item in widget.packages)
          EntityAutocompleteOption(
            value: item.id,
            label: item.label,
            description: item.description,
          ),
      ];

  List<EntityAutocompleteOption> get _vaccinationOptions => [
        for (final item in widget.vaccinations)
          EntityAutocompleteOption(
            value: item.id,
            label: item.label,
            description: item.description,
          ),
      ];

  void _submit() {
    Navigator.of(context).pop(
      QuoteItemInput(
        clinicId: widget.clinicId,
        quoteId: widget.quoteId,
        itemType: _itemType,
        catalogItemId: _catalogItemId,
        packageId: _packageId,
        vaccinationId: _vaccinationId,
        description: _description.text,
        quantity: _decimal(_quantity.text),
        unitPrice: _decimal(_unitPrice.text),
        itemDiscount: _decimal(_discount.text),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return _FormShell(
      title: 'Adicionar item',
      children: [
        DropdownButtonFormField<String>(
          initialValue: _itemType,
          decoration: const InputDecoration(labelText: 'Tipo'),
          items: const [
            DropdownMenuItem(value: 'product', child: Text('Produto')),
            DropdownMenuItem(value: 'service', child: Text('Serviço')),
            DropdownMenuItem(value: 'grooming', child: Text('Banho e tosa')),
            DropdownMenuItem(value: 'package', child: Text('Pacote')),
            DropdownMenuItem(value: 'vaccine', child: Text('Vacina')),
            DropdownMenuItem(value: 'reward', child: Text('Fidelidade')),
          ],
          onChanged: (value) => setState(() {
            _itemType = value ?? 'service';
            _catalogItemId = null;
            _packageId = null;
            _vaccinationId = null;
          }),
        ),
        const SizedBox(height: 10),
        if (_itemType == 'product' ||
            _itemType == 'service' ||
            _itemType == 'grooming')
          EntityAutocompleteField(
            label: 'Catálogo',
            hintText: 'Selecione produto ou serviço',
            helperText: 'O vínculo mantém as mesmas regras do painel web.',
            options: _catalogOptions,
            selectedValue: _catalogItemId,
            emptyStateText: 'Nenhum item encontrado',
            onChanged: (value) {
              final selected = widget.catalogItems
                  .where((item) => item.id == value?.value)
                  .firstOrNull;
              setState(() {
                _catalogItemId = value?.value;
                if (selected != null) {
                  _description.text = selected.name;
                  _unitPrice.text = selected.salePrice.toStringAsFixed(2);
                }
              });
            },
          )
        else if (_itemType == 'package')
          EntityAutocompleteField(
            label: 'Pacote',
            hintText: 'Selecione o pacote',
            helperText: 'Pacote comercial vinculado ao orçamento.',
            options: _packageOptions,
            selectedValue: _packageId,
            emptyStateText: 'Nenhum pacote encontrado',
            onChanged: (value) => setState(() {
              _packageId = value?.value;
              if (value != null) _description.text = value.label;
            }),
          )
        else if (_itemType == 'vaccine')
          EntityAutocompleteField(
            label: 'Vacina',
            hintText: 'Selecione a vacina',
            helperText: 'Vacina vinculada ao pet/cliente.',
            options: _vaccinationOptions,
            selectedValue: _vaccinationId,
            emptyStateText: 'Nenhuma vacina encontrada',
            onChanged: (value) => setState(() {
              _vaccinationId = value?.value;
              if (value != null) _description.text = value.label;
            }),
          ),
        const SizedBox(height: 10),
        TextField(
          controller: _description,
          decoration: const InputDecoration(labelText: 'Descrição'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _quantity,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'Quantidade'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _unitPrice,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'Valor unitário'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _discount,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'Desconto do item'),
        ),
        const SizedBox(height: 16),
        FilledButton.icon(
          onPressed: _submit,
          icon: const Icon(Icons.check),
          label: const Text('Adicionar'),
        ),
      ],
    );
  }
}

class _QuoteAcceptanceInput {
  const _QuoteAcceptanceInput({
    required this.signerName,
    required this.signatureSvg,
    this.signerDocument,
  });

  final String signerName;
  final String signatureSvg;
  final String? signerDocument;
}

class _QuoteAcceptanceSheet extends StatefulWidget {
  const _QuoteAcceptanceSheet();

  @override
  State<_QuoteAcceptanceSheet> createState() => _QuoteAcceptanceSheetState();
}

class _QuoteAcceptanceSheetState extends State<_QuoteAcceptanceSheet> {
  final _name = TextEditingController();
  final _document = TextEditingController();
  final _points = <Offset>[];

  @override
  void dispose() {
    _name.dispose();
    _document.dispose();
    super.dispose();
  }

  void _submit() {
    if (_name.text.trim().length < 2 || _points.length < 3) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Informe o nome e assine na tela.')),
      );
      return;
    }

    Navigator.of(context).pop(
      _QuoteAcceptanceInput(
        signerName: _name.text.trim(),
        signerDocument:
            _document.text.trim().isEmpty ? null : _document.text.trim(),
        signatureSvg: _signatureSvg(_points),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return _FormShell(
      title: 'Aceite presencial',
      children: [
        TextField(
          controller: _name,
          decoration: const InputDecoration(labelText: 'Nome do assinante'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _document,
          decoration: const InputDecoration(labelText: 'Documento'),
        ),
        const SizedBox(height: 12),
        Container(
          height: 180,
          decoration: BoxDecoration(
            border: Border.all(color: covetLine),
            borderRadius: BorderRadius.circular(8),
            color: Colors.white,
          ),
          child: GestureDetector(
            onPanUpdate: (details) {
              setState(() => _points.add(details.localPosition));
            },
            child: CustomPaint(
              painter: _SignaturePainter(_points),
              child: const SizedBox.expand(),
            ),
          ),
        ),
        TextButton.icon(
          onPressed: () => setState(_points.clear),
          icon: const Icon(Icons.refresh),
          label: const Text('Limpar assinatura'),
        ),
        const SizedBox(height: 12),
        FilledButton.icon(
          onPressed: _submit,
          icon: const Icon(Icons.verified_outlined),
          label: const Text('Registrar aceite'),
        ),
      ],
    );
  }
}

class _SignaturePainter extends CustomPainter {
  const _SignaturePainter(this.points);

  final List<Offset> points;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = covetInk
      ..strokeWidth = 2.6
      ..strokeCap = StrokeCap.round;
    for (var index = 0; index < points.length - 1; index += 1) {
      canvas.drawLine(points[index], points[index + 1], paint);
    }
  }

  @override
  bool shouldRepaint(covariant _SignaturePainter oldDelegate) {
    return oldDelegate.points != points;
  }
}

String _signatureSvg(List<Offset> points) {
  final path = points
      .map((point) =>
          '${point.dx.toStringAsFixed(1)},${point.dy.toStringAsFixed(1)}')
      .join(' ');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><polyline points="$path" fill="none" stroke="#111827" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}

class _ReasonSheet extends StatefulWidget {
  const _ReasonSheet();

  @override
  State<_ReasonSheet> createState() => _ReasonSheetState();
}

class _ReasonSheetState extends State<_ReasonSheet> {
  final _reason = TextEditingController();

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return _FormShell(
      title: 'Motivo da rejeição',
      children: [
        TextField(
          controller: _reason,
          minLines: 3,
          maxLines: 5,
          decoration: const InputDecoration(labelText: 'Motivo'),
        ),
        const SizedBox(height: 16),
        FilledButton(
          onPressed: () => Navigator.of(context).pop(_reason.text),
          child: const Text('Confirmar'),
        ),
      ],
    );
  }
}

class _LoyaltyAdjustSheet extends StatefulWidget {
  const _LoyaltyAdjustSheet({required this.customers});

  final List<BusinessOption> customers;

  @override
  State<_LoyaltyAdjustSheet> createState() => _LoyaltyAdjustSheetState();
}

class _LoyaltyAdjustSheetState extends State<_LoyaltyAdjustSheet> {
  String? _customerId;
  final _points = TextEditingController();
  final _reason = TextEditingController();

  List<EntityAutocompleteOption> get _customerOptions => [
        for (final customer in widget.customers)
          EntityAutocompleteOption(
            value: customer.id,
            label: customer.label,
            description: customer.description,
          ),
      ];

  @override
  void dispose() {
    _points.dispose();
    _reason.dispose();
    super.dispose();
  }

  void _submit() {
    if (_customerId == null || _customerId!.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Selecione o cliente.')),
      );
      return;
    }

    final points = int.tryParse(_points.text.trim()) ?? 0;
    if (points == 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
            content: Text('Informe um valor de pontos diferente de zero.')),
      );
      return;
    }

    Navigator.of(context).pop(
      _LoyaltyAdjustInput(
        customerId: _customerId!,
        points: points,
        reason: _reason.text,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return _FormShell(
      title: 'Crédito manual',
      children: [
        EntityAutocompleteField(
          label: 'Cliente',
          hintText: 'Digite o nome do cliente',
          helperText: 'Tutor que receberá o ajuste de pontos.',
          options: _customerOptions,
          selectedValue: _customerId,
          emptyStateText: 'Nenhum cliente encontrado',
          onChanged: (value) => setState(() => _customerId = value?.value),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _points,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'Pontos'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _reason,
          minLines: 3,
          maxLines: 5,
          decoration: const InputDecoration(labelText: 'Motivo'),
        ),
        const SizedBox(height: 16),
        FilledButton.icon(
          onPressed: _submit,
          icon: const Icon(Icons.check),
          label: const Text('Adicionar pontos'),
        ),
      ],
    );
  }
}

class _ClinicSettingsSheet extends StatefulWidget {
  const _ClinicSettingsSheet({required this.clinic});

  final ClinicSettingsRecord clinic;

  @override
  State<_ClinicSettingsSheet> createState() => _ClinicSettingsSheetState();
}

class _ClinicSettingsSheetState extends State<_ClinicSettingsSheet> {
  late final _name = TextEditingController(text: widget.clinic.name);
  late final _legalName =
      TextEditingController(text: widget.clinic.legalName ?? '');
  late final _taxId = TextEditingController(text: widget.clinic.taxId ?? '');
  late final _email = TextEditingController(text: widget.clinic.email ?? '');
  late final _phone = TextEditingController(text: widget.clinic.phone ?? '');
  late var _themeId = widget.clinic.themeId;

  @override
  void dispose() {
    _name.dispose();
    _legalName.dispose();
    _taxId.dispose();
    _email.dispose();
    _phone.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return _FormShell(
      title: 'Dados da clínica',
      children: [
        TextField(
          controller: _name,
          decoration: const InputDecoration(labelText: 'Nome da clínica'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _legalName,
          decoration: const InputDecoration(labelText: 'Razão social'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _taxId,
          decoration: const InputDecoration(labelText: 'CNPJ/CPF'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _email,
          keyboardType: TextInputType.emailAddress,
          decoration: const InputDecoration(labelText: 'E-mail'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _phone,
          decoration: const InputDecoration(labelText: 'Telefone'),
        ),
        const SizedBox(height: 10),
        DropdownButtonFormField<String>(
          initialValue: _themeId,
          decoration: const InputDecoration(labelText: 'Tema'),
          items: const [
            DropdownMenuItem(value: 'oceano', child: Text('Oceano')),
            DropdownMenuItem(value: 'esmeralda', child: Text('Esmeralda')),
            DropdownMenuItem(value: 'terracota', child: Text('Terracota')),
            DropdownMenuItem(value: 'grafite', child: Text('Grafite')),
            DropdownMenuItem(value: 'lagoa', child: Text('Lagoa')),
          ],
          onChanged: (value) => setState(() => _themeId = value ?? 'oceano'),
        ),
        const SizedBox(height: 16),
        FilledButton.icon(
          onPressed: () => Navigator.of(context).pop(
            ClinicSettingsRecord(
              id: widget.clinic.id,
              name: _name.text,
              legalName: _legalName.text,
              taxId: _taxId.text,
              email: _email.text,
              phone: _phone.text,
              themeId: _themeId,
              timezone: widget.clinic.timezone,
              isActive: widget.clinic.isActive,
            ),
          ),
          icon: const Icon(Icons.check),
          label: const Text('Salvar'),
        ),
      ],
    );
  }
}

class _ProfileSheet extends StatefulWidget {
  const _ProfileSheet({required this.name});

  final String name;

  @override
  State<_ProfileSheet> createState() => _ProfileSheetState();
}

class _ProfileSheetState extends State<_ProfileSheet> {
  late final _name = TextEditingController(text: widget.name);

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return _FormShell(
      title: 'Meu perfil',
      children: [
        TextField(
          controller: _name,
          decoration: const InputDecoration(labelText: 'Nome'),
        ),
        const SizedBox(height: 16),
        FilledButton(
          onPressed: () => Navigator.of(context).pop(_name.text),
          child: const Text('Salvar'),
        ),
      ],
    );
  }
}

class _PasswordSheet extends StatefulWidget {
  const _PasswordSheet();

  @override
  State<_PasswordSheet> createState() => _PasswordSheetState();
}

class _PasswordSheetState extends State<_PasswordSheet> {
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  String? _error;

  @override
  void dispose() {
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  void _submit() {
    if (_password.text != _confirm.text) {
      setState(() => _error = 'A confirmação da senha não confere.');
      return;
    }
    Navigator.of(context).pop(_password.text);
  }

  @override
  Widget build(BuildContext context) {
    return _FormShell(
      title: 'Alterar senha',
      children: [
        if (_error != null) ...[
          Text(_error!, style: const TextStyle(color: covetDanger)),
          const SizedBox(height: 10),
        ],
        TextField(
          controller: _password,
          obscureText: true,
          decoration: const InputDecoration(labelText: 'Nova senha'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _confirm,
          obscureText: true,
          decoration: const InputDecoration(labelText: 'Confirmar senha'),
        ),
        const SizedBox(height: 16),
        FilledButton(onPressed: _submit, child: const Text('Alterar senha')),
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
      minChildSize: 0.42,
      builder: (context, controller) => Material(
        color: covetSurface,
        child: ListView(
          controller: controller,
          padding: EdgeInsets.fromLTRB(
            16,
            14,
            16,
            MediaQuery.of(context).viewInsets.bottom + 24,
          ),
          children: [
            Center(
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
            Text(
              title,
              style: Theme.of(context)
                  .textTheme
                  .headlineSmall
                  ?.copyWith(fontWeight: FontWeight.w900),
            ),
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
        child: Text(
          message,
          style: const TextStyle(
            color: covetMuted,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
    );
  }
}

class _StockData {
  const _StockData({required this.items, required this.movements});

  final List<CatalogItemRecord> items;
  final List<StockMovementRecord> movements;
}

class _LoyaltyData {
  const _LoyaltyData({
    required this.rules,
    required this.rewards,
    required this.accounts,
  });

  final List<LoyaltyRuleRecord> rules;
  final List<LoyaltyRewardRecord> rewards;
  final List<LoyaltyAccountRecord> accounts;
}

class _LoyaltyAdjustInput {
  const _LoyaltyAdjustInput({
    required this.customerId,
    required this.points,
    this.reason,
  });

  final String customerId;
  final int points;
  final String? reason;
}

class _GuideSection {
  const _GuideSection({
    required this.icon,
    required this.title,
    required this.body,
  });

  final IconData icon;
  final String title;
  final String body;
}

class _FilterOption {
  const _FilterOption(this.value, this.label);

  final String value;
  final String label;
}

const _guideSections = [
  _GuideSection(
    icon: Icons.search,
    title: 'Busca global',
    body:
        'Use a busca no topo para encontrar clientes, pets, agendamentos e registros operacionais da clínica ativa.',
  ),
  _GuideSection(
    icon: Icons.verified_user_outlined,
    title: 'Permissões',
    body:
        'Cada área respeita o mesmo perfil do painel web. Se uma ação não aparecer, seu papel atual não possui aquela capability.',
  ),
  _GuideSection(
    icon: Icons.sync,
    title: 'Dados atualizados',
    body:
        'Puxe a tela para baixo para atualizar. As listas usam Supabase com RLS, sempre filtradas pela clínica ativa.',
  ),
  _GuideSection(
    icon: Icons.battery_saver_outlined,
    title: 'Uso eficiente',
    body:
        'O app evita sincronização global. Ele carrega dados sob demanda e mantém as telas leves para reduzir travamentos e consumo de bateria.',
  ),
];

double _decimal(String value) {
  return double.tryParse(value.replaceAll(',', '.').trim()) ?? 0;
}

String _shortId(String value) {
  if (value.length <= 8) return value;
  return '${value.substring(0, 8)}...';
}
