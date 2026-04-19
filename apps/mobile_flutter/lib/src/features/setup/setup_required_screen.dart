import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../app/covet_theme.dart';
import '../../core/providers/app_providers.dart';
import '../../shared/widgets/covet_brand_mark.dart';

class SetupRequiredScreen extends ConsumerStatefulWidget {
  const SetupRequiredScreen({super.key});

  @override
  ConsumerState<SetupRequiredScreen> createState() =>
      _SetupRequiredScreenState();
}

class _SetupRequiredScreenState extends ConsumerState<SetupRequiredScreen> {
  final _apiUrlController = TextEditingController();
  String? _error;
  bool _saving = false;

  @override
  void dispose() {
    _apiUrlController.dispose();
    super.dispose();
  }

  Future<void> _saveApiUrl() async {
    final value = _apiUrlController.text.trim();
    final uri = Uri.tryParse(value);
    if (uri == null ||
        !uri.hasScheme ||
        uri.host.isEmpty ||
        (uri.scheme != 'https' && uri.scheme != 'http')) {
      setState(() => _error = 'Informe uma URL válida da Vercel.');
      return;
    }
    if (uri.scheme != 'https') {
      setState(() =>
          _error = 'Para celular real, use a URL pública com HTTPS da Vercel.');
      return;
    }

    setState(() {
      _saving = true;
      _error = null;
    });

    final preferences = await SharedPreferences.getInstance();
    await preferences.setString(apiBaseUrlOverrideKey, value);
    ref.read(apiBaseUrlOverrideProvider.notifier).setUrl(value);

    if (!mounted) return;
    setState(() => _saving = false);
    context.go('/login');
  }

  @override
  Widget build(BuildContext context) {
    final config = ref.watch(appConfigProvider);
    if (_apiUrlController.text.isEmpty &&
        config.apiBaseUrl.startsWith('https://')) {
      _apiUrlController.text = config.apiBaseUrl;
    }

    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(24, 28, 24, 24),
          children: [
            const CoVetBrandMark(subtitle: 'Ambiente mobile'),
            const SizedBox(height: 64),
            Container(
              width: 64,
              height: 64,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: covetSurfaceAlt,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: covetLine),
              ),
              child: const Icon(
                Icons.cloud_off_outlined,
                size: 32,
                color: covetPrimaryDark,
              ),
            ),
            const SizedBox(height: 20),
            Text(
              'Ambiente não conectado',
              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    color: covetInk,
                    fontWeight: FontWeight.w900,
                    height: 1.08,
                    letterSpacing: 0,
                  ),
            ),
            const SizedBox(height: 10),
            Text(
              config.requiresPublicApi
                  ? 'Este APK está apontando para uma API local de desenvolvimento. No celular, informe a URL pública da Vercel.'
                  : 'O app precisa de uma configuração válida para acessar a clínica com segurança.',
              style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                    color: covetMuted,
                    height: 1.35,
                    letterSpacing: 0,
                  ),
            ),
            const SizedBox(height: 24),
            _SetupLine(
              label: 'Endereço do Supabase',
              ready: config.supabaseUrl.isNotEmpty,
            ),
            _SetupLine(
              label: 'Chave pública do Supabase',
              ready: config.supabaseAnonKey.isNotEmpty,
            ),
            _SetupLine(
              label: 'Endereço da API CoVet',
              ready: config.hasApi && !config.requiresPublicApi,
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _apiUrlController,
              keyboardType: TextInputType.url,
              textInputAction: TextInputAction.done,
              onSubmitted: (_) => _saving ? null : _saveApiUrl(),
              decoration: InputDecoration(
                labelText: 'URL pública da Vercel',
                hintText: 'https://seu-projeto.vercel.app',
                prefixIcon: const Icon(Icons.public),
                errorText: _error,
              ),
            ),
            const SizedBox(height: 12),
            FilledButton.icon(
              onPressed: _saving ? null : _saveApiUrl,
              icon: _saving
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: Colors.white,
                      ),
                    )
                  : const Icon(Icons.check),
              label: const Text('Usar esta API'),
            ),
          ],
        ),
      ),
    );
  }
}

class _SetupLine extends StatelessWidget {
  const _SetupLine({
    required this.label,
    required this.ready,
  });

  final String label;
  final bool ready;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: covetLine),
      ),
      child: Row(
        children: [
          Icon(
            ready ? Icons.check_circle : Icons.error_outline,
            color: ready ? covetSuccess : Theme.of(context).colorScheme.error,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              label,
              style: const TextStyle(
                color: covetInk,
                fontWeight: FontWeight.w800,
                letterSpacing: 0,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
