import type { BookEntry, Bout, Ruleset } from "./rules.ts";
import { normalizeBout } from "./rules.ts";
import {
  createSampleRosterState,
  normalizeRosterStorage,
  type RosterState,
} from "./roster.ts";
import { normalizeTeamScore, type TeamScoreEntry } from "./teamscore.ts";

const CURRENT_KEY = "lwsb.current";
const BOOK_KEY = "lwsb.book";
const RULESET_KEY = "lwsb.ruleset";
const ROSTER_KEY = "lwsb.roster";
const TEAM_SCORE_KEY = "lwsb.teamScore";

export function loadCurrent(): Bout | null {
  const bout = readJson<Bout>(CURRENT_KEY);
  return bout ? normalizeBout(bout) : null;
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

export function loadTeamScore(): TeamScoreEntry[] {
  return normalizeTeamScore(readJson<unknown>(TEAM_SCORE_KEY));
}

export function saveTeamScore(entries: TeamScoreEntry[]): void {
  localStorage.setItem(TEAM_SCORE_KEY, JSON.stringify(entries));
}

export function loadRuleset(): Ruleset {
  const value = localStorage.getItem(RULESET_KEY);
  return value === "ncaa" ? "ncaa" : "nfhs";
}

export function saveRuleset(ruleset: Ruleset): void {
  localStorage.setItem(RULESET_KEY, ruleset);
}

/** Returns saved roster, or seeds localStorage with the sample roster on first visit. */
export function loadRoster(): RosterState {
  const raw = localStorage.getItem(ROSTER_KEY);
  if (raw === null) {
    const seeded = createSampleRosterState();
    saveRoster(seeded);
    return seeded;
  }
  try {
    return normalizeRosterStorage(JSON.parse(raw));
  } catch {
    return createSampleRosterState();
  }
}

export function saveRoster(roster: RosterState): void {
  localStorage.setItem(ROSTER_KEY, JSON.stringify(roster));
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