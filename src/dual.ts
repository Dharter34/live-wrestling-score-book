import type { BookEntry, Bout, Ruleset } from "./rules.ts";
import { WEIGHTS } from "./rules.ts";
import { teamTotals, type TeamScoreEntry } from "./teamscore.ts";

export interface RefereeVerification {
  name: string;
  verified: boolean;
  signature?: string;
  verifiedAt?: string;
}

export interface SavedMatch {
  id: string;
  finishedAt: string;
  teamNames: [string, string];
  ruleset: Ruleset;
  teamScore: TeamScoreEntry[];
  teamTotals: [number, number];
  book: BookEntry[];
  referee?: RefereeVerification;
}

export interface DualSession {
  book: BookEntry[];
  teamScore: TeamScoreEntry[];
  current: Bout | null;
}

export function normalizeWeight(weight: string): string {
  return weight.trim();
}

export function wrestledWeights(book: BookEntry[]): Set<string> {
  const weights = new Set<string>();
  for (const entry of book) {
    const weight = normalizeWeight(entry.weight);
    if (weight) weights.add(weight);
  }
  return weights;
}

export function missingWeights(book: BookEntry[], ruleset: Ruleset, weights: string[] = WEIGHTS[ruleset]): string[] {
  const wrestled = wrestledWeights(book);
  return weights.filter((weight) => !wrestled.has(weight));
}

/** True when every listed ruleset weight has at least one finished bout. */
export function finishMatchReady(book: BookEntry[], ruleset: Ruleset, weights?: string[]): boolean {
  return missingWeights(book, ruleset, weights ?? WEIGHTS[ruleset]).length === 0;
}

export function sessionRuleset(book: BookEntry[], fallback: Ruleset): Ruleset {
  const kinds = new Set(book.map((entry) => entry.ruleset));
  if (kinds.size === 1) return book[0]!.ruleset;
  return fallback;
}

export function cloneBook(book: BookEntry[]): BookEntry[] {
  return structuredClone(book);
}

export function cloneTeamScore(entries: TeamScoreEntry[]): TeamScoreEntry[] {
  return structuredClone(entries);
}

export function buildSavedMatch(input: {
  teamNames: [string, string];
  ruleset: Ruleset;
  book: BookEntry[];
  teamScore: TeamScoreEntry[];
  finishedAt?: string;
  id?: string;
  referee?: RefereeVerification;
}): SavedMatch {
  const book = cloneBook(input.book);
  const teamScore = cloneTeamScore(input.teamScore);
  return {
    id: input.id ?? crypto.randomUUID(),
    finishedAt: input.finishedAt ?? new Date().toISOString(),
    teamNames: [input.teamNames[0], input.teamNames[1]],
    ruleset: input.ruleset,
    teamScore,
    teamTotals: teamTotals(teamScore),
    book,
    ...(input.referee ? { referee: { ...input.referee } } : {}),
  };
}

export function emptyDualSession(): DualSession {
  return { book: [], teamScore: [], current: null };
}

/** Log the dual, then clear the live bout, session book, and team score. */
export function finishDual(
  matches: SavedMatch[],
  input: {
    teamNames: [string, string];
    ruleset: Ruleset;
    book: BookEntry[];
    teamScore: TeamScoreEntry[];
    finishedAt?: string;
    id?: string;
    referee?: RefereeVerification;
  },
): { matches: SavedMatch[]; match: SavedMatch; session: DualSession } {
  const match = buildSavedMatch(input);
  return {
    matches: [match, ...matches.filter((item) => item.id !== match.id)],
    match,
    session: emptyDualSession(),
  };
}

export function removeSavedMatch(matches: SavedMatch[], id: string): SavedMatch[] {
  return matches.filter((item) => item.id !== id);
}

export function normalizeSavedMatches(raw: unknown): SavedMatch[] {
  if (!Array.isArray(raw)) return [];
  const matches: SavedMatch[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<SavedMatch>;
    if (typeof row.id !== "string" || !row.id) continue;
    if (row.ruleset !== "nfhs" && row.ruleset !== "ncaa") continue;
    const teamNames: [string, string] = [
      String(row.teamNames?.[0] ?? ""),
      String(row.teamNames?.[1] ?? ""),
    ];
    const book = Array.isArray(row.book) ? (row.book as BookEntry[]) : [];
    const teamScore = Array.isArray(row.teamScore) ? (row.teamScore as TeamScoreEntry[]) : [];
    const totals = Array.isArray(row.teamTotals) && row.teamTotals.length === 2
      ? ([Number(row.teamTotals[0]) || 0, Number(row.teamTotals[1]) || 0] as [number, number])
      : teamTotals(teamScore);
    matches.push({
      id: row.id,
      finishedAt: typeof row.finishedAt === "string" ? row.finishedAt : new Date(0).toISOString(),
      teamNames,
      ruleset: row.ruleset,
      teamScore,
      teamTotals: totals,
      book,
      ...(row.referee && typeof row.referee === "object"
        ? {
            referee: {
              name: String((row.referee as RefereeVerification).name ?? ""),
              verified: !!(row.referee as RefereeVerification).verified,
              signature:
                typeof (row.referee as RefereeVerification).signature === "string"
                  ? (row.referee as RefereeVerification).signature
                  : undefined,
              verifiedAt:
                typeof (row.referee as RefereeVerification).verifiedAt === "string"
                  ? (row.referee as RefereeVerification).verifiedAt
                  : undefined,
            },
          }
        : {}),
    });
  }
  return matches;
}

export function formatMatchDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function matchLogLabel(match: SavedMatch): string {
  return `${match.teamNames[0]} ${match.teamTotals[0]}–${match.teamTotals[1]} ${match.teamNames[1]}`;
}
