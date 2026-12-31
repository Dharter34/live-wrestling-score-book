import { type BookEntry, type WinType } from "./rules.ts";

export interface WrestlerRecord {
  key: string;
  name: string;
  team: string;
  bouts: number;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
}

export interface TeamRecord {
  team: string;
  bouts: number;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  wrestlers: WrestlerRecord[];
}

export interface ScoutingReport {
  boutCount: number;
  resultCounts: Record<WinType, number>;
  teams: TeamRecord[];
  wrestlers: WrestlerRecord[];
}

const WIN_TYPES: WinType[] = ["fall", "tech", "major", "decision", "forfeit", "default", "dq"];

export const WIN_TYPE_LABELS: Record<WinType, string> = {
  fall: "Fall",
  tech: "Technical fall",
  major: "Major decision",
  decision: "Decision",
  forfeit: "Forfeit",
  default: "Default",
  dq: "Disqualification",
};

function wrestlerKey(name: string, team: string): string {
  return `${name.trim().toLowerCase()}|${team.trim().toLowerCase()}`;
}

function emptyWrestler(name: string, team: string): WrestlerRecord {
  return {
    key: wrestlerKey(name, team),
    name: name.trim(),
    team: team.trim(),
    bouts: 0,
    wins: 0,
    losses: 0,
    pointsFor: 0,
    pointsAgainst: 0,
  };
}

function recordSide(
  map: Map<string, WrestlerRecord>,
  name: string,
  team: string,
  won: boolean,
  pointsFor: number,
  pointsAgainst: number,
): void {
  const key = wrestlerKey(name, team);
  const row = map.get(key) ?? emptyWrestler(name, team);
  row.bouts += 1;
  if (won) row.wins += 1;
  else row.losses += 1;
  row.pointsFor += pointsFor;
  row.pointsAgainst += pointsAgainst;
  map.set(key, row);
}

function teamLabel(team: string): string {
  const trimmed = team.trim();
  return trimmed || "—";
}

export function buildScoutingReport(entries: BookEntry[]): ScoutingReport {
  const resultCounts = Object.fromEntries(WIN_TYPES.map((type) => [type, 0])) as Record<WinType, number>;
  const wrestlers = new Map<string, WrestlerRecord>();
  const teams = new Map<string, TeamRecord>();

  const ensureTeam = (team: string): TeamRecord => {
    const label = teamLabel(team);
    const existing = teams.get(label);
    if (existing) return existing;
    const created: TeamRecord = {
      team: label,
      bouts: 0,
      wins: 0,
      losses: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      wrestlers: [],
    };
    teams.set(label, created);
    return created;
  };

  for (const entry of entries) {
    resultCounts[entry.winType] += 1;

    const greenWon = entry.winner === "green";
    recordSide(wrestlers, entry.green.name, entry.green.team, greenWon, entry.greenScore, entry.redScore);
    recordSide(wrestlers, entry.red.name, entry.red.team, !greenWon, entry.redScore, entry.greenScore);

    for (const side of ["green", "red"] as const) {
      const wrestler = side === "green" ? entry.green : entry.red;
      const teamRow = ensureTeam(wrestler.team);
      teamRow.bouts += 1;
      const won = entry.winner === side;
      if (won) teamRow.wins += 1;
      else teamRow.losses += 1;
      const forPoints = side === "green" ? entry.greenScore : entry.redScore;
      const againstPoints = side === "green" ? entry.redScore : entry.greenScore;
      teamRow.pointsFor += forPoints;
      teamRow.pointsAgainst += againstPoints;
    }
  }

  const wrestlerList = [...wrestlers.values()].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );

  for (const teamRow of teams.values()) {
    teamRow.wrestlers = wrestlerList
      .filter((w) => teamLabel(w.team) === teamRow.team)
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  }

  const teamList = [...teams.values()].sort((a, b) => {
    if (a.team === "—") return 1;
    if (b.team === "—") return -1;
    return a.team.localeCompare(b.team, undefined, { sensitivity: "base" });
  });

  return {
    boutCount: entries.length,
    resultCounts,
    teams: teamList,
    wrestlers: wrestlerList,
  };
}
