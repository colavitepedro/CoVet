class BusinessOption {
  const BusinessOption({
    required this.id,
    required this.label,
    this.description,
  });

  factory BusinessOption.fromCustomer(Map<String, dynamic> row) {
    return BusinessOption(
      id: textValue(row['id']),
      label: textValue(row['full_name'], fallback: 'Cliente sem nome'),
      description: textValue(row['phone'], fallback: textValue(row['email'])),
    );
  }

  factory BusinessOption.fromPet(Map<String, dynamic> row) {
    return BusinessOption(
      id: textValue(row['id']),
      label: textValue(row['name'], fallback: 'Pet sem nome'),
      description: relationText(row['customers'], 'full_name',
          fallback: 'Tutor não informado'),
    );
  }

  final String id;
  final String label;
  final String? description;
}

class CatalogItemRecord {
  const CatalogItemRecord({
    required this.id,
    required this.kind,
    required this.name,
    required this.salePrice,
    required this.trackStock,
    required this.currentStock,
    required this.unit,
    required this.isActive,
    this.groomingServiceKind,
    this.sku,
    this.description,
  });

  factory CatalogItemRecord.fromSupabase(Map<String, dynamic> row) {
    return CatalogItemRecord(
      id: textValue(row['id']),
      kind: textValue(row['kind'], fallback: 'product'),
      groomingServiceKind: nullableText(row['grooming_service_kind']),
      sku: nullableText(row['sku']),
      name: textValue(row['name'], fallback: 'Item sem nome'),
      description: nullableText(row['description']),
      salePrice: numberValue(row['sale_price']),
      trackStock: row['track_stock'] as bool? ?? false,
      currentStock: numberValue(row['current_stock']),
      unit: textValue(row['unit'], fallback: 'un'),
      isActive: row['is_active'] as bool? ?? true,
    );
  }

  final String id;
  final String kind;
  final String? groomingServiceKind;
  final String? sku;
  final String name;
  final String? description;
  final double salePrice;
  final bool trackStock;
  final double currentStock;
  final String unit;
  final bool isActive;

  String get kindLabel {
    return switch (kind) {
      'product' => 'Produto',
      'service' => 'Serviço',
      'grooming' => groomingServiceKindLabel(groomingServiceKind),
      _ => kind,
    };
  }

  String get statusLabel => isActive ? 'Ativo' : 'Inativo';

  String get searchIndex => [
        name,
        sku,
        kindLabel,
        description,
      ].whereType<String>().join(' ').toLowerCase();
}

class CatalogItemInput {
  const CatalogItemInput({
    required this.clinicId,
    required this.currentUserId,
    required this.name,
    required this.kind,
    required this.salePrice,
    required this.trackStock,
    required this.initialStock,
    required this.unit,
    this.id,
    this.groomingServiceKind,
    this.sku,
    this.description,
  });

  final String? id;
  final String clinicId;
  final String currentUserId;
  final String name;
  final String kind;
  final String? groomingServiceKind;
  final String? sku;
  final String? description;
  final double salePrice;
  final bool trackStock;
  final double initialStock;
  final String unit;
}

class StockMovementRecord {
  const StockMovementRecord({
    required this.id,
    required this.movementType,
    required this.quantity,
    required this.itemName,
    required this.unit,
    required this.createdAt,
    this.unitCost,
    this.reason,
    this.referenceType,
  });

  factory StockMovementRecord.fromSupabase(Map<String, dynamic> row) {
    final item = relationMap(row['catalog_items']);
    return StockMovementRecord(
      id: textValue(row['id']),
      movementType: textValue(row['movement_type'], fallback: 'in'),
      quantity: numberValue(row['quantity']),
      unitCost: nullableNumber(row['unit_cost']),
      reason: nullableText(row['reason']),
      referenceType: nullableText(row['reference_type']),
      itemName: textValue(item['name'], fallback: 'Item não informado'),
      unit: textValue(item['unit'], fallback: 'un'),
      createdAt: parseDateTime(row['created_at']) ?? DateTime.now(),
    );
  }

  final String id;
  final String movementType;
  final double quantity;
  final double? unitCost;
  final String? reason;
  final String? referenceType;
  final String itemName;
  final String unit;
  final DateTime createdAt;

  String get typeLabel => stockMovementLabel(movementType);
}

class StockMovementInput {
  const StockMovementInput({
    required this.clinicId,
    required this.currentUserId,
    required this.catalogItemId,
    required this.movementType,
    required this.quantity,
    this.unitCost,
    this.reason,
    this.referenceType,
  });

  final String clinicId;
  final String currentUserId;
  final String catalogItemId;
  final String movementType;
  final double quantity;
  final double? unitCost;
  final String? reason;
  final String? referenceType;
}

class QuoteRecord {
  const QuoteRecord({
    required this.id,
    required this.quoteNumber,
    required this.title,
    required this.customerName,
    required this.petName,
    required this.status,
    required this.subtotal,
    required this.discountTotal,
    required this.loyaltyDiscount,
    required this.total,
    required this.createdAt,
    this.notes,
    this.expiresAt,
    this.rejectionReason,
  });

  factory QuoteRecord.fromSupabase(Map<String, dynamic> row) {
    return QuoteRecord(
      id: textValue(row['id']),
      quoteNumber: textValue(row['quote_number'], fallback: '-'),
      title: textValue(row['title'], fallback: 'Orçamento'),
      customerName: relationText(row['customers'], 'full_name',
          fallback: 'Cliente não informado'),
      petName: relationText(row['pets'], 'name', fallback: 'Sem pet'),
      status: textValue(row['status'], fallback: 'draft'),
      subtotal: numberValue(row['subtotal']),
      discountTotal: numberValue(row['discount_total']),
      loyaltyDiscount: numberValue(row['loyalty_discount']),
      total: numberValue(row['total']),
      notes: nullableText(row['notes']),
      expiresAt: parseDateOnly(row['expires_at'] as String?),
      rejectionReason: nullableText(row['rejection_reason']),
      createdAt: parseDateTime(row['created_at']) ?? DateTime.now(),
    );
  }

  final String id;
  final String quoteNumber;
  final String title;
  final String customerName;
  final String petName;
  final String status;
  final double subtotal;
  final double discountTotal;
  final double loyaltyDiscount;
  final double total;
  final String? notes;
  final DateTime? expiresAt;
  final String? rejectionReason;
  final DateTime createdAt;

  String get statusLabel => quoteStatusLabel(status);
  String get searchIndex => [
        quoteNumber,
        title,
        customerName,
        petName,
        statusLabel,
        notes,
      ].whereType<String>().join(' ').toLowerCase();
}

class QuoteItemRecord {
  const QuoteItemRecord({
    required this.id,
    required this.itemType,
    required this.description,
    required this.quantity,
    required this.unitPrice,
    required this.itemDiscount,
    required this.lineTotal,
  });

  factory QuoteItemRecord.fromSupabase(Map<String, dynamic> row) {
    return QuoteItemRecord(
      id: textValue(row['id']),
      itemType: textValue(row['item_type'], fallback: 'service'),
      description: textValue(row['description'], fallback: 'Item'),
      quantity: numberValue(row['quantity']),
      unitPrice: numberValue(row['unit_price']),
      itemDiscount: numberValue(row['item_discount']),
      lineTotal: numberValue(row['line_total']),
    );
  }

  final String id;
  final String itemType;
  final String description;
  final double quantity;
  final double unitPrice;
  final double itemDiscount;
  final double lineTotal;
}

class QuoteInput {
  const QuoteInput({
    required this.clinicId,
    required this.currentUserId,
    required this.customerId,
    this.petId,
    this.title,
    this.notes,
    this.expiresAt,
  });

  final String clinicId;
  final String currentUserId;
  final String customerId;
  final String? petId;
  final String? title;
  final String? notes;
  final DateTime? expiresAt;
}

class QuoteShareRecord {
  const QuoteShareRecord({
    required this.id,
    required this.channel,
    required this.deliveryStatus,
    required this.sentAt,
    this.recipient,
    this.message,
  });

  factory QuoteShareRecord.fromSupabase(Map<String, dynamic> row) {
    return QuoteShareRecord(
      id: textValue(row['id']),
      channel: textValue(row['channel'], fallback: 'email'),
      recipient: nullableText(row['recipient']),
      deliveryStatus: textValue(row['delivery_status'], fallback: 'sent'),
      message: nullableText(row['message']),
      sentAt: parseDateTime(row['sent_at']) ?? DateTime.now(),
    );
  }

  final String id;
  final String channel;
  final String? recipient;
  final String deliveryStatus;
  final String? message;
  final DateTime sentAt;
}

class QuoteAcceptanceRecord {
  const QuoteAcceptanceRecord({
    required this.id,
    required this.signerName,
    required this.acceptedAt,
    this.signerDocument,
    this.deviceLabel,
  });

  factory QuoteAcceptanceRecord.fromSupabase(Map<String, dynamic> row) {
    return QuoteAcceptanceRecord(
      id: textValue(row['id']),
      signerName: textValue(row['signer_name'], fallback: 'Assinante'),
      signerDocument: nullableText(row['signer_document']),
      deviceLabel: nullableText(row['device_label']),
      acceptedAt: parseDateTime(row['accepted_at']) ?? DateTime.now(),
    );
  }

  final String id;
  final String signerName;
  final String? signerDocument;
  final String? deviceLabel;
  final DateTime acceptedAt;
}

class QuoteRedemptionRecord {
  const QuoteRedemptionRecord({
    required this.id,
    required this.pointsSpent,
    required this.monetaryDiscount,
    required this.status,
    required this.createdAt,
  });

  factory QuoteRedemptionRecord.fromSupabase(Map<String, dynamic> row) {
    return QuoteRedemptionRecord(
      id: textValue(row['id']),
      pointsSpent: intValue(row['points_spent']),
      monetaryDiscount: numberValue(row['monetary_discount']),
      status: textValue(row['status'], fallback: 'applied'),
      createdAt: parseDateTime(row['created_at']) ?? DateTime.now(),
    );
  }

  final String id;
  final int pointsSpent;
  final double monetaryDiscount;
  final String status;
  final DateTime createdAt;
}

class QuoteDetailRecord {
  const QuoteDetailRecord({
    required this.quote,
    required this.items,
    required this.shares,
    required this.redemptions,
    this.acceptance,
  });

  factory QuoteDetailRecord.fromJson(Map<String, dynamic> json) {
    return QuoteDetailRecord(
      quote: QuoteRecord.fromSupabase(relationMap(json['quote'])),
      items: listMaps(json['items']).map(QuoteItemRecord.fromSupabase).toList(),
      shares:
          listMaps(json['shares']).map(QuoteShareRecord.fromSupabase).toList(),
      redemptions: listMaps(json['redemptions'])
          .map(QuoteRedemptionRecord.fromSupabase)
          .toList(),
      acceptance: json['acceptance'] is Map<String, dynamic>
          ? QuoteAcceptanceRecord.fromSupabase(
              json['acceptance'] as Map<String, dynamic>,
            )
          : null,
    );
  }

  final QuoteRecord quote;
  final List<QuoteItemRecord> items;
  final List<QuoteShareRecord> shares;
  final List<QuoteRedemptionRecord> redemptions;
  final QuoteAcceptanceRecord? acceptance;
}

class QuoteItemInput {
  const QuoteItemInput({
    required this.clinicId,
    required this.quoteId,
    required this.itemType,
    required this.description,
    required this.quantity,
    required this.unitPrice,
    required this.itemDiscount,
    this.id,
    this.catalogItemId,
    this.packageId,
    this.vaccinationId,
  });

  final String clinicId;
  final String quoteId;
  final String? id;
  final String itemType;
  final String description;
  final double quantity;
  final double unitPrice;
  final double itemDiscount;
  final String? catalogItemId;
  final String? packageId;
  final String? vaccinationId;
}

class LoyaltyRuleRecord {
  const LoyaltyRuleRecord({
    required this.id,
    required this.name,
    required this.pointsFactor,
    required this.packageMultiplier,
    required this.redeemPercentCap,
    required this.redeemValuePerPoint,
    required this.expirationDays,
    required this.isActive,
    required this.isDefault,
  });

  factory LoyaltyRuleRecord.fromSupabase(Map<String, dynamic> row) {
    return LoyaltyRuleRecord(
      id: textValue(row['id']),
      name: textValue(row['name'], fallback: 'Regra'),
      pointsFactor: numberValue(row['points_factor']),
      packageMultiplier: numberValue(row['package_multiplier']),
      redeemPercentCap: numberValue(row['redeem_percent_cap']),
      redeemValuePerPoint: numberValue(row['redeem_value_per_point']),
      expirationDays: intValue(row['expiration_days']),
      isActive: row['is_active'] as bool? ?? true,
      isDefault: row['is_default'] as bool? ?? false,
    );
  }

  final String id;
  final String name;
  final double pointsFactor;
  final double packageMultiplier;
  final double redeemPercentCap;
  final double redeemValuePerPoint;
  final int expirationDays;
  final bool isActive;
  final bool isDefault;
}

class LoyaltyRewardRecord {
  const LoyaltyRewardRecord({
    required this.id,
    required this.name,
    required this.rewardType,
    required this.pointsCost,
    required this.discountValue,
    required this.isActive,
  });

  factory LoyaltyRewardRecord.fromSupabase(Map<String, dynamic> row) {
    return LoyaltyRewardRecord(
      id: textValue(row['id']),
      name: textValue(row['name'], fallback: 'Recompensa'),
      rewardType: textValue(row['reward_type'], fallback: 'discount'),
      pointsCost: intValue(row['points_cost']),
      discountValue: numberValue(row['discount_value']),
      isActive: row['is_active'] as bool? ?? true,
    );
  }

  final String id;
  final String name;
  final String rewardType;
  final int pointsCost;
  final double discountValue;
  final bool isActive;
}

class LoyaltyAccountRecord {
  const LoyaltyAccountRecord({
    required this.id,
    required this.customerName,
    required this.pointsBalance,
    required this.lifetimeEarned,
    required this.lifetimeRedeemed,
  });

  factory LoyaltyAccountRecord.fromSupabase(Map<String, dynamic> row) {
    return LoyaltyAccountRecord(
      id: textValue(row['id']),
      customerName: relationText(row['customers'], 'full_name',
          fallback: 'Cliente não informado'),
      pointsBalance: intValue(row['points_balance']),
      lifetimeEarned: intValue(row['lifetime_earned']),
      lifetimeRedeemed: intValue(row['lifetime_redeemed']),
    );
  }

  final String id;
  final String customerName;
  final int pointsBalance;
  final int lifetimeEarned;
  final int lifetimeRedeemed;
}

class FinanceSummary {
  const FinanceSummary({
    required this.realizedTotal,
    required this.openTotal,
    required this.convertedCount,
    required this.openCount,
    required this.quotes,
  });

  final double realizedTotal;
  final double openTotal;
  final int convertedCount;
  final int openCount;
  final List<QuoteRecord> quotes;
}

class ReportSummary {
  const ReportSummary({
    required this.appointmentsTotal,
    required this.completedAppointments,
    required this.scheduledAppointments,
    required this.inProgressAppointments,
    required this.cancelledAppointments,
    required this.clinicalAppointments,
    required this.groomingAppointments,
    required this.convertedRevenue,
    required this.quotesTotal,
    required this.openQuotes,
    required this.convertedQuotes,
    required this.rejectedQuotes,
    required this.vaccinationsTotal,
    required this.completedVaccinations,
    required this.overdueVaccinations,
    required this.examsTotal,
    required this.pendingExams,
    required this.completedExams,
    required this.activeCustomers,
    required this.activePets,
    required this.stockMovements,
    required this.auditEvents,
  });

  final int appointmentsTotal;
  final int completedAppointments;
  final int scheduledAppointments;
  final int inProgressAppointments;
  final int cancelledAppointments;
  final int clinicalAppointments;
  final int groomingAppointments;
  final double convertedRevenue;
  final int quotesTotal;
  final int openQuotes;
  final int convertedQuotes;
  final int rejectedQuotes;
  final int vaccinationsTotal;
  final int completedVaccinations;
  final int overdueVaccinations;
  final int examsTotal;
  final int pendingExams;
  final int completedExams;
  final int activeCustomers;
  final int activePets;
  final int stockMovements;
  final int auditEvents;
}

class MobileReportsData {
  const MobileReportsData({
    required this.startDate,
    required this.endDate,
    required this.permissions,
    required this.appointments,
    required this.quotes,
    required this.movements,
    required this.auditEvents,
    this.error,
  });

  factory MobileReportsData.fromJson(Map<String, dynamic> json) {
    return MobileReportsData(
      startDate: parseDateOnly(json['startDate'] as String?) ?? DateTime.now(),
      endDate: parseDateOnly(json['endDate'] as String?) ?? DateTime.now(),
      permissions: relationMap(json['permissions']),
      appointments:
          listMaps(json['appointments']).map(ReportAgendaRow.fromJson).toList(),
      quotes: listMaps(json['quotes']).map(ReportQuoteRow.fromJson).toList(),
      movements:
          listMaps(json['movements']).map(ReportStockRow.fromJson).toList(),
      auditEvents: listMaps(json['auditEvents'])
          .map(AuditEventRecord.fromSupabase)
          .toList(),
      error: nullableText(json['error']),
    );
  }

  final DateTime startDate;
  final DateTime endDate;
  final Map<String, dynamic> permissions;
  final List<ReportAgendaRow> appointments;
  final List<ReportQuoteRow> quotes;
  final List<ReportStockRow> movements;
  final List<AuditEventRecord> auditEvents;
  final String? error;

  double get convertedRevenue => quotes
      .where((quote) => quote.status == 'converted')
      .fold(0, (total, quote) => total + quote.total);
}

class ReportAgendaRow {
  const ReportAgendaRow({
    required this.id,
    required this.appointmentType,
    required this.status,
    required this.scheduledStart,
    required this.customerName,
    required this.petName,
  });

  factory ReportAgendaRow.fromJson(Map<String, dynamic> row) {
    return ReportAgendaRow(
      id: textValue(row['id']),
      appointmentType:
          textValue(row['appointment_type'], fallback: 'consultation'),
      status: textValue(row['status'], fallback: 'scheduled'),
      scheduledStart: parseDateTime(row['scheduled_start']) ?? DateTime.now(),
      customerName: relationText(row['customers'], 'full_name',
          fallback: 'Cliente não informado'),
      petName: relationText(row['pets'], 'name', fallback: 'Sem pet'),
    );
  }

  final String id;
  final String appointmentType;
  final String status;
  final DateTime scheduledStart;
  final String customerName;
  final String petName;
}

class ReportQuoteRow {
  const ReportQuoteRow({
    required this.id,
    required this.quoteNumber,
    required this.title,
    required this.status,
    required this.total,
    required this.createdAt,
    required this.customerName,
    required this.petName,
  });

  factory ReportQuoteRow.fromJson(Map<String, dynamic> row) {
    return ReportQuoteRow(
      id: textValue(row['id']),
      quoteNumber: textValue(row['quote_number'], fallback: '-'),
      title: textValue(row['title'], fallback: 'Orçamento'),
      status: textValue(row['status'], fallback: 'draft'),
      total: numberValue(row['total']),
      createdAt: parseDateTime(row['created_at']) ?? DateTime.now(),
      customerName: relationText(row['customers'], 'full_name',
          fallback: 'Cliente não informado'),
      petName: relationText(row['pets'], 'name', fallback: 'Sem pet'),
    );
  }

  final String id;
  final String quoteNumber;
  final String title;
  final String status;
  final double total;
  final DateTime createdAt;
  final String customerName;
  final String petName;
}

class ReportStockRow {
  const ReportStockRow({
    required this.id,
    required this.movementType,
    required this.quantity,
    required this.itemName,
    required this.createdAt,
    this.reason,
  });

  factory ReportStockRow.fromJson(Map<String, dynamic> row) {
    return ReportStockRow(
      id: textValue(row['id']),
      movementType: textValue(row['movement_type'], fallback: 'in'),
      quantity: numberValue(row['quantity']),
      itemName: relationText(row['catalog_items'], 'name', fallback: 'Item'),
      reason: nullableText(row['reason']),
      createdAt: parseDateTime(row['created_at']) ?? DateTime.now(),
    );
  }

  final String id;
  final String movementType;
  final double quantity;
  final String itemName;
  final String? reason;
  final DateTime createdAt;
}

class AuditEventRecord {
  const AuditEventRecord({
    required this.id,
    required this.eventType,
    required this.entityType,
    required this.actorUserId,
    required this.createdAt,
    required this.payloadPreview,
  });

  factory AuditEventRecord.fromSupabase(Map<String, dynamic> row) {
    return AuditEventRecord(
      id: textValue(row['id']),
      eventType: textValue(row['event_type'], fallback: 'Evento'),
      entityType: textValue(row['entity_type'], fallback: 'registro'),
      actorUserId: textValue(row['actor_user_id'], fallback: 'sistema'),
      createdAt: parseDateTime(row['created_at']) ?? DateTime.now(),
      payloadPreview: buildPayloadPreview(row['payload']),
    );
  }

  final String id;
  final String eventType;
  final String entityType;
  final String actorUserId;
  final DateTime createdAt;
  final String payloadPreview;
}

class ClinicSettingsRecord {
  const ClinicSettingsRecord({
    required this.id,
    required this.name,
    required this.themeId,
    required this.timezone,
    required this.isActive,
    this.legalName,
    this.taxId,
    this.email,
    this.phone,
  });

  factory ClinicSettingsRecord.fromSupabase(Map<String, dynamic> row) {
    return ClinicSettingsRecord(
      id: textValue(row['id']),
      name: textValue(row['name'], fallback: 'Clínica'),
      legalName: nullableText(row['legal_name']),
      taxId: nullableText(row['tax_id']),
      email: nullableText(row['email']),
      phone: nullableText(row['phone']),
      themeId: textValue(row['theme_id'], fallback: 'oceano'),
      timezone: textValue(row['timezone'], fallback: 'America/Sao_Paulo'),
      isActive: row['is_active'] as bool? ?? true,
    );
  }

  final String id;
  final String name;
  final String? legalName;
  final String? taxId;
  final String? email;
  final String? phone;
  final String themeId;
  final String timezone;
  final bool isActive;
}

class MembershipRecord {
  const MembershipRecord({
    required this.id,
    required this.userId,
    required this.status,
    required this.roleName,
    required this.roleCode,
    required this.createdAt,
    this.invitedEmail,
    this.activatedAt,
    this.revokedAt,
  });

  factory MembershipRecord.fromSupabase(Map<String, dynamic> row) {
    final role = relationMap(row['roles']);
    return MembershipRecord(
      id: textValue(row['id']),
      userId: textValue(row['user_id'], fallback: 'Usuário'),
      status: textValue(row['status'], fallback: 'invited'),
      invitedEmail: nullableText(row['invited_email']),
      roleName: textValue(role['name'], fallback: 'Perfil'),
      roleCode: textValue(role['code'], fallback: 'USER'),
      createdAt: parseDateTime(row['created_at']) ?? DateTime.now(),
      activatedAt: parseDateTime(row['activated_at']),
      revokedAt: parseDateTime(row['revoked_at']),
    );
  }

  final String id;
  final String userId;
  final String status;
  final String? invitedEmail;
  final String roleName;
  final String roleCode;
  final DateTime createdAt;
  final DateTime? activatedAt;
  final DateTime? revokedAt;

  String get statusLabel => membershipStatusLabel(status);
}

class SettingsSummary {
  const SettingsSummary({
    required this.clinic,
    required this.memberships,
  });

  final ClinicSettingsRecord clinic;
  final List<MembershipRecord> memberships;
}

String textValue(Object? value, {String fallback = ''}) {
  if (value == null) return fallback;
  final text = value.toString().trim();
  return text.isEmpty ? fallback : text;
}

String? nullableText(Object? value) {
  final text = textValue(value);
  return text.isEmpty ? null : text;
}

double numberValue(Object? value) => nullableNumber(value) ?? 0;

double? nullableNumber(Object? value) {
  if (value is num) return value.toDouble();
  if (value is String) return double.tryParse(value.replaceAll(',', '.'));
  return null;
}

int intValue(Object? value) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value) ?? 0;
  return 0;
}

DateTime? parseDateTime(Object? value) {
  if (value is! String || value.isEmpty) return null;
  return DateTime.tryParse(value)?.toLocal();
}

DateTime? parseDateOnly(String? value) {
  if (value == null || value.isEmpty) return null;
  final parts = value.split('-').map(int.tryParse).toList();
  if (parts.length != 3 || parts.any((part) => part == null)) return null;
  return DateTime(parts[0]!, parts[1]!, parts[2]!);
}

String isoDate(DateTime value) {
  return '${value.year.toString().padLeft(4, '0')}-${value.month.toString().padLeft(2, '0')}-${value.day.toString().padLeft(2, '0')}';
}

Map<String, dynamic> relationMap(Object? value) {
  if (value is List &&
      value.isNotEmpty &&
      value.first is Map<String, dynamic>) {
    return value.first as Map<String, dynamic>;
  }
  if (value is Map<String, dynamic>) return value;
  return const {};
}

List<Map<String, dynamic>> listMaps(Object? value) {
  if (value is! List) return const [];
  return value.whereType<Map<String, dynamic>>().toList();
}

String relationText(Object? value, String key, {required String fallback}) {
  return textValue(relationMap(value)[key], fallback: fallback);
}

String catalogKindLabel(String kind) {
  return switch (kind) {
    'product' => 'Produto',
    'service' => 'Serviço',
    'grooming' => 'Banho e tosa',
    _ => kind,
  };
}

String groomingServiceKindLabel(String? value) {
  return switch (value) {
    'bath' => 'Banho',
    'trim' => 'Tosa',
    'bath_trim' => 'Banho e tosa',
    _ => 'Banho e tosa',
  };
}

String stockMovementLabel(String value) {
  return switch (value) {
    'in' => 'Entrada',
    'out' => 'Saída',
    'adjustment_plus' => 'Ajuste +',
    'adjustment_minus' => 'Ajuste -',
    _ => value,
  };
}

String quoteStatusLabel(String status) {
  return switch (status) {
    'draft' => 'Rascunho',
    'sent' => 'Enviado',
    'approved' => 'Aprovado',
    'rejected' => 'Rejeitado',
    'converted' => 'Convertido',
    _ => status,
  };
}

String quoteItemTypeLabel(String type) {
  return switch (type) {
    'product' => 'Produto',
    'service' => 'Serviço',
    'grooming' => 'Banho e tosa',
    'package' => 'Pacote',
    'vaccine' => 'Vacina',
    'reward' => 'Fidelidade',
    _ => type,
  };
}

String membershipStatusLabel(String status) {
  return switch (status) {
    'active' => 'Ativo',
    'invited' => 'Pendente',
    'revoked' => 'Revogado',
    _ => status,
  };
}

String buildPayloadPreview(Object? payload) {
  if (payload is Map) {
    final interesting = <String>[];
    for (final key in [
      'name',
      'status',
      'from_status',
      'to_status',
      'customer_id',
      'pet_id',
      'quote_number',
      'changed_fields',
    ]) {
      if (payload.containsKey(key) && payload[key] != null) {
        interesting.add('$key: ${payload[key]}');
      }
    }
    if (interesting.isNotEmpty) return interesting.take(3).join(' · ');
  }

  final text = textValue(payload, fallback: '{}');
  return text.length <= 96 ? text : '${text.substring(0, 96)}...';
}
