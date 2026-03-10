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
    title: "Navegação e fluxo geral",
    summary: "Entenda onde cada tipo de trabalho deve acontecer.",
    goal: "Evitar que cadastro, operação, financeiro e gestão sejam usados fora de contexto.",
    whenToUse: "Leia primeiro, principalmente em treinamento e implantação.",
    chapterFlow: [
      "A sidebar separa a rotina por etapa de trabalho.",
      "A barra superior acelera busca, alertas e ações rápidas.",
      "Filtros, listagens e exportações sempre seguem o recorte atual da tela."
    ],
    modules: [
      {
        id: "sidebar",
        title: "Sidebar",
        summary: "Mapa principal do sistema.",
        purpose: "Separar cadastro, operação, financeiro, gestão e configuração.",
        howItWorks: "Cada grupo da sidebar representa uma etapa. Cadastros preparam a base. Operação executa a rotina. Financeiro organiza proposta e leitura monetária. Gestão e Configurações servem para controle.",
        workflow: [
          "Abra Cadastros para criar ou corrigir base.",
          "Abra Operação para executar a rotina do dia.",
          "Abra Financeiro para proposta, caixa e relatórios.",
          "Abra Gestão e Configurações para análise e administração."
        ],
        attention: [
          "Não use uma tela analítica para operar a rotina.",
          "Sempre pense em qual etapa do processo você está."
        ]
      },
      {
        id: "topbar",
        title: "Barra superior",
        summary: "Busca global, alertas e atalhos.",
        purpose: "Localizar registros e agir rápido sem navegar por várias telas.",
        howItWorks: "A busca encontra clientes, pets, agendamentos e orçamentos. O sino mostra convites e falhas de envio. O raio concentra ações rápidas.",
        workflow: [
          "Use a busca quando já souber o que procura.",
          "Abra o sino para revisar o que precisa atenção.",
          "Use ações rápidas para iniciar fluxos sem sair da tela atual."
        ],
        attention: [
          "A busca acelera localização, mas a conferência final deve ser feita na tela de origem.",
          "Alertas ignorados viram pendência operacional."
        ]
      },
      {
        id: "filtros",
        title: "Filtros, listagens e exportação",
        summary: "Quase todo módulo usa essa mesma lógica.",
        purpose: "Trabalhar com recortes confiáveis e reduzir poluição visual.",
        howItWorks: "A listagem responde a texto, período, status e contexto. Em várias telas ela pode ser recolhida. As exportações acompanham o filtro ativo.",
        workflow: [
          "Defina período e status antes de interpretar volume.",
          "Use a busca textual para achar o registro certo.",
          "Recolha a listagem quando quiser focar no formulário.",
          "Exporte somente depois de revisar o recorte."
        ],
        attention: [
          "Filtro errado gera exportação errada.",
          "Status altera a leitura da fila e do processo."
        ]
      }
    ]
  },
  {
    id: "capitulo-2",
    number: 2,
    title: "Base cadastral",
    summary: "Cliente, pet, catálogo, grooming e estoque começam aqui.",
    goal: "Garantir que a operação use registros corretos e completos.",
    whenToUse: "Sempre que um dado-base não existir ou precisar correção.",
    chapterFlow: [
      "Pesquise antes de cadastrar.",
      "Corrija a base antes de operar.",
      "Só depois avance para agenda, atendimento ou orçamento."
    ],
    modules: [
      {
        id: "clientes",
        title: "Clientes",
        summary: "Cadastro dos tutores e responsáveis.",
        purpose: "Centralizar identidade e contato do cliente.",
        howItWorks: "Quase todos os fluxos dependem desse cadastro. Ele deve estar certo para evitar erro em pets, agenda, exames e orçamentos.",
        workflow: [
          "Pesquise nome, telefone, e-mail ou documento.",
          "Cadastre ou corrija o registro.",
          "Use inativação quando necessário, sem duplicar cadastro."
        ],
        attention: [
          "Documento e telefone ajudam a evitar duplicidade.",
          "Cadastro errado contamina todo o restante do processo."
        ]
      },
      {
        id: "pets",
        title: "Pets",
        summary: "Cadastro do paciente.",
        purpose: "Vincular o animal ao tutor correto e preparar a base clínica.",
        howItWorks: "Todo pet depende de um cliente válido. Esse vínculo impacta agenda, atendimento, orçamento e histórico clínico.",
        workflow: [
          "Selecione o tutor correto.",
          "Cadastre nome, espécie, raça e observações relevantes.",
          "Revise o vínculo antes de salvar."
        ],
        attention: [
          "Tutor errado quebra o fluxo clínico e comercial.",
          "Confirme nome e espécie antes de concluir."
        ]
      },
      {
        id: "catalogo",
        title: "Produtos, serviços e Banho e Tosa",
        summary: "Base comercial da clínica.",
        purpose: "Definir o que pode ser vendido, orçado, resgatado ou usado no setor de grooming.",
        howItWorks: "O catálogo diferencia produtos, serviços clínicos e itens próprios de Banho e Tosa. Os itens de grooming ficam separados da clínica, mas continuam integrados com orçamento e fidelidade.",
        workflow: [
          "Cadastre itens com a categoria correta.",
          "Revise preço e descrição antes de liberar o uso.",
          "Monte pacotes e fidelidade só depois da base estar consistente."
        ],
        attention: [
          "Categoria errada afeta busca, preço e operação.",
          "Não trate item de grooming como serviço clínico comum."
        ]
      },
      {
        id: "estoque",
        title: "Estoque",
        summary: "Saldo e movimentações auditáveis.",
        purpose: "Controlar entrada, saída e ajuste dos itens rastreados.",
        howItWorks: "A tela mostra posição atual e histórico recente. Cada movimento precisa de tipo e motivo para manter rastreabilidade.",
        workflow: [
          "Consulte o saldo atual.",
          "Registre a movimentação correta.",
          "Revise o histórico quando houver divergência."
        ],
        attention: [
          "Ajuste sem motivo vira problema de rastreabilidade.",
          "Estoque e catálogo devem permanecer coerentes."
        ]
      }
    ]
  },
  {
    id: "capitulo-3",
    number: 3,
    title: "Operação diária",
    summary: "É aqui que a rotina clínica e de grooming acontece.",
    goal: "Mostrar qual módulo usar em cada momento do expediente.",
    whenToUse: "Durante o turno, enquanto a equipe estiver executando a rotina.",
    chapterFlow: [
      "Use Dashboard para leitura rápida.",
      "Use Agenda e Banho e Tosa para organizar a fila.",
      "Use Atendimentos, Internação, Vacinas e Exames para registrar execução real."
    ],
    modules: [
      {
        id: "dashboard",
        title: "Dashboard",
        summary: "Visão rápida do momento atual.",
        purpose: "Identificar prioridades antes de entrar em módulos específicos.",
        howItWorks: "É uma tela de leitura. Ela concentra indicadores e listas de apoio, mas não substitui a tela operacional de origem.",
        workflow: [
          "Abra no início do turno.",
          "Identifique gargalos e prioridades.",
          "Entre no módulo certo para agir."
        ],
        attention: [
          "Dashboard serve para enxergar, não para operar tudo.",
          "Confirme na tela de origem se algo parecer estranho."
        ]
      },
      {
        id: "agenda",
        title: "Agenda",
        summary: "Controle dos compromissos clínicos.",
        purpose: "Criar, remarcar, cancelar, reabrir e exportar agendamentos.",
        howItWorks: "A agenda usa filtros, quadro, lista e linha do tempo. O que aparece depende do recorte escolhido.",
        workflow: [
          "Defina o recorte com filtros.",
          "Crie ou ajuste o agendamento.",
          "Atualize o status conforme a execução real.",
          "Exporte quando precisar compartilhar ou arquivar."
        ],
        attention: [
          "Cancelamento e remarcação devem refletir o que realmente aconteceu.",
          "A visão em quadro é melhor para operar; a lista ajuda a conferir."
        ]
      },
      {
        id: "grooming",
        title: "Banho e Tosa",
        summary: "Fluxo próprio do setor de grooming.",
        purpose: "Operar o setor sem misturar com a agenda clínica.",
        howItWorks: "O módulo trabalha com composições como Banho, Tosa ou Banho e Tosa, usando itens próprios de grooming e mantendo integração com orçamento e fidelidade.",
        workflow: [
          "Cadastre tutor, pet, profissional e horário.",
          "Escolha a composição correta do atendimento.",
          "Selecione somente os itens de grooming que fazem sentido.",
          "Acompanhe pelos status do setor."
        ],
        attention: [
          "Banho e Tosa não deve ser tratado como serviço clínico genérico.",
          "Preço e composição devem refletir o serviço real prestado."
        ]
      },
      {
        id: "clinica",
        title: "Atendimentos, Internação, Vacinas e Exames",
        summary: "Registro clínico da execução real.",
        purpose: "Manter prontuário, evolução, ciclo vacinal e fluxo laboratorial organizados.",
        howItWorks: "Essas telas registram o que foi executado. Agenda organiza compromisso; aqui a equipe registra o que aconteceu de fato.",
        workflow: [
          "Filtre o caso ou fila correta.",
          "Registre evolução, coleta, aplicação ou conclusão.",
          "Atualize o status conforme a realidade."
        ],
        attention: [
          "Não use status concluído como atalho.",
          "Registros clínicos desatualizados geram risco operacional."
        ]
      }
    ]
  },
  {
    id: "capitulo-4",
    number: 4,
    title: "Comercial e financeiro",
    summary: "Da proposta comercial ao fechamento do período.",
    goal: "Organizar proposta, envio, fidelidade e leitura financeira.",
    whenToUse: "Quando houver negociação com o cliente ou conferência monetária.",
    chapterFlow: [
      "Monte o orçamento primeiro.",
      "Oficialize e envie depois da revisão.",
      "Converta só após o aceite do cliente.",
      "Use Caixa e Relatórios para leitura consolidada."
    ],
    modules: [
      {
        id: "orcamentos",
        title: "Orçamentos",
        summary: "Pipeline comercial completo.",
        purpose: "Criar proposta, enviar, acompanhar aceite e converter.",
        howItWorks: "O orçamento nasce como rascunho, mantém snapshot do contexto, pode ser enviado por e-mail ou WhatsApp e gera PDF com responsável emissor e assinatura.",
        workflow: [
          "Crie o rascunho com cliente, pet, título e validade.",
          "Adicione itens e revise o total.",
          "Oficialize e envie a proposta.",
          "Converta apenas após confirmação do cliente."
        ],
        attention: [
          "Rascunho é área de trabalho, não versão final.",
          "Converter antes do aceite distorce a leitura comercial."
        ]
      },
      {
        id: "fidelidade",
        title: "Fidelidade",
        summary: "Pontos, recompensas e créditos administrativos.",
        purpose: "Dar previsibilidade comercial ao programa de benefícios.",
        howItWorks: "A clínica pode manter várias regras de fidelidade, mas apenas uma fica como padrão. Cada cliente pode usar a regra padrão ou ter uma regra própria vinculada diretamente ao cadastro. O acúmulo, o resgate, a expiração e o crédito manual seguem sempre a regra efetiva daquele cliente e ficam registrados no histórico.",
        workflow: [
          "Cadastre as regras da clínica e marque uma como padrão.",
          "Vincule regras especiais apenas aos clientes que precisarem de tratamento diferente.",
          "Configure recompensas.",
          "Acompanhe saldo e lançamentos por cliente.",
          "Use crédito manual apenas com justificativa."
        ],
        attention: [
          "Todo cliente sem regra própria usa automaticamente a regra padrão da clínica.",
          "Crédito sem motivo enfraquece auditoria.",
          "A regra padrão precisa ser consistente com a política comercial."
        ]
      },
      {
        id: "financeiro",
        title: "Caixa e Relatórios",
        summary: "Leitura monetária e análise consolidada.",
        purpose: "Conferir fechamento e interpretar o resultado da operação.",
        howItWorks: "Caixa lê o reflexo financeiro do processo. Relatórios consolidam dados por tema e período para análise gerencial.",
        workflow: [
          "Filtre o período certo.",
          "Leia o fechamento e o consolidado.",
          "Volte ao registro de origem quando houver divergência."
        ],
        attention: [
          "Caixa não substitui Orçamentos.",
          "Relatório bom depende de operação bem registrada."
        ]
      }
    ]
  },
  {
    id: "capitulo-5",
    number: 5,
    title: "Gestão, acessos e segurança",
    summary: "Indicadores, auditoria, convites, permissões e conta do usuário.",
    goal: "Administrar a clínica, investigar eventos e manter acessos sob controle.",
    whenToUse: "Quando a liderança ou o próprio usuário precisar revisar segurança, acessos ou histórico.",
    chapterFlow: [
      "Use Indicadores para leitura executiva.",
      "Use Auditoria quando precisar confirmar fatos e mudanças.",
      "Use Sistema para convites, permissões e dados da clínica.",
      "Use Meu Perfil para atualizar seus próprios dados."
    ],
    modules: [
      {
        id: "indicadores",
        title: "Indicadores",
        summary: "Visão rápida da performance.",
        purpose: "Detectar gargalos, atrasos e desvios.",
        howItWorks: "Indicadores mostram sintomas e tendências. A ação corretiva sempre volta para a tela de origem.",
        workflow: [
          "Abra com o período correto.",
          "Identifique o KPI relevante.",
          "Volte ao módulo de origem para agir."
        ],
        attention: [
          "Indicador mostra sintoma; não substitui análise operacional.",
          "Valide contexto antes de tomar decisão."
        ]
      },
      {
        id: "auditoria",
        title: "Auditoria",
        summary: "Trilha de eventos sensíveis.",
        purpose: "Confirmar quem fez o quê, quando e em qual entidade.",
        howItWorks: "A tela filtra eventos, entidades e texto livre. O resumo facilita a leitura e o payload completo segue disponível para investigação mais técnica.",
        workflow: [
          "Filtre por evento, entidade ou busca livre.",
          "Compare ator, data e resumo.",
          "Abra o payload completo quando necessário."
        ],
        attention: [
          "Auditoria é trilha de prova, não substituto do processo.",
          "Filtro objetivo acelera a investigação."
        ]
      },
      {
        id: "configuracoes",
        title: "Sistema",
        summary: "Administração da clínica e dos usuários.",
        purpose: "Manter dados da clínica, convites e permissões sob controle.",
        howItWorks: "Essa área concentra perfil institucional, remetente comercial, convites por e-mail, aprovações, revogações e matriz de permissões.",
        workflow: [
          "Atualize dados institucionais quando houver mudança.",
          "Envie convites para novos usuários.",
          "Aprove, revogue ou ajuste acessos quando necessário.",
          "Revise permissões periodicamente."
        ],
        attention: [
          "Permissão excessiva aumenta risco operacional.",
          "Revogar acesso preserva histórico sem perder rastreabilidade."
        ]
      },
      {
        id: "meu-perfil",
        title: "Meu Perfil e recuperação de acesso",
        summary: "Atualização da própria conta.",
        purpose: "Permitir que cada usuário mantenha seus dados e senha atualizados.",
        howItWorks: "O usuário pode alterar nome, telefone, e-mail e senha. O identificador técnico é somente informativo. Se esquecer a senha, o fluxo de recuperação começa na tela de login e envia link real por e-mail.",
        workflow: [
          "Atualize nome, telefone e e-mail quando necessário.",
          "Troque a senha pela área de segurança do perfil.",
          "Use Esqueci minha senha no login se não conseguir acessar."
        ],
        attention: [
          "O identificador técnico do usuário não é editável.",
          "Troca de e-mail pode exigir confirmação no endereço novo."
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
  "capitulo-1": defaultChapterTheme,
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
        description={`Manual operacional da ${context.activeMembership.clinicName}, organizado por capítulos.`}
      />

      <Card>
        <CardHeader
          title="Capítulos do guia"
          description="Use os capítulos abaixo como índice principal."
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
