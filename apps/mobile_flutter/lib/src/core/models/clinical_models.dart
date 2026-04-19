import 'dart:math';

class AppointmentQuery {
  const AppointmentQuery({
    required this.start,
    required this.end,
    this.type,
    this.status,
    this.search,
    this.professionalId,
    this.limit = 200,
    this.descending = false,
  });

  final DateTime start;
  final DateTime end;
  final String? type;
  final String? status;
  final String? search;
  final String? professionalId;
  final int limit;
  final bool descending;

  String get cacheKey {
    return [
      'appointments',
      _dateOnly(start),
      _dateOnly(end),
      type ?? 'all',
      status ?? 'all',
      professionalId ?? 'all',
      search?.trim().toLowerCase() ?? '',
      limit.toString(),
      descending ? 'desc' : 'asc',
    ].join(':');
  }
}

class CalendarQuery {
  const CalendarQuery({
    required this.month,
    required this.canReadAgenda,
    required this.canReadVaccines,
    required this.canReadExams,
    required this.canReadPackages,
  });

  final DateTime month;
  final bool canReadAgenda;
  final bool canReadVaccines;
  final bool canReadExams;
  final bool canReadPackages;

  DateTime get start => DateTime(month.year, month.month, 1);
  DateTime get end => DateTime(month.year, month.month + 1, 0, 23, 59, 59);

  String get cacheKey {
    return [
      'calendar',
      month.year.toString(),
      month.month.toString().padLeft(2, '0'),
      canReadAgenda ? 'agenda' : '',
      canReadVaccines ? 'vaccines' : '',
      canReadExams ? 'exams' : '',
      canReadPackages ? 'packages' : '',
    ].join(':');
  }
}

class AppointmentRecord {
  const AppointmentRecord({
    required this.id,
    required this.customerId,
    required this.petId,
    required this.professionalId,
    required this.type,
    required this.status,
    required this.scheduledStart,
    required this.scheduledEnd,
    required this.customerName,
    required this.petName,
    required this.notes,
    required this.cancellationReason,
    required this.billingMode,
    required this.serviceLabel,
    required this.serviceUnitPrice,
    required this.groomingMode,
    required this.groomingBathLabel,
    required this.groomingBathPrice,
    required this.groomingTrimLabel,
    required this.groomingTrimPrice,
    required this.financialQuoteId,
    required this.followUpOfAppointmentId,
    required this.createdAt,
  });

  factory AppointmentRecord.fromSupabase(Map<String, dynamic> row) {
    return AppointmentRecord(
      id: row['id'] as String? ?? '',
      customerId: row['customer_id'] as String? ?? '',
      petId: row['pet_id'] as String?,
      professionalId: row['professional_id'] as String?,
      type: row['appointment_type'] as String? ?? 'consultation',
      status: row['status'] as String? ?? 'scheduled',
      scheduledStart: _parseDateTime(row['scheduled_start']) ?? DateTime.now(),
      scheduledEnd: _parseDateTime(row['scheduled_end']) ??
          DateTime.now().add(const Duration(minutes: 30)),
      customerName: _relationText(row['customers'], 'full_name',
          fallback: 'Cliente não informado'),
      petName:
          _relationText(row['pets'], 'name', fallback: 'Pet não informado'),
      notes: row['notes'] as String?,
      cancellationReason: row['cancellation_reason'] as String?,
      billingMode: row['billing_mode'] as String? ?? 'none',
      serviceLabel: row['service_label'] as String?,
      serviceUnitPrice: _number(row['service_unit_price']),
      groomingMode: row['grooming_service_mode'] as String?,
      groomingBathLabel: row['grooming_bath_label'] as String?,
      groomingBathPrice: _number(row['grooming_bath_price']),
      groomingTrimLabel: row['grooming_trim_label'] as String?,
      groomingTrimPrice: _number(row['grooming_trim_price']),
      financialQuoteId: row['financial_quote_id'] as String?,
      followUpOfAppointmentId: row['follow_up_of_appointment_id'] as String?,
      createdAt: _parseDateTime(row['created_at']) ?? DateTime.now(),
    );
  }

  factory AppointmentRecord.fromJson(Map<String, dynamic> json) {
    return AppointmentRecord(
      id: json['id'] as String? ?? '',
      customerId: json['customerId'] as String? ?? '',
      petId: json['petId'] as String?,
      professionalId: json['professionalId'] as String?,
      type: json['type'] as String? ?? 'consultation',
      status: json['status'] as String? ?? 'scheduled',
      scheduledStart:
          DateTime.parse(json['scheduledStart'] as String).toLocal(),
      scheduledEnd: DateTime.parse(json['scheduledEnd'] as String).toLocal(),
      customerName: json['customerName'] as String? ?? 'Cliente não informado',
      petName: json['petName'] as String? ?? 'Pet não informado',
      notes: json['notes'] as String?,
      cancellationReason: json['cancellationReason'] as String?,
      billingMode: json['billingMode'] as String? ?? 'none',
      serviceLabel: json['serviceLabel'] as String?,
      serviceUnitPrice: _number(json['serviceUnitPrice']),
      groomingMode: json['groomingMode'] as String?,
      groomingBathLabel: json['groomingBathLabel'] as String?,
      groomingBathPrice: _number(json['groomingBathPrice']),
      groomingTrimLabel: json['groomingTrimLabel'] as String?,
      groomingTrimPrice: _number(json['groomingTrimPrice']),
      financialQuoteId: json['financialQuoteId'] as String?,
      followUpOfAppointmentId: json['followUpOfAppointmentId'] as String?,
      createdAt: DateTime.parse(json['createdAt'] as String).toLocal(),
    );
  }

  final String id;
  final String customerId;
  final String? petId;
  final String? professionalId;
  final String type;
  final String status;
  final DateTime scheduledStart;
  final DateTime scheduledEnd;
  final String customerName;
  final String petName;
  final String? notes;
  final String? cancellationReason;
  final String billingMode;
  final String? serviceLabel;
  final double? serviceUnitPrice;
  final String? groomingMode;
  final String? groomingBathLabel;
  final double? groomingBathPrice;
  final String? groomingTrimLabel;
  final double? groomingTrimPrice;
  final String? financialQuoteId;
  final String? followUpOfAppointmentId;
  final DateTime createdAt;

  String get typeLabel => appointmentTypeLabel(type);
  String get statusLabel => appointmentStatusLabel(status, type: type);
  String get dateKey => _dateOnly(scheduledStart);
  String get timeLabel => _timeLabel(scheduledStart);
  String get timeRangeLabel =>
      '${_timeLabel(scheduledStart)} - ${_timeLabel(scheduledEnd)}';
  bool get isGrooming => type == 'grooming';

  String get searchIndex {
    return [
      customerName,
      petName,
      typeLabel,
      statusLabel,
      notes,
      serviceLabel,
      groomingBathLabel,
      groomingTrimLabel,
    ].whereType<String>().join(' ').toLowerCase();
  }

  double get groomingTotal {
    return (groomingBathPrice ?? 0) + (groomingTrimPrice ?? 0);
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'customerId': customerId,
      'petId': petId,
      'professionalId': professionalId,
      'type': type,
      'status': status,
      'scheduledStart': scheduledStart.toUtc().toIso8601String(),
      'scheduledEnd': scheduledEnd.toUtc().toIso8601String(),
      'customerName': customerName,
      'petName': petName,
      'notes': notes,
      'cancellationReason': cancellationReason,
      'billingMode': billingMode,
      'serviceLabel': serviceLabel,
      'serviceUnitPrice': serviceUnitPrice,
      'groomingMode': groomingMode,
      'groomingBathLabel': groomingBathLabel,
      'groomingBathPrice': groomingBathPrice,
      'groomingTrimLabel': groomingTrimLabel,
      'groomingTrimPrice': groomingTrimPrice,
      'financialQuoteId': financialQuoteId,
      'followUpOfAppointmentId': followUpOfAppointmentId,
      'createdAt': createdAt.toUtc().toIso8601String(),
    };
  }
}

class CreateAppointmentInput {
  const CreateAppointmentInput({
    required this.clinicId,
    required this.currentUserId,
    required this.customerId,
    required this.petId,
    required this.type,
    required this.scheduledStart,
    required this.scheduledEnd,
    this.professionalId,
    this.notes,
    this.billingMode = 'none',
    this.groomingMode,
    this.groomingBathLabel,
    this.groomingBathPrice,
    this.groomingTrimLabel,
    this.groomingTrimPrice,
  });

  final String clinicId;
  final String currentUserId;
  final String customerId;
  final String petId;
  final String type;
  final DateTime scheduledStart;
  final DateTime scheduledEnd;
  final String? professionalId;
  final String? notes;
  final String billingMode;
  final String? groomingMode;
  final String? groomingBathLabel;
  final double? groomingBathPrice;
  final String? groomingTrimLabel;
  final double? groomingTrimPrice;
}

class RescheduleAppointmentInput {
  const RescheduleAppointmentInput({
    required this.clinicId,
    required this.appointmentId,
    required this.scheduledStart,
    required this.scheduledEnd,
    this.professionalId,
  });

  final String clinicId;
  final String appointmentId;
  final DateTime scheduledStart;
  final DateTime scheduledEnd;
  final String? professionalId;
}

class ClinicalNoteRecord {
  const ClinicalNoteRecord({
    required this.id,
    required this.appointmentId,
    required this.noteType,
    required this.note,
    required this.isPrivate,
    required this.createdBy,
    required this.createdAt,
  });

  factory ClinicalNoteRecord.fromSupabase(Map<String, dynamic> row) {
    return ClinicalNoteRecord(
      id: row['id'] as String? ?? '',
      appointmentId: row['appointment_id'] as String? ?? '',
      noteType: row['note_type'] as String? ?? 'evolution',
      note: row['note'] as String? ?? '',
      isPrivate: row['is_private'] as bool? ?? false,
      createdBy: row['created_by'] as String? ?? '',
      createdAt: _parseDateTime(row['created_at']) ?? DateTime.now(),
    );
  }

  factory ClinicalNoteRecord.fromJson(Map<String, dynamic> json) {
    return ClinicalNoteRecord(
      id: json['id'] as String? ?? '',
      appointmentId: json['appointmentId'] as String? ?? '',
      noteType: json['noteType'] as String? ?? 'evolution',
      note: json['note'] as String? ?? '',
      isPrivate: json['isPrivate'] as bool? ?? false,
      createdBy: json['createdBy'] as String? ?? '',
      createdAt: DateTime.parse(json['createdAt'] as String).toLocal(),
    );
  }

  final String id;
  final String appointmentId;
  final String noteType;
  final String note;
  final bool isPrivate;
  final String createdBy;
  final DateTime createdAt;

  String get noteTypeLabel => clinicalNoteTypeLabel(noteType);

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'appointmentId': appointmentId,
      'noteType': noteType,
      'note': note,
      'isPrivate': isPrivate,
      'createdBy': createdBy,
      'createdAt': createdAt.toUtc().toIso8601String(),
    };
  }
}

class CalendarEventRecord {
  const CalendarEventRecord({
    required this.id,
    required this.recordId,
    required this.source,
    required this.date,
    required this.title,
    required this.subtitle,
    required this.statusLabel,
    required this.sourceLabel,
    this.endDate,
    this.appointmentType,
    this.appointmentStatus,
  });

  factory CalendarEventRecord.fromJson(Map<String, dynamic> json) {
    return CalendarEventRecord(
      id: json['id'] as String? ?? '',
      recordId: json['recordId'] as String? ?? '',
      source: json['source'] as String? ?? 'appointment',
      date: DateTime.parse(json['date'] as String).toLocal(),
      endDate: json['endDate'] == null
          ? null
          : DateTime.parse(json['endDate'] as String).toLocal(),
      title: json['title'] as String? ?? 'Evento',
      subtitle: json['subtitle'] as String? ?? '',
      statusLabel: json['statusLabel'] as String? ?? '',
      sourceLabel: json['sourceLabel'] as String? ?? '',
      appointmentType: json['appointmentType'] as String?,
      appointmentStatus: json['appointmentStatus'] as String?,
    );
  }

  final String id;
  final String recordId;
  final String source;
  final DateTime date;
  final DateTime? endDate;
  final String title;
  final String subtitle;
  final String statusLabel;
  final String sourceLabel;
  final String? appointmentType;
  final String? appointmentStatus;

  String get dateKey => _dateOnly(date);
  String get timeLabel => source == 'appointment' ? _timeLabel(date) : '--:--';

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'recordId': recordId,
      'source': source,
      'date': date.toUtc().toIso8601String(),
      'endDate': endDate?.toUtc().toIso8601String(),
      'title': title,
      'subtitle': subtitle,
      'statusLabel': statusLabel,
      'sourceLabel': sourceLabel,
      'appointmentType': appointmentType,
      'appointmentStatus': appointmentStatus,
    };
  }
}

class ProfessionalOption {
  const ProfessionalOption({
    required this.userId,
    required this.fullName,
    this.email,
    this.roleName,
  });

  factory ProfessionalOption.fromSupabase(Map<String, dynamic> row) {
    return ProfessionalOption(
      userId: row['user_id'] as String? ?? '',
      fullName: _displayName(row['full_name'], row['email']),
      email: row['email'] as String?,
      roleName: row['role_name'] as String?,
    );
  }

  final String userId;
  final String fullName;
  final String? email;
  final String? roleName;
}

class InpatientSummary {
  const InpatientSummary({
    required this.appointment,
    required this.noteCount,
    this.latestNote,
  });

  factory InpatientSummary.fromJson(Map<String, dynamic> json) {
    return InpatientSummary(
      appointment: AppointmentRecord.fromJson(
          json['appointment'] as Map<String, dynamic>),
      noteCount: json['noteCount'] as int? ?? 0,
      latestNote: json['latestNote'] == null
          ? null
          : ClinicalNoteRecord.fromJson(
              json['latestNote'] as Map<String, dynamic>),
    );
  }

  final AppointmentRecord appointment;
  final int noteCount;
  final ClinicalNoteRecord? latestNote;

  Map<String, dynamic> toJson() {
    return {
      'appointment': appointment.toJson(),
      'noteCount': noteCount,
      'latestNote': latestNote?.toJson(),
    };
  }
}

String appointmentTypeLabel(String value) {
  return switch (value) {
    'consultation' => 'Consulta',
    'vaccine' => 'Vacina',
    'exam' => 'Exame',
    'surgery' => 'Cirurgia',
    'grooming' => 'Banho e tosa',
    _ => 'Atendimento',
  };
}

String appointmentStatusLabel(String value, {String? type}) {
  return switch (value) {
    'scheduled' => type == 'grooming' ? 'Agendado' : 'Agendado',
    'in_progress' => type == 'grooming' ? 'Em execução' : 'Em atendimento',
    'completed' => type == 'grooming' ? 'Finalizado' : 'Concluído',
    'cancelled' => 'Cancelado',
    _ => 'Pendente',
  };
}

String clinicalNoteTypeLabel(String value) {
  return switch (value) {
    'anamnesis' => 'Anamnese',
    'diagnosis' => 'Diagnóstico',
    'prescription' => 'Prescrição',
    'guidance' => 'Orientação',
    'medication' => 'Medicação',
    'observation' => 'Observação',
    'discharge' => 'Alta',
    _ => 'Evolução',
  };
}

String groomingModeLabel(String value) {
  return switch (value) {
    'bath' => 'Banho',
    'trim' => 'Tosa',
    'bath_trim' => 'Banho e tosa',
    _ => 'Banho e tosa',
  };
}

String formatCurrency(num value) {
  return 'R\$ ${value.toStringAsFixed(2).replaceAll('.', ',')}';
}

String formatDateTimeLabel(DateTime value) {
  final date =
      '${value.day.toString().padLeft(2, '0')}/${value.month.toString().padLeft(2, '0')}';
  return '$date às ${_timeLabel(value)}';
}

String formatLongDateLabel(DateTime value) {
  return '${value.day.toString().padLeft(2, '0')}/${value.month.toString().padLeft(2, '0')}/${value.year}';
}

DateTime startOfDay(DateTime value) =>
    DateTime(value.year, value.month, value.day);

DateTime endOfDay(DateTime value) =>
    DateTime(value.year, value.month, value.day, 23, 59, 59);

DateTime startOfWeekWindow() {
  final now = DateTime.now();
  return DateTime(now.year, now.month, now.day)
      .subtract(const Duration(days: 3));
}

DateTime endOfWeekWindow() {
  final now = DateTime.now();
  return DateTime(now.year, now.month, now.day, 23, 59, 59)
      .add(const Duration(days: 14));
}

String _dateOnly(DateTime value) {
  final local = value.toLocal();
  return '${local.year.toString().padLeft(4, '0')}-${local.month.toString().padLeft(2, '0')}-${local.day.toString().padLeft(2, '0')}';
}

String _timeLabel(DateTime value) {
  final local = value.toLocal();
  return '${local.hour.toString().padLeft(2, '0')}:${local.minute.toString().padLeft(2, '0')}';
}

DateTime? _parseDateTime(Object? value) {
  if (value is! String || value.isEmpty) {
    return null;
  }

  return DateTime.tryParse(value)?.toLocal();
}

double? _number(Object? value) {
  if (value is num) {
    return value.toDouble();
  }

  if (value is String) {
    return double.tryParse(value);
  }

  return null;
}

String _relationText(Object? value, String key, {required String fallback}) {
  if (value is List && value.isNotEmpty) {
    final first = value.first;
    if (first is Map<String, dynamic>) {
      return first[key] as String? ?? fallback;
    }
  }

  if (value is Map<String, dynamic>) {
    return value[key] as String? ?? fallback;
  }

  return fallback;
}

String _displayName(Object? fullName, Object? email) {
  final name = fullName is String ? fullName.trim() : '';
  if (name.isNotEmpty) {
    return name;
  }

  final rawEmail = email is String ? email.trim() : '';
  if (rawEmail.isEmpty) {
    return 'Profissional da clínica';
  }

  final handle = rawEmail.split('@').first.replaceAll(RegExp(r'[._-]+'), ' ');
  return handle
      .split(RegExp(r'\s+'))
      .where((part) => part.isNotEmpty)
      .map((part) => part.length <= 2
          ? part.toUpperCase()
          : '${part[0].toUpperCase()}${part.substring(1)}')
      .join(' ');
}

bool isInRange(DateTime value, DateTime start, DateTime end) {
  final local = value.toLocal();
  return !local.isBefore(start.toLocal()) && !local.isAfter(end.toLocal());
}

int compareCalendarEvents(CalendarEventRecord left, CalendarEventRecord right) {
  final byDate = left.date.compareTo(right.date);
  if (byDate != 0) {
    return byDate;
  }

  return left.title.compareTo(right.title);
}

DateTime clampDate(DateTime value, DateTime minValue, DateTime maxValue) {
  if (value.isBefore(minValue)) {
    return minValue;
  }
  if (value.isAfter(maxValue)) {
    return maxValue;
  }
  return value;
}

String compactText(String value, {int maxLength = 80}) {
  final normalized = value.replaceAll(RegExp(r'\s+'), ' ').trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }
  return '${normalized.substring(0, max(0, maxLength - 1))}…';
}
