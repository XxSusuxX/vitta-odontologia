import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Vitta Odontologia — Clínica Odontológica em Douradina/PR (demonstração)",
  description:
    "Site e sistema demonstrativo de clínica odontológica: tratamentos, agendamento online com horários reais, agenda, pacientes, odontograma e orçamentos. Empresa e pacientes fictícios — projeto de portfólio de Gabriel Suenaga.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
