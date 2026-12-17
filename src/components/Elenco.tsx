import { cloneElement, isValidElement, type ComponentProps } from "react";
import { ElencoClient, type VoceElenco, type Colonna } from "./ElencoClient";

export type { VoceElenco, Colonna };

/** Elenco ordinabile e modificabile (vedi ElencoClient). Dà una chiave a ogni cella prima di passarla al browser. */
export function Elenco(props: ComponentProps<typeof ElencoClient>) {
  const chiavi = (celle: VoceElenco["celle"]) => celle.map((c, k) => (isValidElement(c) ? cloneElement(c, { key: k }) : c));
  return (
    <ElencoClient
      {...props}
      voci={props.voci.map((v) => ({ ...v, celle: chiavi(v.celle) }))}
      piede={props.piede && chiavi(props.piede)}
    />
  );
}
