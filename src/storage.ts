import type { BookEntry, Bout, Ruleset } from "./rules.ts";

const CURRENT_KEY = "lwsb.current";
const BOOK_KEY = "lwsb.book";
const RULESET_KEY = "lwsb.ruleset";

export function loadCurrent(): Bout | null {
  return readJson<Bout>(CURRENT_KEY);
}

export function saveCurrent(bout: Bout | null): void {
  if (!bout) {
    localStorage.removeItem(CURRENT_KEY);
    return;
  }
  localStorage.setItem(CURRENT_KEY, JSON.stringify(bout));
}

export function loadBook(): BookEntry[] {
  return readJson<BookEntry[]>(BOOK_KEY) ?? [];
}

export function saveBook(entries: BookEntry[]): void {
  localStorage.setItem(BOOK_KEY, JSON.stringify(entries));
}

export function loadRuleset(): Ruleset {
  const value = localStorage.getItem(RULESET_KEY);
  return value === "ncaa" ? "ncaa" : "nfhs";
}

export function saveRuleset(ruleset: Ruleset): void {
  localStorage.setItem(RULESET_KEY, ruleset);
}

function readJson<T>(key: string): T | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}
