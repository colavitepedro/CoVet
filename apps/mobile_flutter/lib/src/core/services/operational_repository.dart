import 'package:supabase_flutter/supabase_flutter.dart';

import '../models/operational_models.dart';

class OperationalRepository {
  const OperationalRepository(this.supabase);

  final SupabaseClient supabase;

  Future<List<AppointmentSummary>> loadUpcomingAppointments(
      String clinicId) async {
    final today = DateTime.now();
    final start = DateTime(today.year, today.month, today.day);
    final rows = await supabase
        .from('appointments')
        .select(
          'id, appointment_type, scheduled_start, status, notes, customers(full_name), pets!appointments_pet_clinic_fk(name)',
        )
        .eq('clinic_id', clinicId)
        .gte('scheduled_start', start.toIso8601String())
        .order('scheduled_start', ascending: true)
        .limit(12);

    return rows
        .whereType<Map<String, dynamic>>()
        .map((row) => AppointmentSummary(
              id: row['id'] as String? ?? '',
              time: _formatTime(row['scheduled_start'] as String?),
              petName: _relationText(row['pets'], 'name',
                  fallback: 'Pet não informado'),
              customerName: _relationText(
                row['customers'],
                'full_name',
                fallback: 'Cliente não informado',
              ),
              service:
                  _appointmentTypeLabel(row['appointment_type'] as String?),
              professional: 'Equipe CoVet',
              status: _appointmentStatusLabel(row['status'] as String?),
            ))
        .toList();
  }

  Future<List<CustomerSummary>> loadCustomers(String clinicId) async {
    final rows = await supabase
        .from('customers')
        .select('id, full_name, phone, email')
        .eq('clinic_id', clinicId)
        .isFilter('deleted_at', null)
        .order('full_name', ascending: true)
        .limit(50);

    return rows.whereType<Map<String, dynamic>>().map((row) {
      final name = row['full_name'] as String? ?? 'Cliente sem nome';
      return CustomerSummary(
        id: row['id'] as String? ?? '',
        name: name,
        initials: _initials(name),
        contact:
            row['phone'] as String? ?? row['email'] as String? ?? 'Sem contato',
      );
    }).toList();
  }

  Future<List<PetSummary>> loadPets(String clinicId) async {
    final rows = await supabase
        .from('pets')
        .select('id, customer_id, name, species, breed, customers(full_name)')
        .eq('clinic_id', clinicId)
        .isFilter('deleted_at', null)
        .order('name', ascending: true)
        .limit(50);

    return rows
        .whereType<Map<String, dynamic>>()
        .map((row) => PetSummary(
              id: row['id'] as String? ?? '',
              customerId: row['customer_id'] as String?,
              name: row['name'] as String? ?? 'Pet sem nome',
              species: row['species'] as String? ?? 'Espécie não informada',
              breed: row['breed'] as String? ?? 'Raça não informada',
              customerName: _relationText(
                row['customers'],
                'full_name',
                fallback: 'Tutor não informado',
              ),
              status: 'Ativo',
            ))
        .toList();
  }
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

String _formatTime(String? value) {
  if (value == null) {
    return '--:--';
  }

  final parsed = DateTime.tryParse(value)?.toLocal();
  if (parsed == null) {
    return '--:--';
  }

  return '${parsed.hour.toString().padLeft(2, '0')}:${parsed.minute.toString().padLeft(2, '0')}';
}

String _appointmentTypeLabel(String? value) {
  return switch (value) {
    'consultation' => 'Consulta clínica',
    'vaccine' => 'Vacinação',
    'exam' => 'Exame',
    'surgery' => 'Cirurgia',
    'grooming' => 'Banho e tosa',
    _ => 'Atendimento',
  };
}

String _appointmentStatusLabel(String? value) {
  return switch (value) {
    'scheduled' => 'Agendado',
    'in_progress' => 'Em atendimento',
    'completed' => 'Finalizado',
    'cancelled' => 'Cancelado',
    _ => 'Pendente',
  };
}

String _initials(String value) {
  final parts = value
      .trim()
      .split(RegExp(r'\s+'))
      .where((part) => part.isNotEmpty)
      .toList();
  if (parts.isEmpty) {
    return 'CV';
  }

  if (parts.length == 1) {
    return parts.first
        .substring(0, parts.first.length >= 2 ? 2 : 1)
        .toUpperCase();
  }

  return '${parts.first[0]}${parts.last[0]}'.toUpperCase();
}
