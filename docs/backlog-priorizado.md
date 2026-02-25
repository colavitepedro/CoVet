# Backlog Priorizado (P0/P1/P2)

## P0 - Go-live operacional

1. Multi-tenant + memberships + RLS base
- Criar fluxo de login e selecao de clinica.
- Bloquear acesso sem membership ativo.
- Aplicar RLS por `clinic_id` em todas as tabelas de negocio.

2. Agenda core
- CRUD completo por tipo (consulta, vacina, exame, cirurgia, banho/tosa).
- Cancelamento com motivo.
- Validacao de conflito profissional/animal.
- Historico de status automatico.

3. Orcamentos
- Itens (produto/servico/pacote).
- Descontos por item e geral sem total negativo.
- Status workflow: draft -> sent -> approved/rejected -> converted.

4. Admin minimo
- Clinica (dados e horarios).
- Usuarios (convites, atribuicao de role, revogacao).
- Catalogo.
- Pacotes.

## Criterios de aceite P0

1. Dois usuarios da mesma clinica acessam os mesmos dados conforme role.
2. Usuario sem membership nao consulta dados da clinica (RLS efetiva).
3. Agendamento com conflito nao pode ser salvo.
4. Cancelamento registra motivo e historico.
5. Totais do orcamento fecham sem negativos.
6. Admin convida e revoga acesso.

## P1 - Crescimento comercial

1. Fidelidade MVP
- Credito de pontos ao converter orcamento.
- Resgate em desconto com teto percentual.
- Ledger imutavel com saldo sempre nao negativo.

2. Auditoria
- Eventos sensiveis (mudanca de status, revogacao, ajustes manuais).

3. Relatorios essenciais
- Agenda (ocupacao, cancelamentos).
- Comercial (ticket medio, conversao).
- Estoque (giro e baixo estoque).

## Criterios de aceite P1

1. Conversao de orcamento gera `earn` no ledger e atualiza saldo.
2. Resgate gera `redeem`, aplica desconto e nao permite saldo negativo.
3. Expiracao roda por job/cron e gera `expire` no ledger.
4. Dashboard mostra indicadores basicos por clinica.

## P2 - Maturidade

1. Notificacoes externas
- WhatsApp/email para lembretes e follow-up.

2. Vacinas totalmente unificadas
- Fluxo agenda vacina <-> registro em `vaccinations`.

3. RBAC granular completo
- Matriz de permissoes por tela/acao com UI dinamica.

## Dependencias tecnicas

1. `supabase/schema.sql` aplicado.
2. `supabase/rls.sql` aplicado.
3. Cron de expiracao configurado para `public.expire_loyalty_points()`.
