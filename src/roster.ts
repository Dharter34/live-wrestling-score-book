export interface RosterWrestler {
  id: string;
  name: string;
  team: string;
  weight: string;
}

export type RosterState = {
  version: 2;
  teamNames: [string, string];
  wrestlers: RosterWrestler[];
};

/** Fictional sample team names — not real schools. */
export const DEFAULT_TEAM_NAMES: [string, string] = ["Sample Valley HS", "Example City HS"];

/** Fictional sample roster for demos — not a real team or school. */
export const SAMPLE_ROSTER: RosterWrestler[] = [
  { id: "sample-1", name: "Alex Rivera", team: DEFAULT_TEAM_NAMES[0], weight: "126" },
  { id: "sample-2", name: "Jordan Kim", team: DEFAULT_TEAM_NAMES[0], weight: "132" },
  { id: "sample-3", name: "Morgan Blake", team: DEFAULT_TEAM_NAMES[1], weight: "138" },
  { id: "sample-4", name: "Casey Nguyen", team: DEFAULT_TEAM_NAMES[1], weight: "144" },
  { id: "sample-5", name: "Riley Hayes", team: DEFAULT_TEAM_NAMES[0], weight: "150" },
  { id: "sample-6", name: "Taylor Brooks", team: DEFAULT_TEAM_NAMES[0], weight: "157" },
  { id: "sample-7", name: "Jamie Carter", team: DEFAULT_TEAM_NAMES[1], weight: "141" },
  { id: "sample-8", name: "Sam Parker", team: DEFAULT_TEAM_NAMES[1], weight: "149" },
  { id: "sample-9", name: "Chris Lane", team: DEFAULT_TEAM_NAMES[0], weight: "157" },
  { id: "sample-10", name: "Drew Miller", team: DEFAULT_TEAM_NAMES[1], weight: "165" },
];

export function createSampleRosterState(): RosterState {
  return {
    version: 2,
    teamNames: [...DEFAULT_TEAM_NAMES],
    wrestlers: structuredClone(SAMPLE_ROSTER),
  };
}

export function migrateFlatRoster(wrestlers: RosterWrestler[]): RosterState {
  const counts = new Map<string, number>();
  for (const w of wrestlers) {
    const label = w.team.trim() || "Unnamed team";
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  let teamNames: [string, string];
  if (ranked.length >= 2) {
    teamNames = [ranked[0]![0], ranked[1]![0]];
  } else if (ranked.length === 1) {
    teamNames = [ranked[0]![0], DEFAULT_TEAM_NAMES[1]];
  } else {
    teamNames = [...DEFAULT_TEAM_NAMES];
  }

  const migrated = wrestlers.map((w) => {
    const team = w.team.trim();
    if (!team) return { ...w, team: teamNames[1] };
    return w;
  });

  return { version: 2, teamNames, wrestlers: migrated };
}

export function isFlatRosterArray(value: unknown): value is RosterWrestler[] {
  return Array.isArray(value) && value.every((item) => item && typeof item === "object" && "id" in item && "name" in item);
}

export function normalizeRosterStorage(raw: unknown): RosterState {
  if (raw && typeof raw === "object" && "version" in raw && (raw as RosterState).version === 2) {
    const state = raw as RosterState;
    const teamNames: [string, string] = [
      String(state.teamNames?.[0] ?? DEFAULT_TEAM_NAMES[0]),
      String(state.teamNames?.[1] ?? DEFAULT_TEAM_NAMES[1]),
    ];
    return {
      version: 2,
      teamNames,
      wrestlers: Array.isArray(state.wrestlers) ? state.wrestlers : [],
    };
  }
  if (isFlatRosterArray(raw)) return migrateFlatRoster(raw);
  return createSampleRosterState();
}

export function renameRosterTeam(state: RosterState, index: 0 | 1, newName: string): RosterState {
  const trimmed = newName.trim();
  if (!trimmed) return state;
  const prev = state.teamNames[index];
  if (prev === trimmed) return state;
  const teamNames: [string, string] = [...state.teamNames] as [string, string];
  teamNames[index] = trimmed;
  const wrestlers = state.wrestlers.map((w) => (w.team === prev ? { ...w, team: trimmed } : w));
  return { ...state, teamNames, wrestlers };
}

export const ROSTER_NO_WEIGHT_LABEL = "No weight";

export function parseWeightClassNumber(weight: string): number | null {
  const trimmed = weight.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

/** Sort weight class labels: numeric ascending; empty last; non-numeric alphabetically among themselves. */
export function compareWeightClasses(a: string, b: string): number {
  const emptyA = !a.trim();
  const emptyB = !b.trim();
  if (emptyA && emptyB) return 0;
  if (emptyA) return 1;
  if (emptyB) return -1;
  const na = parseWeightClassNumber(a);
  const nb = parseWeightClassNumber(b);
  if (na !== null && nb !== null) return na - nb || a.localeCompare(b);
  if (na !== null) return -1;
  if (nb !== null) return 1;
  return a.localeCompare(b);
}

export function sortWrestlersByWeightClass(wrestlers: RosterWrestler[]): RosterWrestler[] {
  return [...wrestlers].sort((a, b) => {
    const byWeight = compareWeightClasses(a.weight, b.weight);
    if (byWeight !== 0) return byWeight;
    return a.name.localeCompare(b.name);
  });
}

export type RosterWeightGroup = {
  weightClass: string;
  displayLabel: string;
  wrestlers: RosterWrestler[];
};

export function groupWrestlersByWeightClass(wrestlers: RosterWrestler[]): RosterWeightGroup[] {
  const buckets = new Map<string, RosterWrestler[]>();
  const order: string[] = [];
  for (const w of wrestlers) {
    const key = w.weight.trim();
    if (!buckets.has(key)) {
      buckets.set(key, []);
      order.push(key);
    }
    buckets.get(key)!.push(w);
  }
  order.sort((a, b) => compareWeightClasses(a, b));
  return order.map((key) => ({
    weightClass: key,
    displayLabel: key ? `${key} lbs` : ROSTER_NO_WEIGHT_LABEL,
    wrestlers: [...(buckets.get(key) ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
  }));
}

export function groupWrestlersByTeam(state: RosterState): Array<{ team: string; wrestlers: RosterWrestler[] }> {
  const buckets = new Map<string, RosterWrestler[]>();
  const order: string[] = [];
  const primary = new Set(state.teamNames);
  for (const name of state.teamNames) {
    buckets.set(name, []);
    order.push(name);
  }
  for (const w of state.wrestlers) {
    const key = w.team.trim() || state.teamNames[1];
    if (!buckets.has(key)) {
      buckets.set(key, []);
      order.push(key);
    }
    buckets.get(key)!.push(w);
  }
  return order
    .map((team) => ({
      team,
      wrestlers: sortWrestlersByWeightClass(buckets.get(team) ?? []),
    }))
    .filter((group) => group.wrestlers.length > 0 || primary.has(group.team));
}

export function groupWrestlersByTeamAndWeight(
  state: RosterState,
): Array<{ team: string; weightGroups: RosterWeightGroup[] }> {
  return groupWrestlersByTeam(state).map((group) => ({
    team: group.team,
    weightGroups: groupWrestlersByWeightClass(group.wrestlers),
  }));
}

export function wrestlersOnTeam(state: RosterState, teamName: string): RosterWrestler[] {
  return sortWrestlersByWeightClass(state.wrestlers.filter((w) => w.team === teamName));
}

export function newRosterId(): string {
  return `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function rosterLabel(w: RosterWrestler): string {
  const parts = [w.name];
  if (w.team) parts.push(w.team);
  if (w.weight) parts.push(`${w.weight} lbs`);
  return parts.join(" · ");
}

export function rosterPickLabel(w: RosterWrestler): string {
  const parts = [w.name];
  if (w.weight) parts.push(`${w.weight} lbs`);
  return parts.join(" · ");
}

export function addRosterWrestler(
  roster: RosterWrestler[],
  entry: Omit<RosterWrestler, "id"> & { id?: string },
): RosterWrestler[] {
  const wrestler: RosterWrestler = {
    id: entry.id ?? newRosterId(),
    name: entry.name.trim(),
    team: entry.team.trim(),
    weight: entry.weight.trim(),
  };
  return [...roster, wrestler];
}

export function updateRosterWrestler(
  roster: RosterWrestler[],
  id: string,
  patch: Omit<RosterWrestler, "id">,
): RosterWrestler[] {
  return roster.map((w) =>
    w.id === id
      ? { id, name: patch.name.trim(), team: patch.team.trim(), weight: patch.weight.trim() }
      : w,
  );
}

export function removeRosterWrestler(roster: RosterWrestler[], id: string): RosterWrestler[] {
  return roster.filter((w) => w.id !== id);
}

export function findRosterWrestler(roster: RosterWrestler[], id: string): RosterWrestler | undefined {
  return roster.find((w) => w.id === id);
}

export function patchRosterWrestlers(
  state: RosterState,
  wrestlers: RosterWrestler[],
): RosterState {
  return { ...state, wrestlers };
}