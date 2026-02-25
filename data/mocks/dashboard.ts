export interface KpiTile {
  id: string;
  label: string;
  value: string;
  delta: string;
  tone: "blue" | "green" | "orange" | "red";
}

export interface ScheduleItem {
  id: string;
  petName: string;
  tutorName: string;
  time: string;
  type: string;
  professional: string;
}

export const dashboardKpis: KpiTile[] = [
  {
    id: "atendimentos",
    label: "Atendimentos hoje",
    value: "42",
    delta: "+8% vs ontem",
    tone: "blue"
  },
  {
    id: "faturamento",
    label: "Vendas do dia",
    value: "R$ 8.920",
    delta: "+12% vs m\u00e9dia",
    tone: "green"
  },
  {
    id: "caixa",
    label: "Caixa aberto",
    value: "R$ 3.160",
    delta: "Fechamento 20:00",
    tone: "orange"
  },
  {
    id: "novos-clientes",
    label: "Novos clientes",
    value: "7",
    delta: "2 pendentes de cadastro",
    tone: "red"
  }
];

export const upcomingAppointments: ScheduleItem[] = [
  {
    id: "a1",
    petName: "Luna",
    tutorName: "Carla M.",
    time: "14:00",
    type: "Consulta",
    professional: "Dr. Rafael"
  },
  {
    id: "a2",
    petName: "Thor",
    tutorName: "Marcos A.",
    time: "14:20",
    type: "Vacina",
    professional: "Dra. Helena"
  },
  {
    id: "a3",
    petName: "Maya",
    tutorName: "Pedro J.",
    time: "15:10",
    type: "Banho/Tosa",
    professional: "Equipe Grooming"
  },
  {
    id: "a4",
    petName: "Nina",
    tutorName: "Roberta B.",
    time: "16:00",
    type: "Retorno",
    professional: "Dr. Rafael"
  }
];

export const recentRegistrations = [
  {
    id: "c1",
    name: "Ricardo Lima",
    pet: "Bento",
    createdAt: "Hoje, 11:32"
  },
  {
    id: "c2",
    name: "Amanda Souza",
    pet: "Amora",
    createdAt: "Hoje, 10:58"
  },
  {
    id: "c3",
    name: "Denise Prado",
    pet: "Luke",
    createdAt: "Hoje, 09:44"
  }
];

export const chartData = [
  { day: "Seg", atendimentos: 28, faturamento: 4200 },
  { day: "Ter", atendimentos: 34, faturamento: 5300 },
  { day: "Qua", atendimentos: 31, faturamento: 4780 },
  { day: "Qui", atendimentos: 37, faturamento: 6120 },
  { day: "Sex", atendimentos: 42, faturamento: 8920 },
  { day: "Sab", atendimentos: 29, faturamento: 5100 }
];
