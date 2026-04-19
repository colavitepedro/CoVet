import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/covet_theme.dart';
import '../../core/models/search_models.dart';
import '../../core/providers/app_providers.dart';
import '../../shared/widgets/covet_app_bar.dart';
import '../../shared/widgets/section_header.dart';

class GlobalSearchScreen extends ConsumerStatefulWidget {
  const GlobalSearchScreen({super.key});

  @override
  ConsumerState<GlobalSearchScreen> createState() => _GlobalSearchScreenState();
}

class _GlobalSearchScreenState extends ConsumerState<GlobalSearchScreen> {
  final _controller = TextEditingController();
  Timer? _debounce;
  AsyncValue<MobileSearchResponse?> _state = const AsyncData(null);

  @override
  void dispose() {
    _debounce?.cancel();
    _controller.dispose();
    super.dispose();
  }

  void _onChanged(String value) {
    _debounce?.cancel();
    final query = value.trim();
    if (query.length < 3) {
      setState(() => _state = const AsyncData(null));
      return;
    }

    _debounce = Timer(const Duration(milliseconds: 350), () => _search(query));
  }

  Future<void> _search(String query) async {
    final api = ref.read(mobileApiClientProvider);
    final appContext = await ref.read(mobileContextControllerProvider.future);
    if (api == null || appContext == null) {
      setState(() {
        _state = AsyncError('Sessão indisponível.', StackTrace.current);
      });
      return;
    }

    setState(() => _state = const AsyncLoading());
    final result = await AsyncValue.guard(
      () => api.search(
        clinicId: appContext.activeMembership.clinicId,
        query: query,
      ),
    );

    if (mounted) {
      setState(() => _state = result);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: const CoVetAppBar(
        title: 'Busca',
        subtitle: 'Clientes, pets, agenda e orçamentos',
      ),
      body: SafeArea(
        top: false,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 20),
          children: [
            TextField(
              controller: _controller,
              autofocus: true,
              textInputAction: TextInputAction.search,
              onChanged: _onChanged,
              onSubmitted: (value) => _search(value.trim()),
              decoration: InputDecoration(
                hintText: 'Digite ao menos 3 letras',
                prefixIcon: const Icon(Icons.search),
                suffixIcon: _controller.text.isEmpty
                    ? null
                    : IconButton(
                        onPressed: () {
                          _controller.clear();
                          _onChanged('');
                        },
                        icon: const Icon(Icons.close),
                      ),
              ),
            ),
            const SizedBox(height: 18),
            _state.when(
              loading: () => const Padding(
                padding: EdgeInsets.symmetric(vertical: 28),
                child: Center(child: CircularProgressIndicator()),
              ),
              error: (error, _) => _EmptySearchState(
                icon: Icons.error_outline,
                title: 'Não foi possível buscar',
                body: error.toString(),
              ),
              data: (response) {
                if (_controller.text.trim().length < 3) {
                  return const _EmptySearchState(
                    icon: Icons.manage_search_outlined,
                    title: 'Busca global',
                    body:
                        'Use nome, telefone, pet, status ou número de orçamento.',
                  );
                }

                if (response == null || response.sections.isEmpty) {
                  return const _EmptySearchState(
                    icon: Icons.search_off_outlined,
                    title: 'Nenhum resultado',
                    body:
                        'Revise o termo ou tente buscar por outro dado do cadastro.',
                  );
                }

                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    for (final section in response.sections) ...[
                      SectionHeader(title: section.label),
                      const SizedBox(height: 10),
                      for (final item in section.items)
                        _SearchResultTile(item: item),
                      const SizedBox(height: 12),
                    ],
                  ],
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _SearchResultTile extends StatelessWidget {
  const _SearchResultTile({required this.item});

  final MobileSearchItem item;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Card(
        child: ListTile(
          contentPadding:
              const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
          leading: CircleAvatar(
            backgroundColor: covetPrimary.withValues(alpha: 0.1),
            foregroundColor: covetPrimaryDark,
            child: Icon(_iconForType(item.type)),
          ),
          title: Text(
            item.title,
            style: const TextStyle(fontWeight: FontWeight.w900),
          ),
          subtitle: Text(item.subtitle),
          trailing: Text(
            item.meta ?? '',
            style: const TextStyle(
              color: covetMuted,
              fontWeight: FontWeight.w700,
              fontSize: 12,
            ),
          ),
          onTap: () {
            if (item.targetModule.isEmpty) {
              return;
            }

            context.push('/module/${item.targetModule}');
          },
        ),
      ),
    );
  }
}

class _EmptySearchState extends StatelessWidget {
  const _EmptySearchState({
    required this.icon,
    required this.title,
    required this.body,
  });

  final IconData icon;
  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 28),
      child: Column(
        children: [
          Icon(icon, color: covetMuted, size: 42),
          const SizedBox(height: 12),
          Text(
            title,
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
                  color: covetInk,
                  fontWeight: FontWeight.w900,
                ),
          ),
          const SizedBox(height: 6),
          Text(
            body,
            textAlign: TextAlign.center,
            style: const TextStyle(color: covetMuted),
          ),
        ],
      ),
    );
  }
}

IconData _iconForType(String type) {
  return switch (type) {
    'customer' => Icons.person_outline,
    'pet' => Icons.pets_outlined,
    'appointment' => Icons.calendar_month_outlined,
    'quote' => Icons.receipt_long_outlined,
    _ => Icons.search,
  };
}
