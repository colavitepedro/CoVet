# Arquitetura Alvo (Vercel + Supabase)

## 1. Resumo executivo

O CoVet evolui para uma plataforma web multiusuario por clinica, cobrindo:

- Operacao diaria: agenda, atendimento, clientes/animais, vacinas, banho/tosa.
- Comercial: orcamentos, pacotes, catalogo de produtos/servicos.
- Gestao: relatorios, indicadores, estoque.
- Operacao assistida: notificacoes e auditoria.

Pilares obrigatorios:

- Multi-tenant por `clinic_id` (tenant = clinica).
- RBAC com roles e permissoes granulares.
- Supabase Auth + Postgres + RLS.
- Front em Vercel (recomendado Next.js + TypeScript).

## 2. Arquitetura tecnica

## Front-end (Vercel)

- Next.js + TypeScript.
- Rotas privadas com guards por membership ativo + permissao.
- Acesso a dados por `@supabase/supabase-js`.
- Erros monitorados por Sentry (ou equivalente).

## Backend (Supabase)

- Auth: email/senha + recuperacao.
- Postgres: modelo relacional normalizado.
- RLS: isolamento por tenant no banco, nao apenas no app.
- Funcoes SQL para regras criticas (conversao de orcamento, fidelidade, expiracao).

## 3. Modelo de tenancy e acesso

## Tenancy

- Cada registro de negocio tem `clinic_id`.
- `created_by` permanece para auditoria.
- Usuario pode pertencer a 1..N clinicas via `clinic_memberships`.

## RBAC

Roles base:

- `ADMIN`
- `FUNCIONARIO`
- `ESTAGIARIO`

Permissoes sao mapeadas por `roles`, `permissions`, `role_permissions`.
Novos usuarios entram como `invited` em `clinic_memberships` e so acessam o app apos aprovacao do `ADMIN`.

## 4. Modulos e entidades principais

## Administracao

- `clinics`
- `clinic_memberships`
- `clinic_invitations`
- `roles`, `permissions`, `role_permissions`

## Operacao

- `customers`, `pets`
- `appointments`, `appointment_status_history`
- `vaccinations`

## Comercial e estoque

- `catalog_items`, `stock_movements`
- `packages`, `package_items`
- `quotes`, `quote_items`

## Fidelidade

- `loyalty_rules`
- `loyalty_accounts`
- `loyalty_ledger` (imutavel)
- `loyalty_rewards`
- `loyalty_redemptions`

## Auditoria

- `audit_events`

## 5. Regras de negocio estruturais

- Conflito de agenda bloqueado no banco:
  - Mesmo profissional + horario sobreposto.
  - Mesmo animal + horario sobreposto.
- Historico de status de agendamento automatico via trigger.
- Orcamento recalcula totais automaticamente por itens.
- Conversao de orcamento pode gerar pontos de fidelidade.
- Resgate de pontos impede saldo negativo.
- Expiracao de pontos executada por funcao (para cron/job).

## 6. Mapa de rotas recomendado

## Comum

- `/app/agenda`
- `/app/agendamentos/:id`
- `/app/clientes`
- `/app/clientes/:id`
- `/app/orcamentos`
- `/app/orcamentos/:id`
- `/app/pacotes`
- `/app/vacinas`

## Admin

- `/app/admin/clinica`
- `/app/admin/usuarios`
- `/app/admin/catalogo`
- `/app/admin/pacotes`
- `/app/admin/fidelidade`
- `/app/admin/relatorios`
- `/app/admin/auditoria`

## 7. Seguranca e governanca

- RLS ativada em todas as tabelas de negocio.
- Politicas exigem membership ativo da clinica.
- Escrita de tabelas sensiveis exige permissao especifica.
- Ledger de fidelidade sem `UPDATE/DELETE`.

## 8. Observabilidade

- Logs de aplicacao no front (Vercel) e backend (Supabase).
- Tracking de erro (Sentry/Logtail).
- Auditoria funcional em `audit_events` + `appointment_status_history`.
