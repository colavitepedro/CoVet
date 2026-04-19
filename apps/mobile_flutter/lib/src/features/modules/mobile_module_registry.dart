import 'package:flutter/material.dart';

import '../../core/models/mobile_context.dart';

class MobileModuleDefinition {
  const MobileModuleDefinition({
    required this.id,
    required this.title,
    required this.group,
    required this.subtitle,
    required this.icon,
    this.requiredPermissions = const [],
    this.availableOnMobile = false,
  });

  final String id;
  final String title;
  final String group;
  final String subtitle;
  final IconData icon;
  final List<String> requiredPermissions;
  final bool availableOnMobile;

  bool isAllowedFor(MobileAppContext? context) {
    if (requiredPermissions.isEmpty) {
      return true;
    }

    return context?.hasAnyPermission(requiredPermissions) ?? false;
  }

  bool isVisibleFor(MobileAppContext? context) {
    return availableOnMobile && isAllowedFor(context);
  }
}

const mobileModules = <MobileModuleDefinition>[
  MobileModuleDefinition(
    id: 'dashboard',
    title: 'Dashboard',
    group: 'Visão geral',
    subtitle: 'Indicadores do dia e alertas operacionais.',
    icon: Icons.dashboard_outlined,
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'agenda',
    title: 'Agenda',
    group: 'Rotina clínica',
    subtitle: 'Agendamentos, remarcações e status.',
    icon: Icons.calendar_month_outlined,
    requiredPermissions: ['agenda.read'],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'grooming',
    title: 'Banho e tosa',
    group: 'Rotina clínica',
    subtitle: 'Fila, serviços e rotina de banho e tosa.',
    icon: Icons.content_cut,
    requiredPermissions: ['agenda.read'],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'calendar',
    title: 'Calendário',
    group: 'Rotina clínica',
    subtitle: 'Agenda, vacinas, exames e pacotes em visão unificada.',
    icon: Icons.calendar_today_outlined,
    requiredPermissions: [
      'agenda.read',
      'vaccines.read',
      'exams.read',
      'packages.manage'
    ],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'appointments',
    title: 'Atendimentos',
    group: 'Rotina clínica',
    subtitle: 'Histórico clínico, status e notas vinculadas.',
    icon: Icons.monitor_heart_outlined,
    requiredPermissions: ['agenda.read'],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'inpatient',
    title: 'Internação',
    group: 'Rotina clínica',
    subtitle: 'Acompanhamento de pacientes internados.',
    icon: Icons.local_hospital_outlined,
    requiredPermissions: ['agenda.read'],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'customers',
    title: 'Clientes',
    group: 'Cadastros',
    subtitle: 'Tutores, contatos e histórico resumido.',
    icon: Icons.people_outline,
    requiredPermissions: ['customers.read', 'customers.write'],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'pets',
    title: 'Pets',
    group: 'Cadastros',
    subtitle: 'Cadastro, perfil e vínculo com tutores.',
    icon: Icons.pets_outlined,
    requiredPermissions: ['pets.read', 'pets.write'],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'catalog',
    title: 'Produtos e serviços',
    group: 'Cadastros',
    subtitle: 'Catálogo, preços e serviços da clínica.',
    icon: Icons.inventory_2_outlined,
    requiredPermissions: [
      'catalog.manage',
      'packages.manage',
      'loyalty.manage',
      'stock.read',
      'stock.manage'
    ],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'packages',
    title: 'Pacotes',
    group: 'Cadastros',
    subtitle: 'Pacotes, saldo e regras de uso.',
    icon: Icons.card_giftcard_outlined,
    requiredPermissions: ['packages.manage'],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'vaccines',
    title: 'Vacinas',
    group: 'Operação clínica',
    subtitle: 'Aplicações, reforços e rastreabilidade.',
    icon: Icons.vaccines_outlined,
    requiredPermissions: ['vaccines.read', 'vaccines.write'],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'exams',
    title: 'Exames',
    group: 'Operação clínica',
    subtitle: 'Pedidos, coletas e resultados.',
    icon: Icons.biotech_outlined,
    requiredPermissions: ['exams.read', 'exams.write'],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'stock',
    title: 'Estoque',
    group: 'Operação clínica',
    subtitle: 'Produtos, movimentações, alertas e histórico.',
    icon: Icons.warehouse_outlined,
    requiredPermissions: ['stock.read', 'stock.manage'],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'quotes',
    title: 'Orçamentos',
    group: 'Financeiro',
    subtitle: 'Propostas, itens, conversão e compartilhamento.',
    icon: Icons.receipt_long_outlined,
    requiredPermissions: ['quotes.read', 'quotes.write', 'quotes.convert'],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'loyalty',
    title: 'Fidelidade',
    group: 'Financeiro',
    subtitle: 'Regras, resgates e saldo por cliente.',
    icon: Icons.stars_outlined,
    requiredPermissions: ['loyalty.manage', 'loyalty.use'],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'finance',
    title: 'Caixa',
    group: 'Financeiro',
    subtitle: 'Resumo financeiro e caixa da clínica.',
    icon: Icons.account_balance_wallet_outlined,
    requiredPermissions: ['finance.read'],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'reports',
    title: 'Relatórios',
    group: 'Financeiro',
    subtitle: 'Relatórios e indicadores consolidados.',
    icon: Icons.description_outlined,
    requiredPermissions: ['reports.read'],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'indicators',
    title: 'Indicadores',
    group: 'Administração',
    subtitle: 'Painel executivo com operação, conversão e alertas.',
    icon: Icons.bar_chart_outlined,
    requiredPermissions: ['reports.read'],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'audit',
    title: 'Auditoria',
    group: 'Administração',
    subtitle: 'Trilha de eventos sensíveis e alterações.',
    icon: Icons.manage_search_outlined,
    requiredPermissions: ['audit.read'],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'settings',
    title: 'Sistema',
    group: 'Administração',
    subtitle: 'Clínica, usuários, roles, permissões e notificações.',
    icon: Icons.settings_outlined,
    requiredPermissions: ['users.manage', 'clinic.manage'],
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'profile',
    title: 'Perfil',
    group: 'Conta',
    subtitle: 'Dados do usuário, sessão e clínica ativa.',
    icon: Icons.person_outline,
    availableOnMobile: true,
  ),
  MobileModuleDefinition(
    id: 'guide',
    title: 'Guia de uso',
    group: 'Suporte',
    subtitle: 'Ajuda rápida para operar o CoVet no celular.',
    icon: Icons.menu_book_outlined,
    availableOnMobile: true,
  ),
];

MobileModuleDefinition? findMobileModule(String id) {
  for (final module in mobileModules) {
    if (module.id == id) {
      return module;
    }
  }

  return null;
}

Map<String, List<MobileModuleDefinition>> visibleModulesByGroup(
    MobileAppContext? context) {
  final grouped = <String, List<MobileModuleDefinition>>{};
  for (final module
      in mobileModules.where((module) => module.isVisibleFor(context))) {
    grouped.putIfAbsent(module.group, () => []).add(module);
  }

  return grouped;
}
