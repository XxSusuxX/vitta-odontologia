import type { Professional, Settings, Treatment } from "./types";

/**
 * Leitura pública da Vitta no MESMO projeto Supabase do Gabriel já usado
 * pelo Brasa Burger. Todas as tabelas da clínica têm prefixo `vitta_`
 * (vitta_treatments, vitta_professionals, vitta_settings…) para não tocar
 * nas tabelas do outro sistema (products/categories/orders de salgados).
 *
 * Leitura pública: busca tratamentos, profissionais e configurações e
 * substitui o seed quando houver dados. A escrita pública controlada
 * (agendamento online, lista de espera, consultar/cancelar por RPC) fica em
 * lib/supabase-booking.ts; escrita do admin ainda exige Supabase Auth.
 *
 * A publishable key é pública por design (a proteção é o RLS no banco),
 * por isso URL e chave ficam como padrão no código, igual ao Brasa.
 * NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
 * sobrescrevem os padrões. A service_role/secret key NUNCA entra aqui.
 */
const DEFAULT_SUPABASE_URL = "https://lkkdfxiedmgfztmlmpsn.supabase.co";
const DEFAULT_SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_6zXQducI1aO0AWw3VMxRCQ_fz88f_rC";

export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;
export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  DEFAULT_SUPABASE_PUBLISHABLE_KEY;

/** Linha de `vitta_treatments` (ver supabase/vitta.sql). */
export interface SupabaseTreatmentRow {
  id: string;
  name: string;
  category?: string | null;
  benefit?: string | null;
  description?: string | null;
  duration_min?: number | null;
  price_from?: number | string | null;
  active?: boolean | null;
  online_booking?: boolean | null;
  professional_ids?: string[] | null;
  pre_care?: string | null;
  post_care?: string | null;
  recall_months?: number | null;
  sort_order?: number | null;
}

/** Linha de `vitta_professionals`. */
export interface SupabaseProfessionalRow {
  id: string;
  name: string;
  specialty?: string | null;
  chair_id?: string | null;
  active?: boolean | null;
  work_days?: number[] | null;
  start_time?: string | null;
  end_time?: string | null;
  lunch_start?: string | null;
  lunch_end?: string | null;
  color?: string | null;
  sort_order?: number | null;
}

/** Linha única de `vitta_settings` (id = 1, conteúdo em jsonb). */
export interface SupabaseSettingsRow {
  id: number;
  data?: Partial<Settings> | null;
}

export interface SupabaseClinicData {
  treatments: Treatment[];
  professionals: Professional[];
  /** Configurações do banco (parciais) para mesclar sobre o seed, ou null. */
  settings: Partial<Settings> | null;
}

const toNumber = (v: number | string | null | undefined): number | null => {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

const time = (v: string | null | undefined, fallback: string): string =>
  typeof v === "string" && /^\d{2}:\d{2}/.test(v) ? v.slice(0, 5) : fallback;

/**
 * Converte as linhas do banco para o modelo do site (função pura, testável).
 * Profissional sem consultório válido cai no primeiro consultório conhecido
 * (`fallbackChairId`, do seed) para a agenda não quebrar. Tratamento só
 * referencia profissionais que vieram do banco. Retorna null se não houver
 * tratamento/profissional aproveitável (site segue no seed local).
 */
export function mapSupabaseClinic(
  treatmentRows: SupabaseTreatmentRow[],
  professionalRows: SupabaseProfessionalRow[],
  settingsRow: SupabaseSettingsRow | null,
  fallbackChairId: string,
): SupabaseClinicData | null {
  const professionals: Professional[] = [...professionalRows]
    .filter((p) => p && p.id && p.name && p.active !== false)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map((p) => ({
      id: p.id,
      name: p.name,
      specialty: p.specialty ?? "",
      chairId: p.chair_id?.trim() ? p.chair_id : fallbackChairId,
      active: true,
      workDays: (p.work_days ?? [1, 2, 3, 4, 5]).filter(
        (d) => Number.isInteger(d) && d >= 0 && d <= 6,
      ),
      start: time(p.start_time, "08:00"),
      end: time(p.end_time, "18:00"),
      lunchStart: time(p.lunch_start, "12:00"),
      lunchEnd: time(p.lunch_end, "13:30"),
      color: p.color?.trim() ? p.color : "#217a6d",
    }));
  if (professionals.length === 0) return null;
  const professionalIds = new Set(professionals.map((p) => p.id));

  const treatments: Treatment[] = [...treatmentRows]
    .filter((t) => t && t.id && t.name && t.active !== false)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map((t) => {
      const linked = (t.professional_ids ?? []).filter((id) =>
        professionalIds.has(id),
      );
      return {
        id: t.id,
        name: t.name,
        category: t.category ?? "Clínica geral",
        benefit: t.benefit ?? "",
        description: t.description ?? "",
        durationMin: Math.max(10, t.duration_min ?? 45),
        priceFrom: Math.max(0, toNumber(t.price_from) ?? 0),
        active: true,
        onlineBooking: t.online_booking !== false,
        // Sem vínculo válido no banco, todos os profissionais atendem.
        professionalIds: linked.length > 0 ? linked : [...professionalIds],
        preCare: t.pre_care ?? "",
        postCare: t.post_care ?? "",
        recallMonths: Math.max(0, t.recall_months ?? 6),
      };
    });
  if (treatments.length === 0) return null;

  const settings =
    settingsRow && settingsRow.data && typeof settingsRow.data === "object"
      ? settingsRow.data
      : null;

  return { treatments, professionals, settings };
}

/** Mescla as configurações do banco sobre as atuais, sem apagar o resto. */
export function mergeSettings(
  current: Settings,
  fromDb: Partial<Settings> | null,
): Settings {
  if (!fromDb) return current;
  return {
    ...current,
    ...fromDb,
    hours: { ...current.hours, ...(fromDb.hours ?? {}) },
  };
}

type FetchFn = typeof fetch;

async function fetchRows<T>(
  table: string,
  query: string,
  fetchFn: FetchFn,
  signal: AbortSignal,
): Promise<T[]> {
  const res = await fetchFn(`${SUPABASE_URL}/rest/v1/${table}?${query}`, {
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
    },
    signal,
  });
  if (!res.ok) throw new Error(`Supabase ${table}: HTTP ${res.status}`);
  const data: unknown = await res.json();
  if (!Array.isArray(data)) throw new Error(`Supabase ${table}: resposta inesperada`);
  return data as T[];
}

/**
 * Busca tratamentos/profissionais ativos e a linha de configurações.
 * Qualquer falha (sem rede, tabelas ainda não criadas, banco vazio)
 * retorna null e o site continua com o seed local, sem quebrar.
 * Configurações são opcionais: se só elas falharem, o resto aproveita.
 */
export async function fetchSupabaseClinic(
  fallbackChairId: string,
  fetchFn: FetchFn = fetch,
  timeoutMs = 15000,
): Promise<SupabaseClinicData | null> {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const [treatments, professionals, settingsRows] = await Promise.all([
      fetchRows<SupabaseTreatmentRow>(
        "vitta_treatments",
        "select=*&active=eq.true&order=sort_order.asc",
        fetchFn,
        controller.signal,
      ),
      fetchRows<SupabaseProfessionalRow>(
        "vitta_professionals",
        "select=*&active=eq.true&order=sort_order.asc",
        fetchFn,
        controller.signal,
      ),
      fetchRows<SupabaseSettingsRow>(
        "vitta_settings",
        "select=*&id=eq.1&limit=1",
        fetchFn,
        controller.signal,
      ).catch(() => [] as SupabaseSettingsRow[]),
    ]);
    return mapSupabaseClinic(
      treatments,
      professionals,
      settingsRows[0] ?? null,
      fallbackChairId,
    );
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
