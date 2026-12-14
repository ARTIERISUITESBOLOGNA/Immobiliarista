import { Card, Messaggio, Testata } from "@/components/ui";
import { Ritorno } from "@/components/campi";
import { CampiInquilino } from "@/components/campiInquilino";
import { Invia } from "@/components/Invia";
import { salvaInquilino } from "../../azioni/locazioni";

export const metadata = { title: "Nuovo inquilino" };

export default async function NuovoInquilino({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <>
      <Testata titolo="Nuovo inquilino" crumb={{ href: "/inquilini", label: "Inquilini" }} />
      <Messaggio sp={sp} />
      <Card>
        <form action={salvaInquilino} className="form">
          <Ritorno a="/inquilini/nuovo" />
          <CampiInquilino />
          <div className="act"><Invia>Crea</Invia></div>
        </form>
      </Card>
    </>
  );
}
