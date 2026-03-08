import type { CSSProperties } from "react";
import {
  ArrowUpRight,
  CalendarClock,
  Database,
  ShieldCheck,
  WalletCards,
  Waypoints,
  type LucideIcon
} from "lucide-react";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui";
import { PageHeader } from "@/components/layout/page-header";
import { requireAppPageContext } from "@/lib/app-context";
import styles from "./guia.module.css";

interface GuideModule {
  id: string;
  title: string;
  summary: string;
  purpose: string;
  howItWorks: string;
  workflow: string[];
  attention: string[];
}

interface GuideChapter {
  id: string;
  number: number;
  title: string;
  summary: string;
  goal: string;
  whenToUse: string;
  chapterFlow: string[];
  modules: GuideModule[];
}


const guideChapters: GuideChapter[] = [
  {
    id: "capitulo-1",
    number: 1,
    title: "Lógica geral do sistema",
    summary: "Entenda como o CoVet está organizado antes de sair clicando pelos menus.",
    goal: "Mostrar a ordem certa de uso para que a equipe não misture cadastro, execução e conferência.",
    whenToUse: "Leia este capítulo primeiro, especialmente em treinamento de novos usuários.",
    chapterFlow: [
      "A sidebar está dividida por função: Operação, Cadastros, Financeiro, Gestão, Configurações e Ajuda.",
      "Cada tela tem objetivo próprio. O melhor uso acontece quando você abre o módulo certo para a etapa certa.",
      "Listagens podem ser filtradas, exportadas e agora também recolhidas para reduzir ruído visual."
    ],
    modules: [
      {
        id: "fundamentos-sidebar",
        title: "Sidebar e navegação",
        summary: "A sidebar é o mapa do sistema.",
        purpose: "Separar o que é rotina clínica, cadastro, financeiro e administração.",
        howItWorks: "Você deve navegar pela área que representa a etapa atual do trabalho. Cadastros servem para base. Operação serve para executar. Financeiro serve para proposta, fechamento e leitura. Gestão serve para análise e controle.",
        workflow: [
          "Abra Cadastros quando precisar criar ou corrigir base.",
          "Abra Operação quando a rotina estiver acontecendo agora.",
          "Abra Financeiro quando o assunto for proposta, conversão ou leitura monetária.",
          "Abra Gestão e Configurações quando precisar auditar, medir ou administrar acesso."
        ],
        attention: [
          "Não use um módulo analítico para tentar operar a rotina.",
          "Se ficar em dúvida, pense em qual etapa do processo você está."
        ]
      },
      {
        id: "fundamentos-filtros",
        title: "Filtros, listagens e status",
        summary: "Quase toda tela usa a mesma lógica de busca e filtragem.",
        purpose: "Ajudar a equipe a trabalhar com recortes menores e mais confiáveis.",
        howItWorks: "Você filtra por status, período, texto ou contexto operacional e a tela passa a mostrar apenas o subconjunto que interessa. A exportação e o total da listagem acompanham esse recorte.",
        workflow: [
          "Defina o período ou status antes de analisar volumes.",
          "Use a busca textual para localizar rapidamente o registro certo.",
          "Recolha a listagem quando quiser focar no formulário ou no resumo superior."
        ],
        attention: [
          "Se exportar com filtro errado, o PDF ou CSV também sairá errado.",
          "Status não é decorativo. Ele altera o que a equipe entende como pendente, em andamento ou concluído."
        ]
      },
      {
        id: "fundamentos-rastreabilidade",
        title: "Registro e rastreabilidade",
        summary: "O sistema foi desenhado para preservar histórico, não para apagar contexto.",
        purpose: "Garantir que a clínica saiba o que foi feito, por quem e em qual momento.",
        howItWorks: "Cancelamentos, remarcações, reaberturas, movimentações de estoque, envios de orçamento e alterações relevantes deixam rastro. Isso alimenta auditoria, relatórios e conferência operacional.",
        workflow: [
          "Preencha motivo quando a tela exigir explicação.",
          "Atualize status conforme a execução real, não por conveniência.",
          "Use Auditoria se precisar confirmar uma mudança sensível."
        ],
        attention: [
          "Evite atalhos manuais fora da ordem real do processo.",
          "Dados incompletos viram ruído nos relatórios e conflitos no atendimento."
        ]
      }
    ]
  },
  {
    id: "capitulo-2",
    number: 2,
    title: "Base cadastral",
    summary: "Tudo começa aqui: cliente, pet, catálogo e estoque.",
    goal: "Garantir que a operação use registros corretos e não trabalhe em cima de base improvisada.",
    whenToUse: "Sempre que um tutor, pet, produto, serviço ou item de estoque ainda não existir ou precisar correção.",
    chapterFlow: [
      "Primeiro confirme se o registro já existe.",
      "Depois corrija ou cadastre o que estiver faltando.",
      "Só então avance para agenda, atendimento, vacina, exame ou orçamento."
    ],
    modules: [
      {
        id: "clientes",
        title: "Clientes",
        summary: "Cadastro de tutores e responsáveis.",
        purpose: "Centralizar identidade, contato e contexto do cliente.",
        howItWorks: "A tela permite cadastrar, editar, buscar, inativar e reativar clientes. A listagem é a base para localizar quem já existe e evitar duplicidade antes de criar novos registros.",
        workflow: [
          "Pesquise o nome, telefone, e-mail ou documento antes de cadastrar.",
          "Se não existir, cadastre nome, documento, telefone e observações.",
          "Se já existir, edite o registro em vez de criar outro."
        ],
        attention: [
          "Documento e telefone ajudam a evitar cadastro duplicado.",
          "Inativar preserva histórico; não use duplicação como correção."
        ]
      },
      {
        id: "pets",
        title: "Pets",
        summary: "Cadastro dos pacientes vinculados ao tutor.",
        purpose: "Conectar o animal ao responsável certo e preparar a base clínica.",
        howItWorks: "Todo pet precisa estar ligado a um cliente. A tela permite cadastrar dados do pet, pesquisar a base, editar status e navegar para o tutor vinculado.",
        workflow: [
          "Selecione o tutor correto.",
          "Cadastre nome, espécie, raça, nascimento, peso e observações relevantes.",
          "Use a listagem para revisar e ajustar o cadastro sempre que necessário."
        ],
        attention: [
          "Se o tutor estiver errado, todo o fluxo comercial e clínico também ficará errado.",
          "Confirme nome e espécie antes de salvar para evitar duplicidade."
        ]
      },
      {
        id: "catalogo",
        title: "Produtos e Serviços",
        summary: "Base comercial da clínica.",
        purpose: "Definir o que pode ser vendido, cobrado, empacotado ou resgatado.",
        howItWorks: "O módulo concentra catálogo, pacotes e fidelidade. Produtos podem controlar estoque. Serviços entram em orçamento sem saldo. Pacotes agrupam itens. Fidelidade define regra e recompensas.",
        workflow: [
          "Cadastre ou revise produtos e serviços.",
          "Monte pacotes quando quiser vender combos padronizados.",
          "Ajuste a regra de fidelidade e as recompensas antes de liberar o uso comercial."
        ],
        attention: [
          "Preço e unidade devem refletir a operação real.",
          "Não misture função de estoque com serviço sem controle."
        ]
      },
      {
        id: "estoque",
        title: "Estoque",
        summary: "Controle de posição e movimentações.",
        purpose: "Registrar entradas, saídas e ajustes com contexto auditável.",
        howItWorks: "A tela mostra a posição atual e o histórico recente. Movimentações afetam o saldo dos itens rastreados e devem sempre informar o tipo e o motivo.",
        workflow: [
          "Consulte a posição atual antes de consumir ou ajustar itens.",
          "Registre a movimentação correta: entrada, saída ou ajuste.",
          "Revise o histórico quando precisar conferir divergências."
        ],
        attention: [
          "Ajuste sem motivo vira problema de rastreabilidade.",
          "Estoque precisa conversar com o catálogo; não trate os dois como mundos separados."
        ]
      }
    ]
  },
  {
    id: "capitulo-3",
    number: 3,
    title: "Operação diária",
    summary: "Aqui a rotina da clínica acontece de verdade.",
    goal: "Explicar qual módulo abrir em cada momento do atendimento, da agenda ao acompanhamento clínico.",
    whenToUse: "Durante o expediente, quando a equipe estiver planejando, executando ou registrando atendimento e serviços.",
    chapterFlow: [
      "Use Dashboard para leitura rápida do momento.",
      "Use Agenda ou Banho e Tosa para organizar a fila.",
      "Use Calendário para enxergar capacidade e distribuição.",
      "Use Atendimentos, Internação, Vacinas e Exames para registrar a execução real."
    ],
    modules: [
      {
        id: "dashboard",
        title: "Dashboard",
        summary: "Visão resumida do que está acontecendo agora.",
        purpose: "Dar uma leitura executiva do turno antes de entrar em telas específicas.",
        howItWorks: "O dashboard reúne indicadores e listas de apoio. Ele é bom para leitura, priorização e percepção de gargalo, mas não substitui os módulos operacionais.",
        workflow: [
          "Abra no início do turno.",
          "Leia os principais números e listas.",
          "Entre no módulo operacional correspondente para agir."
        ],
        attention: [
          "O dashboard serve para enxergar, não para cadastrar.",
          "Se algo parecer estranho, confirme na tela de origem."
        ]
      },
      {
        id: "agenda",
        title: "Agenda",
        summary: "Controle dos agendamentos gerais da clínica.",
        purpose: "Criar, remarcar, cancelar, reabrir e exportar compromissos.",
        howItWorks: "A agenda trabalha com filtros, visões em quadro/lista/linha do tempo e ações rápidas por registro. Tudo que você vê depende do recorte de período, status, fila, profissional e tipo.",
        workflow: [
          "Defina o recorte com filtros.",
          "Crie ou ajuste o agendamento.",
          "Atualize o status conforme a execução real.",
          "Exporte quando precisar compartilhar ou arquivar o recorte."
        ],
        attention: [
          "Remarcação e cancelamento devem refletir o que realmente aconteceu.",
          "Use a visão em quadro para operar rápido e a lista para conferência."
        ]
      },
      {
        id: "banho-e-tosa",
        title: "Banho e Tosa",
        summary: "Operação específica do setor de grooming.",
        purpose: "Separar a rotina de banho e tosa da agenda clínica geral.",
        howItWorks: "O módulo segue a lógica da agenda, mas já entra com o tipo fixo de serviço de grooming. Isso reduz erro operacional e deixa a fila do setor mais limpa.",
        workflow: [
          "Abra a tela do setor na sidebar.",
          "Cadastre o serviço com tutor, pet, profissional e horário.",
          "Acompanhe por status: Agendado, Em execução, Finalizado e Cancelado."
        ],
        attention: [
          "Não há necessidade de escolher tipo manualmente; o módulo já nasce focado.",
          "Use filtros por profissional e status para equilibrar carga de trabalho."
        ]
      },
      {
        id: "calendario",
        title: "Calendário",
        summary: "Planejamento visual por mês e por dia.",
        purpose: "Enxergar ocupação, picos, conflitos e distribuição de eventos.",
        howItWorks: "A tela mensal mostra volume e prévia por dia. A visão do dia detalha os eventos selecionados. É uma tela de planejamento e leitura, não de execução detalhada.",
        workflow: [
          "Navegue entre meses e dias.",
          "Aplique filtros por origem.",
          "Abra a agenda do dia quando quiser sair do planejamento e entrar na execução."
        ],
        attention: [
          "Calendário é ótimo para planejamento, mas Agenda é melhor para operar.",
          "Revise filtros antes de exportar a visão mensal ou diária."
        ]
      },
      {
        id: "atendimentos",
        title: "Atendimentos",
        summary: "Execução clínica e prontuário do atendimento.",
        purpose: "Registrar o que aconteceu com o paciente no fluxo clínico.",
        howItWorks: "A fila de atendimentos organiza pacientes por status e tipo. Ao selecionar um atendimento, a equipe registra notas clínicas e acompanha rastreabilidade do caso na própria tela.",
        workflow: [
          "Filtre a fila certa.",
          "Inicie o atendimento quando o paciente entrar.",
          "Lance notas clínicas e acompanhe histórico.",
          "Conclua, cancele ou reabra conforme a evolução."
        ],
        attention: [
          "Não escreva no prontuário sem antes confirmar o atendimento selecionado.",
          "Agenda cria o compromisso; Atendimentos registra a execução clínica."
        ]
      },
      {
        id: "internacao",
        title: "Internação",
        summary: "Acompanhamento contínuo do paciente internado.",
        purpose: "Organizar pacientes em observação ou internação com clareza de status.",
        howItWorks: "A tela ajuda a filtrar por período, status e tipo, mantendo visível quem está internado, previsto, de alta ou cancelado. Também concentra registro de evolução e conduta.",
        workflow: [
          "Localize o paciente pelo filtro.",
          "Revise janela clínica e contexto recente.",
          "Atualize a evolução sempre que houver mudança relevante."
        ],
        attention: [
          "A troca de plantão depende de registro objetivo e atualizado.",
          "Internação desatualizada gera risco operacional real."
        ]
      },
      {
        id: "vacinas",
        title: "Vacinas",
        summary: "Controle do ciclo vacinal.",
        purpose: "Registrar aplicação, atraso, cancelamento e próxima dose.",
        howItWorks: "Cada registro vacinal acompanha paciente, tutor, produto, lote, datas e status. A listagem ajuda a localizar pendências e a manter o ciclo organizado.",
        workflow: [
          "Cadastre o registro vacinal com contexto completo.",
          "Aplique a dose ou marque atraso conforme a situação real.",
          "Use a base para revisar o que está pendente ou concluído."
        ],
        attention: [
          "Lote e próxima dose são críticos para rastreabilidade.",
          "Não marque aplicada sem execução real."
        ]
      },
      {
        id: "exames",
        title: "Exames",
        summary: "Controle do pedido até o resultado.",
        purpose: "Dar visibilidade ao fluxo laboratorial e aos prazos.",
        howItWorks: "A equipe registra o exame, atualiza coleta, processamento e conclusão e usa a base para cobrar pendências e revisar datas previstas.",
        workflow: [
          "Cadastre o exame com categoria e laboratório.",
          "Atualize o status conforme coleta e processamento.",
          "Conclua somente quando o resultado estiver realmente disponível."
        ],
        attention: [
          "Previsão errada de resultado gera retrabalho no contato com tutor.",
          "Não use o status concluído como atalho operacional."
        ]
      }
    ]
  },
  {
    id: "capitulo-4",
    number: 4,
    title: "Comercial e financeiro",
    summary: "Do orçamento ao fechamento do período.",
    goal: "Explicar como o sistema trata proposta comercial, conversão e leitura financeira.",
    whenToUse: "Quando houver proposta para cliente, necessidade de acompanhamento comercial ou conferência financeira.",
    chapterFlow: [
      "Monte o orçamento primeiro.",
      "Oficialize e envie quando ele estiver pronto.",
      "Converta só depois do aceite confirmado.",
      "Use Caixa e Relatórios para leitura consolidada."
    ],
    modules: [
      {
        id: "orcamentos",
        title: "Orçamentos",
        summary: "Pipeline comercial completo.",
        purpose: "Criar proposta, montar itens, enviar ao cliente e acompanhar o aceite.",
        howItWorks: "O orçamento nasce como rascunho, recebe itens, pode ser oficializado, enviado, aprovado, rejeitado ou convertido. O módulo também concentra PDF e histórico de envio.",
        workflow: [
          "Crie o rascunho com cliente, pet, título, validade e observações.",
          "Adicione itens com quantidade, preço e desconto.",
          "Oficialize quando a proposta estiver pronta.",
          "Envie por WhatsApp ou e-mail e acompanhe o histórico.",
          "Converta apenas após confirmação do cliente."
        ],
        attention: [
          "Rascunho é área de trabalho; envio oficial deve acontecer só quando o conteúdo estiver revisado.",
          "Converter cedo demais distorce a leitura comercial e financeira."
        ]
      },
      {
        id: "caixa",
        title: "Caixa",
        summary: "Leitura monetária da operação.",
        purpose: "Conferir realizado, em aberto e fechamento diário.",
        howItWorks: "A tela resume o período e mostra a base financeira por orçamento. Ela não é para editar proposta, mas para ler e conferir o reflexo financeiro do processo comercial.",
        workflow: [
          "Filtre o período e o status desejado.",
          "Leia o fechamento diário.",
          "Use a tabela para auditar registro por registro quando necessário."
        ],
        attention: [
          "Caixa interpreta a operação; não substitui o módulo de Orçamentos.",
          "Divergência financeira deve ser investigada na origem do orçamento."
        ]
      },
      {
        id: "relatorios",
        title: "Relatórios",
        summary: "Leitura consolidada por tema.",
        purpose: "Comparar períodos, gerar análise e trabalhar com exportação de recortes.",
        howItWorks: "A tela muda de acordo com a aba ativa. Cada aba possui filtros próprios e um resultado detalhado que consolida agenda, comercial, estoque ou auditoria.",
        workflow: [
          "Escolha a aba do tema correto.",
          "Aplique período e filtros.",
          "Leia o consolidado e exporte quando necessário."
        ],
        attention: [
          "Sempre confirme a aba ativa antes de interpretar o resultado.",
          "Relatório bom depende de operação bem registrada."
        ]
      }
    ]
  },
  {
    id: "capitulo-5",
    number: 5,
    title: "Gestão e administração",
    summary: "Leitura gerencial, auditoria e governança do ambiente.",
    goal: "Mostrar como acompanhar performance e controlar acesso sem confundir isso com operação diária.",
    whenToUse: "Quando a liderança precisar medir, investigar, revisar acesso ou ajustar parâmetros da clínica.",
    chapterFlow: [
      "Use Indicadores para leitura rápida.",
      "Use Auditoria quando precisar confirmar fatos e mudanças.",
      "Use Sistema para administrar clínica, equipe, convites e permissões."
    ],
    modules: [
      {
        id: "indicadores",
        title: "Indicadores",
        summary: "Leitura executiva da performance.",
        purpose: "Dar visão resumida dos pontos que merecem atenção da gestão.",
        howItWorks: "Os indicadores reúnem métricas e listas de apoio para leitura rápida. Eles são bons para detectar desvio, atraso, concentração ou queda, mas a análise final deve voltar à tela de origem.",
        workflow: [
          "Abra os indicadores com o período certo.",
          "Identifique o KPI que precisa atenção.",
          "Volte ao módulo de origem para agir."
        ],
        attention: [
          "Indicador mostra sintoma; a correção acontece no processo.",
          "Não tome decisão relevante sem validar contexto operacional."
        ]
      },
      {
        id: "auditoria",
        title: "Auditoria",
        summary: "Trilha de eventos sensíveis do sistema.",
        purpose: "Confirmar quem fez o quê, quando e em qual entidade.",
        howItWorks: "A tela permite filtrar eventos, entidades e texto livre. O payload ajuda a entender mudanças específicas e reconstruir o histórico de uma ação importante.",
        workflow: [
          "Filtre por evento, entidade ou busca livre.",
          "Compare ator, data, entidade e payload.",
          "Leve a conclusão de volta ao módulo operacional quando precisar corrigir algo."
        ],
        attention: [
          "Auditoria é prova de trilha, não substituto do processo.",
          "Quanto mais objetivo o filtro, mais rápida a investigação."
        ]
      },
      {
        id: "configuracoes",
        title: "Sistema",
        summary: "Administração da clínica e dos usuários.",
        purpose: "Manter dados institucionais, acessos e permissões sob controle.",
        howItWorks: "A tela concentra perfil da clínica, temas, dados usados em documentos, convites, usuários ativos, pendentes, revogados e matriz de permissões.",
        workflow: [
          "Atualize os dados institucionais da clínica quando houver mudança.",
          "Emita convites para novos usuários.",
          "Aprove, revogue ou reative acessos quando necessário.",
          "Revise papéis e permissões periodicamente."
        ],
        attention: [
          "Permissão excessiva aumenta risco operacional.",
          "Revogar acesso preserva trilha histórica e evita perda de contexto."
        ]
      }
    ]
  }
];

const defaultChapterTheme = {
  icon: Waypoints,
  accent: "#1558b3",
  soft: "rgba(21, 88, 179, 0.16)",
  border: "rgba(21, 88, 179, 0.22)"
} satisfies {
  icon: LucideIcon;
  accent: string;
  soft: string;
  border: string;
};

const chapterThemes: Record<string, typeof defaultChapterTheme> = {
  "capitulo-1": {
    icon: Waypoints,
    accent: "#1558b3",
    soft: "rgba(21, 88, 179, 0.16)",
    border: "rgba(21, 88, 179, 0.22)"
  },
  "capitulo-2": {
    icon: Database,
    accent: "#0f7b78",
    soft: "rgba(15, 123, 120, 0.16)",
    border: "rgba(15, 123, 120, 0.22)"
  },
  "capitulo-3": {
    icon: CalendarClock,
    accent: "#ad5c09",
    soft: "rgba(173, 92, 9, 0.16)",
    border: "rgba(173, 92, 9, 0.22)"
  },
  "capitulo-4": {
    icon: WalletCards,
    accent: "#8a3fb0",
    soft: "rgba(138, 63, 176, 0.15)",
    border: "rgba(138, 63, 176, 0.22)"
  },
  "capitulo-5": {
    icon: ShieldCheck,
    accent: "#0f6a51",
    soft: "rgba(15, 106, 81, 0.15)",
    border: "rgba(15, 106, 81, 0.22)"
  }
};

function getChapterTheme(chapterId: string) {
  return chapterThemes[chapterId] ?? defaultChapterTheme;
}

function getChapterStyle(chapterId: string) {
  const theme = getChapterTheme(chapterId);
  return {
    "--chapter-accent": theme.accent,
    "--chapter-soft": theme.soft,
    "--chapter-border": theme.border
  } as CSSProperties;
}

export default async function GuiaPage() {
  const context = await requireAppPageContext();

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Ajuda", "Guia de uso"]}
        title="Guia de uso do sistema"
        description={`Manual operacional da ${context.activeMembership.clinicName}, agora estruturado em capítulos para treinamento, consulta e padronização da rotina.`}
      />


      <Card>
        <CardHeader
          title="Capítulos do guia"
          description="Use os capítulos abaixo como índice principal. Cada um explica o objetivo da área, quando entrar nela e como operar os módulos sem confusão."
        />
        <CardBody>
          <div className={styles.chapterIndexGrid}>
            {guideChapters.map((chapter) => {
              const Icon = getChapterTheme(chapter.id).icon;

              return (
                <a
                  key={chapter.id}
                  href={`#${chapter.id}`}
                  className={styles.chapterIndexCard}
                  style={getChapterStyle(chapter.id)}
                >
                  <div className={styles.chapterIndexHeader}>
                    <span className={styles.chapterChipNumber}>Cap. {chapter.number}</span>
                    <span className={styles.chapterIndexArrow}>
                      Abrir <ArrowUpRight size={14} />
                    </span>
                  </div>

                  <div className={styles.chapterIndexMain}>
                    <span className={styles.chapterIndexIcon}>
                      <Icon size={18} />
                    </span>
                    <div>
                      <h2 className={styles.chapterIndexTitle}>{chapter.title}</h2>
                      <p className={styles.chapterIndexText}>{chapter.summary}</p>
                    </div>
                  </div>

                  <div className={styles.chapterIndexMeta}>
                    <span>{chapter.modules.length} módulo(s)</span>
                    <span>{chapter.goal}</span>
                  </div>
                </a>
              );
            })}
          </div>
        </CardBody>
      </Card>

      {guideChapters.map((chapter) => {
        const Icon = getChapterTheme(chapter.id).icon;

        return (
          <section key={chapter.id} id={chapter.id} className={styles.section}>
            <Card className={styles.chapterShell} style={getChapterStyle(chapter.id)}>
              <CardBody className={styles.chapterShellBody}>
                <div className={styles.chapterHero}>
                  <div className={styles.chapterHeroCopy}>
                    <div className={styles.chapterHeroTop}>
                      <span className={styles.chapterPill}>Capítulo {chapter.number}</span>
                      <Badge variant="blue">{chapter.modules.length} tópico(s)</Badge>
                    </div>

                    <div className={styles.chapterTitleRow}>
                      <span className={styles.chapterIcon}>
                        <Icon size={22} />
                      </span>
                      <div className={styles.sectionCopy}>
                        <h2 className={styles.sectionTitle}>{chapter.title}</h2>
                        <p className={styles.sectionDescription}>{chapter.summary}</p>
                      </div>
                    </div>
                  </div>

                  <aside className={styles.chapterAside}>
                    <p className={styles.chapterAsideLabel}>Quando entrar aqui</p>
                    <p className={styles.chapterAsideText}>{chapter.whenToUse}</p>
                  </aside>
                </div>

                <div className={styles.chapterOverviewGrid}>
                  <div className={styles.chapterPanel}>
                    <p className={styles.chapterPanelLabel}>Objetivo do capítulo</p>
                    <p className={styles.chapterPanelValue}>{chapter.goal}</p>
                  </div>

                  <div className={styles.chapterPanel}>
                    <p className={styles.chapterPanelLabel}>Resultado esperado</p>
                    <p className={styles.chapterPanelValue}>
                      Ao terminar este capítulo, a equipe sabe exatamente onde operar, onde cadastrar
                      e onde conferir.
                    </p>
                  </div>

                  <div className={`${styles.chapterPanel} ${styles.flowPanel}`}>
                    <p className={styles.chapterPanelLabel}>Como esta parte funciona na prática</p>
                    <ol className={styles.flowList}>
                      {chapter.chapterFlow.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ol>
                  </div>
                </div>
              </CardBody>
            </Card>

            <div className={styles.moduleGrid}>
              {chapter.modules.map((module, index) => (
                <Card key={module.id} className={styles.moduleCard} style={getChapterStyle(chapter.id)}>
                  <CardHeader
                    className={styles.moduleHeader}
                    title={module.title}
                    description={module.summary}
                    actions={<span className={styles.moduleIndex}>{String(index + 1).padStart(2, "0")}</span>}
                  />
                  <CardBody className={styles.moduleCardBody}>
                    <div className={styles.moduleBlock}>
                      <h3 className={styles.blockTitle}>Para que serve</h3>
                      <p className={styles.blockText}>{module.purpose}</p>
                    </div>

                    <div className={styles.moduleBlock}>
                      <h3 className={styles.blockTitle}>Como funciona</h3>
                      <p className={styles.blockText}>{module.howItWorks}</p>
                    </div>

                    <div className={styles.moduleBlock}>
                      <h3 className={styles.blockTitle}>Como usar</h3>
                      <ol className={styles.list}>
                        {module.workflow.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>
                    </div>

                    <div className={styles.moduleBlock}>
                      <h3 className={styles.blockTitle}>Erros que devem ser evitados</h3>
                      <ul className={styles.list}>
                        {module.attention.map((tip) => (
                          <li key={tip}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  </CardBody>
                </Card>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
