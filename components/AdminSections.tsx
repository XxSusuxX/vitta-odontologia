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

import type { Ctx } from "./Admin";

export function Tratamentos(ctx: Ctx) {
  const { db, setDB, toast } = ctx;
  const empty = {
    name: "", category: "Clínica geral", benefit: "", description: "",
    durationMin: 45, priceFrom: 0, preCare: "", postCare: "", recallMonths: 6,
  };
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState<string | null>(null);

  const save = () => {
    if (form.name.trim().length < 3) return toast("Informe o nome do tratamento.");
    if (editingId) {
      setDB((d) => ({
        ...d,
        treatments: d.treatments.map((t) => (t.id === editingId ? { ...t, ...form } : t)),
      }));
      toast("Tratamento atualizado — já reflete no site e no agendamento.");
    } else {
      setDB((d) => ({
        ...d,
        treatments: [
          ...d.treatments,
          {
            id: uid(), ...form, active: true, onlineBooking: true,
            professionalIds: d.professionals.filter((p) => p.active).map((p) => p.id),
          },
        ],
      }));
      toast("Tratamento criado.");
    }
    setForm(empty);
    setEditingId(null);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className={cardCls + " h-fit"}>
        <h2 className="text-lg font-black text-vitta-950">{editingId ? "Editar tratamento" : "Novo tratamento"}</h2>
        <div className="mt-4 space-y-3">
          <Field label="Nome"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Categoria"><input className={inputCls} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></Field>
          <Field label="Benefício (texto do site)"><textarea className={inputCls} rows={2} value={form.benefit} onChange={(e) => setForm({ ...form, benefit: e.target.value })} /></Field>
          <Field label="Descrição"><textarea className={inputCls} rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Duração (min)">
              <input type="number" min={10} step={5} className={inputCls} value={form.durationMin}
                onChange={(e) => setForm({ ...form, durationMin: Number(e.target.value) || 30 })} />
            </Field>
            <Field label="A partir de (R$)">
              <input type="number" min={0} className={inputCls} value={form.priceFrom}
                onChange={(e) => setForm({ ...form, priceFrom: Number(e.target.value) || 0 })} />
            </Field>
          </div>
          <Field label="Orientações pré-procedimento"><textarea className={inputCls} rows={2} value={form.preCare} onChange={(e) => setForm({ ...form, preCare: e.target.value })} /></Field>
          <Field label="Orientações pós-procedimento"><textarea className={inputCls} rows={2} value={form.postCare} onChange={(e) => setForm({ ...form, postCare: e.target.value })} /></Field>
          <Field label="Retorno/recall (meses)">
            <input type="number" min={1} max={24} className={inputCls} value={form.recallMonths}
              onChange={(e) => setForm({ ...form, recallMonths: Number(e.target.value) || 6 })} />
          </Field>
          <button className={btnPrimary + " w-full"} onClick={save}>
            {editingId ? "Salvar alterações" : "Criar tratamento"}
          </button>
          {editingId && (
            <button className={btnGhost + " w-full"} onClick={() => { setEditingId(null); setForm(empty); }}>
              Cancelar edição
            </button>
          )}
        </div>
      </section>

      <section className="space-y-3 lg:col-span-2">
        {db.treatments.map((t) => (
          <article key={t.id} className={cardCls}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-black text-vitta-950">{t.name}</h3>
                <p className="text-sm text-vitta-700">
                  {t.category} · {t.durationMin} min ·{" "}
                  {t.priceFrom > 0 ? `a partir de ${money(t.priceFrom)}` : "orçamento na avaliação"} ·
                  retorno em {t.recallMonths} mês(es)
                </p>
                <p className="mt-1 text-sm text-vitta-800">{t.benefit}</p>
                <p className="mt-1 text-xs text-vitta-600">
                  Profissionais: {t.professionalIds.map((id) => ctx.proName(id)).join(", ") || "nenhum"}
                </p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <Badge tone={t.active ? "bg-emerald-100 text-emerald-800" : "bg-stone-200 text-stone-600"}>
                  {t.active ? "ativo" : "inativo"}
                </Badge>
                <Badge tone={t.onlineBooking ? "bg-vitta-100 text-vitta-800" : "bg-amber-100 text-amber-800"}>
                  {t.onlineBooking ? "agendamento online" : "só recepção"}
                </Badge>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                className={btnSmall}
                onClick={() => {
                  setEditingId(t.id);
                  setForm({
                    name: t.name, category: t.category, benefit: t.benefit, description: t.description,
                    durationMin: t.durationMin, priceFrom: t.priceFrom, preCare: t.preCare,
                    postCare: t.postCare, recallMonths: t.recallMonths,
                  });
                }}
              >
                Editar
              </button>
              <button
                className={btnSmall}
                onClick={() =>
                  setDB((d) => ({ ...d, treatments: d.treatments.map((x) => x.id === t.id ? { ...x, active: !x.active } : x) }))
                }
              >
                {t.active ? "Desativar" : "Ativar"}
              </button>
              <button
                className={btnSmall}
                onClick={() =>
                  setDB((d) => ({ ...d, treatments: d.treatments.map((x) => x.id === t.id ? { ...x, onlineBooking: !x.onlineBooking } : x) }))
                }
              >
                {t.onlineBooking ? "Tirar do online" : "Liberar no online"}
              </button>
              <span className="flex flex-wrap items-center gap-1 text-xs text-vitta-700">
                Atende:
                {db.professionals.map((p) => {
                  const on = t.professionalIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      className={`rounded-full border px-2 py-1 font-semibold ${on ? "border-vitta-600 bg-vitta-600 text-white" : "border-vitta-200 bg-white"}`}
                      onClick={() =>
                        setDB((d) => ({
                          ...d,
                          treatments: d.treatments.map((x) =>
                            x.id === t.id
                              ? { ...x, professionalIds: on ? x.professionalIds.filter((id) => id !== p.id) : [...x.professionalIds, p.id] }
                              : x
                          ),
                        }))
                      }
                    >
                      {p.name.replace(/^(Dra?\.|Dra)\s*/i, "").split(" ")[0]}
                    </button>
                  );
                })}
              </span>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}

/* ============================ EQUIPE ============================ */

export function Equipe(ctx: Ctx) {
  const { db, setDB, toast } = ctx;
  const empty = {
    name: "", specialty: "", chairId: db.chairs[0]?.id ?? "",
    start: "08:00", end: "18:00", lunchStart: "12:00", lunchEnd: "13:30",
    workDays: [1, 2, 3, 4, 5] as number[],
  };
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState<string | null>(null);

  const save = () => {
    if (form.name.trim().length < 3) return toast("Informe o nome do profissional.");
    if (editingId) {
      setDB((d) => ({
        ...d,
        professionals: d.professionals.map((p) => (p.id === editingId ? { ...p, ...form } : p)),
      }));
      toast("Profissional atualizado — disponibilidade online recalculada.");
    } else {
      setDB((d) => ({
        ...d,
        professionals: [
          ...d.professionals,
          { id: uid(), ...form, active: true, color: "#217a6d" },
        ],
      }));
      toast("Profissional cadastrado (demo).");
    }
    setForm(empty);
    setEditingId(null);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className={cardCls + " h-fit"}>
        <h2 className="text-lg font-black text-vitta-950">{editingId ? "Editar profissional" : "Novo profissional"}</h2>
        <div className="mt-4 space-y-3">
          <Field label="Nome"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Especialidade"><input className={inputCls} value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} /></Field>
          <Field label="Consultório padrão">
            <select className={inputCls} value={form.chairId} onChange={(e) => setForm({ ...form, chairId: e.target.value })}>
              {db.chairs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <div>
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-vitta-700">Dias de trabalho</span>
            <div className="flex flex-wrap gap-1.5">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const on = form.workDays.includes(d);
                return (
                  <button
                    key={d}
                    className={`rounded-full border px-2.5 py-1 text-xs font-bold ${on ? "border-vitta-600 bg-vitta-600 text-white" : "border-vitta-200 bg-white"}`}
                    onClick={() =>
                      setForm({ ...form, workDays: on ? form.workDays.filter((x) => x !== d) : [...form.workDays, d] })
                    }
                  >
                    {WEEKDAYS[d].slice(0, 3)}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Início"><input type="time" className={inputCls} value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} /></Field>
            <Field label="Fim"><input type="time" className={inputCls} value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} /></Field>
            <Field label="Almoço início"><input type="time" className={inputCls} value={form.lunchStart} onChange={(e) => setForm({ ...form, lunchStart: e.target.value })} /></Field>
            <Field label="Almoço fim"><input type="time" className={inputCls} value={form.lunchEnd} onChange={(e) => setForm({ ...form, lunchEnd: e.target.value })} /></Field>
          </div>
          <button className={btnPrimary + " w-full"} onClick={save}>
            {editingId ? "Salvar alterações" : "Cadastrar profissional"}
          </button>
          {editingId && (
            <button className={btnGhost + " w-full"} onClick={() => { setEditingId(null); setForm(empty); }}>
              Cancelar edição
            </button>
          )}
        </div>
      </section>

      <section className="space-y-4 lg:col-span-2">
        {db.professionals.map((p) => (
          <article key={p.id} className={cardCls}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-3">
                <div className="grid h-12 w-12 place-items-center rounded-2xl font-black text-white" style={{ background: p.color }} aria-hidden>
                  {p.name.replace(/^(Dra?\.|Dra)\s*/i, "").slice(0, 1)}
                </div>
                <div>
                  <h3 className="font-black text-vitta-950">{p.name}</h3>
                  <p className="text-sm text-vitta-700">
                    {p.specialty} · {ctx.chairName(p.chairId)} · {p.start}–{p.end} (almoço {p.lunchStart}–{p.lunchEnd})
                  </p>
                  <p className="text-xs text-vitta-600">
                    {p.workDays.slice().sort().map((d) => WEEKDAYS[d].slice(0, 3)).join(" · ")}
                  </p>
                </div>
              </div>
              <Badge tone={p.active ? "bg-emerald-100 text-emerald-800" : "bg-stone-200 text-stone-600"}>
                {p.active ? "ativo" : "inativo"}
              </Badge>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                className={btnSmall}
                onClick={() => {
                  setEditingId(p.id);
                  setForm({
                    name: p.name, specialty: p.specialty, chairId: p.chairId,
                    start: p.start, end: p.end, lunchStart: p.lunchStart, lunchEnd: p.lunchEnd,
                    workDays: p.workDays,
                  });
                }}
              >
                Editar horários
              </button>
              <button
                className={btnSmall}
                onClick={() =>
                  setDB((d) => ({ ...d, professionals: d.professionals.map((x) => x.id === p.id ? { ...x, active: !x.active } : x) }))
                }
              >
                {p.active ? "Desativar" : "Ativar"}
              </button>
            </div>
          </article>
        ))}

        <section className={cardCls}>
          <h3 className="font-black text-vitta-950">Bloqueios de agenda</h3>
          <p className="text-sm text-vitta-700">Férias, cursos e manutenções — o horário some do agendamento online. Crie novos bloqueios na aba Agenda.</p>
          <div className="mt-3 space-y-2">
            {db.blocks.length === 0 && <Empty title="Nenhum bloqueio cadastrado" />}
            {db.blocks
              .slice()
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((b) => (
                <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
                  <span>
                    <strong>{formatDateBR(b.date)} {minToTime(b.startMin)}–{minToTime(b.endMin)}</strong> ·{" "}
                    {b.professionalId ? ctx.proName(b.professionalId) : "clínica toda"} · {b.reason}
                  </span>
                  <button
                    className={btnSmall}
                    onClick={() => {
                      setDB((d) => ({ ...d, blocks: d.blocks.filter((x) => x.id !== b.id) }));
                      toast("Bloqueio removido.");
                    }}
                  >
                    Remover
                  </button>
                </div>
              ))}
          </div>
        </section>
      </section>
    </div>
  );
}

/* ============================ FINANCEIRO ============================ */

export function Financeiro(ctx: Ctx) {
  const { db, setDB, toast } = ctx;
  const hoje = todayISO();
  const [filter, setFilter] = useState<"todos" | "aberto" | "pago" | "vencido">("todos");
  const [method, setMethod] = useState<Record<string, string>>({});
  const [manual, setManual] = useState({ patientId: db.patients[0]?.id ?? "", description: "", amount: "", dueDate: hoje });

  const open = db.receivables.filter((r) => r.status === "aberto");
  const overdue = open.filter((r) => r.dueDate < hoje);
  const paidThisMonth = db.receivables.filter(
    (r) => r.status === "pago" && r.paidAt?.slice(0, 7) === hoje.slice(0, 7)
  );

  const list = db.receivables
    .filter((r) =>
      filter === "todos" ? true : filter === "vencido" ? r.status === "aberto" && r.dueDate < hoje : r.status === filter
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const pay = (id: string) => {
    setDB((d) => ({
      ...d,
      receivables: d.receivables.map((r) =>
        r.id === id
          ? { ...r, status: "pago" as const, paidAt: hoje, method: method[id] ?? "Pix" }
          : r
      ),
    }));
    toast("Pagamento registrado.");
  };

  const addManual = () => {
    const amount = Number(manual.amount.replace(",", "."));
    if (!manual.patientId || !manual.description.trim() || !(amount > 0)) {
      toast("Informe paciente, descrição e valor válido.");
      return;
    }
    setDB((d) => ({
      ...d,
      receivables: [
        ...d.receivables,
        {
          id: uid(), patientId: manual.patientId, planId: null,
          description: manual.description.trim(), amount, dueDate: manual.dueDate,
          status: "aberto" as const, paidAt: null, method: null, installmentLabel: "Avulso",
        },
      ],
    }));
    setManual({ ...manual, description: "", amount: "" });
    toast("Conta a receber criada.");
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className={cardCls}>
          <p className="text-xs font-bold uppercase tracking-wide text-vitta-600">A receber (aberto)</p>
          <p className="mt-1 text-3xl font-black">{money(open.reduce((s, r) => s + r.amount, 0))}</p>
          <p className="text-sm text-vitta-700">{open.length} parcela(s)</p>
        </div>
        <div className={cardCls}>
          <p className="text-xs font-bold uppercase tracking-wide text-rose-600">Vencido</p>
          <p className="mt-1 text-3xl font-black text-rose-700">{money(overdue.reduce((s, r) => s + r.amount, 0))}</p>
          <p className="text-sm text-vitta-700">{overdue.length} parcela(s) em atraso</p>
        </div>
        <div className={cardCls}>
          <p className="text-xs font-bold uppercase tracking-wide text-emerald-600">Recebido no mês</p>
          <p className="mt-1 text-3xl font-black text-emerald-700">{money(paidThisMonth.reduce((s, r) => s + r.amount, 0))}</p>
          <p className="text-sm text-vitta-700">dados operacionais da demonstração</p>
        </div>
      </div>

      <section className={cardCls}>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Filtrar">
            <select className={inputCls} value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
              <option value="todos">Todas</option>
              <option value="aberto">Em aberto</option>
              <option value="vencido">Vencidas</option>
              <option value="pago">Pagas</option>
            </select>
          </Field>
          <button
            className={btnGhost}
            onClick={() =>
              downloadCSV("contas-a-receber-vitta.csv", [
                ["Paciente", "Descrição", "Parcela", "Vencimento", "Valor", "Status", "Pagamento", "Forma"],
                ...list.map((r) => [
                  ctx.patientName(r.patientId), r.description, r.installmentLabel,
                  formatDateBR(r.dueDate), r.amount.toFixed(2).replace(".", ","),
                  r.status, r.paidAt ? formatDateBR(r.paidAt) : "", r.method ?? "",
                ]),
              ])
            }
          >
            Exportar CSV
          </button>
        </div>

        <div className="mt-5 space-y-2">
          {list.length === 0 && <Empty title="Nenhuma conta neste filtro" />}
          {list.map((r) => {
            const isOverdue = r.status === "aberto" && r.dueDate < hoje;
            return (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-vitta-100 px-4 py-3">
                <div className="text-sm">
                  <p className="font-bold text-vitta-950">{ctx.patientName(r.patientId)}</p>
                  <p className="text-vitta-700">
                    {r.description} · vence {formatDateBR(r.dueDate)}
                    {r.paidAt ? ` · pago em ${formatDateBR(r.paidAt)} (${r.method})` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <strong>{money(r.amount)}</strong>
                  <Badge tone={r.status === "pago" ? "bg-emerald-100 text-emerald-800" : isOverdue ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-800"}>
                    {r.status === "pago" ? "pago" : isOverdue ? "vencido" : "aberto"}
                  </Badge>
                  {r.status === "aberto" && (
                    <>
                      <select
                        className="rounded-full border border-vitta-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                        value={method[r.id] ?? "Pix"}
                        onChange={(e) => setMethod({ ...method, [r.id]: e.target.value })}
                        aria-label="Forma de pagamento"
                      >
                        {["Pix", "Cartão", "Dinheiro", "Convênio"].map((m) => <option key={m}>{m}</option>)}
                      </select>
                      <button className={btnSmall + " border-vitta-600 bg-vitta-600 text-white"} onClick={() => pay(r.id)}>
                        Registrar pagamento
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className={cardCls}>
        <h3 className="font-black text-vitta-950">Nova conta a receber manual</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Paciente">
            <select className={inputCls} value={manual.patientId} onChange={(e) => setManual({ ...manual, patientId: e.target.value })}>
              {db.patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Descrição" className="lg:col-span-2">
            <input className={inputCls} value={manual.description} onChange={(e) => setManual({ ...manual, description: e.target.value })} />
          </Field>
          <Field label="Valor (R$)">
            <input className={inputCls} value={manual.amount} onChange={(e) => setManual({ ...manual, amount: e.target.value })} inputMode="decimal" />
          </Field>
          <Field label="Vencimento">
            <input type="date" className={inputCls} value={manual.dueDate} onChange={(e) => setManual({ ...manual, dueDate: e.target.value })} />
          </Field>
        </div>
        <button className={btnPrimary + " mt-4"} onClick={addManual}>Criar conta</button>
      </section>
    </div>
  );
}

/* ============================ RECALLS ============================ */

export function Recalls(ctx: Ctx) {
  const { db, setDB, toast } = ctx;
  const hoje = todayISO();
  const [form, setForm] = useState({ patientId: db.patients[0]?.id ?? "", type: "Retorno preventivo (limpeza)", dueDate: hoje, notes: "" });
  const list = db.recalls.slice().sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return (
    <div className="space-y-6">
      <section className={cardCls}>
        <h2 className="text-lg font-black text-vitta-950">Retornos e recall</h2>
        <p className="text-sm text-vitta-700">
          Preventivo, manutenção ortodôntica e pós-procedimento — quem chamar de volta e quando.
          Concluir uma consulta gera o próximo recall automaticamente.
        </p>
        <div className="mt-4 space-y-2">
          {list.length === 0 && <Empty title="Nenhum retorno programado" />}
          {list.map((r) => {
            const patient = db.patients.find((p) => p.id === r.patientId);
            const overdue = r.dueDate < hoje && (r.status === "pendente" || r.status === "contatado");
            return (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-vitta-100 px-4 py-3">
                <div className="text-sm">
                  <p className="font-bold text-vitta-950">{ctx.patientName(r.patientId)}</p>
                  <p className="text-vitta-700">
                    {r.type} · previsto para {formatDateBR(r.dueDate)}
                    {r.notes ? ` · ${r.notes}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={overdue ? "bg-rose-100 text-rose-700" : r.status === "concluido" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}>
                    {overdue ? "vencido" : r.status}
                  </Badge>
                  {patient && (
                    <a
                      className={btnSmall}
                      target="_blank"
                      rel="noreferrer"
                      href={waLink(
                        patient.phone.startsWith("55") ? patient.phone : `55${onlyDigits(patient.phone)}`,
                        `Olá, ${patient.name.split(" (")[0]}! Aqui é da Vitta Odontologia: está na hora do seu ${r.type.toLowerCase()}. Quer agendar um horário? (demonstração)`
                      )}
                    >
                      Chamar no WhatsApp
                    </a>
                  )}
                  {(["contatado", "agendado", "concluido"] as const).map((s) => (
                    <button
                      key={s}
                      className={btnSmall}
                      onClick={() => {
                        setDB((d) => ({ ...d, recalls: d.recalls.map((x) => x.id === r.id ? { ...x, status: s } : x) }));
                        toast(`Recall marcado como ${s}.`);
                      }}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className={cardCls}>
        <h3 className="font-black text-vitta-950">Programar retorno manual</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Paciente">
            <select className={inputCls} value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })}>
              {db.patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Tipo de retorno">
            <input className={inputCls} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} />
          </Field>
          <Field label="Data prevista">
            <input type="date" className={inputCls} value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          </Field>
          <Field label="Observação">
            <input className={inputCls} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
        </div>
        <button
          className={btnPrimary + " mt-4"}
          onClick={() => {
            if (!form.patientId || !form.type.trim()) return toast("Informe paciente e tipo de retorno.");
            setDB((d) => ({
              ...d,
              recalls: [...d.recalls, { id: uid(), ...form, status: "pendente" as const }],
            }));
            toast("Retorno programado.");
          }}
        >
          Programar retorno
        </button>
      </section>
    </div>
  );
}

/* ============================ CONVÊNIOS ============================ */

export function Convenios(ctx: Ctx) {
  const { db, setDB, toast } = ctx;
  const [form, setForm] = useState({ name: "", notes: "" });

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className={cardCls + " h-fit"}>
        <h2 className="text-lg font-black text-vitta-950">Novo convênio</h2>
        <div className="mt-4 space-y-3">
          <Field label="Nome"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Regras / observações"><textarea className={inputCls} rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          <button
            className={btnPrimary + " w-full"}
            onClick={() => {
              if (form.name.trim().length < 3) return toast("Informe o nome do convênio.");
              setDB((d) => ({
                ...d,
                insurances: [...d.insurances, { id: uid(), name: form.name.trim(), notes: form.notes, active: true, coveredTreatmentIds: [] }],
              }));
              setForm({ name: "", notes: "" });
              toast("Convênio criado — já aparece no site e no agendamento.");
            }}
          >
            Criar convênio
          </button>
        </div>
      </section>

      <section className="space-y-3 lg:col-span-2">
        {db.insurances.map((ins) => (
          <article key={ins.id} className={cardCls}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-black text-vitta-950">{ins.name}</h3>
                <p className="text-sm text-vitta-700">{ins.notes || "Sem observações."}</p>
              </div>
              <Badge tone={ins.active ? "bg-emerald-100 text-emerald-800" : "bg-stone-200 text-stone-600"}>
                {ins.active ? "ativo" : "inativo"}
              </Badge>
            </div>
            <p className="mt-3 text-xs font-bold uppercase tracking-wide text-vitta-600">
              Tratamentos cobertos (demonstração)
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {db.treatments.map((t) => {
                const on = ins.coveredTreatmentIds.includes(t.id);
                return (
                  <button
                    key={t.id}
                    className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${on ? "border-vitta-600 bg-vitta-600 text-white" : "border-vitta-200 bg-white"}`}
                    onClick={() =>
                      setDB((d) => ({
                        ...d,
                        insurances: d.insurances.map((x) =>
                          x.id === ins.id
                            ? { ...x, coveredTreatmentIds: on ? x.coveredTreatmentIds.filter((id) => id !== t.id) : [...x.coveredTreatmentIds, t.id] }
                            : x
                        ),
                      }))
                    }
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
            <button
              className={btnSmall + " mt-4"}
              onClick={() =>
                setDB((d) => ({ ...d, insurances: d.insurances.map((x) => x.id === ins.id ? { ...x, active: !x.active } : x) }))
              }
            >
              {ins.active ? "Desativar convênio" : "Ativar convênio"}
            </button>
          </article>
        ))}
      </section>
    </div>
  );
}

/* ============================ RELATÓRIOS ============================ */

export function Relatorios(ctx: Ctx) {
  const { db } = ctx;
  const hoje = todayISO();
  const [from, setFrom] = useState(addDaysISO(hoje, -30));
  const [to, setTo] = useState(addDaysISO(hoje, 30));

  const inPeriod = db.appointments.filter((a) => a.date >= from && a.date <= to);
  const concluded = inPeriod.filter((a) => a.status === "concluida");
  const noShows = inPeriod.filter((a) => a.status === "faltou");
  const cancelled = inPeriod.filter((a) => a.status === "cancelada");
  const attendanceBase = concluded.length + noShows.length;
  const attendance = attendanceBase ? Math.round((concluded.length / attendanceBase) * 100) : 0;

  const byTreatment = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of inPeriod) map.set(a.treatmentId, (map.get(a.treatmentId) ?? 0) + 1);
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [inPeriod]);

  const byPro = useMemo(() => {
    const map = new Map<string, { total: number; minutes: number }>();
    for (const a of inPeriod.filter((x) => x.status !== "cancelada")) {
      const cur = map.get(a.professionalId) ?? { total: 0, minutes: 0 };
      cur.total += 1;
      cur.minutes += a.durationMin;
      map.set(a.professionalId, cur);
    }
    return [...map.entries()];
  }, [inPeriod]);

  const plansPresented = db.plans.filter((p) => p.status !== "rascunho");
  const plansApproved = db.plans.filter((p) => ["aprovado", "em_execucao", "concluido"].includes(p.status));
  const paidInPeriod = db.receivables.filter(
    (r) => r.status === "pago" && r.paidAt && r.paidAt >= from && r.paidAt <= to
  );
  const byMethod = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of paidInPeriod) map.set(r.method ?? "—", (map.get(r.method ?? "—") ?? 0) + r.amount);
    return [...map.entries()];
  }, [paidInPeriod]);

  return (
    <div className="space-y-6">
      <section className={cardCls + " flex flex-wrap items-end gap-3"}>
        <Field label="De"><input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="Até"><input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        <button
          className={btnGhost}
          onClick={() =>
            downloadCSV("consultas-vitta.csv", [
              ["Código", "Data", "Hora", "Paciente", "Tratamento", "Profissional", "Consultório", "Status", "Origem"],
              ...inPeriod.map((a) => [
                a.code, formatDateBR(a.date), minToTime(a.startMin), a.patientName,
                ctx.treatmentName(a.treatmentId), ctx.proName(a.professionalId),
                ctx.chairName(a.chairId), STATUS_LABEL[a.status], a.source,
              ]),
            ])
          }
        >
          Exportar consultas (CSV)
        </button>
        <button
          className={btnGhost}
          onClick={() =>
            downloadCSV("pacientes-vitta.csv", [
              ["Paciente", "Telefone", "E-mail", "Convênio", "Alertas"],
              ...db.patients.map((p) => [
                p.name, p.phone, p.email,
                p.insuranceId ? db.insurances.find((i) => i.id === p.insuranceId)?.name ?? "" : "Particular",
                p.alerts,
              ]),
            ])
          }
        >
          Exportar pacientes (CSV)
        </button>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Consultas no período", String(inPeriod.length)],
          ["Comparecimento", `${attendance}%`],
          ["Faltas / cancelamentos", `${noShows.length} / ${cancelled.length}`],
          ["Orçamentos aprovados", `${plansApproved.length} de ${plansPresented.length} apresentados`],
        ].map(([label, value]) => (
          <div key={label} className={cardCls}>
            <p className="text-xs font-bold uppercase tracking-wide text-vitta-600">{label}</p>
            <p className="mt-1 text-2xl font-black text-vitta-950">{value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className={cardCls}>
          <h3 className="font-black text-vitta-950">Tratamentos mais procurados</h3>
          <div className="mt-3 space-y-2 text-sm">
            {byTreatment.length === 0 && <p className="text-vitta-700">Sem consultas no período.</p>}
            {byTreatment.map(([id, count]) => (
              <div key={id} className="flex justify-between gap-3 border-b border-vitta-50 pb-2">
                <span>{ctx.treatmentName(id)}</span>
                <strong>{count}</strong>
              </div>
            ))}
          </div>
        </section>
        <section className={cardCls}>
          <h3 className="font-black text-vitta-950">Agenda por profissional</h3>
          <div className="mt-3 space-y-2 text-sm">
            {byPro.length === 0 && <p className="text-vitta-700">Sem consultas no período.</p>}
            {byPro.map(([id, v]) => (
              <div key={id} className="flex justify-between gap-3 border-b border-vitta-50 pb-2">
                <span>{ctx.proName(id)}</span>
                <strong>{v.total} consultas · {Math.round(v.minutes / 60)}h</strong>
              </div>
            ))}
          </div>
        </section>
        <section className={cardCls}>
          <h3 className="font-black text-vitta-950">Recebimentos por forma</h3>
          <div className="mt-3 space-y-2 text-sm">
            {byMethod.length === 0 && <p className="text-vitta-700">Sem pagamentos no período.</p>}
            {byMethod.map(([method, total]) => (
              <div key={method} className="flex justify-between gap-3 border-b border-vitta-50 pb-2">
                <span>{method}</span>
                <strong>{money(total)}</strong>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-vitta-600">Valores operacionais da demonstração.</p>
        </section>
      </div>
    </div>
  );
}

/* ============================ CONFIGURAÇÕES ============================ */

export function Configuracoes(ctx: Ctx & { resetDemo: () => void }) {
  const { db, setDB, toast } = ctx;
  const s = db.settings;
  const patch = (p: Partial<DB["settings"]>) =>
    setDB((d) => ({ ...d, settings: { ...d.settings, ...p } }));

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className={cardCls}>
        <h2 className="text-lg font-black text-vitta-950">Dados da clínica</h2>
        <div className="mt-4 space-y-3">
          <Field label="Nome da clínica">
            <input className={inputCls} value={s.clinicName} onChange={(e) => patch({ clinicName: e.target.value })} />
          </Field>
          <Field label="WhatsApp da clínica (com DDI e DDD)">
            <input className={inputCls} value={s.whatsapp} onChange={(e) => patch({ whatsapp: onlyDigits(e.target.value) })} />
          </Field>
          <Field label="Endereço">
            <input className={inputCls} value={s.address} onChange={(e) => patch({ address: e.target.value })} />
          </Field>
          <Field label="Cidade/UF">
            <input className={inputCls} value={s.city} onChange={(e) => patch({ city: e.target.value })} />
          </Field>
          <label className="flex items-center gap-2 text-sm font-semibold text-vitta-900">
            <input
              type="checkbox"
              checked={s.onlineBookingEnabled}
              onChange={(e) => patch({ onlineBookingEnabled: e.target.checked })}
            />
            Agendamento online ativo no site
          </label>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Antecedência mín. (h)">
              <input type="number" min={0} className={inputCls} value={s.minAdvanceHours}
                onChange={(e) => patch({ minAdvanceHours: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="Janela online (dias)">
              <input type="number" min={1} max={90} className={inputCls} value={s.bookingWindowDays}
                onChange={(e) => patch({ bookingWindowDays: Number(e.target.value) || 30 })} />
            </Field>
            <Field label="Cancelar até (h antes)">
              <input type="number" min={0} className={inputCls} value={s.cancelAdvanceHours}
                onChange={(e) => patch({ cancelAdvanceHours: Number(e.target.value) || 0 })} />
            </Field>
          </div>
          <Field label="Texto-modelo do lembrete (WhatsApp)">
            <textarea
              className={inputCls} rows={3} value={s.reminderTemplate}
              onChange={(e) => patch({ reminderTemplate: e.target.value })}
            />
          </Field>
          <p className="text-xs text-vitta-600">
            Variáveis disponíveis: {"{paciente}"}, {"{tratamento}"}, {"{data}"}, {"{hora}"}.
          </p>
        </div>
      </section>

      <section className={cardCls}>
        <h2 className="text-lg font-black text-vitta-950">Horários de funcionamento</h2>
        <div className="mt-4 space-y-3">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => {
            const h = s.hours[d];
            const patchDay = (p: Partial<typeof h>) =>
              patch({ hours: { ...s.hours, [d]: { ...h, ...p } } });
            return (
              <div key={d} className="rounded-2xl border border-vitta-100 p-3">
                <label className="flex items-center justify-between gap-2 text-sm font-bold text-vitta-950">
                  {WEEKDAYS[d]}
                  <span className="flex items-center gap-2 font-semibold">
                    <input type="checkbox" checked={h.enabled} onChange={(e) => patchDay({ enabled: e.target.checked })} />
                    aberto
                  </span>
                </label>
                {h.enabled && (
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    <Field label="Abre"><input type="time" className={inputCls} value={h.open} onChange={(e) => patchDay({ open: e.target.value })} /></Field>
                    <Field label="Fecha"><input type="time" className={inputCls} value={h.close} onChange={(e) => patchDay({ close: e.target.value })} /></Field>
                    <Field label="Almoço início"><input type="time" className={inputCls} value={h.lunchStart} onChange={(e) => patchDay({ lunchStart: e.target.value })} /></Field>
                    <Field label="Almoço fim"><input type="time" className={inputCls} value={h.lunchEnd} onChange={(e) => patchDay({ lunchEnd: e.target.value })} /></Field>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className={cardCls + " lg:col-span-2"}>
        <h2 className="text-lg font-black text-vitta-950">Demonstração e produção</h2>
        <div className="mt-3 space-y-3 text-sm text-vitta-800">
          <p>
            Nesta demonstração, todos os dados são fictícios e ficam no navegador de cada
            visitante (localStorage), sem servidor e sem login real. O admin é aberto de
            propósito para o visitante do portfólio conseguir explorar o sistema.
          </p>
          <p>
            <strong>Para uma clínica real</strong>, o caminho é: banco de dados no servidor,
            login com perfis (recepção, dentista, administrador), autorização verificada no
            servidor em cada ação, registro de acessos e conformidade com a LGPD para dados
            de saúde. Nada disso deve ser substituído por esta sandbox.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <button className={btnGhost} onClick={ctx.resetDemo}>
              Restaurar dados da demonstração
            </button>
            <button
              className={btnGhost}
              onClick={() => toast("Configurações salvas automaticamente nesta sandbox.")}
            >
              Confirmar configurações salvas
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
