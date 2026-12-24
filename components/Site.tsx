"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import type { Appointment, DB } from "@/lib/types";
import {
  addDaysISO,
  appointmentCode,
  formatDateBR,
  formatDateLong,
  freeSlots,
  minToTime,
  money,
  onlyDigits,
  todayISO,
  uid,
  waLink,
  weekdayOf,
  WEEKDAYS,
  STATUS_LABEL,
  STATUS_COLOR,
} from "@/lib/utils";
import { Badge, btnGhost, btnPrimary, btnSmall, cardCls, DemoBanner, Empty, Field, inputCls, SectionTitle } from "./ui";
import {
  cancelRemoteAppointment,
  fetchRemoteAppointment,
  insertOnlineAppointment,
  insertWaitlistEntry,
  type RemoteAppointment,
} from "@/lib/supabase-booking";

type SetDB = (updater: (db: DB) => DB) => void;

const HERO_IMG =
  "https://images.unsplash.com/photo-1588776814546-1ffcf47267a5?q=80&w=1600&auto=format&fit=crop";
const CLINIC_IMGS = [
  {
    src: "https://images.unsplash.com/photo-1629909614456-6b1c5c94cecc?q=80&w=1000&auto=format&fit=crop",
    alt: "Sala de espera clara de clínica odontológica, com sofás verde-azulados e balcão de recepção",
    label: "Recepção acolhedora",
  },
  {
    src: "https://images.unsplash.com/photo-1606811841689-23dfddce3e95?q=80&w=1000&auto=format&fit=crop",
    alt: "Atendimento odontológico em consultório moderno",
    label: "Consultórios equipados",
  },
  {
    src: "https://images.unsplash.com/photo-1598256989800-fe5f95da9787?q=80&w=1000&auto=format&fit=crop",
    alt: "Sala de espera clara e organizada de clínica",
    label: "Estrutura pensada para o paciente",
  },
];

const FAQ = [
  {
    q: "Vai doer?",
    a: "A gente explica cada etapa antes de fazer e adapta o ritmo ao seu conforto, incluindo anestesia quando indicada. Se você tem medo de dentista, conte no agendamento — isso muda a forma como conduzimos a consulta.",
  },
  {
    q: "Quanto custa? Vou saber o preço antes?",
    a: "Na avaliação você recebe o plano de tratamento e o orçamento por escrito, com opções e parcelamento, antes de qualquer procedimento. Nada começa sem você aprovar.",
  },
  {
    q: "Vocês atendem convênio?",
    a: "Trabalhamos com os convênios listados nesta página (nesta demonstração, convênios fictícios). A cobertura varia por tratamento — a recepção confirma a elegibilidade antes da consulta.",
  },
  {
    q: "Posso parcelar o tratamento?",
    a: "Sim. Planos de tratamento podem ser parcelados e você acompanha as parcelas com a clínica. As condições são apresentadas junto do orçamento, sem surpresa depois.",
  },
  {
    q: "Tenho medo de dentista. E agora?",
    a: "Você não está sozinho nisso. Começamos com uma avaliação sem compromisso, no seu ritmo, e só avançamos quando você se sentir seguro. Sinalize na pré-consulta para prepararmos o atendimento.",
  },
  {
    q: "Quanto tempo demora o tratamento?",
    a: "Depende do caso: uma limpeza é uma visita; implante e ortodontia são por etapas programadas. Na avaliação você sai com a previsão de prazos do seu plano.",
  },
];

export default function Site({
  db,
  setDB,
  goAdmin,
  toast,
}: {
  db: DB;
  setDB: SetDB;
  goAdmin: () => void;
  toast: (msg: string) => void;
}) {
  const [view, setView] = useState<"home" | "agendar" | "gerenciar">("home");
  const treatments = db.treatments.filter((t) => t.active);
  const professionals = db.professionals.filter((p) => p.active);
  const insurances = db.insurances.filter((i) => i.active);

  const scrollTo = (id: string) => {
    setView("home");
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }), 50);
  };

  return (
    <div className="min-h-screen bg-areia-50 text-vitta-950">
      <header className="sticky top-0 z-40 border-b border-vitta-100 bg-white/92 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <button onClick={() => setView("home")} className="text-left">
            <span className="text-xl font-black tracking-tight text-vitta-900">
              Vitta<span className="text-vitta-500"> Odontologia</span>
            </span>
            <span className="block text-[10px] font-bold uppercase tracking-[0.24em] text-vitta-600">
              Clínica demonstrativa · {db.settings.city}
            </span>
          </button>
          <nav className="hidden items-center gap-5 text-sm font-semibold text-vitta-800 md:flex">
            <button onClick={() => scrollTo("tratamentos")} className="hover:text-vitta-600">Tratamentos</button>
            <button onClick={() => scrollTo("primeira-consulta")} className="hover:text-vitta-600">Primeira consulta</button>
            <button onClick={() => scrollTo("estrutura")} className="hover:text-vitta-600">Estrutura</button>
            <button onClick={() => scrollTo("faq")} className="hover:text-vitta-600">Dúvidas</button>
            <button onClick={() => setView("gerenciar")} className="hover:text-vitta-600">Minha consulta</button>
          </nav>
          <div className="flex items-center gap-2">
            <button onClick={goAdmin} className={btnGhost + " hidden sm:inline-flex"}>
              Área da clínica (demo)
            </button>
            <button onClick={() => setView("agendar")} className={btnPrimary}>
              Agendar avaliação
            </button>
          </div>
        </div>
      </header>

      {view === "agendar" && (
        <Booking db={db} setDB={setDB} toast={toast} back={() => setView("home")} goManage={() => setView("gerenciar")} />
      )}
      {view === "gerenciar" && (
        <Manage db={db} setDB={setDB} toast={toast} back={() => setView("home")} />
      )}

      {view === "home" && (
        <main>
          {/* HERO */}
          <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-14 pt-10 lg:grid-cols-2">
            <div>
              <Badge>Agendamento online com horários reais da agenda</Badge>
              <h1 className="mt-4 text-4xl font-black leading-[1.05] text-vitta-950 sm:text-5xl">
                Cuidar do sorriso sem medo, <span className="text-vitta-600">no seu ritmo</span>.
              </h1>
              <p className="mt-5 max-w-xl text-lg text-vitta-800/85">
                Avaliação explicada passo a passo, orçamento por escrito antes de começar e
                agendamento pelo celular em menos de um minuto — sem precisar ligar.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <button onClick={() => setView("agendar")} className={btnPrimary + " px-7 py-3.5 text-base"}>
                  Agendar avaliação
                </button>
                <a
                  className={btnGhost + " px-6 py-3.5 text-base"}
                  href={waLink(db.settings.whatsapp, "Olá, Vitta Odontologia! Quero agendar uma avaliação. (mensagem de demonstração)")}
                  target="_blank"
                  rel="noreferrer"
                >
                  Chamar no WhatsApp
                </a>
              </div>
              <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm text-vitta-800">
                <span><strong>Seg a sex</strong> · 8h às 18h</span>
                <span><strong>Sábado</strong> · 8h às 12h</span>
                <span>Orçamento antes de começar</span>
              </div>
              <div className="mt-6">
                <DemoBanner compact />
              </div>
            </div>
            <div className="relative overflow-hidden rounded-[2rem] shadow-soft">
              <Image
                src={HERO_IMG}
                alt="Dentista atendendo paciente em consultório claro e moderno"
                width={1200}
                height={900}
                className="h-full w-full object-cover"
                priority
              />
            </div>
          </section>

          {/* TRATAMENTOS */}
          <section id="tratamentos" className="bg-white py-16">
            <div className="mx-auto max-w-6xl px-4">
              <SectionTitle
                eyebrow="Tratamentos"
                title="O que a gente resolve por você"
                sub="Cada tratamento com duração estimada e valor de referência. O preço fechado vem no orçamento da avaliação — sem surpresa."
              />
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {treatments.map((t) => (
                  <article key={t.id} className={cardCls + " flex flex-col"}>
                    <Badge tone="bg-areia-100 text-vitta-800">{t.category}</Badge>
                    <h3 className="mt-3 text-lg font-black text-vitta-950">{t.name}</h3>
                    <p className="mt-2 flex-1 text-sm text-vitta-800/85">{t.benefit}</p>
                    <p className="mt-3 text-sm text-vitta-700">
                      ⏱ {t.durationMin} min
                      {t.priceFrom > 0 ? <> · a partir de <strong>{money(t.priceFrom)}</strong></> : <> · orçamento na avaliação</>}
                    </p>
                    <button
                      className={btnGhost + " mt-4 self-start"}
                      onClick={() => setView("agendar")}
                      disabled={!db.settings.onlineBookingEnabled || !t.onlineBooking}
                    >
                      Agendar este tratamento
                    </button>
                  </article>
                ))}
              </div>
            </div>
          </section>

          {/* PRIMEIRA CONSULTA */}
          <section id="primeira-consulta" className="py-16">
            <div className="mx-auto max-w-6xl px-4">
              <SectionTitle
                eyebrow="Primeira consulta"
                title="Como é a sua avaliação"
                sub="Sem compromisso de fechar tratamento na hora. Você entende, decide em casa e volta quando quiser."
              />
              <div className="grid gap-5 md:grid-cols-4">
                {[
                  ["1", "Você agenda online", "Escolhe tratamento, profissional e horário livre da agenda, direto do celular."],
                  ["2", "A gente te recebe", "Conversa sobre suas queixas, medo e expectativas — sem pressa e sem julgamento."],
                  ["3", "Exame e plano", "Avaliação clínica e plano de tratamento explicado dente a dente, quando aplicável."],
                  ["4", "Orçamento por escrito", "Valores, prazos e parcelamento claros. Você aprova só o que fizer sentido."],
                ].map(([n, title, text]) => (
                  <div key={n} className={cardCls}>
                    <div className="grid h-11 w-11 place-items-center rounded-full bg-vitta-600 font-black text-white">{n}</div>
                    <h3 className="mt-4 font-black text-vitta-950">{title}</h3>
                    <p className="mt-2 text-sm text-vitta-800/85">{text}</p>
                  </div>
                ))}
              </div>

              <div className="mt-10 grid gap-5 md:grid-cols-3">
                {[
                  ["Orçamento antes de começar", "Nenhum procedimento começa sem você aprovar o plano e os valores."],
                  ["Lembrete e retorno programados", "Confirmação e lembrete no WhatsApp, e a gente te chama no retorno preventivo."],
                  ["Convênio ou particular", "Atendemos os convênios listados e também particular, com parcelamento do plano."],
                ].map(([title, text]) => (
                  <div key={title} className="rounded-3xl bg-vitta-800 p-6 text-white">
                    <h3 className="font-black">{title}</h3>
                    <p className="mt-2 text-sm text-vitta-100">{text}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ESTRUTURA + EQUIPE */}
          <section id="estrutura" className="bg-white py-16">
            <div className="mx-auto max-w-6xl px-4">
              <SectionTitle
                eyebrow="Estrutura e equipe"
                title="Uma clínica pensada para você relaxar"
                sub="Profissionais fictícios nesta demonstração — numa clínica real, aqui entrariam nome, especialidade e registro profissional verdadeiros."
              />
              <div className="grid gap-5 md:grid-cols-3">
                {CLINIC_IMGS.map((img) => (
                  <figure key={img.label} className="overflow-hidden rounded-3xl shadow-soft">
                    <Image src={img.src} alt={img.alt} width={800} height={560} className="h-52 w-full object-cover" />
                    <figcaption className="bg-vitta-50 px-5 py-3 text-sm font-bold text-vitta-900">{img.label}</figcaption>
                  </figure>
                ))}
              </div>
              <div className="mt-8 grid gap-5 md:grid-cols-3">
                {professionals.map((p) => (
                  <div key={p.id} className={cardCls + " flex items-start gap-4"}>
                    <div
                      className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl font-black text-white"
                      style={{ background: p.color }}
                      aria-hidden
                    >
                      {p.name.replace(/^(Dra?\.|Dra)\s*/i, "").slice(0, 1)}
                    </div>
                    <div>
                      <h3 className="font-black text-vitta-950">{p.name}</h3>
                      <p className="text-sm text-vitta-700">{p.specialty}</p>
                      <p className="mt-1 text-xs text-vitta-600">
                        {p.workDays.map((d) => WEEKDAYS[d].slice(0, 3)).join(" · ")}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              {insurances.length > 0 && (
                <div className="mt-8 rounded-3xl bg-areia-100 p-6">
                  <h3 className="font-black text-vitta-950">Convênios atendidos (demonstração)</h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {insurances.map((i) => (
                      <Badge key={i.id} tone="bg-white text-vitta-800">{i.name}</Badge>
                    ))}
                  </div>
                  <p className="mt-3 text-sm text-vitta-800">
                    A cobertura varia por tratamento. A recepção confirma a elegibilidade antes da consulta.
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* FAQ */}
          <section id="faq" className="py-16">
            <div className="mx-auto max-w-3xl px-4">
              <SectionTitle eyebrow="Dúvidas frequentes" title="Antes de agendar" />
              <div className="space-y-3">
                {FAQ.map((f) => (
                  <details key={f.q} className="rounded-2xl border border-vitta-100 bg-white px-5 py-4 shadow-soft">
                    <summary className="cursor-pointer font-bold text-vitta-950">{f.q}</summary>
                    <p className="mt-2 text-sm text-vitta-800/90">{f.a}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>

          {/* LOCAL */}
          <section className="bg-vitta-900 py-14 text-white">
            <div className="mx-auto grid max-w-6xl gap-8 px-4 md:grid-cols-2">
              <div>
                <h2 className="text-3xl font-black">Onde estamos</h2>
                <p className="mt-3 text-vitta-100">
                  {db.settings.address}
                  <br />
                  {db.settings.city}
                </p>
                <ul className="mt-5 space-y-1.5 text-sm text-vitta-100">
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                    const h = db.settings.hours[d];
                    return (
                      <li key={d} className="flex justify-between gap-4 border-b border-white/10 pb-1.5">
                        <span>{WEEKDAYS[d]}</span>
                        <span>{h?.enabled ? `${h.open} às ${h.close}` : "Fechado"}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="rounded-3xl bg-white/10 p-6">
                <h3 className="text-xl font-black">Pronto para cuidar do sorriso?</h3>
                <p className="mt-2 text-sm text-vitta-100">
                  Agende a avaliação online e receba o código da consulta na hora. Dá para
                  remarcar ou cancelar depois, sem precisar ligar.
                </p>
                <button onClick={() => setView("agendar")} className={btnPrimary + " mt-5 bg-areia-200 text-vitta-950 hover:bg-areia-100"}>
                  Agendar avaliação
                </button>
                <button onClick={() => setView("gerenciar")} className="mt-3 block text-sm font-semibold text-vitta-100 underline">
                  Já tenho consulta — gerenciar com meu código
                </button>
              </div>
            </div>
          </section>
        </main>
      )}

      <footer className="border-t border-vitta-100 bg-white py-8 pb-28 md:pb-8">
        <div className="mx-auto max-w-6xl space-y-4 px-4 text-sm text-vitta-800">
          <p>
            <strong className="text-vitta-950">{db.settings.clinicName}</strong> · {db.settings.city} ·
            Agendamento online e pelo WhatsApp
          </p>
          <DemoBanner />
          <button onClick={goAdmin} className="font-semibold text-vitta-700 underline">
            Entrar na área da clínica (demonstração)
          </button>
        </div>
      </footer>

      {/* CTA fixo mobile */}
      {view === "home" && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-vitta-100 bg-white/95 p-3 backdrop-blur md:hidden">
          <button onClick={() => setView("agendar")} className={btnPrimary + " w-full py-3.5 text-base"}>
            Agendar avaliação
          </button>
        </div>
      )}
    </div>
  );
}

/* ============================ AGENDAMENTO ============================ */

function Booking({
  db,
  setDB,
  toast,
  back,
  goManage,
}: {
  db: DB;
  setDB: SetDB;
  toast: (m: string) => void;
  back: () => void;
  goManage: () => void;
}) {
  const treatments = db.treatments.filter((t) => t.active && t.onlineBooking);
  const [step, setStep] = useState(1);
  const [treatmentId, setTreatmentId] = useState(treatments[0]?.id ?? "");
  const [professionalId, setProfessionalId] = useState<string>("any");
  const [date, setDate] = useState(todayISO());
  const [slot, setSlot] = useState<{ startMin: number; professionalId: string } | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [firstVisit, setFirstVisit] = useState(true);
  const [insuranceId, setInsuranceId] = useState<string>("");
  const [reason, setReason] = useState("");
  const [pre, setPre] = useState({ allergies: "", medications: "", conditions: "", anxiety: "", consent: false });
  const [showPre, setShowPre] = useState(false);
  const [done, setDone] = useState<Appointment | null>(null);
  const [error, setError] = useState("");
  const [errorWa, setErrorWa] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [waitName, setWaitName] = useState("");
  const [waitPhone, setWaitPhone] = useState("");
  const [waitPeriod, setWaitPeriod] = useState<"manha" | "tarde" | "qualquer">("qualquer");

  const treatment = treatments.find((t) => t.id === treatmentId);
  const eligiblePros = db.professionals.filter(
    (p) => p.active && treatment?.professionalIds.includes(p.id)
  );

  const slotOptions = useMemo(() => {
    if (!treatment) return [] as Array<{ startMin: number; professionalId: string }>;
    const pros =
      professionalId === "any" ? eligiblePros : eligiblePros.filter((p) => p.id === professionalId);
    const map = new Map<number, string>();
    for (const p of pros) {
      for (const s of freeSlots(db, p, treatment, date)) {
        if (!map.has(s)) map.set(s, p.id);
      }
    }
    return [...map.entries()]
      .map(([startMin, pid]) => ({ startMin, professionalId: pid }))
      .sort((a, b) => a.startMin - b.startMin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, treatmentId, professionalId, date]);

  const dates = useMemo(
    () =>
      Array.from(
        { length: Math.max(1, Math.min(60, db.settings.bookingWindowDays)) },
        (_, i) => addDaysISO(todayISO(), i)
      ),
    [db.settings.bookingWindowDays]
  );

  const confirm = async () => {
    if (submitting) return;
    setError("");
    setErrorWa(false);
    if (!treatment || !slot) return setError("Escolha tratamento, data e horário.");
    if (name.trim().length < 3) return setError("Informe seu nome completo.");
    if (onlyDigits(phone).length < 10) return setError("Informe um telefone/WhatsApp válido com DDD.");
    if (showPre && !pre.consent)
      return setError("Para enviar a pré-consulta, confirme o consentimento — ou feche a pré-consulta e agende sem ela.");
    if (!db.settings.onlineBookingEnabled)
      return setError("O agendamento online está pausado no momento. Chame a clínica no WhatsApp.");

    // Revalida disponibilidade no momento de salvar (sem overbooking).
    const pro = db.professionals.find((p) => p.id === slot.professionalId);
    if (!pro || !freeSlots(db, pro, treatment, date).includes(slot.startMin)) {
      setSlot(null);
      setStep(2);
      return setError("Esse horário acabou de ser ocupado. Escolha outro, por favor.");
    }

    const appt: Appointment = {
      id: uid(),
      code: appointmentCode(),
      patientId: null,
      patientName: name.trim(),
      phone: onlyDigits(phone),
      treatmentId: treatment.id,
      professionalId: pro.id,
      chairId: pro.chairId,
      date,
      startMin: slot.startMin,
      durationMin: treatment.durationMin,
      status: "agendada",
      source: "online",
      insuranceId: insuranceId || null,
      firstVisit,
      reason: reason.trim(),
      preConsult: showPre ? pre : null,
      createdAt: todayISO(),
    };

    // Grava primeiro no banco da clínica (vitta_appointments). Só reflete
    // localmente depois da resposta OK — sem fingir sucesso offline/conflito.
    setSubmitting(true);
    const result = await insertOnlineAppointment(appt, appointmentCode);
    setSubmitting(false);
    if (!result.ok) {
      if (result.kind === "conflict") {
        setSlot(null);
        setStep(2);
      }
      setErrorWa(result.kind !== "conflict");
      return setError(result.message);
    }
    const saved: Appointment = { ...appt, code: result.code, savedOnline: true };

    setDB((d) => {
      const existing = d.patients.find((p) => onlyDigits(p.phone) === saved.phone);
      const patientId = existing?.id ?? uid();
      const patients = existing
        ? d.patients
        : [
            ...d.patients,
            {
              id: patientId,
              name: saved.patientName,
              phone: saved.phone,
              email: "",
              insuranceId: saved.insuranceId,
              notes: "Paciente criado pelo agendamento online (demo).",
              alerts: "",
              createdAt: todayISO(),
            },
          ];
      return { ...d, patients, appointments: [...d.appointments, { ...saved, patientId }] };
    });
    setDone(saved);
    toast("Consulta agendada com sucesso.");
  };

  const joinWaitlist = async () => {
    if (submitting) return;
    setError("");
    setErrorWa(false);
    if (waitName.trim().length < 3 || onlyDigits(waitPhone).length < 10) {
      setError("Para entrar na lista de espera, informe nome e WhatsApp válido.");
      return;
    }
    const entry = {
      id: uid(),
      name: waitName.trim(),
      phone: onlyDigits(waitPhone),
      treatmentId,
      professionalId: professionalId === "any" ? null : professionalId,
      preferredDate: date,
      period: waitPeriod,
      status: "aguardando" as const,
      createdAt: todayISO(),
    };
    setSubmitting(true);
    const result = await insertWaitlistEntry(entry);
    setSubmitting(false);
    if (!result.ok) {
      setErrorWa(true);
      return setError(result.message.replace("Sua consulta NÃO foi agendada", "Você NÃO entrou na lista de espera"));
    }
    setDB((d) => ({ ...d, waitlist: [...d.waitlist, entry] }));
    toast("Você entrou na lista de espera. A clínica te chama se liberar horário.");
    setWaitName("");
    setWaitPhone("");
  };

  if (done) {
    const pro = db.professionals.find((p) => p.id === done.professionalId);
    const msg = `Olá, Vitta Odontologia! Agendei online: ${treatment?.name} no dia ${formatDateBR(done.date)} às ${minToTime(done.startMin)} com ${pro?.name}. Meu código é ${done.code}. (demonstração)`;
    return (
      <main className="mx-auto max-w-2xl px-4 py-12">
        <div className={cardCls + " text-center"}>
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-vitta-100 text-3xl">✓</div>
          <h1 className="mt-4 text-3xl font-black text-vitta-950">Consulta agendada!</h1>
          <p className="mt-2 text-vitta-800">
            Guarde seu código: <strong className="text-xl text-vitta-700">{done.code}</strong>
          </p>
          <div className="mx-auto mt-6 max-w-md space-y-2 rounded-2xl bg-vitta-50 p-5 text-left text-sm">
            <p><strong>Tratamento:</strong> {treatment?.name}</p>
            <p><strong>Profissional:</strong> {pro?.name}</p>
            <p><strong>Quando:</strong> {formatDateLong(done.date)} às {minToTime(done.startMin)}</p>
            <p><strong>Onde:</strong> {db.settings.address} — {db.settings.city}</p>
            {treatment?.preCare && <p><strong>Antes da consulta:</strong> {treatment.preCare}</p>}
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a className={btnPrimary} href={waLink(db.settings.whatsapp, msg)} target="_blank" rel="noreferrer">
              Confirmar pelo WhatsApp
            </a>
            <button className={btnGhost} onClick={goManage}>Gerenciar minha consulta</button>
            <button className={btnGhost} onClick={back}>Voltar ao site</button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <button onClick={back} className="text-sm font-bold text-vitta-700">← Voltar</button>
      <h1 className="mt-3 text-3xl font-black text-vitta-950">Agendar consulta</h1>
      <p className="mt-1 text-sm text-vitta-700">
        Horários livres de verdade, direto da agenda da clínica. Demonstração — não use dado real de saúde.
      </p>

      <ol className="mt-6 flex flex-wrap gap-2 text-xs font-bold">
        {["Tratamento e profissional", "Data e horário", "Seus dados", "Revisar"].map((label, i) => (
          <li
            key={label}
            className={`rounded-full px-3 py-1.5 ${step === i + 1 ? "bg-vitta-600 text-white" : "bg-white text-vitta-700 border border-vitta-100"}`}
          >
            {i + 1}. {label}
          </li>
        ))}
      </ol>

      {error && (
        <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700" role="alert">
          {error}
          {errorWa && (
            <a
              className="mt-2 block font-black text-vitta-800 underline"
              href={waLink(db.settings.whatsapp, "Olá, Vitta Odontologia! Tentei agendar online e não consegui. Podem me ajudar? (demonstração)")}
              target="_blank"
              rel="noreferrer"
            >
              Chamar a clínica no WhatsApp
            </a>
          )}
        </div>
      )}

      <div className={cardCls + " mt-6"}>
        {step === 1 && (
          <div className="space-y-5">
            <Field label="Tratamento">
              <select className={inputCls} value={treatmentId} onChange={(e) => { setTreatmentId(e.target.value); setSlot(null); }}>
                {treatments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {t.durationMin} min{t.priceFrom > 0 ? ` · a partir de ${money(t.priceFrom)}` : ""}
                  </option>
                ))}
              </select>
            </Field>
            {treatment && <p className="text-sm text-vitta-800">{treatment.benefit}</p>}
            <Field label="Profissional">
              <select className={inputCls} value={professionalId} onChange={(e) => { setProfessionalId(e.target.value); setSlot(null); }}>
                <option value="any">Primeiro disponível</option>
                {eligiblePros.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} — {p.specialty}</option>
                ))}
              </select>
            </Field>
            <button className={btnPrimary} onClick={() => setStep(2)} disabled={!treatment}>
              Ver horários livres
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wide text-vitta-700">Data</span>
              <div className="flex gap-2 overflow-x-auto pb-2">
                {dates.map((d) => {
                  const closed = !db.settings.hours[weekdayOf(d)]?.enabled;
                  return (
                    <button
                      key={d}
                      disabled={closed}
                      onClick={() => { setDate(d); setSlot(null); }}
                      className={`shrink-0 rounded-2xl border px-3.5 py-2.5 text-center text-sm font-bold ${
                        date === d
                          ? "border-vitta-600 bg-vitta-600 text-white"
                          : "border-vitta-200 bg-white text-vitta-800"
                      } disabled:opacity-35`}
                    >
                      <span className="block text-[11px] uppercase">{WEEKDAYS[weekdayOf(d)].slice(0, 3)}</span>
                      {formatDateBR(d).slice(0, 5)}
                      {closed && <span className="block text-[10px]">fechado</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wide text-vitta-700">
                Horários livres em {formatDateLong(date)}
              </span>
              {slotOptions.length === 0 ? (
                <div className="space-y-4">
                  <Empty
                    title="Sem horário livre neste dia"
                    hint="Tente outra data ou entre na lista de espera que a clínica te chama se liberar."
                  />
                  <div className="grid gap-3 rounded-2xl bg-vitta-50 p-4 sm:grid-cols-2">
                    <Field label="Seu nome (lista de espera)">
                      <input className={inputCls} value={waitName} onChange={(e) => setWaitName(e.target.value)} placeholder="Nome completo" />
                    </Field>
                    <Field label="WhatsApp">
                      <input className={inputCls} value={waitPhone} onChange={(e) => setWaitPhone(e.target.value)} placeholder="(44) 99999-0000" inputMode="tel" />
                    </Field>
                    <Field label="Período preferido">
                      <select className={inputCls} value={waitPeriod} onChange={(e) => setWaitPeriod(e.target.value as typeof waitPeriod)}>
                        <option value="qualquer">Qualquer</option>
                        <option value="manha">Manhã</option>
                        <option value="tarde">Tarde</option>
                      </select>
                    </Field>
                    <div className="flex items-end">
                      <button className={btnGhost + " w-full"} onClick={joinWaitlist} disabled={submitting}>
                        {submitting ? "Enviando…" : "Entrar na lista de espera"}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {slotOptions.map((s) => (
                    <button
                      key={s.startMin}
                      onClick={() => setSlot(s)}
                      className={`rounded-xl border py-2.5 text-sm font-bold ${
                        slot?.startMin === s.startMin
                          ? "border-vitta-600 bg-vitta-600 text-white"
                          : "border-vitta-200 bg-white text-vitta-800 hover:border-vitta-400"
                      }`}
                    >
                      {minToTime(s.startMin)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <button className={btnGhost} onClick={() => setStep(1)}>Voltar</button>
              <button className={btnPrimary} disabled={!slot} onClick={() => setStep(3)}>Continuar</button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nome completo">
                <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Seu nome" />
              </Field>
              <Field label="Telefone / WhatsApp">
                <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" inputMode="tel" placeholder="(44) 99999-0000" />
              </Field>
              <Field label="É sua primeira vez aqui?">
                <select className={inputCls} value={firstVisit ? "sim" : "nao"} onChange={(e) => setFirstVisit(e.target.value === "sim")}>
                  <option value="sim">Sim, primeira consulta</option>
                  <option value="nao">Não, já sou paciente</option>
                </select>
              </Field>
              <Field label="Convênio">
                <select className={inputCls} value={insuranceId} onChange={(e) => setInsuranceId(e.target.value)}>
                  <option value="">Particular</option>
                  {db.insurances.filter((i) => i.active).map((i) => (
                    <option key={i.id} value={i.id}>{i.name}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Motivo da consulta (opcional, resumido)">
              <input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: dor no dente do fundo / quero avaliar aparelho" />
            </Field>

            <div className="rounded-2xl border border-vitta-100 bg-vitta-50 p-4">
              <button className="font-bold text-vitta-800" onClick={() => setShowPre((v) => !v)}>
                {showPre ? "−" : "+"} Pré-consulta opcional (ajuda a clínica a se preparar)
              </button>
              {showPre && (
                <div className="mt-4 space-y-3">
                  <p className="text-xs font-semibold text-amber-800">
                    Demonstração: não insira dado real de saúde. Numa clínica real, estes dados
                    ficariam em ambiente protegido, com consentimento e regras da LGPD.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Alergias conhecidas">
                      <input className={inputCls} value={pre.allergies} onChange={(e) => setPre({ ...pre, allergies: e.target.value })} placeholder="Ex.: nenhuma / dipirona" />
                    </Field>
                    <Field label="Medicamentos de uso contínuo">
                      <input className={inputCls} value={pre.medications} onChange={(e) => setPre({ ...pre, medications: e.target.value })} placeholder="Ex.: nenhum" />
                    </Field>
                    <Field label="Condições relevantes">
                      <input className={inputCls} value={pre.conditions} onChange={(e) => setPre({ ...pre, conditions: e.target.value })} placeholder="Ex.: pressão alta, diabetes" />
                    </Field>
                    <Field label="Medo ou ansiedade com dentista">
                      <select className={inputCls} value={pre.anxiety} onChange={(e) => setPre({ ...pre, anxiety: e.target.value })}>
                        <option value="">Prefiro não dizer</option>
                        <option value="tranquilo">Tranquilo(a)</option>
                        <option value="um-pouco">Um pouco ansioso(a)</option>
                        <option value="muito">Muito ansioso(a) — ir com calma</option>
                      </select>
                    </Field>
                  </div>
                  <label className="flex items-start gap-2 text-sm text-vitta-900">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={pre.consent}
                      onChange={(e) => setPre({ ...pre, consent: e.target.checked })}
                    />
                    Autorizo o uso destas informações apenas para preparar meu atendimento (demonstração).
                  </label>
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <button className={btnGhost} onClick={() => setStep(2)}>Voltar</button>
              <button className={btnPrimary} onClick={() => setStep(4)}>Revisar agendamento</button>
            </div>
          </div>
        )}

        {step === 4 && treatment && slot && (
          <div className="space-y-5">
            <div className="space-y-2 rounded-2xl bg-vitta-50 p-5 text-sm">
              <p><strong>Tratamento:</strong> {treatment.name} ({treatment.durationMin} min)</p>
              <p>
                <strong>Profissional:</strong>{" "}
                {db.professionals.find((p) => p.id === slot.professionalId)?.name}
              </p>
              <p><strong>Quando:</strong> {formatDateLong(date)} às {minToTime(slot.startMin)}</p>
              <p><strong>Paciente:</strong> {name || "—"} · {phone || "—"}</p>
              <p>
                <strong>Atendimento:</strong>{" "}
                {insuranceId ? db.insurances.find((i) => i.id === insuranceId)?.name : "Particular"}
                {firstVisit ? " · primeira consulta" : " · retorno"}
              </p>
              {treatment.priceFrom > 0 && (
                <p><strong>Valor de referência:</strong> a partir de {money(treatment.priceFrom)} (fechado no orçamento)</p>
              )}
            </div>
            <div className="flex flex-wrap gap-3">
              <button className={btnGhost} onClick={() => setStep(3)}>Voltar</button>
              <button className={btnPrimary} onClick={confirm} disabled={submitting}>
                {submitting ? "Confirmando na agenda…" : "Confirmar agendamento"}
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

/* ============================ GERENCIAR CONSULTA ============================ */

function Manage({
  db,
  setDB,
  toast,
  back,
}: {
  db: DB;
  setDB: SetDB;
  toast: (m: string) => void;
  back: () => void;
}) {
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [foundId, setFoundId] = useState<string | null>(null);
  const [remote, setRemote] = useState<RemoteAppointment | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [newDate, setNewDate] = useState(todayISO());
  const [rescheduling, setRescheduling] = useState(false);

  const appt = db.appointments.find((a) => a.id === foundId) ?? null;
  const treatment = appt ? db.treatments.find((t) => t.id === appt.treatmentId) : null;
  const pro = appt ? db.professionals.find((p) => p.id === appt.professionalId) : null;
  const remoteTreatment = remote ? db.treatments.find((t) => t.id === remote.treatmentId) : null;
  const remotePro = remote ? db.professionals.find((p) => p.id === remote.professionalId) : null;

  const lookup = async () => {
    if (busy) return;
    setError("");
    setRemote(null);
    const found = db.appointments.find(
      (a) =>
        a.code.toUpperCase() === code.trim().toUpperCase() &&
        onlyDigits(a.phone) === onlyDigits(phone)
    );
    if (found) {
      setFoundId(found.id);
      setNewDate(found.date >= todayISO() ? found.date : todayISO());
      return;
    }
    // Não está nesta sandbox (ex.: agendou em outro aparelho): consulta o
    // banco pela RPC com código + telefone, sem ler a tabela direto.
    setFoundId(null);
    setBusy(true);
    try {
      const fromDb = await fetchRemoteAppointment(code, phone);
      if (!fromDb) {
        setError("Não encontramos consulta com esse código e telefone. Confira e tente de novo.");
        return;
      }
      setRemote(fromDb);
    } catch {
      setError("Não foi possível consultar agora (sem conexão com o sistema da clínica). Tente de novo em instantes ou chame a clínica no WhatsApp.");
    } finally {
      setBusy(false);
    }
  };

  const cancelRemote = async () => {
    if (!remote || busy) return;
    setError("");
    setBusy(true);
    try {
      const cancelled = await cancelRemoteAppointment(remote.code, phone);
      if (!cancelled) {
        setError("Essa consulta não pôde ser cancelada online (talvez já encerrada ou muito perto do horário). Fale com a clínica no WhatsApp.");
        return;
      }
      setRemote({ ...remote, status: "cancelada" });
      toast("Consulta cancelada. O horário foi liberado na agenda.");
    } catch {
      setError("Não foi possível cancelar agora (sem conexão com o sistema da clínica). Sua consulta continua marcada — tente de novo ou chame a clínica no WhatsApp.");
    } finally {
      setBusy(false);
    }
  };

  const canChange = useMemo(() => {
    if (!appt) return false;
    if (["cancelada", "concluida", "faltou"].includes(appt.status)) return false;
    const when = new Date(`${appt.date}T${minToTime(appt.startMin)}:00`);
    return when.getTime() - Date.now() >= db.settings.cancelAdvanceHours * 3600_000;
  }, [appt, db.settings.cancelAdvanceHours]);

  const cancel = async () => {
    if (!appt || busy) return;
    setError("");
    // Consulta gravada no banco: cancela lá primeiro (RPC código+telefone).
    // Se o banco não confirmar, não finge cancelamento local.
    if (appt.savedOnline) {
      setBusy(true);
      try {
        const cancelled = await cancelRemoteAppointment(appt.code, appt.phone);
        if (!cancelled) {
          setError("Essa consulta não pôde ser cancelada online (talvez já encerrada ou muito perto do horário). Fale com a clínica no WhatsApp.");
          return;
        }
      } catch {
        setError("Não foi possível cancelar agora (sem conexão com o sistema da clínica). Sua consulta continua marcada — tente de novo ou chame a clínica no WhatsApp.");
        return;
      } finally {
        setBusy(false);
      }
    }
    setDB((d) => ({
      ...d,
      appointments: d.appointments.map((a) =>
        a.id === appt.id ? { ...a, status: "cancelada" as const } : a
      ),
    }));
    toast("Consulta cancelada. O horário foi liberado na agenda.");
    setRescheduling(false);
  };

  const rescheduleSlots =
    appt && treatment && pro ? freeSlots(db, pro, treatment, newDate, appt.id) : [];

  const reschedule = (startMin: number) => {
    if (!appt) return;
    setDB((d) => ({
      ...d,
      appointments: d.appointments.map((a) =>
        a.id === appt.id ? { ...a, date: newDate, startMin, status: "agendada" as const } : a
      ),
    }));
    toast(`Consulta remarcada para ${formatDateBR(newDate)} às ${minToTime(startMin)}.`);
    setRescheduling(false);
  };

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <button onClick={back} className="text-sm font-bold text-vitta-700">← Voltar</button>
      <h1 className="mt-3 text-3xl font-black text-vitta-950">Minha consulta</h1>
      <p className="mt-1 text-sm text-vitta-700">
        Informe o código recebido no agendamento e seu telefone para ver, remarcar ou cancelar.
        Na demonstração, experimente o código <strong>VT-DEMO03</strong> com o telefone{" "}
        <strong>44988880004</strong>.
      </p>

      <div className={cardCls + " mt-6 space-y-4"}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Código da consulta">
            <input className={inputCls} value={code} onChange={(e) => setCode(e.target.value)} placeholder="VT-XXXXXX" />
          </Field>
          <Field label="Telefone / WhatsApp">
            <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(44) 99999-0000" inputMode="tel" />
          </Field>
        </div>
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700" role="alert">
            {error}
          </div>
        )}
        <button className={btnPrimary} onClick={lookup} disabled={busy}>
          {busy ? "Buscando…" : "Buscar minha consulta"}
        </button>
      </div>

      {appt && (
        <div className={cardCls + " mt-5 space-y-4"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-black text-vitta-950">{treatment?.name}</h2>
            <Badge tone={STATUS_COLOR[appt.status]}>{STATUS_LABEL[appt.status]}</Badge>
          </div>
          <div className="space-y-1.5 text-sm text-vitta-900">
            <p><strong>Código:</strong> {appt.code}</p>
            <p><strong>Paciente:</strong> {appt.patientName}</p>
            <p><strong>Profissional:</strong> {pro?.name}</p>
            <p><strong>Quando:</strong> {formatDateLong(appt.date)} às {minToTime(appt.startMin)}</p>
            {treatment?.preCare && <p><strong>Antes da consulta:</strong> {treatment.preCare}</p>}
          </div>

          {canChange ? (
            <div className="flex flex-wrap gap-3">
              {!appt.savedOnline && (
                <button className={btnGhost} onClick={() => setRescheduling((v) => !v)}>
                  Remarcar
                </button>
              )}
              <button
                className="inline-flex items-center justify-center rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-bold text-rose-700"
                onClick={cancel}
                disabled={busy}
              >
                {busy ? "Cancelando…" : "Cancelar consulta"}
              </button>
              <a
                className={btnSmall}
                target="_blank"
                rel="noreferrer"
                href={waLink(
                  db.settings.whatsapp,
                  `Olá, Vitta Odontologia! Sobre minha consulta ${appt.code} de ${formatDateBR(appt.date)} às ${minToTime(appt.startMin)}. (demonstração)`
                )}
              >
                Falar com a clínica no WhatsApp
              </a>
            </div>
          ) : (
            <p className="text-sm text-vitta-700">
              {["cancelada", "concluida", "faltou"].includes(appt.status)
                ? "Esta consulta já foi encerrada."
                : `Remarcação e cancelamento online até ${db.settings.cancelAdvanceHours}h antes. Depois disso, fale com a clínica no WhatsApp.`}
            </p>
          )}

          {appt.savedOnline && canChange && (
            <p className="text-sm text-vitta-700">
              Para remarcar esta consulta, cancele e agende de novo no horário desejado, ou fale com a clínica no WhatsApp.
            </p>
          )}

          {rescheduling && canChange && !appt.savedOnline && (
            <div className="space-y-3 rounded-2xl bg-vitta-50 p-4">
              <Field label="Nova data">
                <input
                  type="date"
                  className={inputCls}
                  value={newDate}
                  min={todayISO()}
                  onChange={(e) => setNewDate(e.target.value)}
                />
              </Field>
              {rescheduleSlots.length === 0 ? (
                <Empty title="Sem horário livre nesta data" hint="Escolha outro dia para remarcar." />
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {rescheduleSlots.map((s) => (
                    <button
                      key={s}
                      onClick={() => reschedule(s)}
                      className="rounded-xl border border-vitta-200 bg-white py-2.5 text-sm font-bold text-vitta-800 hover:border-vitta-500"
                    >
                      {minToTime(s)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {remote && !appt && (
        <div className={cardCls + " mt-5 space-y-4"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-black text-vitta-950">{remoteTreatment?.name ?? "Consulta"}</h2>
            <Badge tone={STATUS_COLOR[remote.status]}>{STATUS_LABEL[remote.status]}</Badge>
          </div>
          <div className="space-y-1.5 text-sm text-vitta-900">
            <p><strong>Código:</strong> {remote.code}</p>
            <p><strong>Paciente:</strong> {remote.patientName}</p>
            <p><strong>Profissional:</strong> {remotePro?.name ?? "—"}</p>
            <p><strong>Quando:</strong> {formatDateLong(remote.date)} às {minToTime(remote.startMin)}</p>
            {remoteTreatment?.preCare && <p><strong>Antes da consulta:</strong> {remoteTreatment.preCare}</p>}
          </div>
          {["agendada", "confirmada"].includes(remote.status) ? (
            <div className="flex flex-wrap gap-3">
              <button
                className="inline-flex items-center justify-center rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-bold text-rose-700"
                onClick={cancelRemote}
                disabled={busy}
              >
                {busy ? "Cancelando…" : "Cancelar consulta"}
              </button>
              <a
                className={btnSmall}
                target="_blank"
                rel="noreferrer"
                href={waLink(
                  db.settings.whatsapp,
                  `Olá, Vitta Odontologia! Sobre minha consulta ${remote.code} de ${formatDateBR(remote.date)} às ${minToTime(remote.startMin)}. (demonstração)`
                )}
              >
                Falar com a clínica no WhatsApp
              </a>
              <p className="w-full text-sm text-vitta-700">
                Para remarcar, cancele e agende de novo no horário desejado, ou fale com a clínica no WhatsApp.
              </p>
            </div>
          ) : (
            <p className="text-sm text-vitta-700">Esta consulta já foi encerrada.</p>
          )}
        </div>
      )}
    </main>
  );
}
