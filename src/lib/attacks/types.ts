import type { FixId } from "@/lib/bip54";

/**
 * Pure, three.js-free description of an attack. Both the 3D scene and the
 * readouts are functions of (time, parameter), so the timeline can be scrubbed
 * and "today" can be shown next to "with BIP54" at the very same instant.
 */
export type Tone = "neutral" | "bad" | "good";

export type Chapter = {
  /** Start time in seconds. */
  at: number;
  title: string;
  today: string;
  bip54: string;
};

export type Metric = {
  label: string;
  today: string;
  bip54: string;
  todayTone: Tone;
  bip54Tone: Tone;
};

export type AttackParam = {
  label: string;
  hint: string;
  min: number;
  max: number;
  step: number;
  initial: number;
  format: (value: number) => string;
};

export type AttackModel = {
  id: FixId;
  name: string;
  /** One-line answer to "what goes wrong?". */
  question: string;
  duration: number;
  chapters: (param: number) => Chapter[];
  metrics: (t: number, param: number) => Metric[];
  param: AttackParam;
  note: string;
};

export function chapterIndex(chapters: Chapter[], t: number): number {
  let index = 0;
  chapters.forEach((chapter, i) => {
    if (t >= chapter.at) index = i;
  });
  return index;
}
