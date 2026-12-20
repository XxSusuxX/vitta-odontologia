"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DB } from "@/lib/types";
import { seedDB } from "@/lib/seed";
import Site from "@/components/Site";
import Admin from "@/components/Admin";

const STORAGE_KEY = "vitta-odontologia-demo-v1";

export default function Home() {
  const [db, setDbState] = useState<DB | null>(null);
  const [area, setArea] = useState<"site" | "admin">("site");
  const [toastMsg, setToastMsg] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DB;
        if (parsed && parsed.version === 1 && parsed.settings) {
          setDbState(parsed);
          return;
        }
      }
    } catch {
      // localStorage indisponível/corrompido: cai para o seed.
    }
    setDbState(seedDB());
  }, []);

  useEffect(() => {
    if (!db) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // Sandbox cheia/indisponível: o sistema continua em memória.
    }
  }, [db]);

  const setDB = useCallback((updater: (db: DB) => DB) => {
    setDbState((current) => (current ? updater(current) : current));
  }, []);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(""), 4200);
  }, []);

  const resetDemo = useCallback(() => {
    const fresh = seedDB();
    setDbState(fresh);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // ignore
    }
    toast("Dados da demonstração restaurados.");
  }, [toast]);

  if (!db) {
    return (
      <main className="grid min-h-screen place-items-center bg-areia-50 px-4 text-center">
        <div>
          <p className="text-2xl font-black text-vitta-900">Vitta Odontologia</p>
          <p className="mt-2 text-sm text-vitta-700">Carregando a demonstração…</p>
        </div>
      </main>
    );
  }

  return (
    <>
      {area === "site" ? (
        <Site db={db} setDB={setDB} goAdmin={() => setArea("admin")} toast={toast} />
      ) : (
        <Admin
          db={db}
          setDB={setDB}
          goSite={() => setArea("site")}
          toast={toast}
          resetDemo={resetDemo}
        />
      )}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-24 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-full bg-vitta-950 px-5 py-3 text-center text-sm font-bold text-white shadow-soft md:bottom-6"
        >
          {toastMsg}
        </div>
      )}
    </>
  );
}
