import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../app/covet_theme.dart';
import 'covet_brand_mark.dart';

class CoVetAppBar extends StatelessWidget implements PreferredSizeWidget {
  const CoVetAppBar({
    super.key,
    required this.title,
    required this.subtitle,
  });

  final String title;
  final String subtitle;

  @override
  Size get preferredSize => const Size.fromHeight(82);

  @override
  Widget build(BuildContext context) {
    return AppBar(
      titleSpacing: 16,
      toolbarHeight: 82,
      title: Row(
        children: [
          const CoVetBrandMark(size: 38, showWordmark: false),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: covetInk,
                    fontSize: 23,
                    fontWeight: FontWeight.w900,
                    letterSpacing: 0,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  subtitle,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: covetMuted,
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
      actions: [
        _HeaderAction(
          icon: Icons.search,
          tooltip: 'Buscar',
          onPressed: () => context.push('/search'),
        ),
        Padding(
          padding: const EdgeInsets.only(right: 12),
          child: _HeaderAction(
            icon: Icons.notifications_none,
            tooltip: 'Notificações',
            onPressed: () => context.push('/notifications'),
          ),
        ),
      ],
    );
  }
}

class _HeaderAction extends StatelessWidget {
  const _HeaderAction({
    required this.icon,
    required this.tooltip,
    required this.onPressed,
  });

  final IconData icon;
  final String tooltip;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: tooltip,
      child: Padding(
        padding: const EdgeInsets.only(left: 4),
        child: Material(
          color: Colors.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(8),
            side: const BorderSide(color: covetLine),
          ),
          child: InkWell(
            borderRadius: BorderRadius.circular(8),
            onTap: onPressed,
            child: SizedBox(
              width: 42,
              height: 42,
              child: Icon(icon, color: covetPrimaryDark, size: 22),
            ),
          ),
        ),
      ),
    );
  }
}
