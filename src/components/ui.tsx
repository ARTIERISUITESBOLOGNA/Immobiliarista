import Link from "next/link";
import type { ReactNode } from "react";
import { dataBreve, et } from "@/lib/formato";

export function Testata({ titolo, sotto, crumb, azioni }: { titolo: string; sotto?: ReactNode; crumb?: { href: string; label: string }; azioni?: ReactNode }) {
  return (
    <div className="top">
      <div>
        {crumb && (
          <div className="crumb">
            <Link href={crumb.href}>← {crumb.label}</Link>
          </div>
        )}
        <h1>{titolo}</h1>
        {sotto && <p>{sotto}</p>}
      </div>
      {azioni && <div className="actions">{azioni}</div>}
    </div>
  );
}

export function Kpi({ v, l, alert, href }: { v: ReactNode; l: ReactNode; alert?: boolean; href?: string }) {
  const body = (
    <>
      <div className="l">{l}</div>
      <div className="v">{v}</div>
    </>
  );
  return <div className={`card kpi${alert ? " alert" : ""}`}>{href ? <Link href={href} style={{ color: "inherit", textDecoration: "none" }}>{body}</Link> : body}</div>;
}

export function Tag({ children, tono }: { children: ReactNode; tono?: "m" | "o" | "w" | "" }) {
  return <span className={`tag ${tono ?? ""}`}>{children}</span>;
}

const TONO_STATO: Record<string, "m" | "o" | "w" | ""> = { locato: "o", breve: "w", sfitto: "m", uso_proprio: "", ristrutturazione: "w" };
export function TagStato({ stato }: { stato?: string | null }) {
  if (!stato) return <Tag>–</Tag>;
  return <Tag tono={TONO_STATO[stato]}>{et(stato)}</Tag>;
}

export function DataBox({ d, late }: { d: string; late?: boolean }) {
  const b = dataBreve(d);
  return (
    <div className={`date${late ? " late" : ""}`}>
      <b>{b.giorno}</b>
      {b.mese}
    </div>
  );
}

export function Card({ titolo, azioni, children, className }: { titolo?: ReactNode; azioni?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className ?? ""}`}>
      {(titolo || azioni) && (
        <div className="head">
          {typeof titolo === "string" ? <h2>{titolo}</h2> : titolo}
          {azioni}
        </div>
      )}
      {children}
    </section>
  );
}

export function Aggiungi({ label, children, aperto }: { label: string; children: ReactNode; aperto?: boolean }) {
  return (
    <details className="add" open={aperto}>
      <summary>+ {label}</summary>
      {children}
    </details>
  );
}

export function Tabs({ voci, attiva }: { voci: { id: string; label: string; href: string }[]; attiva: string }) {
  return (
    <div className="tabs" role="tablist">
      {voci.map((v) => (
        <Link key={v.id} href={v.href} className={v.id === attiva ? "on" : ""} role="tab" aria-selected={v.id === attiva}>
          {v.label}
        </Link>
      ))}
    </div>
  );
}

export function Vuoto({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}

export function KV({ voci }: { voci: [string, ReactNode][] }) {
  return (
    <div className="kv">
      {voci.map(([k, v]) => (
        <div key={k}>
          <span>{k}</span>
          <b>{v ?? "–"}</b>
        </div>
      ))}
    </div>
  );
}

export function Messaggio({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const ok = typeof sp.ok === "string" ? sp.ok : null;
  const err = typeof sp.errore === "string" ? sp.errore : null;
  if (!ok && !err) return null;
  return <div className={`avviso ${err ? "err" : "ok"}`} role="status">{err ?? ok}</div>;
}

export function Opzioni({ voci, vuota }: { voci: [string, string][]; vuota?: string }) {
  return (
    <>
      {vuota !== undefined && <option value="">{vuota}</option>}
      {voci.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </>
  );
}
