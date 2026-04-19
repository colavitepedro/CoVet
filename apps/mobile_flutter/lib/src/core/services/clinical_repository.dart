import 'package:supabase_flutter/supabase_flutter.dart';

import '../models/clinical_models.dart';

class ClinicalRepository {
  const ClinicalRepository(this.supabase);

  final SupabaseClient supabase;

  static const _appointmentSelect =
      'id, customer_id, pet_id, professional_id, appointment_type, scheduled_start, scheduled_end, status, cancellation_reason, notes, billing_mode, service_label, service_unit_price, financial_quote_id, follow_up_of_appointment_id, created_at, grooming_service_mode, grooming_bath_label, grooming_bath_price, grooming_trim_label, grooming_trim_price, customers(full_name), pets!appointments_pet_clinic_fk(name)';

  Future<List<AppointmentRecord>> loadAppointments({
    required String clinicId,
    required AppointmentQuery query,
  }) async {
    var request = supabase
        .from('appointments')
        .select(_appointmentSelect)
        .eq('clinic_id', clinicId)
        .gte('scheduled_start', query.start.toUtc().toIso8601String())
        .lte('scheduled_start', query.end.toUtc().toIso8601String());

    if (query.type != null && query.type!.isNotEmpty) {
      request = request.eq('appointment_type', query.type!);
    }

    if (query.status != null &&
        query.status!.isNotEmpty &&
        query.status != 'all') {
      request = request.eq('status', query.status!);
    }

    if (query.professionalId != null && query.professionalId!.isNotEmpty) {
      request = request.eq('professional_id', query.professionalId!);
    }

    final rows = await request
        .order('scheduled_start', ascending: !query.descending)
        .limit(query.limit);
    final appointments = rows
        .whereType<Map<String, dynamic>>()
        .map(AppointmentRecord.fromSupabase)
        .toList();
    final search = query.search?.trim().toLowerCase();
    if (search == null || search.length < 2) {
      return appointments;
    }

    return appointments
        .where((appointment) => appointment.searchIndex.contains(search))
        .toList();
  }

  Future<void> createAppointment(CreateAppointmentInput input) async {
    if (input.customerId.trim().isEmpty || input.petId.trim().isEmpty) {
      throw const ClinicalRepositoryException('Selecione tutor e pet.');
    }

    if (!input.scheduledEnd.isAfter(input.scheduledStart)) {
      throw const ClinicalRepositoryException(
          'O horário final deve ser depois do início.');
    }

    final notes = input.notes?.trim();
    final payload = <String, dynamic>{
      'clinic_id': input.clinicId,
      'customer_id': input.customerId,
      'pet_id': input.petId,
      'professional_id': _blankToNull(input.professionalId),
      'appointment_type': input.type,
      'scheduled_start': input.scheduledStart.toUtc().toIso8601String(),
      'scheduled_end': input.scheduledEnd.toUtc().toIso8601String(),
      'notes': notes == null || notes.isEmpty ? null : notes,
      'billing_mode': input.billingMode,
      'package_usage_items': <Map<String, dynamic>>[],
      'created_by': input.currentUserId,
    };

    if (input.type == 'grooming') {
      payload.addAll({
        'billing_mode': input.billingMode == 'package' ? 'package' : 'grooming',
        'grooming_service_mode': input.groomingMode ?? 'bath_trim',
        'grooming_bath_label': _blankToNull(input.groomingBathLabel),
        'grooming_bath_price': input.groomingBathPrice,
        'grooming_trim_label': _blankToNull(input.groomingTrimLabel),
        'grooming_trim_price': input.groomingTrimPrice,
      });
    }

    final response = await supabase.from('appointments').insert(payload);
    if (response is PostgrestException) {
      throw ClinicalRepositoryException(response.message);
    }
  }

  Future<void> rescheduleAppointment(RescheduleAppointmentInput input) async {
    if (!input.scheduledEnd.isAfter(input.scheduledStart)) {
      throw const ClinicalRepositoryException(
          'O horário final deve ser depois do início.');
    }

    await supabase
        .from('appointments')
        .update({
          'scheduled_start': input.scheduledStart.toUtc().toIso8601String(),
          'scheduled_end': input.scheduledEnd.toUtc().toIso8601String(),
          'professional_id': _blankToNull(input.professionalId),
          'status': 'scheduled',
        })
        .eq('clinic_id', input.clinicId)
        .eq('id', input.appointmentId);
  }

  Future<void> deleteAppointment({
    required String clinicId,
    required String appointmentId,
  }) async {
    await supabase
        .from('appointments')
        .delete()
        .eq('clinic_id', clinicId)
        .eq('id', appointmentId);
  }

  Future<void> setAppointmentStatus({
    required String appointmentId,
    required String status,
    String? cancellationReason,
  }) async {
    if (status == 'cancelled' &&
        (cancellationReason == null || cancellationReason.trim().isEmpty)) {
      throw const ClinicalRepositoryException(
          'Informe o motivo do cancelamento.');
    }

    await supabase.rpc('set_appointment_workflow_status', params: {
      'p_appointment_id': appointmentId,
      'p_next_status': status,
      'p_cancellation_reason':
          status == 'cancelled' ? cancellationReason?.trim() : null,
    });
  }

  Future<List<ClinicalNoteRecord>> loadClinicalNotes({
    required String clinicId,
    required String appointmentId,
  }) async {
    final rows = await supabase
        .from('appointment_clinical_notes')
        .select(
            'id, appointment_id, note_type, note, is_private, created_by, created_at')
        .eq('clinic_id', clinicId)
        .eq('appointment_id', appointmentId)
        .order('created_at', ascending: false)
        .limit(100);

    return rows
        .whereType<Map<String, dynamic>>()
        .map(ClinicalNoteRecord.fromSupabase)
        .toList();
  }

  Future<void> addClinicalNote({
    required String clinicId,
    required String appointmentId,
    required String currentUserId,
    required String noteType,
    required String note,
    required bool isPrivate,
  }) async {
    final normalizedNote = note.trim();
    if (normalizedNote.length < 3) {
      throw const ClinicalRepositoryException(
          'A nota precisa ter pelo menos 3 caracteres.');
    }

    await supabase.from('appointment_clinical_notes').insert({
      'clinic_id': clinicId,
      'appointment_id': appointmentId,
      'note_type': noteType,
      'note': normalizedNote,
      'is_private': isPrivate,
      'created_by': currentUserId,
    });
  }

  Future<List<ProfessionalOption>> loadProfessionals(String clinicId) async {
    final response = await supabase.rpc('list_clinic_professionals', params: {
      'p_clinic_id': clinicId,
    });

    if (response is! List) {
      return [];
    }

    return response
        .whereType<Map<String, dynamic>>()
        .map(ProfessionalOption.fromSupabase)
        .where((item) => item.userId.isNotEmpty)
        .toList();
  }

  Future<List<CalendarEventRecord>> loadCalendarEvents({
    required String clinicId,
    required CalendarQuery query,
  }) async {
    final loaders = <Future<List<CalendarEventRecord>>>[];

    if (query.canReadAgenda) {
      loaders.add(
        loadAppointments(
          clinicId: clinicId,
          query: AppointmentQuery(
            start: query.start,
            end: query.end,
            limit: 500,
          ),
        ).then(
          (appointments) => appointments
              .where((item) => item.status != 'cancelled')
              .map(_calendarEventFromAppointment)
              .toList(),
        ),
      );
    }

    if (query.canReadVaccines) {
      loaders.add(_loadVaccinationEvents(clinicId, query));
    }

    if (query.canReadExams) {
      loaders.add(_loadExamEvents(clinicId, query));
    }

    if (query.canReadPackages) {
      loaders.add(_loadPackageEvents(clinicId, query));
    }

    final events = (await Future.wait(loaders)).expand((list) => list).toList();
    events.sort(compareCalendarEvents);
    return events
        .where((event) => isInRange(event.date, query.start, query.end))
        .toList();
  }

  Future<List<InpatientSummary>> loadInpatientSummaries({
    required String clinicId,
    required DateTime start,
    required DateTime end,
  }) async {
    final results = await Future.wait<dynamic>([
      loadAppointments(
        clinicId: clinicId,
        query: AppointmentQuery(
          start: start,
          end: end,
          limit: 500,
          descending: true,
        ),
      ),
      supabase
          .from('appointment_clinical_notes')
          .select(
              'id, appointment_id, note_type, note, is_private, created_by, created_at')
          .eq('clinic_id', clinicId)
          .gte('created_at', start.toUtc().toIso8601String())
          .order('created_at', ascending: false)
          .limit(1000),
    ]);
    final appointments = results[0] as List<AppointmentRecord>;
    final notesRows = results[1] as List<dynamic>;
    final notes = notesRows
        .whereType<Map<String, dynamic>>()
        .map(ClinicalNoteRecord.fromSupabase)
        .toList();
    final notesByAppointment = <String, List<ClinicalNoteRecord>>{};
    for (final note in notes) {
      notesByAppointment.putIfAbsent(note.appointmentId, () => []).add(note);
    }

    return appointments.map((appointment) {
      final list =
          notesByAppointment[appointment.id] ?? const <ClinicalNoteRecord>[];
      return InpatientSummary(
        appointment: appointment,
        noteCount: list.length,
        latestNote: list.isEmpty ? null : list.first,
      );
    }).toList();
  }

  Future<List<CalendarEventRecord>> _loadVaccinationEvents(
    String clinicId,
    CalendarQuery query,
  ) async {
    final rows = await supabase
        .from('vaccinations')
        .select(
            'id, vaccine_name, status, application_date, next_due_date, pets(name), customers(full_name)')
        .eq('clinic_id', clinicId)
        .limit(500);
    final events = <CalendarEventRecord>[];
    for (final row in rows.whereType<Map<String, dynamic>>()) {
      final petName = _relationText(row['pets'], 'name', fallback: 'Pet');
      final customerName =
          _relationText(row['customers'], 'full_name', fallback: 'Tutor');
      final subtitle =
          '${row['vaccine_name'] ?? 'Vacina'} · $petName · $customerName';
      final status =
          _vaccinationStatusLabel(row['status'] as String? ?? 'scheduled');
      final applied = _parseDateOnly(row['application_date'] as String?);
      final due = _parseDateOnly(row['next_due_date'] as String?);
      if (applied != null) {
        events.add(CalendarEventRecord(
          id: 'vaccine-applied-${row['id']}',
          recordId: row['id'] as String? ?? '',
          source: 'vaccine',
          date: applied,
          title: 'Aplicação de vacina',
          subtitle: subtitle,
          statusLabel: status,
          sourceLabel: 'Vacinas',
        ));
      }
      if (due != null) {
        events.add(CalendarEventRecord(
          id: 'vaccine-due-${row['id']}',
          recordId: row['id'] as String? ?? '',
          source: 'vaccine',
          date: due,
          title: 'Próxima dose',
          subtitle: subtitle,
          statusLabel: status,
          sourceLabel: 'Vacinas',
        ));
      }
    }
    return events;
  }

  Future<List<CalendarEventRecord>> _loadExamEvents(
    String clinicId,
    CalendarQuery query,
  ) async {
    final rows = await supabase
        .from('exam_orders')
        .select(
            'id, exam_name, status, requested_date, collection_date, result_due_date, result_date, pets(name), customers(full_name)')
        .eq('clinic_id', clinicId)
        .limit(500);
    final events = <CalendarEventRecord>[];
    for (final row in rows.whereType<Map<String, dynamic>>()) {
      final petName = _relationText(row['pets'], 'name', fallback: 'Pet');
      final customerName =
          _relationText(row['customers'], 'full_name', fallback: 'Tutor');
      final subtitle =
          '${row['exam_name'] ?? 'Exame'} · $petName · $customerName';
      final status = _examStatusLabel(row['status'] as String? ?? 'requested');
      final dates = <String, DateTime?>{
        'Exame solicitado': _parseDateOnly(row['requested_date'] as String?),
        'Coleta de exame': _parseDateOnly(row['collection_date'] as String?),
        'Previsão de resultado':
            _parseDateOnly(row['result_due_date'] as String?),
        'Resultado liberado': _parseDateOnly(row['result_date'] as String?),
      };
      for (final entry in dates.entries) {
        if (entry.value == null) {
          continue;
        }
        events.add(CalendarEventRecord(
          id: 'exam-${entry.key}-${row['id']}',
          recordId: row['id'] as String? ?? '',
          source: 'exam',
          date: entry.value!,
          title: entry.key,
          subtitle: subtitle,
          statusLabel: status,
          sourceLabel: 'Exames',
        ));
      }
    }
    return events;
  }

  Future<List<CalendarEventRecord>> _loadPackageEvents(
    String clinicId,
    CalendarQuery query,
  ) async {
    final rows = await supabase
        .from('customer_packages')
        .select(
            'id, status, start_date, expires_at, completed_at, cancelled_at, customers(full_name), packages(name)')
        .eq('clinic_id', clinicId)
        .limit(500);
    final events = <CalendarEventRecord>[];
    for (final row in rows.whereType<Map<String, dynamic>>()) {
      final customerName =
          _relationText(row['customers'], 'full_name', fallback: 'Tutor');
      final packageName =
          _relationText(row['packages'], 'name', fallback: 'Pacote');
      final subtitle = '$packageName · $customerName';
      final status = _packageStatusLabel(row['status'] as String? ?? 'active');
      final dates = <String, DateTime?>{
        'Pacote iniciado': _parseDateOnly(row['start_date'] as String?),
        'Pacote expira': _parseDateOnly(row['expires_at'] as String?),
        'Pacote concluído': _parseDateTime(row['completed_at'] as String?),
        'Pacote cancelado': _parseDateTime(row['cancelled_at'] as String?),
      };
      for (final entry in dates.entries) {
        if (entry.value == null) {
          continue;
        }
        events.add(CalendarEventRecord(
          id: 'package-${entry.key}-${row['id']}',
          recordId: row['id'] as String? ?? '',
          source: 'package',
          date: entry.value!,
          title: entry.key,
          subtitle: subtitle,
          statusLabel: status,
          sourceLabel: 'Pacotes',
        ));
      }
    }
    return events;
  }
}

class ClinicalRepositoryException implements Exception {
  const ClinicalRepositoryException(this.message);

  final String message;

  @override
  String toString() => message;
}

CalendarEventRecord _calendarEventFromAppointment(
    AppointmentRecord appointment) {
  return CalendarEventRecord(
    id: 'appointment-${appointment.id}',
    recordId: appointment.id,
    source: 'appointment',
    date: appointment.scheduledStart,
    endDate: appointment.scheduledEnd,
    title: '${appointment.typeLabel} - ${appointment.petName}',
    subtitle: '${appointment.customerName} · ${appointment.timeRangeLabel}',
    statusLabel: appointment.statusLabel,
    sourceLabel: appointment.typeLabel,
    appointmentType: appointment.type,
    appointmentStatus: appointment.status,
  );
}

String? _blankToNull(String? value) {
  final normalized = value?.trim();
  if (normalized == null || normalized.isEmpty) {
    return null;
  }
  return normalized;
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

DateTime? _parseDateOnly(String? value) {
  if (value == null || value.isEmpty) {
    return null;
  }
  final parts = value.split('-').map(int.tryParse).toList();
  if (parts.length != 3 || parts.any((part) => part == null)) {
    return null;
  }
  return DateTime(parts[0]!, parts[1]!, parts[2]!, 12);
}

DateTime? _parseDateTime(String? value) {
  if (value == null || value.isEmpty) {
    return null;
  }
  return DateTime.tryParse(value)?.toLocal();
}

String _vaccinationStatusLabel(String status) {
  return switch (status) {
    'scheduled' => 'Agendada',
    'completed' => 'Aplicada',
    'overdue' => 'Atrasada',
    'cancelled' => 'Cancelada',
    _ => status,
  };
}

String _examStatusLabel(String status) {
  return switch (status) {
    'requested' => 'Solicitado',
    'collected' => 'Coletado',
    'processing' => 'Em análise',
    'completed' => 'Concluído',
    'cancelled' => 'Cancelado',
    _ => status,
  };
}

String _packageStatusLabel(String status) {
  return switch (status) {
    'active' => 'Ativo',
    'paused' => 'Pausado',
    'completed' => 'Concluído',
    'cancelled' => 'Cancelado',
    _ => status,
  };
}
