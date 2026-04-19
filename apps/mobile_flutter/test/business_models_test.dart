import 'package:covet_mobile/src/core/models/business_models.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('QuoteDetailRecord monta orçamento completo vindo do BFF mobile', () {
    final detail = QuoteDetailRecord.fromJson({
      'quote': {
        'id': 'quote-1',
        'quote_number': 42,
        'title': 'Plano cirúrgico',
        'status': 'approved',
        'subtotal': 500,
        'discount_total': 20,
        'loyalty_discount': 30,
        'total': 450,
        'created_at': '2026-04-19T12:00:00.000Z',
        'customers': {'full_name': 'Ana Silva'},
        'pets': {'name': 'Thor'},
      },
      'items': [
        {
          'id': 'item-1',
          'item_type': 'service',
          'description': 'Consulta',
          'quantity': 1,
          'unit_price': 200,
          'item_discount': 0,
          'line_total': 200,
        },
      ],
      'shares': [
        {
          'id': 'share-1',
          'channel': 'email',
          'recipient': 'ana@example.com',
          'delivery_status': 'sent',
          'sent_at': '2026-04-19T12:05:00.000Z',
        },
      ],
      'acceptance': {
        'id': 'accept-1',
        'signer_name': 'Ana Silva',
        'accepted_at': '2026-04-19T12:10:00.000Z',
      },
      'redemptions': [
        {
          'id': 'redemption-1',
          'points_spent': 300,
          'monetary_discount': 30,
          'status': 'applied',
          'created_at': '2026-04-19T12:02:00.000Z',
        },
      ],
    });

    expect(detail.quote.customerName, 'Ana Silva');
    expect(detail.items.single.description, 'Consulta');
    expect(detail.shares.single.channel, 'email');
    expect(detail.acceptance?.signerName, 'Ana Silva');
    expect(detail.redemptions.single.pointsSpent, 300);
  });

  test('MobileReportsData calcula receita convertida e respeita permissões',
      () {
    final report = MobileReportsData.fromJson({
      'startDate': '2026-04-01',
      'endDate': '2026-04-19',
      'permissions': {
        'agenda': true,
        'quotes': true,
        'stock': false,
        'audit': false,
      },
      'appointments': [
        {
          'id': 'appt-1',
          'appointment_type': 'consultation',
          'status': 'completed',
          'scheduled_start': '2026-04-19T10:00:00.000Z',
          'customers': {'full_name': 'Carlos Pereira'},
          'pets': {'name': 'Luna'},
        },
      ],
      'quotes': [
        {
          'id': 'quote-1',
          'quote_number': 10,
          'title': 'Consulta',
          'status': 'converted',
          'total': 120,
          'created_at': '2026-04-19T10:00:00.000Z',
          'customers': {'full_name': 'Carlos Pereira'},
          'pets': {'name': 'Luna'},
        },
        {
          'id': 'quote-2',
          'quote_number': 11,
          'title': 'Vacina',
          'status': 'sent',
          'total': 80,
          'created_at': '2026-04-19T11:00:00.000Z',
          'customers': {'full_name': 'Ana Silva'},
          'pets': {'name': 'Thor'},
        },
      ],
      'movements': [],
      'auditEvents': [],
    });

    expect(report.permissions['agenda'], true);
    expect(report.appointments.single.customerName, 'Carlos Pereira');
    expect(report.quotes.length, 2);
    expect(report.convertedRevenue, 120);
  });
}
