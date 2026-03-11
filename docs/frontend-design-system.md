# Frontend Design System Minimo

## Diagnostico

O front tinha uma boa base funcional, mas a hierarquia visual estava fragmentada. Os principais problemas eram:

- excesso de superficies competindo entre si
- bordas e sombras inconsistentes entre telas
- KPIs, formularios e tabelas com densidade visual alta demais
- fluxos de entrada com pouca previsibilidade visual
- modulos usando padroes semelhantes com acabamentos diferentes

## Fundacoes

### Tokens

Os tokens ficam centralizados em [globals.css](/C:/CoVet/app/globals.css) e devem ser a fonte de verdade para:

- cores de superficie, texto e borda
- espacamento
- raio de borda
- sombras
- altura padrao de campo
- largura maxima de conteudo

### Superficies

Use no maximo tres camadas por tela:

- `--color-surface`: base principal
- `--color-surface-subtle`: agrupamento secundario
- `--color-surface-alt`: apoio para destaque leve

Evitar criar cartoes dentro de cartoes quando a informacao pode ser resolvida com espacamento e tipografia.

### Tipografia

Padrao de hierarquia:

- titulo de pagina: objetivo, curto e forte
- descricao: contextual, no maximo 1 a 2 frases
- titulo de card: orientado a tarefa
- label: curta, em peso alto
- texto auxiliar: sempre em `--color-text-muted`

## Componentes Base

Os componentes compartilhados ficam em [ui.css](/C:/CoVet/components/ui/ui.css).

### Botoes

- `primary`: acao principal da area
- `secondary`: acao neutra
- `ghost`: acao de suporte
- `danger`: acao destrutiva

Regras:

- uma acao principal por bloco
- evitar empilhar muitos botoes com o mesmo peso visual
- manter hover, focus e disabled consistentes

### Inputs e textareas

- altura padrao unificada
- fundo sutil por padrao
- foco com `focus-ring` do tema
- labels curtas e ajuda contextual apenas quando agrega

### Cards

- usar para agrupar contexto, nao para cada detalhe
- header com titulo claro e descricao opcional
- borda suave e sombra discreta

### Tabelas

- header sticky quando possivel
- cabecalho em caixa alta e menor contraste que o conteudo
- hover discreto
- empty state embutido e legivel

### Feedback

- sucesso, aviso e erro usam fundos suaves
- mensagens curtas, acionaveis e proximas do contexto do erro

## Padroes de Tela

### KPIs

- usar ate 4 por linha em desktop
- valor principal em destaque
- label compacta e consistente
- sem usar cores fortes em todos os cards ao mesmo tempo

### Formularios

- agrupar por contexto
- preferir grids de 2 colunas em desktop e 1 em mobile
- separar acoes do corpo do formulario
- usar caixas internas leves so quando ajudam a leitura

### Fluxos densos

Para telas como agenda e orcamentos:

- dividir por etapas explicitas
- destacar estado atual e proxima acao
- reduzir ruido visual em areas secundarias

## Aplicacao Atual

Este padrao foi aplicado primeiro nas camadas de maior impacto:

- shell e navegacao
- cabecalho de pagina
- componentes base
- dashboard
- agenda
- clientes
- catalogo
- atendimentos
- orcamentos
- login
- aguardando aprovacao

## Regra de evolucao

Ao criar ou revisar uma tela nova:

1. comecar por layout e hierarquia, nao por cor
2. reutilizar tokens antes de introduzir novos valores
3. preferir consistencia de comportamento sobre customizacao local
4. so criar um estilo novo quando o padrao existente nao resolver o problema
