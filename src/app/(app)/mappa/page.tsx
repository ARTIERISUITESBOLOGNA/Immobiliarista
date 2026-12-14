import { contesto } from "@/lib/contesto";
import { catastoAl, quotaImmobile, quoteAl, statoAl, unitaDi } from "@/lib/calcoli";
import { et } from "@/lib/formato";
import { Testata, Messaggio } from "@/components/ui";
import { SceltaTitolare } from "@/components/SceltaTitolare";
import { Ritorno } from "@/components/campi";
import { Invia } from "@/components/Invia";
import { trovaPosizioni } from "../azioni/immobili";
import { MappaImmobili, type PuntoMappa } from "./MappaImmobili";

export const metadata = { title: "Mappa" };

export default async function Mappa({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { p, oggi, titolare, utente } = await contesto();
  const puoModificare = utente.ruolo === "admin" || utente.ruolo === "editor";

  const punti: PuntoMappa[] = p.immobili
    .filter((i) => !i.archiviatoIl && quotaImmobile(p, i.id, titolare, oggi) > 0)
    .map((i) => {
      const unita = unitaDi(p, i.id);
      const quote = new Map<string, { nome: string; quota: number; diritto: string }>();
      for (const u of unita) {
        for (const q of quoteAl(p, u.id, oggi)) {
          const nome = p.soggetti.find((x) => x.id === q.soggettoId)?.nome ?? "–";
          const prec = quote.get(q.soggettoId);
          if (!prec || q.percentuale > prec.quota) quote.set(q.soggettoId, { nome, quota: q.percentuale, diritto: et(q.diritto).toLowerCase() });
        }
      }
      const stato = statoAl(p, i.id, oggi)?.stato ?? null;
      return {
        id: i.id,
        nome: i.nome,
        indirizzo: `${i.indirizzo}, ${i.cap ? i.cap + " " : ""}${i.comune}${i.provincia ? ` (${i.provincia})` : ""}`,
        lat: i.latitudine,
        lng: i.longitudine,
        fonte: i.posizioneFonte,
        stato,
        statoLabel: stato ? et(stato) : "Senza stato",
        categorie: [...new Set(unita.map((u) => catastoAl(p, u.id, oggi)?.categoria).filter((c): c is string => !!c))].sort(),
        tipologia: i.tipologia ?? "",
        titolari: [...quote.values()].map((q) => `${q.nome} ${q.quota.toLocaleString("it-IT")}%${q.diritto !== "proprietà" ? ` (${q.diritto})` : ""}`),
        quotaTitolare: titolare ? Math.round(quotaImmobile(p, i.id, titolare, oggi) * 1000) / 10 : null,
      };
    });

  const senza = punti.filter((x) => x.lat == null);

  return (
    <>
      <Testata
        titolo="Mappa"
        sotto={`${punti.length - senza.length} immobili sulla mappa${senza.length ? ` · ${senza.length} senza posizione` : ""}`}
        azioni={<SceltaTitolare soggetti={p.soggetti} attuale={titolare} />}
      />
      <Messaggio sp={sp} />
      {puoModificare && senza.length > 0 && (
        <form action={trovaPosizioni} className="filters" style={{ alignItems: "center" }}>
          <Ritorno a="/mappa" />
          <input type="hidden" name="ancheNonTrovati" value="true" />
          <Invia>Trova posizioni dagli indirizzi</Invia>
          <span className="note" style={{ margin: 0 }}>Invia solo gli indirizzi a OpenStreetMap, circa un secondo per immobile.</span>
        </form>
      )}
      <MappaImmobili punti={punti} puoModificare={puoModificare} conTitolare={!!titolare} />
    </>
  );
}
