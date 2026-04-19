# Checklist de paridade CoVet Web -> Flutter Mobile

Este checklist usa as rotas do sistema web como fonte de verdade e rastreia a experiência equivalente no app Flutter. O objetivo é evitar telas com cara de protótipo: cada setor precisa ter rota mobile, dados reais do Supabase, respeito às permissões/RLS e uma interface adequada para toque.

## Critérios globais

- [x] Usar Flutter nativo, sem WebView para os módulos principais.
- [x] Usar o mesmo Supabase da web, sem duplicar banco de dados.
- [x] Proteger dados por clínica ativa e permissões do contexto mobile.
- [x] Manter login, sessão persistente, troca de clínica e logout.
- [x] Usar cards, listas, filtros, bottom sheets e formulários mobile em vez de tabelas densas.
- [x] Exibir estados de carregamento, vazio, erro e atualização manual.
- [x] Manter o menu mobile alinhado aos setores da navegação web.
- [x] Evitar pastas ou nomenclaturas temporárias como `wave` ou `onda`.
- [x] Validar com `flutter analyze`, `flutter test`, build Android e `npm run verify`.

## Acesso e shell

- [x] Login por Supabase Auth.
- [x] Recuperação de senha.
- [x] Aceite de convite da clínica.
- [x] Tela de aguardando aprovação quando não há vínculo ativo.
- [x] Seleção e troca de clínica ativa.
- [x] Logout local.
- [x] Busca global mobile.
- [x] Central de notificações in-app.
- [x] Dashboard mobile em `Hoje` e rota `/module/dashboard`.
- [x] Menu `Mais` com busca de setores, atalhos rápidos e agrupamento por área.

## Rotina clínica

- [x] Agenda: lista por período, busca, filtros, criação, detalhe, remarcação, cancelamento com motivo, exclusão e status via workflow.
- [x] Banho e tosa: agenda filtrada por `appointment_type = grooming`, criação com modalidade e valores.
- [x] Calendário: visão mensal mobile com eventos e detalhe por dia.
- [x] Atendimentos: lista, detalhe, histórico e notas clínicas.
- [x] Internação: acompanhamento, evolução clínica e atualização de status.

## Cadastros

- [x] Clientes: listagem, busca, filtros, criação, edição, ativação/inativação.
- [x] Perfil do cliente: detalhe mobile com contato, observações, pets e pacotes vinculados.
- [x] Pets: listagem, busca, criação, edição e ativação/inativação.
- [x] Produtos e serviços: catálogo real, criação/edição, preço, SKU, serviços de banho e tosa e status ativo/inativo.
- [x] Pacotes: listagem por cliente/pet, status, valores e filtros.

## Operação clínica

- [x] Vacinas: criação, filtros, status, aplicação, atraso/cancelamento e rastreabilidade básica.
- [x] Exames: criação, filtros, coleta, processamento, conclusão/cancelamento e resultado.
- [x] Estoque: posição atual, baixo estoque e movimentações com histórico.

## Financeiro e comercial

- [x] Orçamentos: listagem, criação, detalhe, itens, mudança de status, rejeição com motivo e conversão.
- [x] Fidelidade: regras, recompensas, saldos por cliente e crédito manual de pontos.
- [x] Caixa: resumo financeiro mobile com valores realizados, em aberto e pipeline de orçamentos.
- [x] Relatórios: consolidado dos últimos 30 dias com atendimentos, receita, estoque e auditoria.

## Administração

- [x] Indicadores: painel executivo mobile com operação, conversão, clientes/pets ativos, alertas de vacinas e exames.
- [x] Auditoria: trilha de eventos sensíveis, filtros por domínio e prévia do payload.
- [x] Sistema: dados básicos da clínica, tema, fuso, usuários e vínculos.
- [x] Perfil: edição de nome e troca de senha.

## Suporte

- [x] Guia de uso mobile.
- [x] Orientação de permissões e atualização de dados.

## Pontos externos que dependem de credenciais

- [ ] Compartilhamento completo de orçamento por e-mail/WhatsApp com PDF anexado no mobile: depende de finalizar a UI mobile sobre os endpoints BFF já existentes.
- [ ] Exportações PDF/CSV/ICS de agenda, calendário e relatórios no mobile: depende de expor as ações no Flutter e reaproveitar os endpoints de exportação.
- [ ] Gestão administrativa profunda no mobile: convites, roles, overrides de permissões, templates e remetente de notificações precisam de telas dedicadas além do resumo atual de `Sistema`.
- [ ] Push real por Firebase Cloud Messaging em produção: depende de `google-services.json`, `GoogleService-Info.plist` e credenciais reais do projeto Firebase.
- [ ] Validação iOS completa: depende de macOS com Xcode.
