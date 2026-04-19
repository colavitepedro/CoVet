import 'package:supabase_flutter/supabase_flutter.dart';

import '../models/business_models.dart';

class BusinessRepository {
  const BusinessRepository(this.supabase);

  final SupabaseClient supabase;

  Future<List<BusinessOption>> loadCustomerOptions(String clinicId) async {
    final rows = await supabase
        .from('customers')
        .select('id, full_name, phone, email')
        .eq('clinic_id', clinicId)
        .eq('is_active', true)
        .order('full_name', ascending: true)
        .limit(500);

    return rows
        .whereType<Map<String, dynamic>>()
        .map(BusinessOption.fromCustomer)
        .toList();
  }

  Future<List<BusinessOption>> loadPetOptions(String clinicId) async {
    final rows = await supabase
        .from('pets')
        .select('id, name, customers(full_name)')
        .eq('clinic_id', clinicId)
        .eq('is_active', true)
        .order('name', ascending: true)
        .limit(500);

    return rows
        .whereType<Map<String, dynamic>>()
        .map(BusinessOption.fromPet)
        .toList();
  }

  Future<List<CatalogItemRecord>> loadCatalogItems(String clinicId) async {
    final rows = await supabase
        .from('catalog_items')
        .select(
          'id, kind, grooming_service_kind, sku, name, description, sale_price, track_stock, current_stock, unit, is_active',
        )
        .eq('clinic_id', clinicId)
        .order('name', ascending: true)
        .limit(1000);

    return rows
        .whereType<Map<String, dynamic>>()
        .map(CatalogItemRecord.fromSupabase)
        .toList();
  }

  Future<List<BusinessOption>> loadPackageOptions(String clinicId) async {
    final rows = await supabase
        .from('packages')
        .select('id, code, name, description, total_price, is_active')
        .eq('clinic_id', clinicId)
        .eq('is_active', true)
        .order('name', ascending: true)
        .limit(300);

    return rows.whereType<Map<String, dynamic>>().map((row) {
      final code = nullableText(row['code']);
      final price = numberValue(row['total_price']);
      return BusinessOption(
        id: textValue(row['id']),
        label: textValue(row['name'], fallback: 'Pacote'),
        description:
            '${code == null ? 'Pacote' : 'Código $code'} · ${price.toStringAsFixed(2)}',
      );
    }).toList();
  }

  Future<List<BusinessOption>> loadVaccinationOptions(String clinicId) async {
    final rows = await supabase
        .from('vaccinations')
        .select(
            'id, vaccine_name, dose, status, pets!vaccinations_pet_clinic_fk(name)')
        .eq('clinic_id', clinicId)
        .order('created_at', ascending: false)
        .limit(300);

    return rows.whereType<Map<String, dynamic>>().map((row) {
      final dose = nullableText(row['dose']);
      return BusinessOption(
        id: textValue(row['id']),
        label: textValue(row['vaccine_name'], fallback: 'Vacina'),
        description: [
          relationText(row['pets'], 'name', fallback: 'Pet não informado'),
          if (dose != null) dose,
          textValue(row['status'], fallback: 'scheduled'),
        ].join(' · '),
      );
    }).toList();
  }

  Future<void> saveCatalogItem(CatalogItemInput input) async {
    final name = input.name.trim();
    if (name.length < 2) {
      throw const BusinessRepositoryException('Informe o nome do item.');
    }
    if (input.salePrice < 0) {
      throw const BusinessRepositoryException('Preço de venda inválido.');
    }
    if (input.initialStock < 0) {
      throw const BusinessRepositoryException('Estoque inicial inválido.');
    }

    final isGrooming = input.kind == 'grooming';
    final tracksStock = input.kind == 'product' && input.trackStock;
    final payload = {
      'kind': input.kind,
      'grooming_service_kind':
          isGrooming ? input.groomingServiceKind ?? 'bath' : null,
      'sku': _blankToNull(input.sku),
      'name': name,
      'description': _blankToNull(input.description),
      'sale_price': input.salePrice,
      'track_stock': tracksStock,
      'current_stock': tracksStock ? input.initialStock : 0,
      'unit': _blankToNull(input.unit) ?? 'un',
    };

    if (input.id == null) {
      await supabase.from('catalog_items').insert({
        'clinic_id': input.clinicId,
        'created_by': input.currentUserId,
        ...payload,
      });
      return;
    }

    await supabase
        .from('catalog_items')
        .update(payload)
        .eq('clinic_id', input.clinicId)
        .eq('id', input.id!);
  }

  Future<void> setCatalogItemActive({
    required String clinicId,
    required String itemId,
    required bool isActive,
  }) async {
    await supabase
        .from('catalog_items')
        .update({'is_active': isActive})
        .eq('clinic_id', clinicId)
        .eq('id', itemId);
  }

  Future<List<StockMovementRecord>> loadStockMovements(String clinicId) async {
    final rows = await supabase
        .from('stock_movements')
        .select(
          'id, movement_type, quantity, unit_cost, reason, reference_type, created_at, catalog_items(name, kind, unit)',
        )
        .eq('clinic_id', clinicId)
        .order('created_at', ascending: false)
        .limit(250);

    return rows
        .whereType<Map<String, dynamic>>()
        .map(StockMovementRecord.fromSupabase)
        .toList();
  }

  Future<void> createStockMovement(StockMovementInput input) async {
    if (input.catalogItemId.trim().isEmpty) {
      throw const BusinessRepositoryException('Selecione o item.');
    }
    if (input.quantity <= 0) {
      throw const BusinessRepositoryException('Informe uma quantidade válida.');
    }
    if (input.unitCost != null && input.unitCost! < 0) {
      throw const BusinessRepositoryException('Custo unitário inválido.');
    }

    await supabase.from('stock_movements').insert({
      'clinic_id': input.clinicId,
      'catalog_item_id': input.catalogItemId,
      'movement_type': input.movementType,
      'quantity': input.quantity,
      'unit_cost': input.unitCost,
      'reason': _blankToNull(input.reason),
      'reference_type': _blankToNull(input.referenceType),
      'created_by': input.currentUserId,
    });
  }

  Future<List<QuoteRecord>> loadQuotes(String clinicId) async {
    final rows = await supabase
        .from('quotes')
        .select(
          'id, quote_number, title, customer_id, pet_id, status, subtotal, discount_total, loyalty_discount, total, notes, expires_at, rejection_reason, created_at, customers(full_name), pets!quotes_pet_clinic_fk(name)',
        )
        .eq('clinic_id', clinicId)
        .order('created_at', ascending: false)
        .limit(300);

    return rows
        .whereType<Map<String, dynamic>>()
        .map(QuoteRecord.fromSupabase)
        .toList();
  }

  Future<List<QuoteItemRecord>> loadQuoteItems({
    required String clinicId,
    required String quoteId,
  }) async {
    final rows = await supabase
        .from('quote_items')
        .select(
          'id, item_type, catalog_item_id, package_id, vaccination_id, description, quantity, unit_price, item_discount, line_total',
        )
        .eq('clinic_id', clinicId)
        .eq('quote_id', quoteId)
        .order('created_at', ascending: true);

    return rows
        .whereType<Map<String, dynamic>>()
        .map(QuoteItemRecord.fromSupabase)
        .toList();
  }

  Future<void> updateQuoteBasics(QuoteInput input, String quoteId) async {
    if (quoteId.trim().isEmpty) {
      throw const BusinessRepositoryException('Orçamento inválido.');
    }
    if (input.customerId.trim().isEmpty) {
      throw const BusinessRepositoryException('Selecione o cliente.');
    }

    await supabase
        .from('quotes')
        .update({
          'customer_id': input.customerId,
          'pet_id': _blankToNull(input.petId),
          'title': _blankToNull(input.title) ?? 'Orçamento mobile',
          'notes': _blankToNull(input.notes),
          'expires_at':
              input.expiresAt == null ? null : isoDate(input.expiresAt!),
        })
        .eq('clinic_id', input.clinicId)
        .eq('id', quoteId);
  }

  Future<void> createQuote(QuoteInput input) async {
    if (input.customerId.trim().isEmpty) {
      throw const BusinessRepositoryException('Selecione o cliente.');
    }

    await supabase.from('quotes').insert({
      'clinic_id': input.clinicId,
      'customer_id': input.customerId,
      'pet_id': _blankToNull(input.petId),
      'title': _blankToNull(input.title) ?? 'Orçamento mobile',
      'notes': _blankToNull(input.notes),
      'expires_at': input.expiresAt == null ? null : isoDate(input.expiresAt!),
      'created_by': input.currentUserId,
    });
  }

  Future<void> saveQuoteItem({
    required QuoteItemInput input,
    required String currentUserId,
  }) async {
    final description = input.description.trim();
    if (description.length < 2) {
      throw const BusinessRepositoryException('Informe a descrição do item.');
    }
    if (input.quantity <= 0) {
      throw const BusinessRepositoryException('Informe uma quantidade válida.');
    }
    if (input.unitPrice < 0 || input.itemDiscount < 0) {
      throw const BusinessRepositoryException(
          'Valores negativos não são válidos.');
    }
    if (input.itemDiscount > input.quantity * input.unitPrice) {
      throw const BusinessRepositoryException(
        'O desconto não pode superar o valor bruto do item.',
      );
    }

    final needsCatalog = input.itemType == 'product' ||
        input.itemType == 'service' ||
        input.itemType == 'grooming';
    final payload = {
      'item_type': input.itemType,
      'catalog_item_id':
          needsCatalog ? _blankToNull(input.catalogItemId) : null,
      'package_id':
          input.itemType == 'package' ? _blankToNull(input.packageId) : null,
      'vaccination_id': input.itemType == 'vaccine'
          ? _blankToNull(input.vaccinationId)
          : null,
      'description': description,
      'quantity': input.quantity,
      'unit_price': input.unitPrice,
      'item_discount': input.itemDiscount,
    };

    if (needsCatalog && payload['catalog_item_id'] == null) {
      throw const BusinessRepositoryException('Selecione o item do catálogo.');
    }
    if (input.itemType == 'package' && payload['package_id'] == null) {
      throw const BusinessRepositoryException('Selecione o pacote.');
    }
    if (input.itemType == 'vaccine' && payload['vaccination_id'] == null) {
      throw const BusinessRepositoryException('Selecione a vacina.');
    }

    if (input.id == null) {
      await supabase.from('quote_items').insert({
        'clinic_id': input.clinicId,
        'quote_id': input.quoteId,
        'created_by': currentUserId,
        ...payload,
      });
      return;
    }

    await supabase
        .from('quote_items')
        .update(payload)
        .eq('clinic_id', input.clinicId)
        .eq('quote_id', input.quoteId)
        .eq('id', input.id!);
  }

  Future<void> deleteQuoteItem({
    required String clinicId,
    required String quoteId,
    required String itemId,
  }) async {
    await supabase
        .from('quote_items')
        .delete()
        .eq('clinic_id', clinicId)
        .eq('quote_id', quoteId)
        .eq('id', itemId);
  }

  Future<void> deleteQuote({
    required String clinicId,
    required String quoteId,
  }) async {
    await supabase
        .from('quotes')
        .delete()
        .eq('clinic_id', clinicId)
        .eq('id', quoteId);
  }

  Future<void> updateQuoteStatus({
    required String clinicId,
    required String quoteId,
    required String status,
    String? rejectionReason,
  }) async {
    if (status == 'rejected' &&
        (rejectionReason == null || rejectionReason.trim().length < 3)) {
      throw const BusinessRepositoryException(
        'Informe o motivo da rejeição com pelo menos 3 caracteres.',
      );
    }

    await supabase
        .from('quotes')
        .update({
          'status': status,
          'rejection_reason':
              status == 'rejected' ? rejectionReason?.trim() : null,
        })
        .eq('clinic_id', clinicId)
        .eq('id', quoteId);
  }

  Future<List<LoyaltyRuleRecord>> loadLoyaltyRules(String clinicId) async {
    final rows = await supabase
        .from('loyalty_rules')
        .select(
          'id, name, points_factor, package_multiplier, redeem_percent_cap, redeem_value_per_point, expiration_days, is_active, is_default',
        )
        .eq('clinic_id', clinicId)
        .order('is_default', ascending: false)
        .order('name', ascending: true)
        .limit(200);

    return rows
        .whereType<Map<String, dynamic>>()
        .map(LoyaltyRuleRecord.fromSupabase)
        .toList();
  }

  Future<List<LoyaltyRewardRecord>> loadLoyaltyRewards(String clinicId) async {
    final rows = await supabase
        .from('loyalty_rewards')
        .select('id, name, reward_type, points_cost, discount_value, is_active')
        .eq('clinic_id', clinicId)
        .order('name', ascending: true)
        .limit(200);

    return rows
        .whereType<Map<String, dynamic>>()
        .map(LoyaltyRewardRecord.fromSupabase)
        .toList();
  }

  Future<List<LoyaltyAccountRecord>> loadLoyaltyAccounts(
      String clinicId) async {
    final rows = await supabase
        .from('loyalty_accounts')
        .select(
          'id, points_balance, lifetime_earned, lifetime_redeemed, customers(full_name)',
        )
        .eq('clinic_id', clinicId)
        .order('points_balance', ascending: false)
        .limit(100);

    return rows
        .whereType<Map<String, dynamic>>()
        .map(LoyaltyAccountRecord.fromSupabase)
        .toList();
  }

  Future<void> adjustLoyaltyPoints({
    required String customerId,
    required int points,
    String? reason,
  }) async {
    if (customerId.trim().isEmpty) {
      throw const BusinessRepositoryException('Selecione o cliente.');
    }
    if (points <= 0) {
      throw const BusinessRepositoryException(
          'Os pontos devem ser maiores que zero.');
    }

    await supabase.rpc('adjust_loyalty_points', params: {
      'p_customer_id': customerId,
      'p_points': points,
      'p_reason': _blankToNull(reason),
    });
  }

  Future<FinanceSummary> loadFinanceSummary(String clinicId) async {
    final quotes = await loadQuotes(clinicId);
    var realizedTotal = 0.0;
    var openTotal = 0.0;
    var convertedCount = 0;
    var openCount = 0;

    for (final quote in quotes) {
      if (quote.status == 'converted') {
        convertedCount += 1;
        realizedTotal += quote.total;
      } else if (quote.status != 'rejected') {
        openCount += 1;
        openTotal += quote.total;
      }
    }

    return FinanceSummary(
      realizedTotal: realizedTotal,
      openTotal: openTotal,
      convertedCount: convertedCount,
      openCount: openCount,
      quotes: quotes,
    );
  }

  Future<ReportSummary> loadReportSummary({
    required String clinicId,
    required DateTime start,
  }) async {
    final startIso = start.toUtc().toIso8601String();
    final results = await Future.wait<dynamic>([
      supabase
          .from('appointments')
          .select('id, appointment_type, status')
          .eq('clinic_id', clinicId)
          .gte('scheduled_start', startIso)
          .limit(1000),
      supabase
          .from('quotes')
          .select('id, status, total')
          .eq('clinic_id', clinicId)
          .gte('created_at', startIso)
          .limit(1000),
      supabase
          .from('stock_movements')
          .select('id')
          .eq('clinic_id', clinicId)
          .gte('created_at', startIso)
          .limit(1000),
      supabase
          .from('audit_events')
          .select('id')
          .eq('clinic_id', clinicId)
          .gte('created_at', startIso)
          .limit(1000),
      supabase
          .from('vaccinations')
          .select('id, status, next_due_date')
          .eq('clinic_id', clinicId)
          .limit(1000),
      supabase
          .from('exam_orders')
          .select('id, status')
          .eq('clinic_id', clinicId)
          .gte('created_at', startIso)
          .limit(1000),
      supabase
          .from('customers')
          .select('id')
          .eq('clinic_id', clinicId)
          .eq('is_active', true)
          .limit(1000),
      supabase
          .from('pets')
          .select('id')
          .eq('clinic_id', clinicId)
          .eq('is_active', true)
          .limit(1000),
    ]);
    final appointmentsRows = results[0] as List<dynamic>;
    final quotesRows = results[1] as List<dynamic>;
    final stockRows = results[2] as List<dynamic>;
    final auditRows = results[3] as List<dynamic>;
    final vaccinationsRows = results[4] as List<dynamic>;
    final examsRows = results[5] as List<dynamic>;
    final customersRows = results[6] as List<dynamic>;
    final petsRows = results[7] as List<dynamic>;

    final appointments = appointmentsRows.whereType<Map<String, dynamic>>();
    final quotes = quotesRows.whereType<Map<String, dynamic>>();
    final vaccinations = vaccinationsRows.whereType<Map<String, dynamic>>();
    final exams = examsRows.whereType<Map<String, dynamic>>();
    final today = DateTime.now();

    return ReportSummary(
      appointmentsTotal: appointments.length,
      completedAppointments: appointments
          .where((row) => textValue(row['status']) == 'completed')
          .length,
      scheduledAppointments: appointments
          .where((row) => textValue(row['status']) == 'scheduled')
          .length,
      inProgressAppointments: appointments
          .where((row) => textValue(row['status']) == 'in_progress')
          .length,
      cancelledAppointments: appointments
          .where((row) => textValue(row['status']) == 'cancelled')
          .length,
      clinicalAppointments: appointments
          .where((row) =>
              textValue(row['appointment_type'], fallback: 'consultation') !=
              'grooming')
          .length,
      groomingAppointments: appointments
          .where((row) => textValue(row['appointment_type']) == 'grooming')
          .length,
      convertedRevenue: quotes
          .where((row) => textValue(row['status']) == 'converted')
          .fold<double>(0, (total, row) => total + numberValue(row['total'])),
      quotesTotal: quotes.length,
      openQuotes: quotes.where((row) {
        final status = textValue(row['status']);
        return status == 'draft' || status == 'sent' || status == 'approved';
      }).length,
      convertedQuotes:
          quotes.where((row) => textValue(row['status']) == 'converted').length,
      rejectedQuotes:
          quotes.where((row) => textValue(row['status']) == 'rejected').length,
      vaccinationsTotal: vaccinations.length,
      completedVaccinations: vaccinations
          .where((row) => textValue(row['status']) == 'completed')
          .length,
      overdueVaccinations: vaccinations.where((row) {
        final status = textValue(row['status']);
        final dueDate = parseDateOnly(row['next_due_date']);
        return status != 'completed' &&
            status != 'cancelled' &&
            dueDate != null &&
            !dueDate.isAfter(today);
      }).length,
      examsTotal: exams.length,
      pendingExams: exams.where((row) {
        final status = textValue(row['status']);
        return status == 'requested' ||
            status == 'collected' ||
            status == 'processing';
      }).length,
      completedExams:
          exams.where((row) => textValue(row['status']) == 'completed').length,
      activeCustomers: customersRows.length,
      activePets: petsRows.length,
      stockMovements: stockRows.length,
      auditEvents: auditRows.length,
    );
  }

  Future<List<AuditEventRecord>> loadAuditEvents(String clinicId) async {
    final rows = await supabase
        .from('audit_events')
        .select(
            'id, event_type, entity_type, entity_id, actor_user_id, payload, created_at')
        .eq('clinic_id', clinicId)
        .order('created_at', ascending: false)
        .limit(250);

    return rows
        .whereType<Map<String, dynamic>>()
        .map(AuditEventRecord.fromSupabase)
        .toList();
  }

  Future<SettingsSummary> loadSettings(String clinicId) async {
    final clinicRows = await supabase
        .from('clinics')
        .select(
          'id, name, legal_name, tax_id, email, phone, theme_id, timezone, is_active',
        )
        .eq('id', clinicId)
        .limit(1);
    final membershipsRows = await supabase
        .from('clinic_memberships')
        .select(
          'id, user_id, role_id, status, invited_email, created_at, activated_at, revoked_at, roles(code, name)',
        )
        .eq('clinic_id', clinicId)
        .order('created_at', ascending: false)
        .limit(500);

    final clinicList = clinicRows.whereType<Map<String, dynamic>>().toList();
    final clinicRow = clinicList.isEmpty ? null : clinicList.first;
    if (clinicRow == null) {
      throw const BusinessRepositoryException('Clínica não encontrada.');
    }

    return SettingsSummary(
      clinic: ClinicSettingsRecord.fromSupabase(clinicRow),
      memberships: membershipsRows
          .whereType<Map<String, dynamic>>()
          .map(MembershipRecord.fromSupabase)
          .toList(),
    );
  }

  Future<void> updateClinicBasics({
    required String clinicId,
    required String name,
    String? legalName,
    String? taxId,
    String? email,
    String? phone,
    String? themeId,
  }) async {
    final normalizedName = name.trim();
    if (normalizedName.length < 2) {
      throw const BusinessRepositoryException('Informe o nome da clínica.');
    }

    await supabase.from('clinics').update({
      'name': normalizedName,
      'legal_name': _blankToNull(legalName),
      'tax_id': _blankToNull(taxId),
      'email': _blankToNull(email),
      'phone': _blankToNull(phone),
      'theme_id': _blankToNull(themeId) ?? 'oceano',
    }).eq('id', clinicId);
  }

  Future<void> updateProfileName(String displayName) async {
    final normalized = displayName.trim();
    if (normalized.length < 2) {
      throw const BusinessRepositoryException('Informe seu nome.');
    }

    await supabase.auth.updateUser(
      UserAttributes(data: {'display_name': normalized, 'name': normalized}),
    );
  }

  Future<void> updatePassword(String password) async {
    if (password.length < 8) {
      throw const BusinessRepositoryException(
        'A nova senha deve ter pelo menos 8 caracteres.',
      );
    }

    await supabase.auth.updateUser(UserAttributes(password: password));
  }
}

class BusinessRepositoryException implements Exception {
  const BusinessRepositoryException(this.message);

  final String message;

  @override
  String toString() => message;
}

String? _blankToNull(String? value) {
  final normalized = value?.trim();
  if (normalized == null || normalized.isEmpty) return null;
  return normalized;
}
