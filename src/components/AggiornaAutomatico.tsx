"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Ricarica i dati della pagina ogni pochi secondi finché c'è una lettura in corso. */
export function AggiornaAutomatico({ attivo, secondi = 5 }: { attivo: boolean; secondi?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!attivo) return;
    const t = setInterval(() => router.refresh(), secondi * 1000);
    return () => clearInterval(t);
  }, [attivo, secondi, router]);
  return attivo ? <p className="note" role="status">Lettura automatica in corso: la pagina si aggiorna da sola.</p> : null;
}
