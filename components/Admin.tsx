"use client";

import React, { useMemo, useState } from "react";
import type {
  Appointment,
  AppointmentStatus,
  DB,
  ToothCondition,
  TreatmentPlan,
} from "@/lib/types";
import {
  addDaysISO,
  addMonthsISO,
  appointmentCode,
  downloadCSV,
  formatDateBR,
  formatDateLong,
  hasConflict,
  minToTime,
  money,
  onlyDigits,
  timeToMin,
  todayISO,
  uid,
  waLink,
  weekdayOf,
  WEEKDAYS,
  STATUS_COLOR,
  STATUS_LABEL,
} from "@/lib/utils";
import { Badge, btnGhost, btnPrimary, btnSmall, cardCls, DemoBanner, Empty, Field, inputCls } from "./ui";
import { Tratamentos, Equipe, Financeiro, Recalls, Convenios, Relatorios, Configuracoes } from "./AdminSections";

type SetDB = (updater: (db: DB) => DB) => void;

const TABS = [
  ["dashboard", "Dashboard"],
  ["agenda", "Agenda"],
  ["consultas", "Consultas"],
  ["pacientes", "Pacientes"],
  ["tratamentos", "Tratamentos"],
  ["equipe", "Equipe e bloqueios"],
  ["financeiro", "Financeiro"],
  ["recalls", "Retornos / recall"],
  ["convenios", "Convênios"],
  ["relatorios", "Relatórios"],
  ["config", "Configurações"],
] as const;
type Tab = (typeof TABS)[number][0];

const NEXT_STATUS: Partial<Record<AppointmentStatus, AppointmentStatus>> = {
  agendada: "confirmada",
  confirmada: "aguardando",
  aguardando: "em_atendimento",
  em_atendimento: "concluida",
};
const NEXT_LABEL: Partial<Record<AppointmentStatus, string>> = {
  agendada: "Confirmar",
  confirmada: "Paciente chegou",
  aguardando: "Iniciar atendimento",
  em_atendimento: "Concluir consulta",
};

export default function Admin({
  db,
  setDB,
  goSite,
  toast,
  resetDemo,
}: {
  db: DB;
  setDB: SetDB;
  goSite: () => void;
  toast: (m: string) => void;
  resetDemo: () => void;
}) {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [selectedPatient, setSelectedPatient] = useState<string | null>(null);

  const patientName = (id: string | null, fallback = "—") =>
    db.patients.find((p) => p.id === id)?.name ?? fallback;
  const treatmentName = (id: string) => db.treatments.find((t) => t.id === id)?.name ?? "—";
  const proName = (id: string) => db.professionals.find((p) => p.id === id)?.name ?? "—";
  const chairName = (id: string) => db.chairs.find((c) => c.id === id)?.name ?? "—";

  const advanceStatus = (appt: Appointment) => {
    const next = NEXT_STATUS[appt.status];
    if (!next) return;
    setDB((d) => {
      let recalls = d.recalls;
      if (next === "concluida" && appt.patientId) {
        const treatment = d.treatments.find((t) => t.id === appt.treatmentId);
        recalls = [
          ...recalls,
          {
            id: uid(),
            patientId: appt.patientId,
            type: `Retorno — ${treatment?.name ?? "consulta"}`,
            dueDate: addMonthsISO(appt.date, treatment?.recallMonths ?? 6),
            status: "pendente" as const,
            notes: "Recall gerado ao concluir a consulta (demo).",
          },
        ];
      }
      return {
        ...d,
        recalls,
        appointments: d.appointments.map((a) =>
          a.id === appt.id ? { ...a, status: next } : a
        ),
      };
    });
    toast(
      next === "concluida"
        ? "Consulta concluída e retorno/recall programado."
        : `Consulta marcada como ${STATUS_LABEL[next].toLowerCase()}.`
    );
  };

  const setStatus = (appt: Appointment, status: AppointmentStatus) => {
    setDB((d) => ({
      ...d,
      appointments: d.appointments.map((a) => (a.id === appt.id ? { ...a, status } : a)),
    }));
    toast(`Consulta ${STATUS_LABEL[status].toLowerCase()}. Horário liberado na agenda.`);
  };

  const reminderLink = (appt: Appointment) => {
    const text = db.settings.reminderTemplate
      .replace("{paciente}", appt.patientName.split(" (")[0])
      .replace("{tratamento}", treatmentName(appt.treatmentId))
      .replace("{data}", formatDateBR(appt.date))
      .replace("{hora}", minToTime(appt.startMin));
    return waLink(appt.phone.startsWith("55") ? appt.phone : `55${onlyDigits(appt.phone)}`, text);
  };

  const ctx = {
    db, setDB, toast, patientName, treatmentName, proName, chairName,
    advanceStatus, setStatus, reminderLink,
    openPatient: (id: string) => { setSelectedPatient(id); setTab("pacientes"); },
  };

  return (
    <div className="min-h-screen bg-vitta-50 text-vitta-950">
      <header className="sticky top-0 z-40 border-b border-vitta-100 bg-vitta-900 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="text-lg font-black leading-tight">
              {db.settings.clinicName} <span className="text-vitta-300">· área da clínica</span>
            </p>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-vitta-200">
              Demonstração aberta — dados fictícios, sem login real
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={resetDemo} className="rounded-full border border-white/30 px-4 py-2 text-sm font-semibold hover:bg-white/10">
              Restaurar dados da demonstração
            </button>
            <button onClick={goSite} className="rounded-full bg-white px-4 py-2 text-sm font-bold text-vitta-900">
              Ver site do paciente
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1.5 overflow-x-auto px-4 pb-3" aria-label="Áreas do sistema">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold ${
                tab === id ? "bg-white text-vitta-900" : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        <DemoBanner compact />
        <div className="mt-5">
          {tab === "dashboard" && <Dashboard {...ctx} goTab={setTab} />}
          {tab === "agenda" && <Agenda {...ctx} />}
          {tab === "consultas" && <Consultas {...ctx} />}
          {tab === "pacientes" && (
            <Pacientes {...ctx} selectedPatient={selectedPatient} setSelectedPatient={setSelectedPatient} />
          )}
          {tab === "tratamentos" && <Tratamentos {...ctx} />}
          {tab === "equipe" && <Equipe {...ctx} />}
          {tab === "financeiro" && <Financeiro {...ctx} />}
          {tab === "recalls" && <Recalls {...ctx} />}
          {tab === "convenios" && <Convenios {...ctx} />}
          {tab === "relatorios" && <Relatorios {...ctx} />}
          {tab === "config" && <Configuracoes {...ctx} resetDemo={resetDemo} />}
        </div>
      </main>
    </div>
  );
}

export type Ctx = {
  db: DB;
  setDB: SetDB;
  toast: (m: string) => void;
  patientName: (id: string | null, fallback?: string) => string;
  treatmentName: (id: string) => string;
  proName: (id: string) => string;
  chairName: (id: string) => string;
  advanceStatus: (a: Appointment) => void;
  setStatus: (a: Appointment, s: AppointmentStatus) => void;
  reminderLink: (a: Appointment) => string;
  openPatient: (id: string) => void;
};

function ApptCard({ appt, ctx, compact = false }: { appt: Appointment; ctx: Ctx; compact?: boolean }) {
  const next = NEXT_STATUS[appt.status];
  return (
    <article className="rounded-2xl border border-vitta-100 bg-white p-4 shadow-soft">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-black text-vitta-950">
            {minToTime(appt.startMin)} · {appt.patientName}
          </p>
          <p className="text-sm text-vitta-800">
            {ctx.treatmentName(appt.treatmentId)} · {ctx.proName(appt.professionalId)} · {ctx.chairName(appt.chairId)}
          </p>
          {!compact && (
            <p className="mt-1 text-xs text-vitta-600">
              {formatDateLong(appt.date)} · {appt.durationMin} min · código {appt.code} ·{" "}
              {appt.source === "online" ? "agendou online" : appt.source === "encaixe" ? "encaixe" : "recepção"}
              {appt.firstVisit ? " · primeira consulta" : ""}
              {appt.reason ? ` · ${appt.reason}` : ""}
            </p>
          )}
          {appt.preConsult && !compact && (
            <p className="mt-1 text-xs text-amber-800">
              Pré-consulta (demo): alergias “{appt.preConsult.allergies || "—"}”, medicamentos “
              {appt.preConsult.medications || "—"}”, ansiedade “{appt.preConsult.anxiety || "—"}”.
            </p>
          )}
        </div>
        <Badge tone={STATUS_COLOR[appt.status]}>{STATUS_LABEL[appt.status]}</Badge>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {next && (
          <button className={btnSmall + " border-vitta-600 bg-vitta-600 text-white hover:border-vitta-700"} onClick={() => ctx.advanceStatus(appt)}>
            {NEXT_LABEL[appt.status]}
          </button>
        )}
        {!["cancelada", "concluida", "faltou"].includes(appt.status) && (
          <>
            <a className={btnSmall} href={ctx.reminderLink(appt)} target="_blank" rel="noreferrer">
              Lembrete no WhatsApp
            </a>
            <button className={btnSmall} onClick={() => ctx.setStatus(appt, "faltou")}>Faltou</button>
            <button className={btnSmall + " text-rose-700"} onClick={() => ctx.setStatus(appt, "cancelada")}>
              Cancelar
            </button>
          </>
        )}
        {appt.patientId && (
          <button className={btnSmall} onClick={() => ctx.openPatient(appt.patientId!)}>
            Ficha do paciente
          </button>
        )}
      </div>
    </article>
  );
}

/* ============================ DASHBOARD ============================ */

function Dashboard(ctx: Ctx & { goTab: (t: Tab) => void }) {
  const { db } = ctx;
  const hoje = todayISO();
  const semanaFim = addDaysISO(hoje, 7);
  const active = db.appointments.filter((a) => !["cancelada", "faltou"].includes(a.status));
  const hojeAppts = active.filter((a) => a.date === hoje);
  const semanaAppts = active.filter((a) => a.date >= hoje && a.date < semanaFim);
  const aguardando = db.appointments.filter((a) => a.status === "agendada" && a.date >= hoje);
  const faltas = db.appointments.filter(
    (a) => ["faltou", "cancelada"].includes(a.status) && a.date >= addDaysISO(hoje, -30)
  );
  const openPlans = db.plans.filter((p) => ["apresentado", "aprovado", "em_execucao"].includes(p.status));
  const openReceivables = db.receivables.filter((r) => r.status === "aberto");
  const overdue = openReceivables.filter((r) => r.dueDate < hoje);
  const recallsPendentes = db.recalls.filter((r) => r.status === "pendente" || r.status === "contatado");
  const waitlist = db.waitlist.filter((w) => w.status === "aguardando");

  const bookedMin = hojeAppts.reduce((s, a) => s + a.durationMin, 0);
  const wd = weekdayOf(hoje);
  const dayHours = db.settings.hours[wd];
  const availableMin = dayHours?.enabled
    ? db.professionals.filter((p) => p.active && p.workDays.includes(wd)).length *
      (timeToMin(dayHours.close) - timeToMin(dayHours.open) -
        Math.max(0, timeToMin(dayHours.lunchEnd) - timeToMin(dayHours.lunchStart)))
    : 0;
  const occupancy = availableMin > 0 ? Math.min(100, Math.round((bookedMin / availableMin) * 100)) : 0;

  const last7 = Array.from({ length: 7 }, (_, i) => {
    const date = addDaysISO(hoje, i - 6);
    return { date, count: active.filter((a) => a.date === date).length };
  });
  const maxCount = Math.max(1, ...last7.map((d) => d.count));

  const kpis: Array<[string, string, string]> = [
    ["Consultas hoje", String(hojeAppts.length), `${semanaAppts.length} nos próximos 7 dias`],
    ["Aguardando confirmação", String(aguardando.length), "confirme pelo WhatsApp"],
    ["Ocupação de hoje", `${occupancy}%`, "da agenda dos profissionais ativos"],
    ["Orçamentos em aberto", String(openPlans.length), "apresentados / em execução"],
    ["A receber", money(openReceivables.reduce((s, r) => s + r.amount, 0)), `${overdue.length} parcela(s) vencida(s)`],
    ["Retornos pendentes", String(recallsPendentes.length), `${waitlist.length} na lista de espera`],
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map(([label, value, hint]) => (
          <div key={label} className={cardCls}>
            <p className="text-xs font-bold uppercase tracking-wide text-vitta-600">{label}</p>
            <p className="mt-1 text-3xl font-black text-vitta-950">{value}</p>
            <p className="text-sm text-vitta-700">{hint}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className={cardCls + " lg:col-span-3"}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-black text-vitta-950">Agenda de hoje — {formatDateLong(hoje)}</h2>
            <button className={btnSmall} onClick={() => ctx.goTab("agenda")}>Abrir agenda</button>
          </div>
          <div className="mt-4 space-y-3">
            {hojeAppts.length === 0 && (
              <Empty title="Nenhuma consulta hoje" hint="Agende pela agenda ou compartilhe o link de agendamento online." />
            )}
            {hojeAppts
              .sort((a, b) => a.startMin - b.startMin)
              .map((a) => <ApptCard key={a.id} appt={a} ctx={ctx} compact />)}
          </div>
          {faltas.length > 0 && (
            <p className="mt-4 text-sm text-vitta-700">
              Últimos 30 dias: {faltas.length} falta(s)/cancelamento(s) registrados.
            </p>
          )}
        </section>

        <section className={cardCls + " lg:col-span-2"}>
          <h2 className="text-lg font-black text-vitta-950">Consultas nos últimos 7 dias</h2>
          <div className="mt-6 flex h-40 items-end gap-2" role="img" aria-label="Gráfico de consultas dos últimos 7 dias">
            {last7.map((d) => (
              <div key={d.date} className="flex flex-1 flex-col items-center gap-2">
                <span className="text-xs font-bold text-vitta-800">{d.count}</span>
                <div
                  className="w-full rounded-t-xl bg-vitta-500"
                  style={{ height: `${Math.max(6, (d.count / maxCount) * 110)}px` }}
                />
                <span className="text-[11px] font-semibold text-vitta-600">
                  {WEEKDAYS[weekdayOf(d.date)].slice(0, 3)}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-6 space-y-2 text-sm">
            <button className={btnGhost + " w-full"} onClick={() => ctx.goTab("recalls")}>
              Ver retornos pendentes ({recallsPendentes.length})
            </button>
            <button className={btnGhost + " w-full"} onClick={() => ctx.goTab("financeiro")}>
              Ver contas a receber
            </button>
            <button className={btnGhost + " w-full"} onClick={() => ctx.goTab("agenda")}>
              Lista de espera ({waitlist.length})
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

/* ============================ AGENDA ============================ */

function Agenda(ctx: Ctx) {
  const { db, setDB, toast } = ctx;
  const [date, setDate] = useState(todayISO());
  const [mode, setMode] = useState<"dia" | "semana">("dia");
  const [proFilter, setProFilter] = useState("all");
  const [chairFilter, setChairFilter] = useState("all");
  const [showManual, setShowManual] = useState(false);
  const [showBlock, setShowBlock] = useState(false);
  const [error, setError] = useState("");

  const [manual, setManual] = useState({
    patientId: "",
    patientName: "",
    phone: "",
    treatmentId: db.treatments[0]?.id ?? "",
    professionalId: db.professionals[0]?.id ?? "",
    date: todayISO(),
    time: "09:00",
    urgent: false,
    reason: "",
  });
  const [block, setBlock] = useState({
    professionalId: db.professionals[0]?.id ?? "",
    date: todayISO(),
    start: "16:00",
    end: "18:00",
    reason: "",
  });

  const days = mode === "dia" ? [date] : Array.from({ length: 7 }, (_, i) => addDaysISO(date, i));
  const visible = (a: Appointment) =>
    (proFilter === "all" || a.professionalId === proFilter) &&
    (chairFilter === "all" || a.chairId === chairFilter);

  const createManual = () => {
    setError("");
    const treatment = db.treatments.find((t) => t.id === manual.treatmentId);
    const pro = db.professionals.find((p) => p.id === manual.professionalId);
    const patient = db.patients.find((p) => p.id === manual.patientId);
    const name = patient?.name ?? manual.patientName.trim();
    const phone = patient?.phone ?? onlyDigits(manual.phone);
    if (!treatment || !pro) return setError("Escolha tratamento e profissional.");
    if (name.length < 3 || onlyDigits(phone).length < 10)
      return setError("Informe paciente (cadastrado ou nome + WhatsApp válido).");
    const startMin = timeToMin(manual.time);
    if (hasConflict(db, pro.id, pro.chairId, manual.date, startMin, treatment.durationMin)) {
      return setError("Conflito de horário: profissional ou consultório já ocupado/bloqueado nesse período.");
    }
    const appt: Appointment = {
      id: uid(),
      code: appointmentCode(),
      patientId: patient?.id ?? null,
      patientName: name,
      phone: onlyDigits(phone),
      treatmentId: treatment.id,
      professionalId: pro.id,
      chairId: pro.chairId,
      date: manual.date,
      startMin,
      durationMin: treatment.durationMin,
      status: "confirmada",
      source: manual.urgent ? "encaixe" : "recepcao",
      insuranceId: patient?.insuranceId ?? null,
      firstVisit: !patient,
      reason: manual.reason || (manual.urgent ? "Encaixe de urgência (demo)." : ""),
      preConsult: null,
      createdAt: todayISO(),
    };
    setDB((d) => {
      const patientId = patient?.id ?? uid();
      const patients = patient
        ? d.patients
        : [...d.patients, { id: patientId, name, phone: appt.phone, email: "", insuranceId: null, notes: "Criado pela recepção (demo).", alerts: "", createdAt: todayISO() }];
      return { ...d, patients, appointments: [...d.appointments, { ...appt, patientId }] };
    });
    toast(manual.urgent ? "Encaixe criado na agenda." : "Consulta criada na agenda.");
    setShowManual(false);
  };

  const createBlock = () => {
    setError("");
    const startMin = timeToMin(block.start);
    const endMin = timeToMin(block.end);
    if (endMin <= startMin) return setError("O fim do bloqueio precisa ser depois do início.");
    setDB((d) => ({
      ...d,
      blocks: [
        ...d.blocks,
        {
          id: uid(),
          professionalId: block.professionalId || null,
          chairId: null,
          date: block.date,
          startMin,
          endMin,
          reason: block.reason || "Bloqueio de agenda",
        },
      ],
    }));
    toast("Horário bloqueado — ele some do agendamento online.");
    setShowBlock(false);
  };

  const waitlist = db.waitlist.filter((w) => w.status !== "removido");

  return (
    <div className="space-y-6">
      <div className={cardCls}>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Data">
            <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            {(["dia", "semana"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`rounded-full px-4 py-2 text-sm font-bold ${mode === m ? "bg-vitta-600 text-white" : "border border-vitta-200 bg-white text-vitta-800"}`}
              >
                {m === "dia" ? "Dia" : "Semana"}
              </button>
            ))}
          </div>
          <Field label="Profissional">
            <select className={inputCls} value={proFilter} onChange={(e) => setProFilter(e.target.value)}>
              <option value="all">Todos</option>
              {db.professionals.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Consultório">
            <select className={inputCls} value={chairFilter} onChange={(e) => setChairFilter(e.target.value)}>
              <option value="all">Todos</option>
              {db.chairs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <div className="flex gap-2">
            <button className={btnPrimary} onClick={() => setShowManual((v) => !v)}>Nova consulta / encaixe</button>
            <button className={btnGhost} onClick={() => setShowBlock((v) => !v)}>Bloquear horário</button>
            <button className={btnGhost} onClick={() => window.print()}>Imprimir lista do dia</button>
          </div>
        </div>
        {error && (
          <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700" role="alert">
            {error}
          </div>
        )}

        {showManual && (
          <div className="mt-5 grid gap-3 rounded-2xl bg-vitta-50 p-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Paciente cadastrado (ou deixe vazio)">
              <select className={inputCls} value={manual.patientId} onChange={(e) => setManual({ ...manual, patientId: e.target.value })}>
                <option value="">— novo paciente —</option>
                {db.patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <Field label="Nome (novo paciente)">
              <input className={inputCls} value={manual.patientName} onChange={(e) => setManual({ ...manual, patientName: e.target.value })} />
            </Field>
            <Field label="WhatsApp (novo paciente)">
              <input className={inputCls} value={manual.phone} onChange={(e) => setManual({ ...manual, phone: e.target.value })} inputMode="tel" />
            </Field>
            <Field label="Tratamento">
              <select className={inputCls} value={manual.treatmentId} onChange={(e) => setManual({ ...manual, treatmentId: e.target.value })}>
                {db.treatments.filter((t) => t.active).map((t) => (
                  <option key={t.id} value={t.id}>{t.name} · {t.durationMin} min</option>
                ))}
              </select>
            </Field>
            <Field label="Profissional">
              <select className={inputCls} value={manual.professionalId} onChange={(e) => setManual({ ...manual, professionalId: e.target.value })}>
                {db.professionals.filter((p) => p.active).map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Data">
              <input type="date" className={inputCls} value={manual.date} onChange={(e) => setManual({ ...manual, date: e.target.value })} />
            </Field>
            <Field label="Horário">
              <input type="time" className={inputCls} value={manual.time} onChange={(e) => setManual({ ...manual, time: e.target.value })} />
            </Field>
            <Field label="Motivo (opcional)">
              <input className={inputCls} value={manual.reason} onChange={(e) => setManual({ ...manual, reason: e.target.value })} />
            </Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm font-semibold text-vitta-900">
              <input type="checkbox" checked={manual.urgent} onChange={(e) => setManual({ ...manual, urgent: e.target.checked })} />
              É encaixe de urgência
            </label>
            <div className="flex items-end">
              <button className={btnPrimary + " w-full"} onClick={createManual}>Salvar na agenda</button>
            </div>
          </div>
        )}

        {showBlock && (
          <div className="mt-5 grid gap-3 rounded-2xl bg-amber-50 p-4 sm:grid-cols-2 lg:grid-cols-5">
            <Field label="Profissional">
              <select className={inputCls} value={block.professionalId} onChange={(e) => setBlock({ ...block, professionalId: e.target.value })}>
                {db.professionals.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <Field label="Data">
              <input type="date" className={inputCls} value={block.date} onChange={(e) => setBlock({ ...block, date: e.target.value })} />
            </Field>
            <Field label="Início">
              <input type="time" className={inputCls} value={block.start} onChange={(e) => setBlock({ ...block, start: e.target.value })} />
            </Field>
            <Field label="Fim">
              <input type="time" className={inputCls} value={block.end} onChange={(e) => setBlock({ ...block, end: e.target.value })} />
            </Field>
            <Field label="Motivo">
              <input className={inputCls} value={block.reason} onChange={(e) => setBlock({ ...block, reason: e.target.value })} placeholder="Férias, curso, manutenção…" />
            </Field>
            <div className="flex items-end lg:col-span-5">
              <button className={btnPrimary} onClick={createBlock}>Bloquear (some do online)</button>
            </div>
          </div>
        )}
      </div>

      {days.map((day) => {
        const dayAppts = db.appointments
          .filter((a) => a.date === day && visible(a))
          .sort((a, b) => a.startMin - b.startMin);
        const dayBlocks = db.blocks.filter((b) => b.date === day);
        return (
          <section key={day} className="space-y-3">
            <h2 className="text-lg font-black text-vitta-950">{formatDateLong(day)}</h2>
            {dayBlocks.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
                <span>
                  <strong>Bloqueio {minToTime(b.startMin)}–{minToTime(b.endMin)}</strong> ·{" "}
                  {b.professionalId ? ctx.proName(b.professionalId) : "clínica toda"} · {b.reason}
                </span>
                <button
                  className={btnSmall}
                  onClick={() => {
                    setDB((d) => ({ ...d, blocks: d.blocks.filter((x) => x.id !== b.id) }));
                    toast("Bloqueio removido.");
                  }}
                >
                  Remover bloqueio
                </button>
              </div>
            ))}
            {dayAppts.length === 0 ? (
              <Empty title="Sem consultas neste dia" hint="A agenda está livre — ou é dia fechado/bloqueado." />
            ) : (
              dayAppts.map((a) => <ApptCard key={a.id} appt={a} ctx={ctx} />)
            )}
          </section>
        );
      })}

      <section className={cardCls}>
        <h2 className="text-lg font-black text-vitta-950">Lista de espera</h2>
        <div className="mt-4 space-y-3">
          {waitlist.length === 0 && <Empty title="Ninguém na lista de espera" />}
          {waitlist.map((w) => (
            <div key={w.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-vitta-100 p-4">
              <div className="text-sm">
                <p className="font-bold text-vitta-950">{w.name}</p>
                <p className="text-vitta-700">
                  {ctx.treatmentName(w.treatmentId)}
                  {w.professionalId ? ` · ${ctx.proName(w.professionalId)}` : " · qualquer profissional"} ·
                  prefere {formatDateBR(w.preferredDate)} ({w.period}) · {w.phone}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge>{w.status}</Badge>
                <a
                  className={btnSmall}
                  target="_blank"
                  rel="noreferrer"
                  href={waLink(
                    w.phone.startsWith("55") ? w.phone : `55${onlyDigits(w.phone)}`,
                    `Olá, ${w.name.split(" (")[0]}! Aqui é da Vitta Odontologia: liberou um horário para ${ctx.treatmentName(w.treatmentId)}. Quer que eu reserve para você? (demonstração)`
                  )}
                >
                  Chamar no WhatsApp
                </a>
                {(["contatado", "agendado", "removido"] as const).map((s) => (
                  <button
                    key={s}
                    className={btnSmall}
                    onClick={() => {
                      setDB((d) => ({
                        ...d,
                        waitlist: d.waitlist.map((x) => (x.id === w.id ? { ...x, status: s } : x)),
                      }));
                      toast(`Lista de espera: ${s}.`);
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ============================ CONSULTAS ============================ */

function Consultas(ctx: Ctx) {
  const { db } = ctx;
  const [status, setStatus] = useState<string>("todas");
  const [search, setSearch] = useState("");
  const list = db.appointments
    .filter((a) => status === "todas" || a.status === status)
    .filter(
      (a) =>
        !search ||
        a.patientName.toLowerCase().includes(search.toLowerCase()) ||
        a.code.toLowerCase().includes(search.toLowerCase())
    )
    .sort((a, b) => (a.date + a.startMin).localeCompare(b.date + b.startMin));

  return (
    <div className="space-y-4">
      <div className={cardCls + " flex flex-wrap items-end gap-3"}>
        <Field label="Buscar paciente ou código" className="min-w-56 flex-1">
          <input className={inputCls} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Ex.: Carlos ou VT-DEMO01" />
        </Field>
        <Field label="Status">
          <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="todas">Todas</option>
            {Object.entries(STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </Field>
      </div>
      {list.length === 0 && <Empty title="Nenhuma consulta encontrada" hint="Ajuste a busca ou o filtro de status." />}
      {list.map((a) => <ApptCard key={a.id} appt={a} ctx={ctx} />)}
    </div>
  );
}

/* ============================ PACIENTES + ODONTOGRAMA + PLANOS ============================ */

const UPPER_TEETH = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
const LOWER_TEETH = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];

const CONDITION_LABEL: Record<ToothCondition, string> = {
  saudavel: "Saudável",
  carie: "Cárie",
  restauracao: "Restauração",
  ausente: "Ausente",
  implante: "Implante",
  indicado: "Tratamento indicado",
};
const CONDITION_COLOR: Record<ToothCondition, string> = {
  saudavel: "bg-white border-vitta-300 text-vitta-900",
  carie: "bg-rose-500 border-rose-600 text-white",
  restauracao: "bg-sky-500 border-sky-600 text-white",
  ausente: "bg-stone-300 border-stone-400 text-stone-500 line-through",
  implante: "bg-violet-500 border-violet-600 text-white",
  indicado: "bg-amber-400 border-amber-500 text-amber-950",
};

function planTotal(plan: TreatmentPlan) {
  const subtotal = plan.items.reduce((s, i) => s + i.price, 0);
  return subtotal * (1 - plan.discountPct / 100);
}

function Pacientes(
  ctx: Ctx & {
    selectedPatient: string | null;
    setSelectedPatient: (id: string | null) => void;
  }
) {
  const { db, setDB, toast } = ctx;
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ name: "", phone: "", email: "", insuranceId: "", alerts: "", notes: "" });
  const [showForm, setShowForm] = useState(false);
  const patient = db.patients.find((p) => p.id === ctx.selectedPatient) ?? null;

  const createPatient = () => {
    if (form.name.trim().length < 3 || onlyDigits(form.phone).length < 10) {
      toast("Informe nome e WhatsApp válido do paciente.");
      return;
    }
    const id = uid();
    setDB((d) => ({
      ...d,
      patients: [
        ...d.patients,
        {
          id,
          name: form.name.trim(),
          phone: onlyDigits(form.phone),
          email: form.email.trim(),
          insuranceId: form.insuranceId || null,
          notes: form.notes,
          alerts: form.alerts,
          createdAt: todayISO(),
        },
      ],
    }));
    toast("Paciente cadastrado (demo).");
    setForm({ name: "", phone: "", email: "", insuranceId: "", alerts: "", notes: "" });
    setShowForm(false);
    ctx.setSelectedPatient(id);
  };

  const list = db.patients.filter(
    (p) =>
      !search ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      onlyDigits(p.phone).includes(onlyDigits(search))
  );

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className={cardCls + " h-fit"}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-black text-vitta-950">Pacientes</h2>
          <button className={btnSmall} onClick={() => setShowForm((v) => !v)}>Novo paciente</button>
        </div>
        <input
          className={inputCls + " mt-4"}
          placeholder="Buscar por nome ou telefone"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {showForm && (
          <div className="mt-4 space-y-3 rounded-2xl bg-vitta-50 p-4">
            <Field label="Nome"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="WhatsApp"><input className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} inputMode="tel" /></Field>
            <Field label="E-mail (opcional)"><input className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Convênio">
              <select className={inputCls} value={form.insuranceId} onChange={(e) => setForm({ ...form, insuranceId: e.target.value })}>
                <option value="">Particular</option>
                {db.insurances.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
            </Field>
            <Field label="Alertas importantes (demo)"><input className={inputCls} value={form.alerts} onChange={(e) => setForm({ ...form, alerts: e.target.value })} placeholder="Ex.: alergia, ansiedade" /></Field>
            <Field label="Observações"><input className={inputCls} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
            <button className={btnPrimary + " w-full"} onClick={createPatient}>Cadastrar paciente</button>
          </div>
        )}
        <div className="mt-4 space-y-2">
          {list.length === 0 && <Empty title="Nenhum paciente encontrado" />}
          {list.map((p) => {
            const next = db.appointments
              .filter((a) => a.patientId === p.id && a.date >= todayISO() && !["cancelada", "faltou", "concluida"].includes(a.status))
              .sort((a, b) => a.date.localeCompare(b.date))[0];
            return (
              <button
                key={p.id}
                onClick={() => ctx.setSelectedPatient(p.id)}
                className={`w-full rounded-2xl border p-3.5 text-left ${
                  patient?.id === p.id ? "border-vitta-600 bg-vitta-50" : "border-vitta-100 bg-white hover:border-vitta-300"
                }`}
              >
                <span className="block font-bold text-vitta-950">{p.name}</span>
                <span className="block text-xs text-vitta-700">
                  {p.phone}
                  {next ? ` · próxima: ${formatDateBR(next.date)} ${minToTime(next.startMin)}` : " · sem consulta futura"}
                </span>
                {p.alerts && <span className="mt-1 block text-xs font-semibold text-amber-700">⚠ {p.alerts}</span>}
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-6 lg:col-span-2">
        {!patient ? (
          <Empty title="Selecione um paciente" hint="A ficha mostra histórico, odontograma, planos/orçamentos e pagamentos." />
        ) : (
          <PatientDetail key={patient.id} ctx={ctx} patientId={patient.id} />
        )}
      </section>
    </div>
  );
}

function PatientDetail({ ctx, patientId }: { ctx: Ctx; patientId: string }) {
  const { db, setDB, toast } = ctx;
  const patient = db.patients.find((p) => p.id === patientId)!;
  const history = db.appointments
    .filter((a) => a.patientId === patientId)
    .sort((a, b) => b.date.localeCompare(a.date));
  const plans = db.plans.filter((p) => p.patientId === patientId);
  const receivables = db.receivables.filter((r) => r.patientId === patientId);
  const recalls = db.recalls.filter((r) => r.patientId === patientId);
  const odonto = db.odontograms[patientId] ?? {};

  const [selectedTooth, setSelectedTooth] = useState<number | null>(null);
  const [itemTreatment, setItemTreatment] = useState(db.treatments[0]?.id ?? "");
  const [itemPrice, setItemPrice] = useState("");
  const [planTitle, setPlanTitle] = useState("");

  const setCondition = (condition: ToothCondition) => {
    if (selectedTooth === null) return;
    setDB((d) => ({
      ...d,
      odontograms: {
        ...d.odontograms,
        [patientId]: { ...(d.odontograms[patientId] ?? {}), [selectedTooth]: condition },
      },
    }));
    toast(`Dente ${selectedTooth}: ${CONDITION_LABEL[condition].toLowerCase()}.`);
  };

  const createPlan = () => {
    const id = uid();
    setDB((d) => ({
      ...d,
      plans: [
        ...d.plans,
        {
          id,
          patientId,
          title: planTitle.trim() || "Plano de tratamento (demo)",
          status: "rascunho" as const,
          discountPct: 0,
          installments: 1,
          acceptedAt: null,
          receivablesGenerated: false,
          items: [],
          createdAt: todayISO(),
        },
      ],
    }));
    setPlanTitle("");
    toast("Plano/orçamento criado. Adicione itens pelo odontograma.");
  };

  const updatePlan = (planId: string, patch: Partial<TreatmentPlan>) =>
    setDB((d) => ({
      ...d,
      plans: d.plans.map((p) => (p.id === planId ? { ...p, ...patch } : p)),
    }));

  const addItemToPlan = (planId: string) => {
    const treatment = db.treatments.find((t) => t.id === itemTreatment);
    if (!treatment) return;
    const price = Number(itemPrice.replace(",", ".")) || treatment.priceFrom;
    setDB((d) => ({
      ...d,
      plans: d.plans.map((p) =>
        p.id === planId
          ? {
              ...p,
              items: [
                ...p.items,
                {
                  id: uid(),
                  tooth: selectedTooth,
                  treatmentId: treatment.id,
                  description: `${treatment.name}${selectedTooth ? ` — dente ${selectedTooth}` : ""}`,
                  price,
                  status: "pendente" as const,
                },
              ],
            }
          : p
      ),
      odontograms:
        selectedTooth !== null
          ? {
              ...d.odontograms,
              [patientId]: { ...(d.odontograms[patientId] ?? {}), [selectedTooth]: "indicado" as ToothCondition },
            }
          : d.odontograms,
    }));
    setItemPrice("");
    toast("Item adicionado ao plano e dente marcado como indicado.");
  };

  const approvePlan = (plan: TreatmentPlan) => {
    const total = planTotal(plan);
    const n = Math.max(1, plan.installments);
    const each = Math.round((total / n) * 100) / 100;
    setDB((d) => ({
      ...d,
      plans: d.plans.map((p) =>
        p.id === plan.id
          ? { ...p, status: "aprovado" as const, acceptedAt: todayISO(), receivablesGenerated: true }
          : p
      ),
      receivables: plan.receivablesGenerated
        ? d.receivables
        : [
            ...d.receivables,
            ...Array.from({ length: n }, (_, i) => ({
              id: uid(),
              patientId,
              planId: plan.id,
              description: `${plan.title} — parcela ${i + 1}/${n}`,
              amount: i === n - 1 ? Math.round((total - each * (n - 1)) * 100) / 100 : each,
              dueDate: addMonthsISO(todayISO(), i),
              status: "aberto" as const,
              paidAt: null,
              method: null,
              installmentLabel: `${i + 1}/${n}`,
            })),
          ],
    }));
    toast(`Plano aprovado e aceito. ${n} parcela(s) gerada(s) no financeiro.`);
  };

  const concludeItem = (plan: TreatmentPlan, itemId: string) => {
    const item = plan.items.find((i) => i.id === itemId);
    if (!item) return;
    const treatmentName = ctx.treatmentName(item.treatmentId).toLowerCase();
    const newCondition: ToothCondition = treatmentName.includes("implante")
      ? "implante"
      : treatmentName.includes("restaura") || treatmentName.includes("clínica")
        ? "restauracao"
        : "saudavel";
    setDB((d) => {
      const plansNext = d.plans.map((p) => {
        if (p.id !== plan.id) return p;
        const items = p.items.map((i) =>
          i.id === itemId ? { ...i, status: "concluido" as const } : i
        );
        const allDone = items.every((i) => i.status === "concluido");
        return { ...p, items, status: allDone ? ("concluido" as const) : ("em_execucao" as const) };
      });
      const needsReceivable = !plan.receivablesGenerated;
      return {
        ...d,
        plans: plansNext,
        odontograms:
          item.tooth !== null
            ? {
                ...d.odontograms,
                [patientId]: { ...(d.odontograms[patientId] ?? {}), [item.tooth]: newCondition },
              }
            : d.odontograms,
        receivables: needsReceivable
          ? [
              ...d.receivables,
              {
                id: uid(),
                patientId,
                planId: plan.id,
                description: item.description,
                amount: item.price,
                dueDate: todayISO(),
                status: "aberto" as const,
                paidAt: null,
                method: null,
                installmentLabel: "Avulso",
              },
            ]
          : d.receivables,
      };
    });
    toast("Item concluído: odontograma atualizado" + (plan.receivablesGenerated ? "." : " e recebível gerado."));
  };

  const exportPlan = (plan: TreatmentPlan) => {
    downloadCSV(`orcamento-${patient.name.replace(/\W+/g, "-")}.csv`, [
      ["Paciente", patient.name],
      ["Plano", plan.title],
      ["Status", plan.status],
      [],
      ["Dente", "Procedimento", "Valor", "Status"],
      ...plan.items.map((i) => [
        i.tooth ? String(i.tooth) : "—",
        i.description,
        i.price.toFixed(2).replace(".", ","),
        i.status,
      ]),
      [],
      ["Desconto %", String(plan.discountPct)],
      ["Total", planTotal(plan).toFixed(2).replace(".", ",")],
      ["Parcelas", String(plan.installments)],
    ]);
    toast("Orçamento exportado em CSV. Para imprimir, use o botão Imprimir.");
  };

  const toothButton = (tooth: number) => {
    const condition = odonto[tooth] ?? "saudavel";
    return (
      <button
        key={tooth}
        onClick={() => setSelectedTooth(tooth)}
        title={`Dente ${tooth} — ${CONDITION_LABEL[condition]}`}
        aria-label={`Dente ${tooth}, ${CONDITION_LABEL[condition]}`}
        className={`grid h-9 w-full min-w-0 place-items-center rounded-lg border-2 text-[9px] font-black transition sm:h-11 sm:rounded-xl sm:text-xs ${CONDITION_COLOR[condition]} ${
          selectedTooth === tooth ? "ring-4 ring-vitta-300 scale-105" : ""
        }`}
      >
        {tooth}
      </button>
    );
  };

  return (
    <>
      <section className={cardCls}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-black text-vitta-950">{patient.name}</h2>
            <p className="text-sm text-vitta-700">
              {patient.phone}
              {patient.email ? ` · ${patient.email}` : ""} ·{" "}
              {patient.insuranceId
                ? db.insurances.find((i) => i.id === patient.insuranceId)?.name
                : "Particular"}
            </p>
            {patient.alerts && (
              <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
                ⚠ {patient.alerts}
              </p>
            )}
            {patient.notes && <p className="mt-2 text-sm text-vitta-800">{patient.notes}</p>}
          </div>
          <a
            className={btnGhost}
            target="_blank"
            rel="noreferrer"
            href={waLink(
              patient.phone.startsWith("55") ? patient.phone : `55${onlyDigits(patient.phone)}`,
              `Olá, ${patient.name.split(" (")[0]}! Aqui é da Vitta Odontologia. (demonstração)`
            )}
          >
            WhatsApp do paciente
          </a>
        </div>

        <h3 className="mt-6 font-black text-vitta-950">Histórico de consultas</h3>
        <div className="mt-3 space-y-2">
          {history.length === 0 && <Empty title="Sem consultas registradas" />}
          {history.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-vitta-100 px-4 py-3 text-sm">
              <span>
                <strong>{formatDateBR(a.date)} {minToTime(a.startMin)}</strong> · {ctx.treatmentName(a.treatmentId)} · {ctx.proName(a.professionalId)}
              </span>
              <Badge tone={STATUS_COLOR[a.status]}>{STATUS_LABEL[a.status]}</Badge>
            </div>
          ))}
        </div>
        {recalls.length > 0 && (
          <p className="mt-4 text-sm text-vitta-800">
            <strong>Retornos:</strong>{" "}
            {recalls.map((r) => `${r.type} (${formatDateBR(r.dueDate)}, ${r.status})`).join(" · ")}
          </p>
        )}
      </section>

      <section className={cardCls}>
        <h3 className="text-lg font-black text-vitta-950">Odontograma</h3>
        <p className="mt-1 text-sm text-vitta-700">
          Toque num dente para selecionar, marque a condição ou adicione o procedimento ao plano.
          Numeração FDI (demonstração).
        </p>
        <div className="mt-5 space-y-2 pb-1">
          <div className="grid gap-0.5 sm:gap-1" style={{ gridTemplateColumns: "repeat(16, minmax(0,1fr))" }}>
            {UPPER_TEETH.map(toothButton)}
          </div>
          <div className="grid gap-0.5 sm:gap-1" style={{ gridTemplateColumns: "repeat(16, minmax(0,1fr))" }}>
            {LOWER_TEETH.map(toothButton)}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {(Object.keys(CONDITION_LABEL) as ToothCondition[]).map((c) => (
            <span key={c} className={`rounded-full border px-2.5 py-1 text-xs font-bold ${CONDITION_COLOR[c]}`}>
              {CONDITION_LABEL[c]}
            </span>
          ))}
        </div>

        {selectedTooth !== null && (
          <div className="mt-5 rounded-2xl bg-vitta-50 p-4">
            <p className="font-black text-vitta-950">
              Dente {selectedTooth} — {CONDITION_LABEL[odonto[selectedTooth] ?? "saudavel"]}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(Object.keys(CONDITION_LABEL) as ToothCondition[]).map((c) => (
                <button key={c} className={btnSmall} onClick={() => setCondition(c)}>
                  Marcar {CONDITION_LABEL[c].toLowerCase()}
                </button>
              ))}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <Field label="Procedimento para o plano">
                <select className={inputCls} value={itemTreatment} onChange={(e) => setItemTreatment(e.target.value)}>
                  {db.treatments.filter((t) => t.active).map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Valor (R$)">
                <input
                  className={inputCls}
                  value={itemPrice}
                  onChange={(e) => setItemPrice(e.target.value)}
                  placeholder={String(db.treatments.find((t) => t.id === itemTreatment)?.priceFrom ?? 0)}
                  inputMode="decimal"
                />
              </Field>
              <div className="flex items-end gap-2">
                {plans.length === 0 ? (
                  <span className="text-sm text-vitta-700">Crie um plano abaixo para adicionar itens.</span>
                ) : (
                  plans.map((p) => (
                    <button key={p.id} className={btnGhost} onClick={() => addItemToPlan(p.id)}>
                      Adicionar ao plano
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      <section className={cardCls}>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1">
            <h3 className="text-lg font-black text-vitta-950">Planos de tratamento e orçamentos</h3>
            <p className="text-sm text-vitta-700">Desconto, parcelamento, aceite, exportação e conclusão por item.</p>
          </div>
          <Field label="Título do novo plano">
            <input className={inputCls} value={planTitle} onChange={(e) => setPlanTitle(e.target.value)} placeholder="Ex.: Reabilitação superior" />
          </Field>
          <button className={btnPrimary} onClick={createPlan}>Novo plano</button>
        </div>

        <div className="mt-5 space-y-5">
          {plans.length === 0 && <Empty title="Nenhum plano ainda" hint="Crie um plano e adicione procedimentos pelo odontograma." />}
          {plans.map((plan) => (
            <article key={plan.id} className="rounded-3xl border border-vitta-100 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h4 className="font-black text-vitta-950">{plan.title}</h4>
                  <p className="text-xs text-vitta-600">
                    Criado em {formatDateBR(plan.createdAt)}
                    {plan.acceptedAt ? ` · aceito em ${formatDateBR(plan.acceptedAt)}` : ""}
                  </p>
                </div>
                <Badge>{plan.status.replace("_", " ")}</Badge>
              </div>

              <div className="mt-4 space-y-2">
                {plan.items.length === 0 && <p className="text-sm text-vitta-700">Sem itens — selecione um dente no odontograma e adicione.</p>}
                {plan.items.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-vitta-50 px-4 py-3 text-sm">
                    <span>
                      {item.tooth ? <strong>Dente {item.tooth} · </strong> : null}
                      {item.description}
                    </span>
                    <span className="flex items-center gap-2">
                      <strong>{money(item.price)}</strong>
                      {item.status === "concluido" ? (
                        <Badge tone="bg-emerald-100 text-emerald-800">concluído</Badge>
                      ) : (
                        <button className={btnSmall} onClick={() => concludeItem(plan, item.id)}>
                          Concluir item
                        </button>
                      )}
                      <button
                        className={btnSmall + " text-rose-700"}
                        onClick={() =>
                          updatePlan(plan.id, { items: plan.items.filter((i) => i.id !== item.id) })
                        }
                      >
                        Remover
                      </button>
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-4">
                <Field label="Desconto %">
                  <input
                    type="number" min={0} max={90} className={inputCls} value={plan.discountPct}
                    onChange={(e) => updatePlan(plan.id, { discountPct: Number(e.target.value) || 0 })}
                  />
                </Field>
                <Field label="Parcelas">
                  <input
                    type="number" min={1} max={24} className={inputCls} value={plan.installments}
                    onChange={(e) => updatePlan(plan.id, { installments: Math.max(1, Number(e.target.value) || 1) })}
                  />
                </Field>
                <div className="rounded-2xl bg-vitta-900 px-4 py-3 text-white sm:col-span-2">
                  <p className="text-xs uppercase tracking-wide text-vitta-200">Total do plano</p>
                  <p className="text-xl font-black">
                    {money(planTotal(plan))}
                    <span className="ml-2 text-sm font-semibold text-vitta-200">
                      em {plan.installments}x de {money(planTotal(plan) / Math.max(1, plan.installments))}
                    </span>
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button className={btnSmall} onClick={() => updatePlan(plan.id, { status: "apresentado" })}>
                  Marcar apresentado
                </button>
                <button
                  className={btnSmall + " border-vitta-600 bg-vitta-600 text-white"}
                  onClick={() => approvePlan(plan)}
                  disabled={plan.items.length === 0}
                >
                  Registrar aceite e gerar parcelas
                </button>
                <button className={btnSmall} onClick={() => exportPlan(plan)}>Exportar orçamento (CSV)</button>
                <button className={btnSmall} onClick={() => window.print()}>Imprimir</button>
              </div>
            </article>
          ))}
        </div>

        {receivables.length > 0 && (
          <div className="mt-6">
            <h4 className="font-black text-vitta-950">Pagamentos e parcelas deste paciente</h4>
            <div className="mt-3 space-y-2">
              {receivables.map((r) => (
                <div key={r.id} className="flex flex-wrap justify-between gap-2 rounded-2xl border border-vitta-100 px-4 py-3 text-sm">
                  <span>{r.description} · vence {formatDateBR(r.dueDate)}</span>
                  <span className="flex items-center gap-2">
                    <strong>{money(r.amount)}</strong>
                    <Badge tone={r.status === "pago" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}>
                      {r.status}{r.method ? ` · ${r.method}` : ""}
                    </Badge>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </>
  );
}

/* ============================ TRATAMENTOS ============================ */

