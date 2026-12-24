/** Guia das áreas (Oásis, Minas, Caverna da Caveira...): carregado só com a página Áreas. */
import areasJson from "./1.6/areas.json";
import type { Areas } from "./schema.ts";

export const areasData = areasJson as Areas;
