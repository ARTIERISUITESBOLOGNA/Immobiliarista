"use client";
import { useTransition } from "react";
import { impostaTitolare } from "@/app/(app)/azioni/generali";

export function SceltaTitolare({ soggetti, attuale }: { soggetti: { id: string; nome: string }[]; attuale: string | null }) {
  const [pending, start] = useTransition();
  return (
    <label className="sel">
      Titolare
      <select
        value={attuale ?? ""}
        disabled={pending}
        onChange={(e) => start(() => impostaTitolare(e.target.value))}
        style={{ width: "auto" }}
      >
        <option value="">Tutti i titolari</option>
        {soggetti.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nome}
          </option>
        ))}
      </select>
    </label>
  );
}
