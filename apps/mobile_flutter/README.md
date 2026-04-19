# CoVet Mobile

Aplicativo Flutter nativo para iOS e Android do CoVet.

Esta pasta fica isolada do painel web em Next.js. O app usa o mesmo Supabase, o mesmo modelo multi-clínica e o mesmo RBAC/RLS da web, com uma experiência mobile própria para navegação por abas, busca global, listas e módulos por permissões.

## Escopo implementado

- Login real com `supabase_flutter`.
- Sessão persistente do Supabase.
- Seleção de clínica ativa validada pelo BFF mobile.
- Contexto mobile com usuário, memberships, tema e permissões.
- Dashboard "Hoje" com dados reais quando a sessão tem permissão.
- Agenda, banho e tosa, calendário, atendimentos e internação consumindo Supabase com RLS.
- Clientes, pets, vacinas, exames e pacotes atribuídos consumindo Supabase com RLS.
- Busca global via `/api/mobile/search`.
- Central mobile de notificações com resumo operacional.
- Registro de token FCM via `/api/mobile/device-tokens`.
- Cache local somente leitura com Drift/SQLite e TTL curto.
- Área "Mais" com módulos filtrados por capabilities.

## Como executar

Nesta máquina, o Flutter SDK foi instalado em:

```text
C:\flutter
```

O app mobile já possui configuração pública de produção embutida:

- Supabase: `https://seu-projeto.supabase.co`.
- API/BFF CoVet: `https://co-vet.vercel.app`.

Com isso, um APK gerado sem parâmetros já abre direto no login e pode ser instalado em um celular real sem configuração manual. A chave usada no app é a chave pública `anon` do Supabase; a `SUPABASE_SERVICE_ROLE_KEY` permanece apenas no backend.

O script `tool/run_from_root_env.ps1` continua existindo para desenvolvimento local.

No primeiro PowerShell, suba o backend web/BFF:

```powershell
cd C:\CoVet
npm run dev
```

Em outro PowerShell, com o emulador Android aberto:

```powershell
C:\CoVet\apps\mobile_flutter\tool\run_from_root_env.ps1
```

Esse script usa:

- `NEXT_PUBLIC_SUPABASE_URL` como `COVET_SUPABASE_URL`.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` como `COVET_SUPABASE_ANON_KEY`.
- `COVET_API_BASE_URL`, `NEXT_PUBLIC_APP_URL`, `http://10.0.2.2:3000` no modo `run` ou `https://co-vet.vercel.app` nos builds instaláveis.

Para celular físico em desenvolvimento local, informe o IP da sua máquina e permita API local explicitamente:

```powershell
C:\CoVet\apps\mobile_flutter\tool\run_from_root_env.ps1 -ApiBaseUrl "http://SEU_IP_LOCAL:3000" -AllowLocalApi -EnableApiOverride
```

Para gerar um APK debug pronto para instalar e usar, sem configuração no aparelho:

```powershell
C:\CoVet\apps\mobile_flutter\tool\run_from_root_env.ps1 -Command build-apk-debug
```

Também é possível gerar sem o script, porque o app tem defaults de produção:

```powershell
cd C:\CoVet\apps\mobile_flutter
flutter build apk --debug
```

Também é possível executar manualmente:

```powershell
cd C:\CoVet\apps\mobile_flutter
flutter pub get
flutter run `
  --dart-define=COVET_SUPABASE_URL=https://SEU-PROJETO.supabase.co `
  --dart-define=COVET_SUPABASE_ANON_KEY=SUA_CHAVE_PUBLICA `
  --dart-define=COVET_API_BASE_URL=http://10.0.2.2:3000 `
  --dart-define=COVET_ALLOW_LOCAL_API=true `
  --dart-define=COVET_ENABLE_API_OVERRIDE=true `
  --dart-define=COVET_ENABLE_FIREBASE=false
```

Para validar:

```powershell
cd C:\CoVet\apps\mobile_flutter
flutter analyze
flutter test
flutter build apk --debug `
  --dart-define=COVET_SUPABASE_URL=https://SEU-PROJETO.supabase.co `
  --dart-define=COVET_SUPABASE_ANON_KEY=SUA_CHAVE_PUBLICA `
  --dart-define=COVET_API_BASE_URL=https://sua-url-do-covet.com `
  --dart-define=COVET_ALLOW_LOCAL_API=false `
  --dart-define=COVET_ENABLE_API_OVERRIDE=false `
  --dart-define=COVET_ENABLE_FIREBASE=false
```

Observação: o Android está pronto no Windows. Para compilar e publicar iOS, ainda é necessário usar macOS com Xcode.

## Integração

- O app usa `supabase_flutter` para autenticação e leituras protegidas por RLS.
- O BFF mobile fica em `/api/mobile/*` no projeto Next.js.
- A clínica ativa é validada no backend e persistida localmente no app.
- Leituras frequentes usam cache Drift/SQLite apenas como otimização local.
- Push usa Firebase Cloud Messaging quando `COVET_ENABLE_FIREBASE=true` e os arquivos nativos do Firebase estiverem configurados.
- No emulador Android, `10.0.2.2` aponta para o `localhost` da máquina.
- A chave `SUPABASE_SERVICE_ROLE_KEY` nunca deve ser enviada para o Flutter; operações sensíveis ficam no backend.

## Próximos passos técnicos

1. Configurar ambientes `development`, `staging` e `production`.
2. Adicionar arquivos Firebase reais para `com.covet.mobile`.
3. Completar os módulos comerciais e administrativos restantes: catálogo, estoque, orçamentos, caixa, relatórios, auditoria, configurações, usuários e permissões.
4. Criar testes de widget para login, clínica ativa, navegação, permissões e formulários.
5. Criar testes de integração Android com usuário de homologação.
6. Revisar RLS para cada nova consulta usada pelas próximas telas.
7. Criar builds internos para Android e iOS.

## Decisão de arquitetura

O app mobile deve continuar separado do painel web. A regra de negócio sensível permanece no Supabase, RLS e APIs backend. O Flutter fica responsável pela experiência mobile, navegação, estado de tela e validações locais de usabilidade.
