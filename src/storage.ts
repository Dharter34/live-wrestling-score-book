import type { BookEntry, Bout, Ruleset } from "./rules.ts";
import { normalizeBookEntry, normalizeBout } from "./rules.ts";
import {
  createSampleRosterState,
  normalizeRosterStorage,
  type RosterState,
} from "./roster.ts";
import { normalizeTeamScore, type TeamScoreEntry } from "./teamscore.ts";
import { normalizeSavedMatches, type SavedMatch } from "./dual.ts";
import { normalizePasswordRecord, type DeletePasswordRecord } from "./deletepass.ts";
import { defaultWeightList, normalizeWeightList, resolveWeightList } from "./weights.ts";

const CURRENT_KEY = "lwsb.current";
const BOOK_KEY = "lwsb.book";
const RULESET_KEY = "lwsb.ruleset";
const ROSTER_KEY = "lwsb.roster";
const TEAM_SCORE_KEY = "lwsb.teamScore";
const MATCHES_KEY = "lwsb.matches";
const NEXT_DUAL_KEY = "lwsb.nextDual";
const DELETE_PASSWORD_KEY = "lwsb.deletePassword";
const WEIGHTS_NFHS_KEY = "lwsb.weights.nfhs";
const WEIGHTS_NCAA_KEY = "lwsb.weights.ncaa";

function weightsKey(ruleset: Ruleset): string {
  return ruleset === "ncaa" ? WEIGHTS_NCAA_KEY : WEIGHTS_NFHS_KEY;
}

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
  const entries = readJson<BookEntry[]>(BOOK_KEY) ?? [];
  return entries.map((entry) => normalizeBookEntry(entry));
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

export function loadWeights(ruleset: Ruleset): string[] {
  return resolveWeightList(ruleset, readJson<unknown>(weightsKey(ruleset)));
}

export function saveWeights(ruleset: Ruleset, weights: string[]): string[] {
  const next = normalizeWeightList(weights, defaultWeightList(ruleset));
  localStorage.setItem(weightsKey(ruleset), JSON.stringify(next));
  return next;
}

export function restoreDefaultWeights(ruleset: Ruleset): string[] {
  localStorage.removeItem(weightsKey(ruleset));
  return defaultWeightList(ruleset);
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

export function loadSavedMatches(): SavedMatch[] {
  return normalizeSavedMatches(readJson<unknown>(MATCHES_KEY)).map((match) => ({
    ...match,
    book: match.book.map((entry) => normalizeBookEntry(entry)),
  }));
}

export function saveSavedMatches(matches: SavedMatch[]): void {
  localStorage.setItem(MATCHES_KEY, JSON.stringify(matches));
}

export function loadNextDualPending(): boolean {
  return localStorage.getItem(NEXT_DUAL_KEY) === "1";
}

export function saveNextDualPending(pending: boolean): void {
  if (pending) localStorage.setItem(NEXT_DUAL_KEY, "1");
  else localStorage.removeItem(NEXT_DUAL_KEY);
}

export function loadDeletePassword(): DeletePasswordRecord | null {
  return normalizePasswordRecord(readJson<unknown>(DELETE_PASSWORD_KEY));
}

export function saveDeletePassword(record: DeletePasswordRecord): void {
  localStorage.setItem(DELETE_PASSWORD_KEY, JSON.stringify(record));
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