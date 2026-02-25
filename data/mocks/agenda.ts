export type AgendaStatus =
  | "confirmado"
  | "aguardando"
  | "em_atendimento"
  | "concluido"
  | "cancelado";

export interface AgendaAppointment {
  id: string;
  pet: string;
  tutor: string;
  professional: string;
  queue: string;
  type: "consulta" | "banho_tosa" | "vacina" | "exame";
  status: AgendaStatus;
  start: string;
  end: string;
}

export const agendaAppointments: AgendaAppointment[] = [
  {
    id: "ag-1",
    pet: "Luna",
    tutor: "Carla M.",
    professional: "Dr. Rafael",
    queue: "Consult\u00f3rio 1",
    type: "consulta",
    status: "confirmado",
    start: "09:00",
    end: "09:30"
  },
  {
    id: "ag-2",
    pet: "Max",
    tutor: "Luciana F.",
    professional: "Dra. Helena",
    queue: "Consult\u00f3rio 2",
    type: "vacina",
    status: "aguardando",
    start: "09:20",
    end: "09:40"
  },
  {
    id: "ag-3",
    pet: "Theo",
    tutor: "Igor P.",
    professional: "Dr. Rafael",
    queue: "Consult\u00f3rio 1",
    type: "consulta",
    status: "em_atendimento",
    start: "10:00",
    end: "10:35"
  },
  {
    id: "ag-4",
    pet: "Mel",
    tutor: "Paula C.",
    professional: "Equipe Grooming",
    queue: "Banho e Tosa",
    type: "banho_tosa",
    status: "concluido",
    start: "10:10",
    end: "11:00"
  },
  {
    id: "ag-5",
    pet: "Bidu",
    tutor: "Cristiane B.",
    professional: "Dr. Vinicius",
    queue: "Consult\u00f3rio 3",
    type: "exame",
    status: "cancelado",
    start: "11:20",
    end: "11:50"
  },
  {
    id: "ag-6",
    pet: "Nina",
    tutor: "Roberta B.",
    professional: "Dra. Helena",
    queue: "Consult\u00f3rio 2",
    type: "consulta",
    status: "confirmado",
    start: "14:00",
    end: "14:30"
  },
  {
    id: "ag-7",
    pet: "Loki",
    tutor: "Vinicius D.",
    professional: "Equipe Grooming",
    queue: "Banho e Tosa",
    type: "banho_tosa",
    status: "aguardando",
    start: "14:30",
    end: "15:10"
  },
  {
    id: "ag-8",
    pet: "Maya",
    tutor: "Pedro J.",
    professional: "Dr. Vinicius",
    queue: "Consult\u00f3rio 3",
    type: "consulta",
    status: "confirmado",
    start: "15:00",
    end: "15:30"
  },
  {
    id: "ag-9",
    pet: "Thor",
    tutor: "Marcos A.",
    professional: "Dra. Helena",
    queue: "Consult\u00f3rio 2",
    type: "vacina",
    status: "concluido",
    start: "16:00",
    end: "16:20"
  }
];

export const agendaQueues = [
  "Todos",
  "Consult\u00f3rio 1",
  "Consult\u00f3rio 2",
  "Consult\u00f3rio 3",
  "Banho e Tosa"
];

export const agendaProfessionals = [
  "Todos",
  "Dr. Rafael",
  "Dra. Helena",
  "Dr. Vinicius",
  "Equipe Grooming"
];
