import 'package:flutter/material.dart';

import '../../app/covet_theme.dart';

class StatusPill extends StatelessWidget {
  const StatusPill({
    super.key,
    required this.label,
  });

  final String label;

  @override
  Widget build(BuildContext context) {
    final colors = _statusColors(label);

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
      decoration: BoxDecoration(
        color: colors.background,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: colors.foreground,
          fontSize: 11,
          fontWeight: FontWeight.w900,
        ),
      ),
    );
  }
}

_StatusColors _statusColors(String label) {
  switch (label) {
    case 'Confirmado':
    case 'Agendado':
      return const _StatusColors(Color(0xFFE7F5EF), Color(0xFF166B5B));
    case 'Na clínica':
    case 'Em consulta':
    case 'Em atendimento':
    case 'Em execução':
    case 'Internado':
      return const _StatusColors(Color(0xFFEAF2FF), Color(0xFF2456A6));
    case 'Pendente':
    case 'Exame pendente':
    case 'Atrasada':
      return const _StatusColors(Color(0xFFFFF4D8), Color(0xFF8A5B00));
    case 'Vacina hoje':
      return const _StatusColors(Color(0xFFE9F7FF), Color(0xFF176280));
    case 'Concluído':
    case 'Finalizado':
    case 'Alta':
    case 'Aplicada':
      return const _StatusColors(Color(0xFFE7F5EF), Color(0xFF166B5B));
    case 'Cancelado':
    case 'Cancelada':
      return const _StatusColors(Color(0xFFFFE8E4), Color(0xFF9D2A1E));
    default:
      return const _StatusColors(covetSurface, covetMuted);
  }
}

class _StatusColors {
  const _StatusColors(this.background, this.foreground);

  final Color background;
  final Color foreground;
}
