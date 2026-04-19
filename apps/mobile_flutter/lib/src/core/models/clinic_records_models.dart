class CustomerRecord {
  const CustomerRecord({
    required this.id,
    required this.fullName,
    required this.isActive,
    required this.createdAt,
    this.document,
    this.email,
    this.phone,
    this.notes,
  });

  factory CustomerRecord.fromSupabase(Map<String, dynamic> row) {
    return CustomerRecord(
      id: row['id'] as String? ?? '',
      fullName: row['full_name'] as String? ?? 'Cliente sem nome',
      document: row['document'] as String?,
      email: row['email'] as String?,
      phone: row['phone'] as String?,
      notes: row['notes'] as String?,
      isActive: row['is_active'] as bool? ?? true,
      createdAt: _parseDateTime(row['created_at']) ?? DateTime.now(),
    );
  }

  factory CustomerRecord.fromJson(Map<String, dynamic> json) {
    return CustomerRecord(
      id: json['id'] as String? ?? '',
      fullName: json['fullName'] as String? ?? 'Cliente sem nome',
      document: json['document'] as String?,
      email: json['email'] as String?,
      phone: json['phone'] as String?,
      notes: json['notes'] as String?,
      isActive: json['isActive'] as bool? ?? true,
      createdAt: DateTime.parse(json['createdAt'] as String).toLocal(),
    );
  }

  final String id;
  final String fullName;
  final String? document;
  final String? email;
  final String? phone;
  final String? notes;
  final bool isActive;
  final DateTime createdAt;

  String get initials {
    final parts = fullName
        .trim()
        .split(RegExp(r'\s+'))
        .where((part) => part.isNotEmpty)
        .toList();
    if (parts.isEmpty) return 'CV';
    if (parts.length == 1) {
      return parts.first
          .substring(0, parts.first.length >= 2 ? 2 : 1)
          .toUpperCase();
    }
    return '${parts.first[0]}${parts.last[0]}'.toUpperCase();
  }

  String get contact => phone?.trim().isNotEmpty == true
      ? phone!.trim()
      : email?.trim().isNotEmpty == true
          ? email!.trim()
          : 'Sem contato';

  String get searchIndex => [fullName, document, email, phone, notes]
      .whereType<String>()
      .join(' ')
      .toLowerCase();

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'fullName': fullName,
      'document': document,
      'email': email,
      'phone': phone,
      'notes': notes,
      'isActive': isActive,
      'createdAt': createdAt.toUtc().toIso8601String(),
    };
  }
}

class PetRecord {
  const PetRecord({
    required this.id,
    required this.customerId,
    required this.name,
    required this.species,
    required this.isActive,
    required this.customerName,
    required this.createdAt,
    this.breed,
    this.sex,
    this.birthDate,
    this.weightKg,
    this.notes,
  });

  factory PetRecord.fromSupabase(Map<String, dynamic> row) {
    return PetRecord(
      id: row['id'] as String? ?? '',
      customerId: row['customer_id'] as String? ?? '',
      name: row['name'] as String? ?? 'Pet sem nome',
      species: row['species'] as String? ?? 'Espécie não informada',
      breed: row['breed'] as String?,
      sex: row['sex'] as String?,
      birthDate: _parseDateOnly(row['birth_date'] as String?),
      weightKg: _number(row['weight_kg']),
      notes: row['notes'] as String?,
      isActive: row['is_active'] as bool? ?? true,
      customerName: _relationText(row['customers'], 'full_name',
          fallback: 'Tutor não informado'),
      createdAt: _parseDateTime(row['created_at']) ?? DateTime.now(),
    );
  }

  factory PetRecord.fromJson(Map<String, dynamic> json) {
    return PetRecord(
      id: json['id'] as String? ?? '',
      customerId: json['customerId'] as String? ?? '',
      name: json['name'] as String? ?? 'Pet sem nome',
      species: json['species'] as String? ?? 'Espécie não informada',
      breed: json['breed'] as String?,
      sex: json['sex'] as String?,
      birthDate: json['birthDate'] == null
          ? null
          : DateTime.parse(json['birthDate'] as String),
      weightKg: _number(json['weightKg']),
      notes: json['notes'] as String?,
      isActive: json['isActive'] as bool? ?? true,
      customerName: json['customerName'] as String? ?? 'Tutor não informado',
      createdAt: DateTime.parse(json['createdAt'] as String).toLocal(),
    );
  }

  final String id;
  final String customerId;
  final String name;
  final String species;
  final String? breed;
  final String? sex;
  final DateTime? birthDate;
  final double? weightKg;
  final String? notes;
  final bool isActive;
  final String customerName;
  final DateTime createdAt;

  String get statusLabel => isActive ? 'Ativo' : 'Inativo';
  String get searchIndex => [name, species, breed, sex, customerName, notes]
      .whereType<String>()
      .join(' ')
      .toLowerCase();

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'customerId': customerId,
      'name': name,
      'species': species,
      'breed': breed,
      'sex': sex,
      'birthDate': birthDate?.toIso8601String(),
      'weightKg': weightKg,
      'notes': notes,
      'isActive': isActive,
      'customerName': customerName,
      'createdAt': createdAt.toUtc().toIso8601String(),
    };
  }
}

class VaccinationRecord {
  const VaccinationRecord({
    required this.id,
    required this.customerId,
    required this.petId,
    required this.vaccineName,
    required this.status,
    required this.customerName,
    required this.petName,
    this.dose,
    this.applicationDate,
    this.nextDueDate,
    this.batchNumber,
    this.manufacturer,
    this.notes,
  });

  factory VaccinationRecord.fromSupabase(Map<String, dynamic> row) {
    return VaccinationRecord(
      id: row['id'] as String? ?? '',
      customerId: row['customer_id'] as String? ?? '',
      petId: row['pet_id'] as String? ?? '',
      vaccineName: row['vaccine_name'] as String? ?? 'Vacina',
      dose: row['dose'] as String?,
      applicationDate: _parseDateOnly(row['application_date'] as String?),
      nextDueDate: _parseDateOnly(row['next_due_date'] as String?),
      status: row['status'] as String? ?? 'scheduled',
      batchNumber: row['batch_number'] as String?,
      manufacturer: row['manufacturer'] as String?,
      notes: row['notes'] as String?,
      customerName: _relationText(row['customers'], 'full_name',
          fallback: 'Tutor não informado'),
      petName:
          _relationText(row['pets'], 'name', fallback: 'Pet não informado'),
    );
  }

  factory VaccinationRecord.fromJson(Map<String, dynamic> json) {
    return VaccinationRecord(
      id: json['id'] as String? ?? '',
      customerId: json['customerId'] as String? ?? '',
      petId: json['petId'] as String? ?? '',
      vaccineName: json['vaccineName'] as String? ?? 'Vacina',
      dose: json['dose'] as String?,
      applicationDate: json['applicationDate'] == null
          ? null
          : DateTime.parse(json['applicationDate'] as String),
      nextDueDate: json['nextDueDate'] == null
          ? null
          : DateTime.parse(json['nextDueDate'] as String),
      status: json['status'] as String? ?? 'scheduled',
      batchNumber: json['batchNumber'] as String?,
      manufacturer: json['manufacturer'] as String?,
      notes: json['notes'] as String?,
      customerName: json['customerName'] as String? ?? 'Tutor não informado',
      petName: json['petName'] as String? ?? 'Pet não informado',
    );
  }

  final String id;
  final String customerId;
  final String petId;
  final String vaccineName;
  final String? dose;
  final DateTime? applicationDate;
  final DateTime? nextDueDate;
  final String status;
  final String? batchNumber;
  final String? manufacturer;
  final String? notes;
  final String customerName;
  final String petName;

  String get statusLabel => vaccinationStatusLabel(status);
  String get searchIndex => [
        vaccineName,
        dose,
        customerName,
        petName,
        batchNumber,
        manufacturer,
        notes
      ].whereType<String>().join(' ').toLowerCase();

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'customerId': customerId,
      'petId': petId,
      'vaccineName': vaccineName,
      'dose': dose,
      'applicationDate': applicationDate?.toIso8601String(),
      'nextDueDate': nextDueDate?.toIso8601String(),
      'status': status,
      'batchNumber': batchNumber,
      'manufacturer': manufacturer,
      'notes': notes,
      'customerName': customerName,
      'petName': petName,
    };
  }
}

class ExamRecord {
  const ExamRecord({
    required this.id,
    required this.customerId,
    required this.petId,
    required this.examName,
    required this.requestedDate,
    required this.status,
    required this.customerName,
    required this.petName,
    this.examCategory,
    this.laboratoryName,
    this.collectionDate,
    this.resultDueDate,
    this.resultDate,
    this.resultSummary,
    this.notes,
  });

  factory ExamRecord.fromSupabase(Map<String, dynamic> row) {
    return ExamRecord(
      id: row['id'] as String? ?? '',
      customerId: row['customer_id'] as String? ?? '',
      petId: row['pet_id'] as String? ?? '',
      examName: row['exam_name'] as String? ?? 'Exame',
      examCategory: row['exam_category'] as String?,
      laboratoryName: row['laboratory_name'] as String?,
      requestedDate:
          _parseDateOnly(row['requested_date'] as String?) ?? DateTime.now(),
      collectionDate: _parseDateOnly(row['collection_date'] as String?),
      resultDueDate: _parseDateOnly(row['result_due_date'] as String?),
      resultDate: _parseDateOnly(row['result_date'] as String?),
      status: row['status'] as String? ?? 'requested',
      resultSummary: row['result_summary'] as String?,
      notes: row['notes'] as String?,
      customerName: _relationText(row['customers'], 'full_name',
          fallback: 'Tutor não informado'),
      petName:
          _relationText(row['pets'], 'name', fallback: 'Pet não informado'),
    );
  }

  factory ExamRecord.fromJson(Map<String, dynamic> json) {
    return ExamRecord(
      id: json['id'] as String? ?? '',
      customerId: json['customerId'] as String? ?? '',
      petId: json['petId'] as String? ?? '',
      examName: json['examName'] as String? ?? 'Exame',
      examCategory: json['examCategory'] as String?,
      laboratoryName: json['laboratoryName'] as String?,
      requestedDate: DateTime.parse(json['requestedDate'] as String),
      collectionDate: json['collectionDate'] == null
          ? null
          : DateTime.parse(json['collectionDate'] as String),
      resultDueDate: json['resultDueDate'] == null
          ? null
          : DateTime.parse(json['resultDueDate'] as String),
      resultDate: json['resultDate'] == null
          ? null
          : DateTime.parse(json['resultDate'] as String),
      status: json['status'] as String? ?? 'requested',
      resultSummary: json['resultSummary'] as String?,
      notes: json['notes'] as String?,
      customerName: json['customerName'] as String? ?? 'Tutor não informado',
      petName: json['petName'] as String? ?? 'Pet não informado',
    );
  }

  final String id;
  final String customerId;
  final String petId;
  final String examName;
  final String? examCategory;
  final String? laboratoryName;
  final DateTime requestedDate;
  final DateTime? collectionDate;
  final DateTime? resultDueDate;
  final DateTime? resultDate;
  final String status;
  final String? resultSummary;
  final String? notes;
  final String customerName;
  final String petName;

  String get statusLabel => examStatusLabel(status);
  String get searchIndex => [
        examName,
        examCategory,
        laboratoryName,
        customerName,
        petName,
        resultSummary,
        notes
      ].whereType<String>().join(' ').toLowerCase();

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'customerId': customerId,
      'petId': petId,
      'examName': examName,
      'examCategory': examCategory,
      'laboratoryName': laboratoryName,
      'requestedDate': requestedDate.toIso8601String(),
      'collectionDate': collectionDate?.toIso8601String(),
      'resultDueDate': resultDueDate?.toIso8601String(),
      'resultDate': resultDate?.toIso8601String(),
      'status': status,
      'resultSummary': resultSummary,
      'notes': notes,
      'customerName': customerName,
      'petName': petName,
    };
  }
}

class CustomerPackageRecord {
  const CustomerPackageRecord({
    required this.id,
    required this.customerId,
    required this.packageId,
    required this.status,
    required this.assignedAt,
    required this.startDate,
    required this.customerName,
    required this.packageName,
    required this.totalPrice,
    this.petId,
    this.petName,
    this.expiresAt,
    this.notes,
  });

  factory CustomerPackageRecord.fromSupabase(Map<String, dynamic> row) {
    final package = _relationMap(row['packages']);
    return CustomerPackageRecord(
      id: row['id'] as String? ?? '',
      customerId: row['customer_id'] as String? ?? '',
      packageId: row['package_id'] as String? ?? '',
      petId: row['pet_id'] as String?,
      status: row['status'] as String? ?? 'active',
      assignedAt: _parseDateTime(row['assigned_at']) ?? DateTime.now(),
      startDate: _parseDateOnly(row['start_date'] as String?) ?? DateTime.now(),
      expiresAt: _parseDateOnly(row['expires_at'] as String?),
      notes: row['notes'] as String?,
      customerName: _relationText(row['customers'], 'full_name',
          fallback: 'Tutor não informado'),
      petName: _relationText(row['pets'], 'name', fallback: ''),
      packageName: package['name'] as String? ?? 'Pacote',
      totalPrice: _number(package['total_price']) ?? 0,
    );
  }

  factory CustomerPackageRecord.fromJson(Map<String, dynamic> json) {
    return CustomerPackageRecord(
      id: json['id'] as String? ?? '',
      customerId: json['customerId'] as String? ?? '',
      packageId: json['packageId'] as String? ?? '',
      petId: json['petId'] as String?,
      status: json['status'] as String? ?? 'active',
      assignedAt: DateTime.parse(json['assignedAt'] as String).toLocal(),
      startDate: DateTime.parse(json['startDate'] as String),
      expiresAt: json['expiresAt'] == null
          ? null
          : DateTime.parse(json['expiresAt'] as String),
      notes: json['notes'] as String?,
      customerName: json['customerName'] as String? ?? 'Tutor não informado',
      petName: json['petName'] as String?,
      packageName: json['packageName'] as String? ?? 'Pacote',
      totalPrice: _number(json['totalPrice']) ?? 0,
    );
  }

  final String id;
  final String customerId;
  final String packageId;
  final String? petId;
  final String status;
  final DateTime assignedAt;
  final DateTime startDate;
  final DateTime? expiresAt;
  final String? notes;
  final String customerName;
  final String? petName;
  final String packageName;
  final double totalPrice;

  String get statusLabel => packageStatusLabel(status);
  String get searchIndex => [
        customerName,
        petName,
        packageName,
        statusLabel,
        notes
      ].whereType<String>().join(' ').toLowerCase();

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'customerId': customerId,
      'packageId': packageId,
      'petId': petId,
      'status': status,
      'assignedAt': assignedAt.toUtc().toIso8601String(),
      'startDate': startDate.toIso8601String(),
      'expiresAt': expiresAt?.toIso8601String(),
      'notes': notes,
      'customerName': customerName,
      'petName': petName,
      'packageName': packageName,
      'totalPrice': totalPrice,
    };
  }
}

class CustomerInput {
  const CustomerInput({
    this.id,
    required this.clinicId,
    required this.currentUserId,
    required this.fullName,
    this.document,
    this.email,
    this.phone,
    this.notes,
  });

  final String? id;
  final String clinicId;
  final String currentUserId;
  final String fullName;
  final String? document;
  final String? email;
  final String? phone;
  final String? notes;
}

class PetInput {
  const PetInput({
    this.id,
    required this.clinicId,
    required this.currentUserId,
    required this.customerId,
    required this.name,
    required this.species,
    this.breed,
    this.sex,
    this.birthDate,
    this.weightKg,
    this.notes,
  });

  final String? id;
  final String clinicId;
  final String currentUserId;
  final String customerId;
  final String name;
  final String species;
  final String? breed;
  final String? sex;
  final DateTime? birthDate;
  final double? weightKg;
  final String? notes;
}

class VaccinationInput {
  const VaccinationInput({
    required this.clinicId,
    required this.currentUserId,
    required this.customerId,
    required this.petId,
    required this.vaccineName,
    required this.status,
    this.dose,
    this.applicationDate,
    this.nextDueDate,
    this.batchNumber,
    this.manufacturer,
    this.notes,
  });

  final String clinicId;
  final String currentUserId;
  final String customerId;
  final String petId;
  final String vaccineName;
  final String status;
  final String? dose;
  final DateTime? applicationDate;
  final DateTime? nextDueDate;
  final String? batchNumber;
  final String? manufacturer;
  final String? notes;
}

class ExamInput {
  const ExamInput({
    required this.clinicId,
    required this.currentUserId,
    required this.customerId,
    required this.petId,
    required this.examName,
    required this.requestedDate,
    this.examCategory,
    this.laboratoryName,
    this.resultDueDate,
    this.notes,
  });

  final String clinicId;
  final String currentUserId;
  final String customerId;
  final String petId;
  final String examName;
  final DateTime requestedDate;
  final String? examCategory;
  final String? laboratoryName;
  final DateTime? resultDueDate;
  final String? notes;
}

String vaccinationStatusLabel(String status) {
  return switch (status) {
    'scheduled' => 'Agendada',
    'completed' => 'Aplicada',
    'overdue' => 'Atrasada',
    'cancelled' => 'Cancelada',
    _ => status,
  };
}

String examStatusLabel(String status) {
  return switch (status) {
    'requested' => 'Solicitado',
    'collected' => 'Coletado',
    'processing' => 'Em análise',
    'completed' => 'Concluído',
    'cancelled' => 'Cancelado',
    _ => status,
  };
}

String packageStatusLabel(String status) {
  return switch (status) {
    'active' => 'Ativo',
    'paused' => 'Pausado',
    'completed' => 'Concluído',
    'cancelled' => 'Cancelado',
    _ => status,
  };
}

String isoDate(DateTime value) {
  return '${value.year.toString().padLeft(4, '0')}-${value.month.toString().padLeft(2, '0')}-${value.day.toString().padLeft(2, '0')}';
}

DateTime? _parseDateTime(Object? value) {
  if (value is! String || value.isEmpty) return null;
  return DateTime.tryParse(value)?.toLocal();
}

DateTime? _parseDateOnly(String? value) {
  if (value == null || value.isEmpty) return null;
  final parts = value.split('-').map(int.tryParse).toList();
  if (parts.length != 3 || parts.any((part) => part == null)) return null;
  return DateTime(parts[0]!, parts[1]!, parts[2]!);
}

double? _number(Object? value) {
  if (value is num) return value.toDouble();
  if (value is String) return double.tryParse(value);
  return null;
}

String _relationText(Object? value, String key, {required String fallback}) {
  final relation = _relationMap(value);
  return relation[key] as String? ?? fallback;
}

Map<String, dynamic> _relationMap(Object? value) {
  if (value is List &&
      value.isNotEmpty &&
      value.first is Map<String, dynamic>) {
    return value.first as Map<String, dynamic>;
  }
  if (value is Map<String, dynamic>) return value;
  return const {};
}
