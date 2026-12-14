"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

type Voce = { href: string; label: string; badge?: number };

export function Nav({ gruppi, piede }: { gruppi: { titolo?: string; voci: Voce[] }[]; piede: React.ReactNode }) {
  const path = usePathname();
  const on = (h: string) => (h === "/" ? path === "/" : path === h || path.startsWith(h + "/"));
  return (
    <nav aria-label="Sezioni">
      <div className="brand">
        <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
          <path d="M3 13 14 4l11 9v11H3z" fill="#fff" />
          <rect x="11" y="16" width="6" height="8" fill="#e0115f" />
        </svg>
        Immobiliarista
      </div>
      {gruppi.map((g, i) => (
        <div key={i} style={{ display: "contents" }}>
          {g.titolo && <div className="grp">{g.titolo}</div>}
          {g.voci.map((v) => (
            <Link key={v.href} href={v.href} className={on(v.href) ? "on" : ""} aria-current={on(v.href) ? "page" : undefined}>
              {v.label}
              {v.badge ? <span className="badge">{v.badge}</span> : null}
            </Link>
          ))}
        </div>
      ))}
      <div className="foot">{piede}</div>
    </nav>
  );
}
