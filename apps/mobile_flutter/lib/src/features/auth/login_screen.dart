import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/covet_theme.dart';
import '../../core/providers/app_providers.dart';
import '../../core/services/mobile_api_client.dart';
import '../../shared/widgets/covet_brand_mark.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _isLoading = false;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _signIn() async {
    final supabase = ref.read(supabaseClientProvider);
    final email = _emailController.text.trim();
    final password = _passwordController.text;

    if (supabase == null) {
      context.go('/setup');
      return;
    }

    if (email.isEmpty || password.isEmpty) {
      _showMessage('Informe e-mail e senha.', isError: true);
      return;
    }

    setState(() => _isLoading = true);
    try {
      await supabase.auth.signInWithPassword(
        email: email,
        password: password,
      );
    } catch (error) {
      _showMessage('E-mail ou senha inválidos.', isError: true);
      if (mounted) {
        setState(() => _isLoading = false);
      }
      return;
    }

    try {
      await ref
          .read(mobileContextControllerProvider.notifier)
          .loadRequiredContext();
      if (mounted) {
        context.go('/clinics');
      }
    } catch (error) {
      await supabase.auth.signOut();
      final message = error is MobileApiException
          ? error.message
          : 'Não foi possível carregar sua clínica. Verifique a API CoVet.';
      _showMessage(message, isError: true);
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  Future<void> _recoverPassword() async {
    final supabase = ref.read(supabaseClientProvider);
    final email = _emailController.text.trim();

    if (supabase == null) {
      context.go('/setup');
      return;
    }

    if (email.isEmpty) {
      _showMessage('Informe o e-mail antes de recuperar a senha.',
          isError: true);
      return;
    }

    try {
      await supabase.auth.resetPasswordForEmail(email);
      _showMessage(
          'Enviamos as instruções de recuperação para o e-mail informado.');
    } catch (_) {
      _showMessage('Não foi possível enviar a recuperação agora.',
          isError: true);
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  void _showMessage(String message, {bool isError = false}) {
    if (!mounted) {
      return;
    }

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor:
            isError ? Theme.of(context).colorScheme.error : covetPrimary,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            return ListView(
              padding: const EdgeInsets.fromLTRB(24, 28, 24, 24),
              children: [
                ConstrainedBox(
                  constraints: BoxConstraints(
                    minHeight: constraints.maxHeight - 52,
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const CoVetBrandMark(subtitle: 'Rotina veterinária'),
                      SizedBox(
                        height: constraints.maxHeight < 720 ? 48 : 96,
                      ),
                      Text(
                        'Acesse sua clínica',
                        style: Theme.of(context)
                            .textTheme
                            .headlineMedium
                            ?.copyWith(
                              color: covetInk,
                              fontWeight: FontWeight.w900,
                              height: 1.06,
                              letterSpacing: 0,
                            ),
                      ),
                      const SizedBox(height: 10),
                      Text(
                        'Agenda, clientes, pets e atendimentos com a mesma segurança do painel web.',
                        style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                              color: covetMuted,
                              height: 1.35,
                              letterSpacing: 0,
                            ),
                      ),
                      const SizedBox(height: 28),
                      TextField(
                        controller: _emailController,
                        keyboardType: TextInputType.emailAddress,
                        textInputAction: TextInputAction.next,
                        autofillHints: const [AutofillHints.email],
                        decoration: const InputDecoration(
                          labelText: 'E-mail',
                          prefixIcon: Icon(Icons.mail_outline),
                        ),
                      ),
                      const SizedBox(height: 14),
                      TextField(
                        controller: _passwordController,
                        obscureText: true,
                        textInputAction: TextInputAction.done,
                        autofillHints: const [AutofillHints.password],
                        onSubmitted: (_) => _signIn(),
                        decoration: const InputDecoration(
                          labelText: 'Senha',
                          prefixIcon: Icon(Icons.lock_outline),
                        ),
                      ),
                      Align(
                        alignment: Alignment.centerRight,
                        child: TextButton(
                          onPressed: _isLoading ? null : _recoverPassword,
                          child: const Text('Recuperar senha'),
                        ),
                      ),
                      const SizedBox(height: 8),
                      FilledButton(
                        onPressed: _isLoading ? null : _signIn,
                        child: _isLoading
                            ? const SizedBox(
                                width: 20,
                                height: 20,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2.2,
                                  color: Colors.white,
                                ),
                              )
                            : const Text('Entrar'),
                      ),
                      const SizedBox(height: 12),
                      OutlinedButton(
                        onPressed: _isLoading
                            ? null
                            : () => _showMessage(
                                  'Abra o convite recebido por e-mail e entre com esta conta.',
                                ),
                        child: const Text('Usar convite da clínica'),
                      ),
                      const SizedBox(height: 22),
                      const _AccessNote(),
                    ],
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _AccessNote extends StatelessWidget {
  const _AccessNote();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: covetLine),
      ),
      child: const Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.verified_user_outlined, color: covetPrimary),
          SizedBox(width: 12),
          Expanded(
            child: Text(
              'Seu acesso depende de vínculo ativo com a clínica.',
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
