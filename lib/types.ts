export type AppointmentStatus =
  | "agendada"
  | "confirmada"
  | "aguardando"
  | "em_atendimento"
  | "concluida"
  | "cancelada"
  | "faltou";

export type ToothCondition =
  | "saudavel"
  | "carie"
  | "restauracao"
  | "ausente"
  | "implante"
  | "indicado";

export interface DayHours {
  enabled: boolean;
  open: string; // "08:00"
  close: string;
  lunchStart: string;
  lunchEnd: string;
}

export interface Settings {
  clinicName: string;
  whatsapp: string;
  address: string;
  city: string;
  hours: Record<number, DayHours>; // 0=domingo ... 6=sábado
  minAdvanceHours: number;
  bookingWindowDays: number;
  cancelAdvanceHours: number;
  onlineBookingEnabled: boolean;
  reminderTemplate: string;
}

export interface Chair {
  id: string;
  name: string;
}

export interface Professional {
  id: string;
  name: string;
  specialty: string;
  chairId: string;
  active: boolean;
  workDays: number[];
  start: string;
  end: string;
  lunchStart: string;
  lunchEnd: string;
  color: string;
}

export interface Treatment {
  id: string;
  name: string;
  category: string;
  benefit: string;
  description: string;
  durationMin: number;
  priceFrom: number;
  active: boolean;
  onlineBooking: boolean;
  professionalIds: string[];
  preCare: string;
  postCare: string;
  recallMonths: number;
}

export interface Insurance {
  id: string;
  name: string;
  active: boolean;
  notes: string;
  coveredTreatmentIds: string[];
}

export interface Patient {
  id: string;
  name: string;
  phone: string;
  email: string;
  insuranceId: string | null;
  notes: string;
  alerts: string;
  createdAt: string;
}

export interface PreConsult {
  allergies: string;
  medications: string;
  conditions: string;
  anxiety: string;
  consent: boolean;
}

export interface Appointment {
  id: string;
  code: string;
  patientId: string | null;
  patientName: string;
  phone: string;
  treatmentId: string;
  professionalId: string;
  chairId: string;
  date: string; // YYYY-MM-DD
  startMin: number; // minutos desde meia-noite
  durationMin: number;
  status: AppointmentStatus;
  source: "online" | "recepcao" | "encaixe";
  insuranceId: string | null;
  firstVisit: boolean;
  reason: string;
  preConsult: PreConsult | null;
  createdAt: string;
  /** true quando o agendamento online foi gravado no Supabase (vitta_appointments). */
  savedOnline?: boolean;
}

export interface Block {
  id: string;
  professionalId: string | null;
  chairId: string | null;
  date: string;
  startMin: number;
  endMin: number;
  reason: string;
}

export interface WaitlistEntry {
  id: string;
  name: string;
  phone: string;
  treatmentId: string;
  professionalId: string | null;
  preferredDate: string;
  period: "manha" | "tarde" | "qualquer";
  status: "aguardando" | "contatado" | "agendado" | "removido";
  createdAt: string;
}

export interface PlanItem {
  id: string;
  tooth: number | null;
  treatmentId: string;
  description: string;
  price: number;
  status: "pendente" | "concluido";
}

export interface TreatmentPlan {
  id: string;
  patientId: string;
  title: string;
  status: "rascunho" | "apresentado" | "aprovado" | "em_execucao" | "concluido";
  discountPct: number;
  installments: number;
  acceptedAt: string | null;
  receivablesGenerated: boolean;
  items: PlanItem[];
  createdAt: string;
}

export interface Receivable {
  id: string;
  patientId: string;
  planId: string | null;
  description: string;
  amount: number;
  dueDate: string;
  status: "aberto" | "pago";
  paidAt: string | null;
  method: string | null;
  installmentLabel: string;
}

export interface Recall {
  id: string;
  patientId: string;
  type: string;
  dueDate: string;
  status: "pendente" | "contatado" | "agendado" | "concluido";
  notes: string;
}

export interface DB {
  version: number;
  settings: Settings;
  chairs: Chair[];
  professionals: Professional[];
  treatments: Treatment[];
  insurances: Insurance[];
  patients: Patient[];
  appointments: Appointment[];
  blocks: Block[];
  waitlist: WaitlistEntry[];
  odontograms: Record<string, Record<number, ToothCondition>>;
  plans: TreatmentPlan[];
  receivables: Receivable[];
  recalls: Recall[];
}
