import type { Appointment, AppointmentStatus, WaitlistEntry } from "./types";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabase";

/**
 * Escrita pública controlada da Vitta no Supabase (tabelas `vitta_*`, mesmo
 * projeto do Brasa Burger — nenhuma tabela do outro sistema é tocada).
 *
 * - Agendamento online: insert em `vitta_appointments` (RLS só aceita
 *   source='online', status='agendada', sem paciente vinculado, data futura,
 *   telefone/nome plausíveis e código VT-...). Conflito de horário volta como
 *   erro de unicidade (índices por profissional/consultório) e vira mensagem
 *   clara pedindo outro horário — nunca finge sucesso.
 * - Lista de espera: insert em `vitta_waitlist` (status='aguardando').
 * - Minha consulta: leitura/cancelamento SÓ pelas RPCs
 *   `vitta_get_appointment` / `vitta_cancel_appointment` (código + telefone).
 *   A tabela de consultas não é legível por anon.
 *
 * REST com fetch, sem SDK, mesmo padrão de lib/supabase.ts. A publishable key
 * é pública por design (proteção = RLS); service_role nunca entra aqui.
 */

export type BookingErrorKind = "conflict" | "offline" | "rejected" | "unknown";

export type BookingResult =
  | { ok: true }
  | { ok: false; kind: BookingErrorKind; message: string };

const CONFLICT_MESSAGE =
  "Esse horário acabou de ser ocupado na agenda da clínica. Escolha outro horário, por favor.";
const OFFLINE_MESSAGE =
  "Não foi possível confirmar online agora (sem conexão com o sistema da clínica). Sua consulta NÃO foi agendada — tente de novo em instantes ou chame a clínica no WhatsApp.";
const REJECTED_MESSAGE =
  "Não foi possível confirmar o agendamento com esses dados. Confira nome, telefone e horário, ou chame a clínica no WhatsApp.";

/** Linha de insert em `vitta_appointments` (ver supabase/vitta.sql). */
export interface SupabaseAppointmentInsert {
  code: string;
  patient_id: null;
  patient_name: string;
  phone: string;
  treatment_id: string;
  professional_id: string;
  chair_id: string | null;
  date: string;
  start_min: number;
  duration_min: number;
  status: "agendada";
  source: "online";
  insurance_id: string | null;
  first_visit: boolean;
  reason: string;
  pre_consult: Appointment["preConsult"];
}

/** Monta o payload do insert a partir da consulta do site (função pura). */
export function buildAppointmentInsert(
  appt: Appointment,
  opts: { includeInsurance?: boolean } = {},
): SupabaseAppointmentInsert {
  return {
    code: appt.code,
    patient_id: null,
    patient_name: appt.patientName,
    phone: appt.phone.replace(/\D/g, ""),
    treatment_id: appt.treatmentId,
    professional_id: appt.professionalId,
    chair_id: appt.chairId?.trim() ? appt.chairId : null,
    date: appt.date,
    start_min: appt.startMin,
    duration_min: appt.durationMin,
    status: "agendada",
    source: "online",
    insurance_id:
      opts.includeInsurance === false ? null : appt.insuranceId || null,
    first_visit: appt.firstVisit,
    reason: appt.reason ?? "",
    pre_consult: appt.preConsult ?? null,
  };
}

/** Linha de insert em `vitta_waitlist` (função pura). */
export function buildWaitlistInsert(entry: WaitlistEntry) {
  return {
    name: entry.name,
    phone: entry.phone.replace(/\D/g, ""),
    treatment_id: entry.treatmentId,
    professional_id: entry.professionalId || null,
    preferred_date: entry.preferredDate || null,
    period: entry.period,
    status: "aguardando" as const,
  };
}

interface PostgrestError {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

type FetchFn = typeof fetch;

async function postJson(
  path: string,
  body: unknown,
  fetchFn: FetchFn,
  timeoutMs: number,
): Promise<{ status: number; data: unknown; error: PostgrestError | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(`${SUPABASE_URL}/rest/v1/${path}`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text().catch(() => "");
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    const error =
      !res.ok && data && typeof data === "object"
        ? (data as PostgrestError)
        : null;
    return { status: res.status, data, error };
  } finally {
    clearTimeout(timer);
  }
}

const errorText = (e: PostgrestError | null) =>
  `${e?.code ?? ""} ${e?.message ?? ""} ${e?.details ?? ""}`.toLowerCase();

/** Classifica o erro do insert (função pura, testável). */
export function classifyInsertError(
  status: number,
  error: PostgrestError | null,
): { kind: BookingErrorKind; message: string; retryWithoutInsurance: boolean; codeCollision: boolean } {
  const text = errorText(error);
  const codeCollision =
    status === 409 && text.includes("vitta_appointments_code_key");
  const slotConflict =
    status === 409 &&
    (text.includes("vitta_appointments_prof_slot") ||
      text.includes("vitta_appointments_chair_slot") ||
      (!codeCollision && (error?.code === "23505" || text.includes("duplicate"))));
  if (slotConflict)
    return { kind: "conflict", message: CONFLICT_MESSAGE, retryWithoutInsurance: false, codeCollision: false };
  // Convênio escolhido na tela mas inexistente no banco: tenta de novo como
  // particular em vez de perder o agendamento.
  const insuranceFk =
    error?.code === "23503" && text.includes("insurance");
  if (insuranceFk)
    return { kind: "rejected", message: REJECTED_MESSAGE, retryWithoutInsurance: true, codeCollision: false };
  if (status === 400 || status === 401 || status === 403 || status === 404 || status === 422)
    return { kind: "rejected", message: REJECTED_MESSAGE, retryWithoutInsurance: false, codeCollision };
  return { kind: "unknown", message: OFFLINE_MESSAGE, retryWithoutInsurance: false, codeCollision };
}

/**
 * Grava o agendamento online no banco. Sucesso só com resposta OK do insert.
 * Colisão de código (raríssima) gera código novo via `regenerateCode` e tenta
 * de novo; o chamador deve usar o código final retornado em `code`.
 */
export async function insertOnlineAppointment(
  appt: Appointment,
  regenerateCode: () => string,
  fetchFn: FetchFn = fetch,
  timeoutMs = 15000,
): Promise<BookingResult & { code: string }> {
  let current = appt;
  let includeInsurance = true;
  for (let attempt = 0; attempt < 4; attempt++) {
    let outcome: Awaited<ReturnType<typeof postJson>>;
    try {
      outcome = await postJson(
        "vitta_appointments",
        buildAppointmentInsert(current, { includeInsurance }),
        fetchFn,
        timeoutMs,
      );
    } catch {
      return { ok: false, kind: "offline", message: OFFLINE_MESSAGE, code: current.code };
    }
    if (outcome.status >= 200 && outcome.status < 300)
      return { ok: true, code: current.code };
    const classified = classifyInsertError(outcome.status, outcome.error);
    if (classified.codeCollision) {
      current = { ...current, code: regenerateCode() };
      continue;
    }
    if (classified.retryWithoutInsurance && includeInsurance) {
      includeInsurance = false;
      continue;
    }
    return { ok: false, kind: classified.kind, message: classified.message, code: current.code };
  }
  return { ok: false, kind: "unknown", message: OFFLINE_MESSAGE, code: current.code };
}

/** Grava a entrada na lista de espera. Sucesso só com resposta OK. */
export async function insertWaitlistEntry(
  entry: WaitlistEntry,
  fetchFn: FetchFn = fetch,
  timeoutMs = 15000,
): Promise<BookingResult> {
  try {
    const outcome = await postJson(
      "vitta_waitlist",
      buildWaitlistInsert(entry),
      fetchFn,
      timeoutMs,
    );
    if (outcome.status >= 200 && outcome.status < 300) return { ok: true };
    const classified = classifyInsertError(outcome.status, outcome.error);
    return {
      ok: false,
      kind: classified.kind === "conflict" ? "rejected" : classified.kind,
      message:
        classified.kind === "conflict" ? REJECTED_MESSAGE : classified.message,
    };
  } catch {
    return { ok: false, kind: "offline", message: OFFLINE_MESSAGE };
  }
}

/** Consulta retornada pela RPC vitta_get_appointment. */
export interface RemoteAppointment {
  code: string;
  patientName: string;
  treatmentId: string;
  professionalId: string;
  chairId: string | null;
  date: string;
  startMin: number;
  durationMin: number;
  status: AppointmentStatus;
  firstVisit: boolean;
}

interface RpcAppointmentRow {
  code: string;
  patient_name: string;
  treatment_id: string;
  professional_id: string;
  chair_id: string | null;
  date: string;
  start_min: number;
  duration_min: number;
  status: AppointmentStatus;
  first_visit: boolean;
}

export function mapRemoteAppointment(row: RpcAppointmentRow): RemoteAppointment {
  return {
    code: row.code,
    patientName: row.patient_name,
    treatmentId: row.treatment_id,
    professionalId: row.professional_id,
    chairId: row.chair_id,
    date: row.date,
    startMin: row.start_min,
    durationMin: row.duration_min,
    status: row.status,
    firstVisit: row.first_visit,
  };
}

/**
 * Busca a própria consulta no banco (código + telefone) via RPC.
 * Retorna null se não encontrar; lança em falha de rede/servidor para a UI
 * diferenciar "não encontrada" de "sistema fora do ar".
 */
export async function fetchRemoteAppointment(
  code: string,
  phone: string,
  fetchFn: FetchFn = fetch,
  timeoutMs = 15000,
): Promise<RemoteAppointment | null> {
  const outcome = await postJson(
    "rpc/vitta_get_appointment",
    { p_code: code.trim().toUpperCase(), p_phone: phone.replace(/\D/g, "") },
    fetchFn,
    timeoutMs,
  );
  if (outcome.status < 200 || outcome.status >= 300)
    throw new Error(`vitta_get_appointment: HTTP ${outcome.status}`);
  const rows = Array.isArray(outcome.data) ? (outcome.data as RpcAppointmentRow[]) : [];
  return rows[0] ? mapRemoteAppointment(rows[0]) : null;
}

/**
 * Cancela a própria consulta no banco via RPC. Retorna true se cancelou,
 * false se não havia consulta cancelável com esse código+telefone.
 * Lança em falha de rede/servidor.
 */
export async function cancelRemoteAppointment(
  code: string,
  phone: string,
  fetchFn: FetchFn = fetch,
  timeoutMs = 15000,
): Promise<boolean> {
  const outcome = await postJson(
    "rpc/vitta_cancel_appointment",
    { p_code: code.trim().toUpperCase(), p_phone: phone.replace(/\D/g, "") },
    fetchFn,
    timeoutMs,
  );
  if (outcome.status < 200 || outcome.status >= 300)
    throw new Error(`vitta_cancel_appointment: HTTP ${outcome.status}`);
  return outcome.data === true;
}
