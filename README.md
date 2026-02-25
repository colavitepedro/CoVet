# CoVet Platform Blueprint

Este repositorio contem a base tecnica inicial para evoluir o CoVet para um padrao SaaS enterprise com:

- Multi-tenant real por clinica (`clinic_id`).
- RBAC completo (roles + permissoes).
- Supabase (Auth + Postgres + RLS) como backend.
- Front hospedado na Vercel (recomendado: Next.js + TypeScript).

## Entregaveis incluidos

- `docs/arquitetura-alvo.md`: arquitetura to-be, modulos, rotas e governanca.
- `docs/backlog-priorizado.md`: roadmap P0/P1/P2 com criterios de aceite.
- `docs/ui-audit.md`: auditoria da camada UI no inicio da refatoracao.
- `supabase/schema.sql`: schema relacional, enums, triggers e funcoes de negocio.
- `supabase/rls.sql`: politicas RLS por tenant e por permissao.
- `app/*`, `components/*`: frontend Next.js com AppShell, Dashboard e Agenda.

## Como aplicar no Supabase

1. Executar `supabase/schema.sql`.
2. Executar `supabase/rls.sql`.
3. Executar `supabase/migrations/20260225090000_roles_and_pending_approval.sql`.
4. Validar com usuarios de roles diferentes (`ADMIN`, `FUNCIONARIO`, `ESTAGIARIO`).

## Escopo implementado na base SQL

- Clinicas, memberships, convites e RBAC.
- Clientes, animais, catalogo, estoque e pacotes.
- Agenda com historico de status e bloqueio de conflitos.
- Orcamentos com calculo automatico e conversao.
- Vacinas com vinculo opcional ao agendamento.
- Fidelidade MVP (earn/redeem/expire) com ledger imutavel.

## Frontend (fase inicial)

- AppShell com topbar fixa e sidebar colapsavel.
- Dashboard operacional com KPIs, grafico e listas.
- Agenda com visao em colunas e visao lista, filtros e fluxo de impressao.
- Integracao Supabase com auth (login/sessao/logout) e agenda conectada ao banco.

## Executar frontend

1. `npm install`
2. Copiar `.env.example` para `.env.local` e preencher:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. Garantir que existe ao menos uma clinica ativa em `clinics`.
4. Criar ou manter um usuario admin com membership `active` em `clinic_memberships`.
5. Novos usuarios se cadastram em `/login` e entram como `invited` (pendente).
6. Aprovar/revogar usuarios em `/configuracoes` com o perfil admin.
7. `npm run dev`

## Deploy na Vercel

1. Importar o repositorio `colavitepedro/CoVet` na Vercel.
2. Framework preset: `Next.js` (ja definido em `vercel.json`).
3. Configurar variaveis de ambiente no projeto Vercel:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Deploy branch: `main`.
5. Build command: `npm run build` e Install command: `npm ci` (ja versionados).

## Atualizacoes de banco (Supabase)

Ordem recomendada para ambiente novo:

1. `supabase/schema.sql`
2. `supabase/rls.sql`
3. `supabase/migrations/20260225090000_roles_and_pending_approval.sql`

Se o projeto Supabase ja existe, aplique apenas a migration nova do passo 3.

## Fluxo de autenticacao

- `app/login/page.tsx`: login e cadastro via Supabase Auth (`signInWithPassword` + `signUp`).
- `app/(app)/layout.tsx`: exige sessao + membership ativo e injeta permissoes no AppShell.
- `app/aguardando-aprovacao/page.tsx`: status para usuarios pendentes/revogados.
- `components/layout/app-shell.tsx`: logout via `supabase.auth.signOut()`.

## Agenda conectada

- `app/(app)/agenda/page.tsx` busca:
  - membership ativo do usuario (`clinic_memberships`)
  - agendamentos da clinica (`appointments`)
- Se sessao/membership/dados falharem, a tela usa mocks e mostra o status da origem.
