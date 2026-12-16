import { contesto } from "@/lib/contesto";
import { scadenzeTra } from "@/lib/calcoli";
import { aggiungiGiorni } from "@/lib/date";
import { Nav } from "@/components/Nav";
import { logout } from "./azioni/generali";
import { data } from "@/lib/formato";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { p, oggi, utente } = await contesto();
  const inRitardo = scadenzeTra(p, aggiungiGiorni(oggi, -365), aggiungiGiorni(oggi, -1)).filter((s) => !s.fatta).length;
  const daConfermare = p.documenti.filter((d) => d.statoEstrazione === "da_confermare").length;
  const daAbbinare = p.righe.filter((r) => !r.abbinamentoConfermato).length;
  return (
    <div className="app">
      <Nav
        gruppi={[
          {
            voci: [
              { href: "/", label: "Dashboard" },
              { href: "/scadenze", label: "Scadenzario", badge: inRitardo },
              { href: "/comunicazioni", label: "Da confermare", badge: daConfermare + daAbbinare },
            ],
          },
          {
            titolo: "Patrimonio",
            voci: [
              { href: "/immobili", label: "Immobili" },
              { href: "/mappa", label: "Mappa" },
              { href: "/titolari", label: "Titolari" },
              { href: "/condomini", label: "Condomini" },
            ],
          },
          {
            titolo: "Locazioni",
            voci: [
              { href: "/contratti", label: "Contratti" },
              { href: "/inquilini", label: "Inquilini" },
            ],
          },
          {
            titolo: "Numeri",
            voci: [
              { href: "/cashflow", label: "Cash flow" },
              { href: "/fisco", label: "Fisco" },
            ],
          },
          {
            titolo: "Archivio",
            voci: [
              { href: "/documenti", label: "Documenti" },
              { href: "/importa", label: "Importa CSV" },
              { href: "/impostazioni", label: "Impostazioni" },
            ],
          },
        ]}
        piede={
          <>
            {utente.nome}
            <br />
            Oggi {data(oggi)}
            <form action={logout}>
              <button type="submit">Esci</button>
            </form>
          </>
        }
      />
      <main>{children}</main>
    </div>
  );
}
