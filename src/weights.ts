import { WEIGHTS, type Ruleset } from "./rules.ts";
import { compareWeightClasses } from "./roster.ts";

export type WeightLists = Record<Ruleset, string[]>;

export function defaultWeightList(ruleset: Ruleset): string[] {
  return [...WEIGHTS[ruleset]];
}

export function defaultWeightLists(): WeightLists {
  return {
    nfhs: defaultWeightList("nfhs"),
    ncaa: defaultWeightList("ncaa"),
  };
}

export function normalizeWeightClass(weight: string): string {
  return weight.trim();
}

/** Keep a usable list: trimmed, non-empty, unique classes. Empty input falls back to defaults. */
export function normalizeWeightList(raw: unknown, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return [...fallback];
  const seen = new Set<string>();
  const list: string[] = [];
  for (const item of raw) {
    const weight = normalizeWeightClass(String(item ?? ""));
    if (!weight || seen.has(weight)) continue;
    seen.add(weight);
    list.push(weight);
  }
  return list.length > 0 ? list : [...fallback];
}

export function resolveWeightList(ruleset: Ruleset, stored: unknown): string[] {
  return normalizeWeightList(stored, defaultWeightList(ruleset));
}

export function sortWeightList(weights: string[]): string[] {
  return [...weights].sort(compareWeightClasses);
}

export function moveWeight(weights: string[], index: number, delta: -1 | 1): string[] {
  const nextIndex = index + delta;
  if (index < 0 || index >= weights.length || nextIndex < 0 || nextIndex >= weights.length) {
    return [...weights];
  }
  const next = [...weights];
  const current = next[index]!;
  next[index] = next[nextIndex]!;
  next[nextIndex] = current;
  return next;
}

export function addWeightClass(weights: string[], weight: string): string[] | null {
  const next = normalizeWeightClass(weight);
  if (!next) return null;
  if (weights.includes(next)) return null;
  return [...weights, next];
}

export function replaceWeightClass(weights: string[], index: number, weight: string): string[] | null {
  if (index < 0 || index >= weights.length) return null;
  const next = normalizeWeightClass(weight);
  if (!next) return null;
  if (weights.some((item, i) => i !== index && item === next)) return null;
  const copy = [...weights];
  copy[index] = next;
  return copy;
}

export function removeWeightClass(weights: string[], index: number): string[] | null {
  if (weights.length <= 1) return null;
  if (index < 0 || index >= weights.length) return null;
  return weights.filter((_, i) => i !== index);
}

export function restoreDefaultWeightLists(lists: WeightLists, ruleset: Ruleset): WeightLists {
  return {
    nfhs: ruleset === "nfhs" ? defaultWeightList("nfhs") : [...lists.nfhs],
    ncaa: ruleset === "ncaa" ? defaultWeightList("ncaa") : [...lists.ncaa],
  };
}

export function weightListsEqual(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((weight, index) => weight === b[index]);
}

export function listedWeightOrFirst(weights: string[], weight: string): string {
  return weights.includes(weight) ? weight : (weights[0] ?? "");
}
