import 'package:covet_mobile/src/core/models/clinical_models.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('AppointmentRecord preserva campos críticos no cache', () {
    final appointment = AppointmentRecord.fromSupabase({
      'id': 'appt-1',
      'customer_id': 'customer-1',
      'pet_id': 'pet-1',
      'professional_id': 'user-1',
      'appointment_type': 'grooming',
      'status': 'in_progress',
      'scheduled_start': '2026-04-18T13:00:00.000Z',
      'scheduled_end': '2026-04-18T14:00:00.000Z',
      'customers': {'full_name': 'Ana Silva'},
      'pets': {'name': 'Thor'},
      'notes': 'Banho completo',
      'billing_mode': 'grooming',
      'grooming_service_mode': 'bath_trim',
      'grooming_bath_price': 80,
      'grooming_trim_price': 50,
      'created_at': '2026-04-18T12:40:00.000Z',
    });

    final cached = AppointmentRecord.fromJson(appointment.toJson());

    expect(cached.id, 'appt-1');
    expect(cached.customerName, 'Ana Silva');
    expect(cached.petName, 'Thor');
    expect(cached.typeLabel, 'Banho e tosa');
    expect(cached.statusLabel, 'Em execução');
    expect(cached.groomingTotal, 130);
  });

  test('CalendarQuery cria chave separada por permissões', () {
    final base = CalendarQuery(
      month: DateTime(2026, 4),
      canReadAgenda: true,
      canReadVaccines: false,
      canReadExams: false,
      canReadPackages: false,
    );
    final expanded = CalendarQuery(
      month: DateTime(2026, 4),
      canReadAgenda: true,
      canReadVaccines: true,
      canReadExams: true,
      canReadPackages: true,
    );

    expect(base.cacheKey, isNot(expanded.cacheKey));
    expect(expanded.start, DateTime(2026, 4));
    expect(expanded.end.day, 30);
  });

  test('InpatientSummary serializa última nota clínica', () {
    final appointment = AppointmentRecord.fromSupabase({
      'id': 'appt-2',
      'customer_id': 'customer-2',
      'pet_id': 'pet-2',
      'appointment_type': 'consultation',
      'status': 'completed',
      'scheduled_start': '2026-04-18T13:00:00.000Z',
      'scheduled_end': '2026-04-18T14:00:00.000Z',
      'customers': {'full_name': 'Carlos Pereira'},
      'pets': {'name': 'Luna'},
      'created_at': '2026-04-18T12:40:00.000Z',
    });
    final summary = InpatientSummary(
      appointment: appointment,
      noteCount: 1,
      latestNote: ClinicalNoteRecord.fromSupabase({
        'id': 'note-1',
        'appointment_id': 'appt-2',
        'note_type': 'discharge',
        'note': 'Alta com retorno em 7 dias.',
        'is_private': false,
        'created_by': 'user-1',
        'created_at': '2026-04-18T14:10:00.000Z',
      }),
    );

    final cached = InpatientSummary.fromJson(summary.toJson());

    expect(cached.noteCount, 1);
    expect(cached.latestNote?.noteTypeLabel, 'Alta');
    expect(cached.appointment.statusLabel, 'Concluído');
  });
}
