import type { BookEntry, ScoreAction, WinType } from "./rules.ts";
import { coachMisconductCount, resultLabel, teamPointsForCoachCall, uctCount } from "./rules.ts";

export type TeamIndex = 0 | 1;

export type TeamScoreKind = "bout" | "deduction";

export interface TeamScoreEntry {
  id: string;
  kind: TeamScoreKind;
  teamIndex: TeamIndex;
  points: number;
  label: string;
  boutId?: string;
  actionId?: string;
  boutLabel?: string;
  resultLabel?: string;
  note?: string;
  recordedAt: string;
}

export function teamPointsForWin(winType: WinType): number {
  switch (winType) {
    case "decision":
      return 3;
    case "major":
      return 4;
    case "tech":
      return 5;
    case "fall":
    case "forfeit":
    case "default":
    case "dq":
      return 6;
  }
}

export function teamWinLabel(winType: WinType): string {
  return resultLabel(winType);
}

function sameTeam(a: string, b: string): boolean {
  const left = a.trim().toLowerCase();
  const right = b.trim().toLowerCase();
  return left.length > 0 && left === right;
}

/** Map the bout winner onto one of the two roster teams. */
export function winningTeamIndex(entry: BookEntry, teamNames: [string, string]): TeamIndex {
  const winner = entry.winner === "green" ? entry.green : entry.red;
  const loser = entry.winner === "green" ? entry.red : entry.green;
  if (sameTeam(winner.team, teamNames[0])) return 0;
  if (sameTeam(winner.team, teamNames[1])) return 1;
  if (sameTeam(loser.team, teamNames[0])) return 1;
  if (sameTeam(loser.team, teamNames[1])) return 0;
  if (sameTeam(entry.green.team, teamNames[0]) || sameTeam(entry.red.team, teamNames[1])) {
    return entry.winner === "green" ? 0 : 1;
  }
  if (sameTeam(entry.green.team, teamNames[1]) || sameTeam(entry.red.team, teamNames[0])) {
    return entry.winner === "green" ? 1 : 0;
  }
  return entry.winner === "green" ? 0 : 1;
}

export function boutTeamLabel(entry: BookEntry): string {
  const green = entry.green.name.trim() || "Green";
  const red = entry.red.name.trim() || "Red";
  const weight = entry.weight.trim();
  return weight ? `${weight} · ${green} vs ${red}` : `${green} vs ${red}`;
}

export function awardTeamPointsForBout(
  entries: TeamScoreEntry[],
  bout: BookEntry,
  teamNames: [string, string],
  recordedAt = bout.finishedAt,
): TeamScoreEntry[] {
  if (entries.some((item) => item.kind === "bout" && item.boutId === bout.id)) return entries;
  const teamIndex = winningTeamIndex(bout, teamNames);
  const result = bout.resultLabel || teamWinLabel(bout.winType);
  const points = teamPointsForWin(bout.winType);
  const entry: TeamScoreEntry = {
    id: `bout-${bout.id}`,
    kind: "bout",
    teamIndex,
    points,
    label: `${boutTeamLabel(bout)} · ${result} · +${points}`,
    boutId: bout.id,
    boutLabel: boutTeamLabel(bout),
    resultLabel: result,
    recordedAt,
  };
  return [...entries, entry];
}

export function removeBoutTeamPoints(entries: TeamScoreEntry[], boutId: string): TeamScoreEntry[] {
  return entries.filter((item) => !(item.kind === "bout" && item.boutId === boutId));
}

export function removeBoutLinkedEntries(entries: TeamScoreEntry[], boutId: string): TeamScoreEntry[] {
  return entries.filter((item) => item.boutId !== boutId);
}

/** Drop one finished bout from the session book and take back the team points it awarded. */
export function deleteBoutFromBook(
  book: BookEntry[],
  teamScore: TeamScoreEntry[],
  boutId: string,
): { book: BookEntry[]; teamScore: TeamScoreEntry[] } {
  return {
    book: book.filter((item) => item.id !== boutId),
    teamScore: removeBoutLinkedEntries(teamScore, boutId),
  };
}

/** Re-award dual-meet points after a finished bout's result is corrected. */
export function replaceBoutTeamPoints(
  entries: TeamScoreEntry[],
  bout: BookEntry,
  teamNames: [string, string],
): TeamScoreEntry[] {
  const previous = entries.find((item) => item.kind === "bout" && item.boutId === bout.id);
  const without = removeBoutTeamPoints(entries, bout.id);
  return awardTeamPointsForBout(without, bout, teamNames, previous?.recordedAt ?? bout.finishedAt);
}

export function parseDeductionPoints(raw: string | number): number | null {
  const value = typeof raw === "number" ? raw : Number(String(raw).trim());
  if (!Number.isInteger(value) || value <= 0) return null;
  return value;
}

export function addTeamDeduction(
  entries: TeamScoreEntry[],
  input: {
    teamIndex: TeamIndex;
    points: number;
    note?: string;
    recordedAt?: string;
    id?: string;
    boutId?: string;
    actionId?: string;
  },
): TeamScoreEntry[] | null {
  const points = parseDeductionPoints(input.points);
  if (points == null) return null;
  if (input.teamIndex !== 0 && input.teamIndex !== 1) return null;
  const note = input.note?.trim() ?? "";
  const entry: TeamScoreEntry = {
    id: input.id ?? crypto.randomUUID(),
    kind: "deduction",
    teamIndex: input.teamIndex,
    points: -points,
    label: note ? `Violation · ${note} · −${points}` : `Violation · −${points}`,
    note: note || undefined,
    boutId: input.boutId,
    actionId: input.actionId,
    recordedAt: input.recordedAt ?? new Date().toISOString(),
  };
  return [...entries, entry];
}

export function syncActionTeamDeductions(
  entries: TeamScoreEntry[],
  input: {
    boutId: string;
    actionId: string;
    teamIndex: TeamIndex | null;
    points: number;
    note: string;
  },
): TeamScoreEntry[] {
  const without = entries.filter((item) => !(item.kind === "deduction" && item.actionId === input.actionId));
  if (input.teamIndex == null || input.points <= 0) return without;
  return (
    addTeamDeduction(without, {
      id: `action-${input.actionId}`,
      teamIndex: input.teamIndex,
      points: input.points,
      note: input.note,
      boutId: input.boutId,
      actionId: input.actionId,
    }) ?? without
  );
}

export function teamIndexForWrestler(
  wrestlerTeam: string,
  teamNames: [string, string],
  fallback: TeamIndex,
): TeamIndex | null {
  const name = wrestlerTeam.trim().toLowerCase();
  if (!name) return fallback;
  if (teamNames[0].trim() && name === teamNames[0].trim().toLowerCase()) return 0;
  if (teamNames[1].trim() && name === teamNames[1].trim().toLowerCase()) return 1;
  if (!teamNames[0].trim() && !teamNames[1].trim()) return fallback;
  return fallback;
}

export function removeTeamScoreEntry(entries: TeamScoreEntry[], id: string): TeamScoreEntry[] {
  return entries.filter((item) => item.id !== id);
}

export function deductionForAction(
  action: ScoreAction,
  priorActions: ScoreAction[],
): { points: number; note: string } | null {
  if (action.kind === "dq" && (action.detail === "flagrant" || action.notation === "FMC" || action.label === "Flagrant misconduct")) {
    return { points: 3, note: "FMC" };
  }
  if (action.kind !== "misconduct") return null;
  if (action.detail === "cmw") return null;
  if (action.detail === "cm") {
    const prior = coachMisconductCount(priorActions, action.actor).penalties;
    const points = teamPointsForCoachCall("cm", prior);
    return { points, note: prior >= 1 ? "CM · coach removed" : "CM" };
  }
  if (action.detail === "uct") {
    const prior = uctCount(priorActions, action.actor);
    const points = teamPointsForCoachCall("uct", prior);
    return { points, note: prior >= 1 ? "UCT · removed" : "UCT" };
  }
  return null;
}

export function rebuildBoutActionDeductions(
  entries: TeamScoreEntry[],
  bout: { id: string; green: { team: string; name: string }; red: { team: string; name: string }; actions: ScoreAction[] },
  teamNames: [string, string],
): TeamScoreEntry[] {
  let next = entries.filter((item) => !(item.kind === "deduction" && item.boutId === bout.id && item.actionId));
  const seen: ScoreAction[] = [];
  for (const action of bout.actions) {
    const call = deductionForAction(action, seen);
    seen.push(action);
    if (!call) continue;
    const wrestler = action.actor === "green" ? bout.green : bout.red;
    const fallback: TeamIndex = action.actor === "green" ? 0 : 1;
    const teamIndex = teamIndexForWrestler(wrestler.team, teamNames, fallback);
    if (teamIndex == null) continue;
    next =
      addTeamDeduction(next, {
        id: `action-${action.id}`,
        teamIndex,
        points: call.points,
        note: `${call.note} · ${wrestler.name || (action.actor === "green" ? "Green" : "Red")}`,
        boutId: bout.id,
        actionId: action.id,
      }) ?? next;
  }
  return next;
}

export function teamTotals(entries: TeamScoreEntry[]): [number, number] {
  const totals: [number, number] = [0, 0];
  for (const entry of entries) {
    if (entry.teamIndex === 0 || entry.teamIndex === 1) totals[entry.teamIndex] += entry.points;
  }
  return totals;
}

export function reconcileTeamScore(
  entries: TeamScoreEntry[],
  book: BookEntry[],
  teamNames: [string, string],
): TeamScoreEntry[] {
  const boutIds = new Set(book.map((item) => item.id));
  let next = entries.filter((item) => item.kind !== "bout" || (item.boutId != null && boutIds.has(item.boutId)));
  for (const bout of [...book].reverse()) {
    next = awardTeamPointsForBout(next, bout, teamNames);
  }
  return next;
}

export function normalizeTeamScore(raw: unknown): TeamScoreEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: TeamScoreEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<TeamScoreEntry>;
    if (row.kind !== "bout" && row.kind !== "deduction") continue;
    if (row.teamIndex !== 0 && row.teamIndex !== 1) continue;
    if (typeof row.points !== "number" || !Number.isFinite(row.points)) continue;
    if (typeof row.id !== "string" || !row.id) continue;
    entries.push({
      id: row.id,
      kind: row.kind,
      teamIndex: row.teamIndex,
      points: row.points,
      label: typeof row.label === "string" ? row.label : row.kind === "deduction" ? "Violation" : "Bout",
      boutId: typeof row.boutId === "string" ? row.boutId : undefined,
      actionId: typeof row.actionId === "string" ? row.actionId : undefined,
      boutLabel: typeof row.boutLabel === "string" ? row.boutLabel : undefined,
      resultLabel: typeof row.resultLabel === "string" ? row.resultLabel : undefined,
      note: typeof row.note === "string" ? row.note : undefined,
      recordedAt: typeof row.recordedAt === "string" ? row.recordedAt : new Date(0).toISOString(),
    });
  }
  return entries;
}
