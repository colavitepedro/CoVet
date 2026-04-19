import 'package:supabase_flutter/supabase_flutter.dart';

import '../models/clinic_records_models.dart';

class ClinicRecordsRepository {
  const ClinicRecordsRepository(this.supabase);

  final SupabaseClient supabase;

  Future<List<CustomerRecord>> loadCustomers(String clinicId) async {
    final rows = await supabase
        .from('customers')
        .select(
            'id, full_name, document, email, phone, notes, is_active, created_at')
        .eq('clinic_id', clinicId)
        .order('full_name', ascending: true)
        .limit(1000);

    return rows
        .whereType<Map<String, dynamic>>()
        .map(CustomerRecord.fromSupabase)
        .toList();
  }

  Future<void> saveCustomer(CustomerInput input) async {
    final name = input.fullName.trim();
    if (name.length < 3) {
      throw const ClinicRecordsRepositoryException(
          'Informe o nome completo com pelo menos 3 caracteres.');
    }

    final payload = {
      'full_name': name,
      'document': _blankToNull(input.document),
      'email': _blankToNull(input.email)?.toLowerCase(),
      'phone': _blankToNull(input.phone),
      'notes': _blankToNull(input.notes),
    };

    if (input.id == null) {
      await supabase.from('customers').insert({
        'clinic_id': input.clinicId,
        'created_by': input.currentUserId,
        ...payload,
      });
      return;
    }

    await supabase
        .from('customers')
        .update(payload)
        .eq('clinic_id', input.clinicId)
        .eq('id', input.id!);
  }

  Future<void> setCustomerActive({
    required String clinicId,
    required String customerId,
    required bool isActive,
  }) async {
    await supabase
        .from('customers')
        .update({
          'is_active': isActive,
          'deleted_at':
              isActive ? null : DateTime.now().toUtc().toIso8601String(),
        })
        .eq('clinic_id', clinicId)
        .eq('id', customerId);
  }

  Future<List<PetRecord>> loadPets(String clinicId) async {
    final rows = await supabase
        .from('pets')
        .select(
            'id, customer_id, name, species, breed, sex, birth_date, weight_kg, notes, is_active, created_at, customers(full_name)')
        .eq('clinic_id', clinicId)
        .order('created_at', ascending: false)
        .limit(1000);

    return rows
        .whereType<Map<String, dynamic>>()
        .map(PetRecord.fromSupabase)
        .toList();
  }

  Future<void> savePet(PetInput input) async {
    if (input.customerId.trim().isEmpty) {
      throw const ClinicRecordsRepositoryException('Selecione o tutor.');
    }
    if (input.name.trim().length < 2) {
      throw const ClinicRecordsRepositoryException(
          'Informe o nome do pet com pelo menos 2 caracteres.');
    }
    if (input.species.trim().length < 2) {
      throw const ClinicRecordsRepositoryException('Informe a espécie do pet.');
    }

    final payload = {
      'customer_id': input.customerId,
      'name': input.name.trim(),
      'species': input.species.trim(),
      'breed': _blankToNull(input.breed),
      'sex': _blankToNull(input.sex),
      'birth_date': input.birthDate == null ? null : isoDate(input.birthDate!),
      'weight_kg': input.weightKg,
      'notes': _blankToNull(input.notes),
    };

    if (input.id == null) {
      await supabase.from('pets').insert({
        'clinic_id': input.clinicId,
        'created_by': input.currentUserId,
        ...payload,
      });
      return;
    }

    await supabase
        .from('pets')
        .update(payload)
        .eq('clinic_id', input.clinicId)
        .eq('id', input.id!);
  }

  Future<void> setPetActive({
    required String clinicId,
    required String petId,
    required bool isActive,
  }) async {
    await supabase
        .from('pets')
        .update({
          'is_active': isActive,
          'deleted_at':
              isActive ? null : DateTime.now().toUtc().toIso8601String(),
        })
        .eq('clinic_id', clinicId)
        .eq('id', petId);
  }

  Future<List<VaccinationRecord>> loadVaccinations(String clinicId) async {
    final rows = await supabase
        .from('vaccinations')
        .select(
          'id, customer_id, pet_id, vaccine_name, dose, application_date, next_due_date, status, batch_number, manufacturer, notes, customers(full_name), pets!vaccinations_pet_clinic_fk(name)',
        )
        .eq('clinic_id', clinicId)
        .order('created_at', ascending: false)
        .limit(700);

    return rows
        .whereType<Map<String, dynamic>>()
        .map(VaccinationRecord.fromSupabase)
        .toList();
  }

  Future<void> createVaccination(VaccinationInput input) async {
    if (input.customerId.trim().isEmpty || input.petId.trim().isEmpty) {
      throw const ClinicRecordsRepositoryException('Selecione tutor e pet.');
    }
    if (input.vaccineName.trim().length < 2) {
      throw const ClinicRecordsRepositoryException(
          'Informe o nome da vacina com pelo menos 2 caracteres.');
    }
    final appliedDate = input.status == 'completed'
        ? input.applicationDate ?? DateTime.now()
        : input.applicationDate;
    if (appliedDate != null &&
        input.nextDueDate != null &&
        input.nextDueDate!.isBefore(appliedDate)) {
      throw const ClinicRecordsRepositoryException(
          'A próxima dose não pode ser anterior à aplicação.');
    }

    await supabase.from('vaccinations').insert({
      'clinic_id': input.clinicId,
      'customer_id': input.customerId,
      'pet_id': input.petId,
      'vaccine_name': input.vaccineName.trim(),
      'dose': _blankToNull(input.dose),
      'application_date': appliedDate == null ? null : isoDate(appliedDate),
      'next_due_date':
          input.nextDueDate == null ? null : isoDate(input.nextDueDate!),
      'status': input.status,
      'batch_number': _blankToNull(input.batchNumber),
      'manufacturer': _blankToNull(input.manufacturer),
      'notes': _blankToNull(input.notes),
      'created_by': input.currentUserId,
    });
  }

  Future<void> updateVaccinationStatus({
    required String clinicId,
    required VaccinationRecord vaccination,
    required String status,
  }) async {
    final payload = <String, dynamic>{'status': status};
    if (status == 'completed' && vaccination.applicationDate == null) {
      payload['application_date'] = isoDate(DateTime.now());
    }
    if (status == 'scheduled') {
      payload['application_date'] = vaccination.applicationDate == null
          ? null
          : isoDate(vaccination.applicationDate!);
    }
    await supabase
        .from('vaccinations')
        .update(payload)
        .eq('clinic_id', clinicId)
        .eq('id', vaccination.id);
  }

  Future<List<ExamRecord>> loadExams(String clinicId) async {
    final rows = await supabase
        .from('exam_orders')
        .select(
          'id, customer_id, pet_id, exam_name, exam_category, laboratory_name, requested_date, collection_date, result_due_date, result_date, status, result_summary, notes, customers(full_name), pets!exam_orders_pet_clinic_fk(name)',
        )
        .eq('clinic_id', clinicId)
        .order('requested_date', ascending: false)
        .limit(700);

    return rows
        .whereType<Map<String, dynamic>>()
        .map(ExamRecord.fromSupabase)
        .toList();
  }

  Future<void> createExam(ExamInput input) async {
    if (input.customerId.trim().isEmpty || input.petId.trim().isEmpty) {
      throw const ClinicRecordsRepositoryException('Selecione tutor e pet.');
    }
    if (input.examName.trim().length < 2) {
      throw const ClinicRecordsRepositoryException(
          'Informe o nome do exame com pelo menos 2 caracteres.');
    }

    await supabase.from('exam_orders').insert({
      'clinic_id': input.clinicId,
      'customer_id': input.customerId,
      'pet_id': input.petId,
      'exam_name': input.examName.trim(),
      'exam_category': _blankToNull(input.examCategory),
      'laboratory_name': _blankToNull(input.laboratoryName),
      'requested_date': isoDate(input.requestedDate),
      'result_due_date':
          input.resultDueDate == null ? null : isoDate(input.resultDueDate!),
      'notes': _blankToNull(input.notes),
      'created_by': input.currentUserId,
    });
  }

  Future<void> updateExamStatus({
    required String clinicId,
    required ExamRecord exam,
    required String status,
  }) async {
    final payload = <String, dynamic>{'status': status};
    if (status == 'collected' && exam.collectionDate == null) {
      payload['collection_date'] = isoDate(DateTime.now());
    }
    if (status == 'completed' && exam.resultDate == null) {
      payload['result_date'] = isoDate(DateTime.now());
    }
    if (status == 'requested') {
      payload['result_date'] = null;
    }
    await supabase
        .from('exam_orders')
        .update(payload)
        .eq('clinic_id', clinicId)
        .eq('id', exam.id);
  }

  Future<List<CustomerPackageRecord>> loadCustomerPackages(
      String clinicId) async {
    final rows = await supabase
        .from('customer_packages')
        .select(
          'id, customer_id, package_id, pet_id, status, assigned_at, start_date, expires_at, notes, customers(full_name), pets(name), packages(name,total_price)',
        )
        .eq('clinic_id', clinicId)
        .order('assigned_at', ascending: false)
        .limit(700);

    return rows
        .whereType<Map<String, dynamic>>()
        .map(CustomerPackageRecord.fromSupabase)
        .toList();
  }
}

class ClinicRecordsRepositoryException implements Exception {
  const ClinicRecordsRepositoryException(this.message);

  final String message;

  @override
  String toString() => message;
}

String? _blankToNull(String? value) {
  final normalized = value?.trim();
  if (normalized == null || normalized.isEmpty) return null;
  return normalized;
}
