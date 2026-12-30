export interface RosterWrestler {
  id: string;
  name: string;
  team: string;
  weight: string;
}

/** Fictional sample roster for demos — not a real team or school. */
export const SAMPLE_ROSTER: RosterWrestler[] = [
  { id: "sample-1", name: "Alex Rivera", team: "Sample Valley HS", weight: "126" },
  { id: "sample-2", name: "Jordan Kim", team: "Sample Valley HS", weight: "132" },
  { id: "sample-3", name: "Morgan Blake", team: "Example City HS", weight: "138" },
  { id: "sample-4", name: "Casey Nguyen", team: "Example City HS", weight: "144" },
  { id: "sample-5", name: "Riley Hayes", team: "Demo Prep Academy", weight: "150" },
  { id: "sample-6", name: "Taylor Brooks", team: "Demo Prep Academy", weight: "157" },
  { id: "sample-7", name: "Jamie Carter", team: "Fictional State U", weight: "141" },
  { id: "sample-8", name: "Sam Parker", team: "Fictional State U", weight: "149" },
  { id: "sample-9", name: "Chris Lane", team: "Placeholder College", weight: "157" },
  { id: "sample-10", name: "Drew Miller", team: "Placeholder College", weight: "165" },
];

export function newRosterId(): string {
  return `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function rosterLabel(w: RosterWrestler): string {
  const parts = [w.name];
  if (w.team) parts.push(w.team);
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