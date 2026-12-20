import type { Appointment, DB, Professional, Treatment } from "./types";

export const uid = () =>
  Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

export const money = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const onlyDigits = (s: string) => s.replace(/\D/g, "");

export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const todayISO = () => toISODate(new Date());

export function addDaysISO(iso: string, days: number): string {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function addMonthsISO(iso: string, months: number): string {
  const d = new Date(iso + "T12:00:00");
  d.setMonth(d.getMonth() + months);
  return toISODate(d);
}

export const weekdayOf = (iso: string) => new Date(iso + "T12:00:00").getDay();

export const WEEKDAYS = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];

export function formatDateBR(iso: string): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function formatDateLong(iso: string): string {
  return `${WEEKDAYS[weekdayOf(iso)]}, ${formatDateBR(iso)}`;
}

export const timeToMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};

export const minToTime = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

export const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) =>
  aStart < bEnd && bStart < aEnd;

const ACTIVE_STATUSES = ["agendada", "confirmada", "aguardando", "em_atendimento", "concluida"];

/**
 * Horários livres reais para um profissional numa data, considerando:
 * horário da clínica, jornada do profissional, almoço, bloqueios,
 * consultas já marcadas (profissional e cadeira) e duração do tratamento.
 */
export function freeSlots(
  db: DB,
  professional: Professional,
  treatment: Treatment,
  dateISO: string,
  ignoreAppointmentId?: string
): number[] {
  const wd = weekdayOf(dateISO);
  const day = db.settings.hours[wd];
  if (!day || !day.enabled) return [];
  if (!professional.active || !professional.workDays.includes(wd)) return [];

  const start = Math.max(timeToMin(day.open), timeToMin(professional.start));
  const end = Math.min(timeToMin(day.close), timeToMin(professional.end));
  const lunchStart = Math.max(timeToMin(day.lunchStart), timeToMin(professional.lunchStart));
  const lunchEnd = Math.min(timeToMin(day.lunchEnd), timeToMin(professional.lunchEnd));
  const duration = treatment.durationMin;

  const busy: Array<[number, number]> = [];
  if (lunchEnd > lunchStart) busy.push([lunchStart, lunchEnd]);

  for (const a of db.appointments) {
    if (a.date !== dateISO) continue;
    if (!ACTIVE_STATUSES.includes(a.status)) continue;
    if (ignoreAppointmentId && a.id === ignoreAppointmentId) continue;
    if (a.professionalId === professional.id || a.chairId === professional.chairId) {
      busy.push([a.startMin, a.startMin + a.durationMin]);
    }
  }
  for (const b of db.blocks) {
    if (b.date !== dateISO) continue;
    if (
      b.professionalId === professional.id ||
      b.chairId === professional.chairId ||
      (b.professionalId === null && b.chairId === null)
    ) {
      busy.push([b.startMin, b.endMin]);
    }
  }

  const now = new Date();
  const minStart =
    dateISO === todayISO()
      ? now.getHours() * 60 + now.getMinutes() + db.settings.minAdvanceHours * 60
      : 0;

  const slots: number[] = [];
  for (let t = start; t + duration <= end; t += 30) {
    if (t < minStart) continue;
    const slotEnd = t + duration;
    if (busy.some(([bs, be]) => overlaps(t, slotEnd, bs, be))) continue;
    slots.push(t);
  }
  return slots;
}

/** Verifica conflito para criação manual/encaixe (mesma regra do online). */
export function hasConflict(
  db: DB,
  professionalId: string,
  chairId: string,
  dateISO: string,
  startMin: number,
  durationMin: number,
  ignoreAppointmentId?: string
): boolean {
  const end = startMin + durationMin;
  const apptConflict = db.appointments.some(
    (a) =>
      a.date === dateISO &&
      ACTIVE_STATUSES.includes(a.status) &&
      a.id !== ignoreAppointmentId &&
      (a.professionalId === professionalId || a.chairId === chairId) &&
      overlaps(startMin, end, a.startMin, a.startMin + a.durationMin)
  );
  if (apptConflict) return true;
  return db.blocks.some(
    (b) =>
      b.date === dateISO &&
      (b.professionalId === professionalId ||
        b.chairId === chairId ||
        (b.professionalId === null && b.chairId === null)) &&
      overlaps(startMin, end, b.startMin, b.endMin)
  );
}

export function appointmentCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `VT-${s}`;
}

export const waLink = (phone: string, text: string) =>
  `https://wa.me/${onlyDigits(phone)}?text=${encodeURIComponent(text)}`;

export function downloadCSV(filename: string, rows: string[][]) {
  const csv = rows
    .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";"))
    .join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const STATUS_LABEL: Record<Appointment["status"], string> = {
  agendada: "Agendada",
  confirmada: "Confirmada",
  aguardando: "Aguardando",
  em_atendimento: "Em atendimento",
  concluida: "Concluída",
  cancelada: "Cancelada",
  faltou: "Faltou",
};

export const STATUS_COLOR: Record<Appointment["status"], string> = {
  agendada: "bg-amber-100 text-amber-800",
  confirmada: "bg-vitta-100 text-vitta-800",
  aguardando: "bg-sky-100 text-sky-800",
  em_atendimento: "bg-violet-100 text-violet-800",
  concluida: "bg-emerald-100 text-emerald-800",
  cancelada: "bg-rose-100 text-rose-700",
  faltou: "bg-stone-200 text-stone-600",
};
