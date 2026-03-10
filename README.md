# CoVet Platform

Base operacional em Next.js + Supabase para gestão veterinária multi-clínica com isolamento por `clinic_id`, RBAC centralizado, convites por clínica e trilha operacional/auditoria.

## O que está entregue

- Onboarding orientado a convites (`clinic_invitations`) com aceite no login.
- Seleção de clínica ativa persistida no cookie seguro `covet-active-clinic`.
- Loader central de servidor em `lib/app-context.ts` para usuário, membership ativa, clínica e capabilities.
- Registro único de permissões em `lib/permissions.ts` consumido por layout, páginas, navegação e administração.
- Rotas operacionais para dashboard, agenda, banho e tosa, atendimentos, clientes, pets, catálogo, orçamentos, vacinas, exames, estoque, relatórios, auditoria e configurações.
- Fidelidade com earn/redeem/expire e resgate aplicado ao fluxo de orçamentos.
- Subsystem de notificações com templates, jobs, deliveries e providers iniciais `Resend` e `Twilio WhatsApp`.

## Rotas privadas atuais

- `/dashboard`
- `/agenda`, `/banho-e-tosa`, `/calendario`, `/atendimentos`, `/internacao`
- `/clientes`, `/clientes/[customerId]`, `/pets`
- `/catalogo`, `/estoque`
- `/orcamentos`
- `/vacinas`, `/exames`
- `/relatorios`, `/auditoria`, `/indicadores`, `/caixa`
- `/configuracoes`

## Fluxo de acesso

1. Um usuário administrador gera convite em `/configuracoes`.
2. O link leva para `/login?invite=<token>`.
3. O login/cadastro aceita o convite e ativa a membership da clínica.
4. O layout privado resolve a clínica ativa pelo cookie `covet-active-clinic`.
5. Toda página usa `requireAppPageContext(...)` para aplicar guardas por capability.

Observação: cadastro aberto não é mais o caminho principal. O trigger legado de auto-vínculo fica restrito a compatibilidade controlada.

## Variáveis de ambiente

Copie `.env.example` para `.env.local` e preencha:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_APP_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `APP_URL`
- `CRON_SECRET`
- `NOTIFICATIONS_DISPATCH_SECRET`
- `NOTIFICATIONS_FROM_EMAIL`
- `RESEND_API_KEY`
- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_WHATSAPP_FROM`

As chaves `CRON_LOYALTY_EXPIRATION_SCHEDULE` e `CRON_NOTIFICATIONS_DISPATCH_SCHEDULE` ficam documentadas no `.env.example` como referência operacional do ambiente.

Em produção na Vercel, defina `NEXT_PUBLIC_APP_URL` e `APP_URL` com a URL pública do sistema. Esses valores são usados nos links de convite e recuperação de senha enviados por e-mail.

## Deploy na Vercel

Checklist mínimo para subir com o ambiente pronto:

1. Importe o repositório na Vercel.
2. Garanta `Node 20.x` no ambiente de build.
3. Cadastre as variáveis listadas na seção anterior.
4. Use a URL pública final da aplicação em `NEXT_PUBLIC_APP_URL` e `APP_URL`.
5. Se for usar convite, recuperação de senha e envio de orçamento por e-mail, valide o remetente no `Resend`.
6. Se for usar envio automático de WhatsApp, configure as credenciais do `Twilio`.
7. Após o primeiro deploy, confirme se os crons da Vercel estão ativos para:
   - `/api/loyalty/expire`

Observação sobre plano Hobby:

- O plano Hobby da Vercel aceita apenas cron diário.
- O cron frequente de `/api/notifications/dispatch` deve ficar desativado no Hobby ou ser movido para um agendador externo.
- Se você subir para Pro depois, pode reativar esse cron com recorrência menor.

## Scripts

- `npm run dev`: desenvolvimento local.
- `npm run lint`: valida ESLint.
- `npm run typecheck`: valida TypeScript incluindo testes.
- `npm run test`: executa Vitest.
- `npm run build`: valida o build de produção.
- `npm run verify`: executa `lint` + `typecheck` + `test` + `build`.

## Banco e Supabase

Ordem recomendada para homologação:

1. `supabase db push`
2. `select * from public.database_integrity_report();`
3. `select public.expire_loyalty_points();`
4. Smoke de RLS com perfis `ADMIN`, `FUNCIONARIO` e `ESTAGIARIO`.

A base SQL inclui:

- tenancy por clínica (`clinic_memberships`, `clinic_invitations`)
- catálogo, estoque e pacotes
- agenda com histórico de status
- orçamentos, compartilhamento comercial e fidelidade
- trilha de auditoria (`audit_events`)
- notificações (`notification_templates`, `notification_jobs`, `notification_deliveries`)

## Notificações e cron

- Endpoint de despacho: `POST /api/notifications/dispatch`
- Endpoint de expiração de fidelidade: `POST /api/loyalty/expire`
- Convites e recuperação de senha são enviados pelo backend usando `Resend`
- Autorização por `Bearer <NOTIFICATIONS_DISPATCH_SECRET>` em produção
- Cron da Vercel pode usar `Bearer <CRON_SECRET>` para ambos os endpoints
- Providers entregues:
  - e-mail via `Resend`
  - WhatsApp via `Twilio`

Se os segredos externos não estiverem configurados, o job é marcado como falho com erro explícito e permanece auditável em `notification_deliveries`.

## Pipeline

A validação contínua está versionada em `.github/workflows/ci.yml` com:

- `npm ci`
- `npm run lint`
- `npm run typecheck`
- `npm run test`
- `npm run build`

## Próxima homologação operacional

Itens que dependem de ambiente real e não apenas do código local:

- credenciais válidas de `Resend` e `Twilio`
- domínio/remetente validado no `Resend` para o e-mail escolhido pela clínica
- `CRON_SECRET` configurado na Vercel para expiração de fidelidade e despacho de notificações
- `supabase db push` em homologação/produção
- smoke E2E com usuários multi-clínica
