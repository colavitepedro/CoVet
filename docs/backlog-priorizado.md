# Backlog Priorizado (status até P2)

## P0 — Base operacional fechada

### Entregue

- Convites por clínica com aceite no login.
- Seleção e troca de clínica ativa no `AppShell`.
- Loader central de acesso/capabilities em `lib/app-context.ts`.
- RBAC padronizado com papéis fixos `ADMIN`, `FUNCIONARIO` e `ESTAGIARIO`.
- Agenda, clientes, pets, catálogo, orçamentos e configurações usando contexto centralizado.
- Estoque operacional em `/estoque` com posição, alertas e movimentações.
- Administração de usuários e matriz de permissões em `/configuracoes`.

### Critérios atendidos

1. Usuário sem membership ativa é redirecionado para aprovação/login.
2. Usuário multi-clínica alterna contexto sem trocar credenciais.
3. Navegação e ações respeitam a mesma malha de capabilities.
4. Admin gera convite e revoga convite pela UI.

## P1 — Comercial, auditoria e fidelidade

### Entregue

- Fidelidade com saldo, earn, redeem e expire na base SQL.
- Resgate operacional de pontos em `/orcamentos` via `redeem_loyalty_points`.
- Auditoria operacional em `/auditoria` sobre `audit_events`.
- Relatórios mantidos para agregados; auditoria separada da trilha detalhada.

### Critérios atendidos no código

1. Conversão e resgate de fidelidade possuem infraestrutura persistente.
2. Expiração fica preparada para cron por `expire_loyalty_points()`.
3. Eventos sensíveis ficam consultáveis por módulo dedicado.

### Homologação pendente de ambiente

- executar `supabase db push`
- validar ledger real com dados de homologação
- conferir cron de expiração em ambiente conectado

## P2 — Maturidade e integrações

### Entregue

- Subsystem de notificações com templates, jobs e deliveries.
- Providers plugáveis iniciais para `Resend` e `Twilio WhatsApp`.
- Endpoint de despacho autenticado em `/api/notifications/dispatch`.
- `quote_shares` mantido como trilha comercial de envio.
- Mapa real dos módulos documentado em `docs/ui-audit.md`.

### Homologação pendente de ambiente

1. Credenciais reais de `Resend`.
2. Credenciais reais de `Twilio WhatsApp`.
3. Job externo chamando o dispatch de notificações.
4. Smoke E2E com lembretes/follow-up em ambiente Supabase real.

## Checklist operacional final

- `npm run lint`
- `npm run typecheck`
- `npm run test`
- `npm run build`
- `supabase db push`
- `select * from public.database_integrity_report();`
- smoke RLS por `ADMIN`, `FUNCIONARIO` e `ESTAGIARIO`
