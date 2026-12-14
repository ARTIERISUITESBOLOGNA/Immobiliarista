import type { Contesto } from "@/lib/contesto";

export type PropsScheda = {
  ctx: Contesto;
  imm: Contesto["p"]["immobili"][number];
  al: string;
  ritorno: string;
};
