class MobileUser {
  const MobileUser({
    required this.id,
    required this.email,
    required this.displayName,
  });

  factory MobileUser.fromJson(Map<String, dynamic> json) {
    return MobileUser(
      id: json['id'] as String? ?? '',
      email: json['email'] as String? ?? '',
      displayName: json['displayName'] as String? ?? 'Usuário',
    );
  }

  final String id;
  final String email;
  final String displayName;

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'email': email,
      'displayName': displayName,
    };
  }
}

class MobileMembership {
  const MobileMembership({
    required this.clinicId,
    required this.clinicName,
    required this.roleId,
    required this.roleCode,
    required this.roleName,
    required this.themeId,
    required this.activatedAt,
  });

  factory MobileMembership.fromJson(Map<String, dynamic> json) {
    return MobileMembership(
      clinicId: json['clinicId'] as String? ?? '',
      clinicName: json['clinicName'] as String? ?? 'Clínica sem nome',
      roleId: json['roleId'] as String? ?? '',
      roleCode: json['roleCode'] as String? ?? 'USER',
      roleName: json['roleName'] as String? ?? 'Usuário',
      themeId: json['themeId'] as String? ?? 'oceano',
      activatedAt: json['activatedAt'] as String?,
    );
  }

  final String clinicId;
  final String clinicName;
  final String roleId;
  final String roleCode;
  final String roleName;
  final String themeId;
  final String? activatedAt;

  Map<String, dynamic> toJson() {
    return {
      'clinicId': clinicId,
      'clinicName': clinicName,
      'roleId': roleId,
      'roleCode': roleCode,
      'roleName': roleName,
      'themeId': themeId,
      'activatedAt': activatedAt,
    };
  }
}

class MobileAppContext {
  const MobileAppContext({
    required this.user,
    required this.activeMembership,
    required this.memberships,
    required this.permissions,
  });

  factory MobileAppContext.fromJson(Map<String, dynamic> json) {
    final membershipsJson = (json['memberships'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(MobileMembership.fromJson)
        .toList();

    return MobileAppContext(
      user: MobileUser.fromJson(json['user'] as Map<String, dynamic>? ?? {}),
      activeMembership: MobileMembership.fromJson(
        json['activeMembership'] as Map<String, dynamic>? ?? {},
      ),
      memberships: membershipsJson,
      permissions: (json['permissions'] as List<dynamic>? ?? [])
          .whereType<String>()
          .toList(),
    );
  }

  final MobileUser user;
  final MobileMembership activeMembership;
  final List<MobileMembership> memberships;
  final List<String> permissions;

  bool hasPermission(String code) => permissions.contains(code);

  bool hasAnyPermission(List<String> codes) {
    return codes.any(permissions.contains);
  }

  Map<String, dynamic> toJson() {
    return {
      'user': user.toJson(),
      'activeMembership': activeMembership.toJson(),
      'memberships':
          memberships.map((membership) => membership.toJson()).toList(),
      'permissions': permissions,
    };
  }
}

class ShellOverview {
  const ShellOverview({
    required this.attentionTotal,
    required this.failedNotifications,
    required this.pendingInvites,
    required this.queuedNotifications,
  });

  factory ShellOverview.fromJson(Map<String, dynamic> json) {
    final counts = json['counts'] as Map<String, dynamic>? ?? {};
    return ShellOverview(
      attentionTotal: counts['attentionTotal'] as int? ?? 0,
      failedNotifications: counts['failedNotifications'] as int? ?? 0,
      pendingInvites: counts['pendingInvites'] as int? ?? 0,
      queuedNotifications: counts['queuedNotifications'] as int? ?? 0,
    );
  }

  final int attentionTotal;
  final int failedNotifications;
  final int pendingInvites;
  final int queuedNotifications;
}
