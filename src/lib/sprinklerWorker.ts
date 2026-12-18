import type { Shape } from "../data/schema.ts";
import { optimize, type Area, type SprinklerLayout } from "./sprinklers.ts";

export interface SprinklerWorkerRequest {
  id: number;
  shape: Shape;
  area: Area;
}

export interface SprinklerWorkerResponse {
  id: number;
  layout: SprinklerLayout;
}

self.onmessage = (e: MessageEvent<SprinklerWorkerRequest>) => {
  const { id, shape, area } = e.data;
  const layout = optimize(shape, area);
  self.postMessage({ id, layout } satisfies SprinklerWorkerResponse);
};
