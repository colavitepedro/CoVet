# Mapa real dos módulos UI

## Contexto comum

Todas as rotas privadas usam `requireAppPageContext(...)` e recebem o mesmo contrato operacional:

- `clinicId`
- `clinicName`
- `currentUserId`
- `permissions` / capabilities derivadas

## Módulos implementados

| Rota | Objetivo | Capabilities principais | Fonte de dados |
| --- | --- | --- | --- |
| `/dashboard` | visão executiva | `agenda.read`, `reports.read` | KPIs e agregados operacionais |
| `/agenda` | gestão da agenda | `agenda.read`, `agenda.write`, `appointments.cancel` | `appointments`, `appointment_status_history` |
| `/banho-e-tosa` | operação de banho e tosa | `agenda.read`, `agenda.write`, `appointments.cancel` | `appointments`, `appointment_status_history` |
| `/calendario` | visão calendário | `agenda.read` | `appointments` |
| `/atendimentos` | fluxo assistencial | `agenda.read` | agenda e registros operacionais |
| `/internacao` | acompanhamento interno | `agenda.read` | dados assistenciais da clínica |
| `/clientes` | cadastro de tutores | `customers.read`, `customers.write` | `customers` |
| `/clientes/[customerId]` | detalhe do tutor | `customers.read`, `loyalty.use` | `customers`, fidelidade |
| `/pets` | cadastro animal | `pets.read`, `pets.write` | `pets` |
| `/catalogo` | produtos e serviços | `catalog.manage` | `catalog_items` |
| `/estoque` | posição e movimentações | `stock.read`, `stock.manage` | `catalog_items`, `stock_movements` |
| `/orcamentos` | pipeline comercial | `quotes.read`, `quotes.write`, `quotes.convert`, `loyalty.use` | `quotes`, `quote_items`, `quote_shares`, `loyalty_redemptions` |
| `/vacinas` | vacinação | `vaccines.read`, `vaccines.write` | `vaccinations` |
| `/exames` | exames | `exams.read`, `exams.write` | `exams` |
| `/indicadores` | métricas resumidas | `reports.read` | agregados |
| `/relatorios` | relatórios consolidados | `reports.read` | agregados e filtros |
| `/auditoria` | trilha operacional | `audit.read` | `audit_events` |
| `/caixa` | visão financeira | `finance.read` | dados financeiros |
| `/configuracoes` | clínica, usuários e RBAC | `clinic.manage`, `users.manage` | `clinics`, `clinic_memberships`, `clinic_invitations`, `role_permissions` |

## Layout e navegação

- `components/layout/app-shell.tsx`: shell global, seletor de clínica, logout e filtros de navegação.
- `components/layout/navigation.ts`: catálogo de rotas com capabilities requeridas.
- `app/api/active-clinic/route.ts`: troca segura de clínica ativa.

## Módulos administrativos

### Configurações

- `UsersAdminPanel`: dados da clínica, tema, senha e memberships.
- `AccessControlPanel`: convites, revogação e matriz somente leitura de permissões.

### Auditoria

- filtros por evento, entidade e busca textual
- payload detalhado por registro

### Estoque

- KPIs de itens rastreados
- alertas de baixo estoque
- entradas, saídas e ajustes
- histórico de movimentações

## Módulos comerciais

### Orçamentos

- workflow `draft -> sent -> approved/rejected -> converted`
- compartilhamento comercial via `quote_shares`
- resgate de fidelidade na própria tela
- exportação/impressão do PDF comercial

## Módulos de integração

### Notificações

- templates, jobs e deliveries no banco
- providers `Resend` e `Twilio WhatsApp`
- despacho autenticado por endpoint interno

## Cobertura de testes existente

- shell de layout e navegação
- widgets e primitives de UI
- autocomplete assíncrono
- helpers de tema, Supabase, permissions e active clinic
