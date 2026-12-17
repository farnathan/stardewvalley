/** Notas que se repetem (toda semana, todo dia): em que dias aparecem e se foram feitas. */
import { weekday, fromIndex } from "./calendar.ts";

export type Repeat = "daily" | "weekly";

export interface NoteLike {
  day: number;
  done: boolean;
  repeat?: Repeat | null;
  /** Dias (toIndex) em que uma nota repetida foi marcada como feita. */
  doneOn?: number[];
}

/** A nota aparece no dia `day`? (repetidas: a partir do dia em que foram criadas) */
export function occursOn(n: NoteLike, day: number): boolean {
  if (!n.repeat) return n.day === day;
  if (day < n.day) return false;
  return n.repeat === "daily" || weekday(fromIndex(day)) === weekday(fromIndex(n.day));
}

export function isDoneOn(n: NoteLike, day: number): boolean {
  return n.repeat ? (n.doneOn ?? []).includes(day) : n.done;
}

/** Marcar/desmarcar uma ocorrência: nas repetidas só aquele dia. */
export function toggledDone(n: NoteLike, day: number): Partial<Pick<NoteLike, "done" | "doneOn">> {
  if (!n.repeat) return { done: !n.done };
  const doneOn = new Set(n.doneOn ?? []);
  if (doneOn.has(day)) doneOn.delete(day);
  else doneOn.add(day);
  // guarda só o último mês de marcações
  return { doneOn: [...doneOn].filter((d) => d >= day - 28).sort((a, b) => a - b) };
}

export const REPEAT_LABEL: Record<Repeat, string> = { daily: "todo dia", weekly: "toda semana" };
