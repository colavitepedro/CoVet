# UI Audit - CoVet (2026-02-23)

## Estado atual do repositorio

- Nao existe frontend implementado no workspace.
- Estrutura atual contem apenas:
  - Documentacao (`docs/*.md`)
  - Base de dados Supabase (`supabase/schema.sql`, `supabase/rls.sql`)

## Impacto no plano de refatoracao

- Como nao ha camada de apresentacao existente para refatorar, o trabalho inicia com bootstrap de UI.
- A entrega sera uma base frontend operacional em Next.js + TypeScript, ja no padrao visual e de navegacao solicitado:
  - `AppShell` com topbar e sidebar
  - Dashboard operacional
  - Agenda com visao em colunas e visao lista

## Decisoes tecnicas de baixo risco

- Framework: Next.js (App Router) + TypeScript.
- Estilo: CSS Modules + variaveis CSS (design tokens).
- Componentes: biblioteca interna leve (`components/ui/*`) para evitar lock-in.
- Dados: mocks tipados temporarios para telas iniciais, sem quebrar backend futuro.

## Riscos e mitigacoes

- Risco: escopo de UI amplo sem frontend previo.
  - Mitigacao: entrega incremental por modulos, iniciando por AppShell, Dashboard e Agenda.
- Risco: divergencia visual entre paginas futuras.
  - Mitigacao: design tokens e componentes reutilizaveis desde o inicio.
