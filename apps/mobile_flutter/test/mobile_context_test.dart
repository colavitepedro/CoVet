import 'package:covet_mobile/src/core/models/mobile_context.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test(
      'MobileAppContext serializa contexto para cache local sem perder permissões',
      () {
    const context = MobileAppContext(
      user: MobileUser(
        id: 'user-1',
        email: 'ana@covet.test',
        displayName: 'Ana Silva',
      ),
      activeMembership: MobileMembership(
        clinicId: 'clinic-1',
        clinicName: 'CoVet Centro',
        roleId: 'role-1',
        roleCode: 'ADMIN',
        roleName: 'Administrador',
        themeId: 'oceano',
        activatedAt: null,
      ),
      memberships: [
        MobileMembership(
          clinicId: 'clinic-1',
          clinicName: 'CoVet Centro',
          roleId: 'role-1',
          roleCode: 'ADMIN',
          roleName: 'Administrador',
          themeId: 'oceano',
          activatedAt: null,
        ),
      ],
      permissions: ['agenda.read', 'quotes.write'],
    );

    final restored = MobileAppContext.fromJson(context.toJson());

    expect(restored.user.id, 'user-1');
    expect(restored.activeMembership.clinicId, 'clinic-1');
    expect(restored.memberships.single.roleCode, 'ADMIN');
    expect(restored.hasPermission('quotes.write'), true);
    expect(restored.hasPermission('stock.manage'), false);
  });
}
