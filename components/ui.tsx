"use client";

import React from "react";

export const inputCls =
  "w-full rounded-xl border border-vitta-200 bg-white px-3.5 py-2.5 text-sm text-vitta-950 outline-none focus:border-vitta-500 focus:ring-2 focus:ring-vitta-100";
export const labelCls = "mb-1 block text-xs font-bold uppercase tracking-wide text-vitta-700";
export const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-full bg-vitta-600 px-5 py-2.5 text-sm font-bold text-white shadow-soft transition hover:bg-vitta-700 disabled:cursor-not-allowed disabled:opacity-50";
export const btnGhost =
  "inline-flex items-center justify-center gap-2 rounded-full border border-vitta-200 bg-white px-4 py-2 text-sm font-semibold text-vitta-800 transition hover:border-vitta-400 disabled:cursor-not-allowed disabled:opacity-50";
export const btnSmall =
  "inline-flex items-center justify-center gap-1 rounded-full border border-vitta-200 bg-white px-3 py-1.5 text-xs font-semibold text-vitta-800 transition hover:border-vitta-400 disabled:opacity-50";
export const cardCls = "rounded-3xl border border-vitta-100 bg-white p-5 shadow-soft";

export function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className={labelCls}>{label}</span>
      {children}
    </label>
  );
}

export function Badge({ children, tone = "bg-vitta-100 text-vitta-800" }: { children: React.ReactNode; tone?: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${tone}`}>
      {children}
    </span>
  );
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-vitta-200 bg-vitta-50 px-5 py-10 text-center">
      <p className="font-bold text-vitta-900">{title}</p>
      {hint && <p className="mt-1 text-sm text-vitta-700">{hint}</p>}
    </div>
  );
}

export function SectionTitle({
  eyebrow,
  title,
  sub,
}: {
  eyebrow: string;
  title: string;
  sub?: string;
}) {
  return (
    <div className="mb-8 max-w-2xl">
      <p className="text-xs font-black uppercase tracking-[0.22em] text-vitta-600">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-black leading-tight text-vitta-950 sm:text-4xl">{title}</h2>
      {sub && <p className="mt-3 text-vitta-800/80">{sub}</p>}
    </div>
  );
}

export function DemoBanner({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`border border-amber-300 bg-amber-50 text-amber-900 ${
        compact ? "rounded-2xl px-4 py-3 text-xs" : "rounded-3xl px-5 py-4 text-sm"
      }`}
      role="note"
    >
      <strong>Projeto demonstrativo.</strong> Clínica, profissionais e pacientes fictícios,
      criados para o portfólio de Gabriel Suenaga. Os dados ficam só no seu navegador
      (sandbox) — <strong>não insira dado real de saúde</strong> nesta demonstração.
    </div>
  );
}
