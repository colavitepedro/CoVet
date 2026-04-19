import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/covet_theme.dart';
import '../../core/providers/app_providers.dart';
import '../../shared/widgets/covet_app_bar.dart';
import '../../shared/widgets/section_header.dart';
import '../modules/mobile_module_registry.dart';

class MoreScreen extends ConsumerStatefulWidget {
  const MoreScreen({super.key});

  @override
  ConsumerState<MoreScreen> createState() => _MoreScreenState();
}

class _MoreScreenState extends ConsumerState<MoreScreen> {
  final _search = TextEditingController();

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final appContext = ref.watch(mobileContextControllerProvider).asData?.value;
    final query = _search.text.trim().toLowerCase();
    final modules = mobileModules.where((module) {
      if (!module.isVisibleFor(appContext)) return false;
      if (query.isEmpty) return true;
      final haystack =
          '${module.title} ${module.group} ${module.subtitle}'.toLowerCase();
      return haystack.contains(query);
    }).toList();
    final groupedModules = <String, List<MobileModuleDefinition>>{};
    for (final module in modules) {
      groupedModules.putIfAbsent(module.group, () => []).add(module);
    }

    return Scaffold(
      appBar: const CoVetAppBar(
        title: 'Mais',
        subtitle: 'Setores, perfil e atalhos',
      ),
      body: SafeArea(
        top: false,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 20),
          children: [
            _ProfilePanel(
              name: appContext?.user.displayName ?? 'Usuário CoVet',
              subtitle:
                  '${appContext?.activeMembership.roleName ?? 'Equipe'} · ${appContext?.activeMembership.clinicName ?? 'Clínica'}',
            ),
            const SizedBox(height: 20),
            _ShortcutGrid(
              onSearch: () => context.push('/search'),
              onNotifications: () => context.push('/notifications'),
              onProfile: () => context.push('/module/profile'),
            ),
            const SizedBox(height: 18),
            TextField(
              controller: _search,
              onChanged: (_) => setState(() {}),
              decoration: InputDecoration(
                prefixIcon: const Icon(Icons.search),
                suffixIcon: query.isEmpty
                    ? null
                    : IconButton(
                        tooltip: 'Limpar busca',
                        onPressed: () {
                          _search.clear();
                          setState(() {});
                        },
                        icon: const Icon(Icons.close),
                      ),
                hintText: 'Buscar setor ou funcionalidade',
              ),
            ),
            const SizedBox(height: 18),
            SectionHeader(
              title: query.isEmpty ? 'Todos os setores' : 'Resultado da busca',
            ),
            const SizedBox(height: 10),
            if (groupedModules.isEmpty)
              const _EmptyModulesState()
            else
              for (final entry in groupedModules.entries) ...[
                if (query.isEmpty) SectionHeader(title: entry.key),
                if (query.isEmpty) const SizedBox(height: 10),
                for (final module in entry.value)
                  _ActionTile(
                    icon: module.icon,
                    title: module.title,
                    subtitle: module.subtitle,
                    group: query.isEmpty ? null : module.group,
                    onTap: () => context.push('/module/${module.id}'),
                  ),
                const SizedBox(height: 8),
              ],
            const SizedBox(height: 18),
            const SectionHeader(title: 'Conta'),
            const SizedBox(height: 10),
            _ActionTile(
              icon: Icons.swap_horiz,
              title: 'Trocar clínica',
              subtitle: appContext?.activeMembership.clinicName ??
                  'Selecionar clínica',
              onTap: () => context.go('/clinics'),
            ),
            _ActionTile(
              icon: Icons.logout,
              title: 'Sair',
              subtitle: 'Encerrar sessão neste aparelho',
              onTap: () async {
                await ref.read(supabaseClientProvider)?.auth.signOut();
                ref.invalidate(mobileContextControllerProvider);
                if (context.mounted) {
                  context.go('/login');
                }
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _ProfilePanel extends StatelessWidget {
  const _ProfilePanel({
    required this.name,
    required this.subtitle,
  });

  final String name;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    final initials = name
        .trim()
        .split(RegExp(r'\s+'))
        .where((part) => part.isNotEmpty)
        .take(2)
        .map((part) => part[0])
        .join()
        .toUpperCase();

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: covetPrimaryDark,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        children: [
          Container(
            width: 56,
            height: 56,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.14),
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: Colors.white.withValues(alpha: 0.18)),
            ),
            child: Text(
              initials.isEmpty ? 'CV' : initials,
              style: const TextStyle(
                color: Colors.white,
                fontWeight: FontWeight.w900,
                fontSize: 18,
                letterSpacing: 0,
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        color: Colors.white,
                        fontWeight: FontWeight.w900,
                        letterSpacing: 0,
                      ),
                ),
                const SizedBox(height: 4),
                Text(
                  subtitle,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: Colors.white.withValues(alpha: 0.78),
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ShortcutGrid extends StatelessWidget {
  const _ShortcutGrid({
    required this.onSearch,
    required this.onNotifications,
    required this.onProfile,
  });

  final VoidCallback onSearch;
  final VoidCallback onNotifications;
  final VoidCallback onProfile;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: _ShortcutButton(
            icon: Icons.search,
            label: 'Busca',
            onTap: onSearch,
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: _ShortcutButton(
            icon: Icons.notifications_none,
            label: 'Avisos',
            onTap: onNotifications,
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: _ShortcutButton(
            icon: Icons.person_outline,
            label: 'Perfil',
            onTap: onProfile,
          ),
        ),
      ],
    );
  }
}

class _ShortcutButton extends StatelessWidget {
  const _ShortcutButton({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: covetSurfaceAlt,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(8),
        side: const BorderSide(color: covetLine),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(8),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 12),
          child: Column(
            children: [
              Icon(icon, color: covetPrimaryDark),
              const SizedBox(height: 6),
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  color: covetPrimaryDark,
                  fontWeight: FontWeight.w900,
                  letterSpacing: 0,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ActionTile extends StatelessWidget {
  const _ActionTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    this.group,
    this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final String? group;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(8),
          side: const BorderSide(color: covetLine),
        ),
        child: InkWell(
          borderRadius: BorderRadius.circular(8),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(
              children: [
                Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(
                    color: covetSurfaceAlt,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Icon(icon, color: covetPrimaryDark, size: 21),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        group == null ? title : '$title · $group',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: covetInk,
                          fontWeight: FontWeight.w900,
                          letterSpacing: 0,
                        ),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        subtitle,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: covetMuted,
                          fontWeight: FontWeight.w600,
                          letterSpacing: 0,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                const Icon(Icons.chevron_right, color: covetMuted),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _EmptyModulesState extends StatelessWidget {
  const _EmptyModulesState();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: covetLine),
      ),
      child: const Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.search_off, color: covetMuted),
          SizedBox(width: 12),
          Expanded(
            child: Text(
              'Nenhum setor encontrado com os filtros atuais.',
              style: TextStyle(
                color: covetMuted,
                fontWeight: FontWeight.w700,
                height: 1.35,
                letterSpacing: 0,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
