# Arquitetura-alvo do CoVet

## 1. Princípios

- Tenancy real por `clinic_id`.
- Enforcement de acesso no banco e no app.
- RBAC com papéis fixos e capabilities centralizadas.
- Páginas privadas sem lógica duplicada de membership/permissão.
- Eventos críticos com trilha operacional auditável.

## 2. Camada de aplicação

### Front-end

- Next.js App Router + TypeScript.
- Layout privado em `app/(app)/layout.tsx`.
- `AppShell` com navegação filtrada por capabilities.
- CSS Modules e componentes reutilizáveis em `components/ui/*`.

### Shared kernel

- `lib/app-context.ts`: resolve usuário, memberships ativas, clínica ativa e permissions.
- `lib/active-clinic.ts`: seleciona/persiste a clínica ativa via cookie `covet-active-clinic`.
- `lib/permissions.ts`: registro único de capabilities, helpers e agrupamentos para UI.
- `lib/notifications/providers.ts`: despacho plugável por canal.

## 3. Acesso e tenancy

### Modelo

- Cada usuário pode pertencer a múltiplas clínicas via `clinic_memberships`.
- A clínica ativa é escolhida por cookie seguro e validada contra memberships reais.
- O onboarding principal é por `clinic_invitations`.

### Fluxo

1. Admin cria convite.
2. Usuário acessa `/login?invite=<token>`.
3. `accept_clinic_invitation(...)` ativa a membership.
4. `getAppPageContext()` injeta o contexto padronizado na página.
5. `requireAppPageContext([...])` aplica o gate por capability.

## 4. RBAC padronizado

Papéis suportados:

- `ADMIN`
- `FUNCIONARIO`
- `ESTAGIARIO`

Fonte única de verdade:

- `permissions`
- `roles`
- `role_permissions`
- `lib/permissions.ts`

Consumo padronizado:

- navegação lateral
- guardas de rota
- botões e ações destrutivas
- matriz de acesso em `/configuracoes`

## 5. Módulos funcionais

### Operação

- Agenda
- Atendimentos
- Internação
- Vacinas
- Exames
- Clientes e pets

### Comercial e estoque

- Catálogo
- Pacotes
- Orçamentos
- Estoque
- Caixa / indicadores / relatórios

### Governança

- Configurações
- Auditoria
- Notificações
- Fidelidade

## 6. Banco e regras críticas

### Supabase / Postgres

- RLS por clínica e papel.
- Funções SQL para regras críticas.
- Triggers de histórico e consistência.

### Regras implementadas

- convites e aceite por token
- troca de clínica ativa validada por membership
- histórico de status de agenda
- conversão e fidelidade por função SQL
- expiração de pontos por job/cron
- fila de notificações e deliveries auditáveis

## 7. Integrações externas

### E-mail

- Provider inicial: `Resend`.
- Requer `RESEND_API_KEY` e `NOTIFICATIONS_FROM_EMAIL`.

### WhatsApp

- Provider inicial: `Twilio WhatsApp`.
- Requer `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` e `TWILIO_WHATSAPP_FROM`.

### Dispatch

- Endpoint: `POST /api/notifications/dispatch`.
- Segurança por `NOTIFICATIONS_DISPATCH_SECRET` em produção.

## 8. Validação contínua

Scripts locais:

- `npm run lint`
- `npm run typecheck`
- `npm run test`
- `npm run build`
- `npm run verify`

CI:

- workflow único em `.github/workflows/ci.yml`
- mesma ordem de validação da execução local
