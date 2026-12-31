export type Ruleset = "nfhs" | "ncaa";
export type Side = "green" | "red";
export type MedicalKind = "injury" | "blood";

/** NFHS: 90s cumulative injury per wrestler. NCAA: same one injury clock per wrestler, separate from match time. */
export const INJURY_LIMIT_MS = 90_000;
/** NFHS blood time; also used for college bouts (labeled in the UI — NCAA book rules here do not define a separate blood cap). */
export const BLOOD_LIMIT_MS = 300_000;
/**
 * Period-clock corrections may add time up to this far past the period length.
 * Remaining time still cannot go below zero.
 */
export const CLOCK_CORRECT_MARGIN_MS = 30_000;

export interface ActiveMedicalClock {
  side: Side;
  kind: MedicalKind;
  running: boolean;
  anchorAt: number | null;
}
export type Position = "neutral" | Side;
export type BoutStatus = "live" | "finished";

export type PeriodKind = "regulation" | "sudden" | "tiebreak" | "ultimate" | "rideout";

export type ActionKind =
  | "takedown"
  | "escape"
  | "reversal"
  | "nearfall"
  | "stalling"
  | "caution"
  | "penalty"
  | "riding"
  | "rideout"
  | "pin"
  | "forfeit"
  | "default"
  | "dq";

export type PenaltyType =
  | "technical"
  | "locked"
  | "illegal"
  | "roughness"
  | "unsportsmanlike"
  | "flagrant";

export type WinType =
  | "fall"
  | "tech"
  | "major"
  | "decision"
  | "forfeit"
  | "default"
  | "dq";

export interface Wrestler {
  name: string;
  team: string;
}

export interface PeriodSpec {
  id: string;
  label: string;
  short: string;
  durationMs: number;
  kind: PeriodKind;
  round: number;
}

export interface ScoreAction {
  id: string;
  periodId: string;
  clockMs: number;
  actor: Side;
  beneficiary: Side | null;
  kind: ActionKind;
  points: number;
  notation: string;
  label: string;
  detail?: string;
}

export interface BoutResult {
  winner: Side;
  winType: WinType;
  label: string;
  greenScore: number;
  redScore: number;
  endedAt: string;
  clockMs: number;
  periodId: string;
  /** Elapsed wrestling time at the moment of a fall. */
  fallTimeMs?: number;
}

export interface Bout {
  id: string;
  ruleset: Ruleset;
  weight: string;
  green: Wrestler;
  red: Wrestler;
  status: BoutStatus;
  periods: PeriodSpec[];
  periodIndex: number;
  remainingMs: number;
  running: boolean;
  anchorAt: number | null;
  position: Position;
  ridingGreenMs: number;
  ridingRedMs: number;
  ridingPhase: "regulation" | "overtime";
  ridingAwarded: boolean;
  stalling: Record<Side, number>;
  chart: Record<Side, number>;
  lockedHands: Record<Side, number>;
  cautions: Record<Side, number>;
  actions: ScoreAction[];
  result: BoutResult | null;
  pending: null | "tech" | "sudden" | "dq-stall" | "dq-chart" | "period";
  pendingSide: Side | null;
  injuryRemainingMs: Record<Side, number>;
  bloodRemainingMs: Record<Side, number>;
  medicalActive: ActiveMedicalClock | null;
  startedAt: string;
  /** Position at the start of each period, before scoring in that period. */
  periodStarts: Record<string, Position>;
}

export interface BookEntry {
  id: string;
  finishedAt: string;
  ruleset: Ruleset;
  weight: string;
  green: Wrestler;
  red: Wrestler;
  greenScore: number;
  redScore: number;
  winner: Side;
  winType: WinType;
  resultLabel: string;
  /** Elapsed wrestling time when the bout ended by fall. */
  fallTimeMs?: number;
  periods: Array<{ id: string; short: string; green: string; red: string }>;
  actions: ScoreAction[];
  periodStarts?: Record<string, Position>;
}

const PENALTY_LABEL: Record<PenaltyType, string> = {
  technical: "Technical violation",
  locked: "Locked hands",
  illegal: "Illegal hold",
  roughness: "Unnecessary roughness",
  unsportsmanlike: "Unsportsmanlike conduct",
  flagrant: "Flagrant misconduct",
};

function penaltyNotation(type: PenaltyType, outcome: number | "dq"): string {
  if (outcome === "dq") return "DQ";
  if (type === "locked") return `LH${outcome}`;
  return `P${outcome}`;
}

export function otherSide(side: Side): Side {
  return side === "green" ? "red" : "green";
}

export function regulationPeriods(ruleset: Ruleset): PeriodSpec[] {
  const first = ruleset === "ncaa" ? 180_000 : 120_000;
  return [
    { id: "p1", label: "Period 1", short: "P1", durationMs: first, kind: "regulation", round: 0 },
    { id: "p2", label: "Period 2", short: "P2", durationMs: 120_000, kind: "regulation", round: 0 },
    { id: "p3", label: "Period 3", short: "P3", durationMs: 120_000, kind: "regulation", round: 0 },
  ];
}

export function createBout(input: {
  ruleset: Ruleset;
  weight: string;
  green: Wrestler;
  red: Wrestler;
  now?: number;
}): Bout {
  const periods = regulationPeriods(input.ruleset);
  return {
    id: crypto.randomUUID(),
    ruleset: input.ruleset,
    weight: input.weight.trim(),
    green: { name: input.green.name.trim(), team: input.green.team.trim() },
    red: { name: input.red.name.trim(), team: input.red.team.trim() },
    status: "live",
    periods,
    periodIndex: 0,
    remainingMs: periods[0].durationMs,
    running: false,
    anchorAt: null,
    position: "neutral",
    ridingGreenMs: 0,
    ridingRedMs: 0,
    ridingPhase: "regulation",
    ridingAwarded: false,
    stalling: { green: 0, red: 0 },
    chart: { green: 0, red: 0 },
    lockedHands: { green: 0, red: 0 },
    cautions: { green: 0, red: 0 },
    actions: [],
    result: null,
    pending: null,
    pendingSide: null,
    injuryRemainingMs: { green: INJURY_LIMIT_MS, red: INJURY_LIMIT_MS },
    bloodRemainingMs: { green: BLOOD_LIMIT_MS, red: BLOOD_LIMIT_MS },
    medicalActive: null,
    startedAt: new Date(input.now ?? Date.now()).toISOString(),
    periodStarts: { p1: "neutral" },
  };
}

export function normalizeBout(raw: Bout): Bout {
  const injury = raw.injuryRemainingMs ?? { green: INJURY_LIMIT_MS, red: INJURY_LIMIT_MS };
  const blood = raw.bloodRemainingMs ?? { green: BLOOD_LIMIT_MS, red: BLOOD_LIMIT_MS };
  const next: Bout = {
    ...raw,
    injuryRemainingMs: {
      green: injury.green ?? INJURY_LIMIT_MS,
      red: injury.red ?? INJURY_LIMIT_MS,
    },
    bloodRemainingMs: {
      green: blood.green ?? BLOOD_LIMIT_MS,
      red: blood.red ?? BLOOD_LIMIT_MS,
    },
    medicalActive: raw.medicalActive ?? null,
    periodStarts: raw.periodStarts ?? {},
    lockedHands: raw.lockedHands ?? countedLockedHands(raw.actions ?? []),
    chart: recountedChart(raw),
    cautions: countedCautions(raw.actions ?? []),
  };
  next.periodStarts = filledPeriodStarts(next);
  return next;
}

function isLockedHandsAction(action: ScoreAction): boolean {
  return action.detail === "locked" || action.notation.startsWith("LH") || action.label === "Locked hands";
}

function countedCautions(actions: ScoreAction[]): Record<Side, number> {
  const counts = { green: 0, red: 0 };
  for (const action of actions) {
    if (action.kind === "caution") counts[action.actor] += 1;
  }
  return counts;
}

function countedLockedHands(actions: ScoreAction[]): Record<Side, number> {
  const counts = { green: 0, red: 0 };
  for (const action of actions) {
    if ((action.kind === "penalty" || action.kind === "dq") && isLockedHandsAction(action)) {
      counts[action.actor] += 1;
    }
  }
  return counts;
}

function recountedChart(raw: Bout): Record<Side, number> {
  if (raw.lockedHands) return raw.chart ?? { green: 0, red: 0 };
  const chart = { green: 0, red: 0 };
  for (const action of raw.actions ?? []) {
    if (action.kind !== "penalty" && !(action.kind === "dq" && action.label !== "Flagrant misconduct" && action.label !== "Stalling disqualification")) {
      continue;
    }
    if (isLockedHandsAction(action)) continue;
    if (action.label === "Flagrant misconduct") continue;
    chart[action.actor] += 1;
  }
  return chart;
}

function medicalRemaining(bout: Bout, side: Side, kind: MedicalKind): number {
  return kind === "injury" ? bout.injuryRemainingMs[side] : bout.bloodRemainingMs[side];
}

function setMedicalRemaining(bout: Bout, side: Side, kind: MedicalKind, ms: number): void {
  if (kind === "injury") bout.injuryRemainingMs[side] = ms;
  else bout.bloodRemainingMs[side] = ms;
}

export function syncMedical(bout: Bout, now: number): Bout {
  const active = bout.medicalActive;
  if (!active?.running || active.anchorAt == null || bout.status !== "live") return bout;
  const elapsed = Math.max(0, now - active.anchorAt);
  const remaining = medicalRemaining(bout, active.side, active.kind);
  const consumed = Math.min(elapsed, remaining);
  const next = cloneBout(bout);
  setMedicalRemaining(next, active.side, active.kind, Math.max(0, remaining - consumed));
  const exhausted = remaining - consumed <= 0;
  next.medicalActive = exhausted
    ? null
    : { ...active, anchorAt: now, running: true };
  next.running = false;
  next.anchorAt = null;
  return next;
}

export function syncBout(bout: Bout, now: number): Bout {
  return syncClock(syncMedical(bout, now), now);
}

export function currentPeriod(bout: Bout): PeriodSpec {
  return bout.periods[bout.periodIndex];
}

/** True when undoing the live bout would discard scored action, clock/medical use, or riding time. */
export function boutHasMaterialProgress(bout: Bout): boolean {
  const period = currentPeriod(bout);
  if (bout.periodIndex > 0) return true;
  if (bout.remainingMs !== period.durationMs) return true;
  if (bout.actions.length > 0) return true;
  if (bout.ridingGreenMs > 0 || bout.ridingRedMs > 0) return true;
  if (bout.injuryRemainingMs.green < INJURY_LIMIT_MS || bout.injuryRemainingMs.red < INJURY_LIMIT_MS) {
    return true;
  }
  if (bout.bloodRemainingMs.green < BLOOD_LIMIT_MS || bout.bloodRemainingMs.red < BLOOD_LIMIT_MS) {
    return true;
  }
  return false;
}

export function scores(bout: Bout): Record<Side, number> {
  const total = { green: 0, red: 0 };
  for (const action of bout.actions) {
    if (action.beneficiary && action.points > 0) total[action.beneficiary] += action.points;
  }
  return total;
}

export function margin(bout: Bout): number {
  const total = scores(bout);
  return Math.abs(total.green - total.red);
}

export function leader(bout: Bout): Side | null {
  const total = scores(bout);
  if (total.green === total.red) return null;
  return total.green > total.red ? "green" : "red";
}

export function periodNotation(bout: Bout, side: Side, periodId: string): string {
  return bout.actions
    .filter((action) => action.periodId === periodId && action.actor === side && action.notation)
    .map((action) => action.notation)
    .join(" ");
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

/** Elapsed wrestling time across finished periods plus time used in the current period. */
export function elapsedMatchMs(bout: Bout): number {
  let elapsed = 0;
  for (let i = 0; i < bout.periodIndex; i++) {
    elapsed += bout.periods[i]?.durationMs ?? 0;
  }
  const period = currentPeriod(bout);
  elapsed += Math.max(0, period.durationMs - bout.remainingMs);
  return elapsed;
}

export function fallBookLabel(fallTimeMs?: number | null): string {
  if (fallTimeMs == null) return "Fall";
  return `Fall ${formatElapsed(fallTimeMs)}`;
}

export function bookResultLabel(entry: Pick<BookEntry, "winType" | "resultLabel" | "fallTimeMs">): string {
  if (entry.winType === "fall") {
    if (entry.fallTimeMs != null) return fallBookLabel(entry.fallTimeMs);
    if (entry.resultLabel) return entry.resultLabel;
    return "Fall";
  }
  return entry.resultLabel;
}

export function formatRiding(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function ridingAdvantage(bout: Bout): { side: Side | null; ms: number } {
  const delta = bout.ridingGreenMs - bout.ridingRedMs;
  if (delta === 0) return { side: null, ms: 0 };
  return { side: delta > 0 ? "green" : "red", ms: Math.abs(delta) };
}

export function syncClock(bout: Bout, now: number): Bout {
  if (!bout.running || bout.anchorAt == null || bout.status !== "live") return bout;
  const elapsed = Math.max(0, now - bout.anchorAt);
  const ridden = Math.min(elapsed, bout.remainingMs);
  let ridingGreenMs = bout.ridingGreenMs;
  let ridingRedMs = bout.ridingRedMs;
  if (bout.ruleset === "ncaa" && ridden > 0) {
    if (bout.position === "green") ridingGreenMs += ridden;
    if (bout.position === "red") ridingRedMs += ridden;
  }
  const remainingMs = Math.max(0, bout.remainingMs - elapsed);
  const expired = remainingMs === 0;
  return {
    ...bout,
    remainingMs,
    ridingGreenMs,
    ridingRedMs,
    running: expired ? false : bout.running,
    anchorAt: expired ? null : now,
    pending: expired && bout.pending == null ? "period" : bout.pending,
  };
}

function cloneBout(bout: Bout): Bout {
  return structuredClone(bout);
}

function rememberOpenPeriodStart(bout: Bout): void {
  if (!bout.periodStarts) bout.periodStarts = {};
  const periodId = currentPeriod(bout).id;
  if (!bout.actions.some((action) => action.periodId === periodId)) {
    bout.periodStarts[periodId] = bout.position;
  }
}

function rememberScoringPeriodStart(bout: Bout): void {
  if (!bout.periodStarts) bout.periodStarts = {};
  const periodId = currentPeriod(bout).id;
  if (bout.periodStarts[periodId] == null && !bout.actions.some((action) => action.periodId === periodId)) {
    bout.periodStarts[periodId] = bout.position;
  }
}

function inferPeriodStart(actions: ScoreAction[]): Position | null {
  for (const action of actions) {
    if (action.kind === "takedown") return "neutral";
    if (action.kind === "escape" || action.kind === "reversal") return otherSide(action.actor);
    if (action.kind === "nearfall" || action.kind === "pin") return action.actor;
  }
  return null;
}

function filledPeriodStarts(bout: Bout): Record<string, Position> {
  const starts: Record<string, Position> = { ...(bout.periodStarts ?? {}) };
  const currentId = currentPeriod(bout).id;
  for (const period of bout.periods) {
    if (starts[period.id]) continue;
    const periodActions = bout.actions.filter((action) => action.periodId === period.id);
    const inferred = inferPeriodStart(periodActions);
    if (inferred) {
      starts[period.id] = inferred;
      continue;
    }
    if (period.id === currentId && periodActions.length === 0) {
      starts[period.id] = bout.position;
      continue;
    }
    if (
      period.id === currentId &&
      !periodActions.some((action) =>
        action.kind === "takedown" ||
        action.kind === "escape" ||
        action.kind === "reversal" ||
        action.kind === "nearfall" ||
        action.kind === "pin",
      )
    ) {
      starts[period.id] = bout.position;
      continue;
    }
    starts[period.id] = "neutral";
  }
  return starts;
}

function periodStartFor(
  periodStarts: Record<string, Position> | undefined,
  periodId: string,
  actions: ScoreAction[],
  fallback: Position = "neutral",
): Position {
  if (periodStarts?.[periodId]) return periodStarts[periodId];
  return inferPeriodStart(actions.filter((action) => action.periodId === periodId)) ?? fallback;
}

function pushAction(bout: Bout, action: Omit<ScoreAction, "id">): void {
  bout.actions.push({ ...action, id: crypto.randomUUID() });
}

function afterPoints(bout: Bout, scorer: Side): void {
  const total = scores(bout);
  const lead = Math.abs(total.green - total.red);
  if (lead >= 15) {
    bout.pending = "tech";
    bout.pendingSide = total.green > total.red ? "green" : "red";
    bout.running = false;
    bout.anchorAt = null;
    return;
  }
  const period = currentPeriod(bout);
  if (period.kind === "sudden" || period.kind === "ultimate" || period.kind === "rideout") {
    const scoredHere = bout.actions.some(
      (action) => action.periodId === period.id && action.points > 0 && action.kind !== "riding" && action.kind !== "rideout",
    );
    if (scoredHere && total.green !== total.red) {
      bout.pending = "sudden";
      bout.pendingSide = scorer;
      bout.running = false;
      bout.anchorAt = null;
    }
  }
}

export function periodClockCapMs(bout: Bout): number {
  return currentPeriod(bout).durationMs + CLOCK_CORRECT_MARGIN_MS;
}

/** Pause (if needed), then add or subtract period time. Injury and blood clocks are left alone. */
export function adjustPeriodClock(bout: Bout, deltaMs: number, now: number): Bout {
  const next = syncBout(cloneBout(bout), now);
  if (next.status !== "live") return next;
  next.running = false;
  next.anchorAt = null;
  const cap = periodClockCapMs(next);
  next.remainingMs = Math.min(cap, Math.max(0, next.remainingMs + deltaMs));
  if (next.remainingMs === 0) {
    if (next.pending == null) next.pending = "period";
  } else if (next.pending === "period") {
    next.pending = null;
    next.pendingSide = null;
  }
  return next;
}

export function setRunning(bout: Bout, running: boolean, now: number): Bout {
  const next = syncBout(cloneBout(bout), now);
  if (next.status !== "live" || next.remainingMs === 0) {
    next.running = false;
    next.anchorAt = null;
    return next;
  }
  if (running && next.medicalActive?.running) {
    next.running = false;
    next.anchorAt = null;
    return next;
  }
  next.running = running;
  next.anchorAt = running ? now : null;
  if (running && next.pending === "period") next.pending = null;
  return next;
}

export function stopMedicalClock(bout: Bout, now: number): Bout {
  const next = syncBout(cloneBout(bout), now);
  if (!next.medicalActive) return next;
  next.medicalActive = null;
  next.running = false;
  next.anchorAt = null;
  return next;
}

export function startMedicalClock(bout: Bout, side: Side, kind: MedicalKind, now: number): Bout {
  let next = syncBout(cloneBout(bout), now);
  if (next.status !== "live") return next;
  if (medicalRemaining(next, side, kind) <= 0) return next;
  if (next.medicalActive) {
    next = stopMedicalClock(next, now);
    next = syncBout(next, now);
  }
  next.running = false;
  next.anchorAt = null;
  next.medicalActive = { side, kind, running: true, anchorAt: now };
  return next;
}

export function medicalClockLabel(kind: MedicalKind, ruleset: Ruleset): string {
  if (kind === "injury") return ruleset === "ncaa" ? "Injury (NCAA)" : "Injury";
  return ruleset === "ncaa" ? "Blood (5:00 HS-style)" : "Blood";
}

export function setPosition(bout: Bout, position: Position): Bout {
  const next = cloneBout(bout);
  next.position = position;
  rememberOpenPeriodStart(next);
  return next;
}

export function controlSide(position: Position): Side | null {
  return position === "neutral" ? null : position;
}

export function controlLabel(position: Position): string {
  if (position === "green") return "Green in control";
  if (position === "red") return "Red in control";
  return "Neutral";
}

export function canScoreMove(
  position: Position,
  side: Side,
  kind: "takedown" | "escape" | "reversal",
): boolean {
  if (kind === "takedown") return position === "neutral";
  return position !== "neutral" && position !== side;
}

export function canScoreNearFall(position: Position, side: Side): boolean {
  return position === side;
}

export function canAwardPin(position: Position, side: Side): boolean {
  return position === side;
}

export function cornerLabel(side: Side): string {
  return side === "green" ? "Green" : "Red";
}

export function positionChoiceLabel(kind: "top" | "down", side: Side): string {
  return `${cornerLabel(side)} takes ${kind}`;
}

/** Period-start position after a corner takes top or takes down (bottom). */
export function positionFromChoice(kind: "top" | "down", side: Side): Position {
  return kind === "top" ? side : otherSide(side);
}

function award(
  bout: Bout,
  actor: Side,
  beneficiary: Side | null,
  kind: ActionKind,
  points: number,
  notation: string,
  label: string,
  detail?: string,
): void {
  pushAction(bout, {
    periodId: currentPeriod(bout).id,
    clockMs: bout.remainingMs,
    actor,
    beneficiary,
    kind,
    points,
    notation,
    label,
    detail,
  });
}

export function scoreMove(
  bout: Bout,
  side: Side,
  kind: "takedown" | "escape" | "reversal",
  now: number,
): Bout {
  const next = syncBout(cloneBout(bout), now);
  if (next.status !== "live") return next;
  if (!canScoreMove(next.position, side, kind)) return next;
  rememberScoringPeriodStart(next);
  const points = kind === "takedown" ? 3 : kind === "reversal" ? 2 : 1;
  const notation = kind === "takedown" ? "T3" : kind === "reversal" ? "R2" : "E1";
  const label = kind === "takedown" ? "Takedown" : kind === "reversal" ? "Reversal" : "Escape";
  award(next, side, side, kind, points, notation, label);
  if (kind === "escape") next.position = "neutral";
  else next.position = side;
  next.pending = null;
  next.pendingSide = null;
  afterPoints(next, side);
  return next;
}

export function scoreNearFall(bout: Bout, side: Side, points: 2 | 3 | 4, now: number): Bout {
  const next = syncBout(cloneBout(bout), now);
  if (next.status !== "live") return next;
  if (!canScoreNearFall(next.position, side)) return next;
  rememberScoringPeriodStart(next);
  award(next, side, side, "nearfall", points, `N${points}`, `Near fall ${points}`);
  next.position = side;
  next.pending = null;
  next.pendingSide = null;
  afterPoints(next, side);
  return next;
}

export function scoreStalling(bout: Bout, offender: Side, now: number): Bout {
  const next = syncBout(cloneBout(bout), now);
  if (next.status !== "live") return next;
  rememberScoringPeriodStart(next);
  next.stalling[offender] += 1;
  const count = next.stalling[offender];
  const opponent = otherSide(offender);
  if (count === 1) {
    award(next, offender, null, "stalling", 0, "Sw", "Stalling warning");
  } else if (count === 2 || count === 3) {
    award(next, offender, opponent, "stalling", 1, "S1", "Stalling");
    afterPoints(next, opponent);
  } else if (count === 4) {
    award(next, offender, opponent, "stalling", 2, "S2", "Stalling");
    afterPoints(next, opponent);
  } else {
    award(next, offender, null, "stalling", 0, "DQ", "Stalling disqualification");
    next.pending = "dq-stall";
    next.pendingSide = offender;
    next.running = false;
    next.anchorAt = null;
  }
  return next;
}

/** First two cautions for a wrestler are warnings. Later cautions award 1 point. */
export const FREE_CAUTION_WARNINGS = 2;

export interface CautionStatus {
  count: number;
  firstWarningUsed: boolean;
  secondWarningUsed: boolean;
  next: "warning" | "penalty";
}

export function cautionCount(bout: Bout, side: Side): number {
  return countedCautions(bout.actions ?? [])[side];
}

export function cautionStatus(bout: Bout, side: Side): CautionStatus {
  const count = cautionCount(bout, side);
  return {
    count,
    firstWarningUsed: count >= 1,
    secondWarningUsed: count >= 2,
    next: count < FREE_CAUTION_WARNINGS ? "warning" : "penalty",
  };
}

export function scoreCaution(bout: Bout, offender: Side, now: number): Bout {
  const next = syncBout(cloneBout(bout), now);
  if (next.status !== "live") return next;
  rememberScoringPeriodStart(next);
  if (!next.cautions) next.cautions = countedCautions(next.actions);
  next.cautions[offender] = cautionCount(next, offender) + 1;
  const count = next.cautions[offender];
  if (count <= FREE_CAUTION_WARNINGS) {
    award(next, offender, null, "caution", 0, "C", "Caution");
  } else {
    const opponent = otherSide(offender);
    award(next, offender, opponent, "caution", 1, "C1", "Caution penalty");
    afterPoints(next, opponent);
  }
  return next;
}

function chartPoints(offenseNumber: number): number | "dq" {
  if (offenseNumber <= 2) return 1;
  if (offenseNumber === 3) return 2;
  return "dq";
}

function lockedHandsOutcome(callNumber: number): number | "dq" {
  if (callNumber <= 2) return 1;
  if (callNumber === 3) return 2;
  return "dq";
}

export function scorePenalty(bout: Bout, offender: Side, type: PenaltyType, now: number): Bout {
  const next = syncBout(cloneBout(bout), now);
  if (next.status !== "live") return next;
  rememberScoringPeriodStart(next);
  if (!next.lockedHands) next.lockedHands = { green: 0, red: 0 };
  if (type === "flagrant") {
    award(next, offender, null, "dq", 0, "DQ", "Flagrant misconduct");
    return finishBout(next, otherSide(offender), "dq", now);
  }
  if (type === "locked") {
    next.lockedHands[offender] += 1;
    const outcome = lockedHandsOutcome(next.lockedHands[offender]);
    if (outcome === "dq") {
      award(next, offender, null, "penalty", 0, penaltyNotation(type, "dq"), PENALTY_LABEL[type], type);
      next.pending = "dq-chart";
      next.pendingSide = offender;
      next.running = false;
      next.anchorAt = null;
      return next;
    }
    const opponent = otherSide(offender);
    award(next, offender, opponent, "penalty", outcome, penaltyNotation(type, outcome), PENALTY_LABEL[type], type);
    afterPoints(next, opponent);
    return next;
  }
  next.chart[offender] += 1;
  const outcome = chartPoints(next.chart[offender]);
  if (outcome === "dq") {
    award(next, offender, null, "penalty", 0, penaltyNotation(type, "dq"), PENALTY_LABEL[type], type);
    next.pending = "dq-chart";
    next.pendingSide = offender;
    next.running = false;
    next.anchorAt = null;
    return next;
  }
  const opponent = otherSide(offender);
  award(next, offender, opponent, "penalty", outcome, penaltyNotation(type, outcome), PENALTY_LABEL[type], type);
  afterPoints(next, opponent);
  return next;
}

export function resultLabel(winType: WinType): string {
  switch (winType) {
    case "fall":
      return "Fall";
    case "tech":
      return "Technical Fall";
    case "major":
      return "Major Decision";
    case "decision":
      return "Decision";
    case "forfeit":
      return "Forfeit";
    case "default":
      return "Default";
    case "dq":
      return "Disqualification";
  }
}

export function classifyMargin(points: number): WinType {
  if (points >= 15) return "tech";
  if (points >= 8) return "major";
  return "decision";
}

export function finishBout(bout: Bout, winner: Side, winType: WinType, now: number): Bout {
  const next = syncBout(cloneBout(bout), now);
  const total = scores(next);
  next.status = "finished";
  next.running = false;
  next.anchorAt = null;
  next.pending = null;
  next.pendingSide = null;
  const fallTimeMs = winType === "fall" ? elapsedMatchMs(next) : undefined;
  next.result = {
    winner,
    winType,
    label: winType === "fall" ? fallBookLabel(fallTimeMs) : resultLabel(winType),
    greenScore: total.green,
    redScore: total.red,
    endedAt: new Date(now).toISOString(),
    clockMs: next.remainingMs,
    periodId: currentPeriod(next).id,
    ...(fallTimeMs != null ? { fallTimeMs } : {}),
  };
  return next;
}

export function recordPin(bout: Bout, winner: Side, now: number): Bout {
  const next = syncBout(cloneBout(bout), now);
  if (next.status !== "live") return next;
  if (!canAwardPin(next.position, winner)) return next;
  rememberScoringPeriodStart(next);
  award(next, winner, null, "pin", 0, "F", "Fall");
  return finishBout(next, winner, "fall", now);
}

function maybeAwardRiding(bout: Bout): void {
  if (bout.ruleset !== "ncaa" || bout.ridingAwarded) return;
  const advantage = ridingAdvantage(bout);
  if (!advantage.side || advantage.ms < 60_000) return;
  award(bout, advantage.side, advantage.side, "riding", 1, "RT1", "Riding time");
  bout.ridingAwarded = true;
}

function resetOvertimeRiding(bout: Bout): void {
  bout.ridingGreenMs = 0;
  bout.ridingRedMs = 0;
  bout.ridingPhase = "overtime";
  bout.ridingAwarded = false;
}

function addPeriod(bout: Bout, period: PeriodSpec): void {
  bout.periods.push(period);
  bout.periodIndex = bout.periods.length - 1;
  bout.remainingMs = period.durationMs;
  bout.running = false;
  bout.anchorAt = null;
  bout.pending = null;
  bout.pendingSide = null;
  bout.periodStarts[period.id] = "neutral";
}

function suddenPeriod(_ruleset: Ruleset, round: number): PeriodSpec {
  return {
    id: `sv${round}`,
    label: round === 1 ? "Sudden Victory" : `Sudden Victory ${round}`,
    short: round === 1 ? "SV" : `SV${round}`,
    durationMs: 60_000,
    kind: "sudden",
    round,
  };
}

function rideoutPeriod(half: 1 | 2): PeriodSpec {
  return {
    id: `ro${half}`,
    label: `Ride-out ${half}`,
    short: `RO${half}`,
    durationMs: 30_000,
    kind: "rideout",
    round: half,
  };
}

function tiebreakPeriod(round: number, half: 1 | 2): PeriodSpec {
  return {
    id: `tb${round}-${half}`,
    label: `Tiebreaker ${half}`,
    short: `TB${half}`,
    durationMs: 30_000,
    kind: "tiebreak",
    round,
  };
}

function ultimatePeriod(): PeriodSpec {
  return {
    id: "utb",
    label: "Ultimate Tiebreaker",
    short: "UTB",
    durationMs: 30_000,
    kind: "ultimate",
    round: 1,
  };
}

function decideIfPossible(bout: Bout, now: number): Bout | null {
  const total = scores(bout);
  if (total.green === total.red) return null;
  const winner = total.green > total.red ? "green" : "red";
  const winType = classifyMargin(Math.abs(total.green - total.red));
  return finishBout(bout, winner, winType, now);
}

export function endPeriod(bout: Bout, now: number): Bout {
  let next = syncBout(cloneBout(bout), now);
  if (next.status !== "live") return next;
  next.running = false;
  next.anchorAt = null;
  next.medicalActive = null;
  const period = currentPeriod(next);

  if (period.kind === "regulation" && period.id !== "p3") {
    next.periodIndex += 1;
    const upcoming = currentPeriod(next);
    next.remainingMs = upcoming.durationMs;
    next.position = "neutral";
    next.periodStarts[upcoming.id] = "neutral";
    next.pending = null;
    return next;
  }

  if (period.id === "p3") {
    maybeAwardRiding(next);
    const decided = decideIfPossible(next, now);
    if (decided) return decided;
    if (next.ruleset === "ncaa") resetOvertimeRiding(next);
    addPeriod(next, suddenPeriod(next.ruleset, 1));
    next.position = "neutral";
    return next;
  }

  if (period.kind === "sudden") {
    if (next.ruleset === "ncaa") maybeAwardRiding(next);
    const decided = decideIfPossible(next, now);
    if (decided) return decided;
    addPeriod(next, rideoutPeriod(1));
    next.position = "neutral";
    return next;
  }

  if (period.kind === "rideout" && period.id === "ro1") {
    const decided = decideIfPossible(next, now);
    if (decided) return decided;
    addPeriod(next, rideoutPeriod(2));
    next.position = "neutral";
    return next;
  }

  if (period.kind === "rideout" && period.id === "ro2") {
    if (next.ruleset === "ncaa") maybeAwardRiding(next);
    const decided = decideIfPossible(next, now);
    if (decided) return decided;
    if (next.position === "green" || next.position === "red") {
      award(next, next.position, next.position, "rideout", 1, "RT1", "Ride-out");
      return finishBout(next, next.position, "decision", now);
    }
    next.pending = "period";
    return next;
  }

  if (period.kind === "tiebreak" && period.short === "TB1") {
    addPeriod(next, tiebreakPeriod(period.round, 2));
    next.position = "neutral";
    return next;
  }

  if (period.kind === "tiebreak" && period.short === "TB2") {
    if (next.ruleset === "ncaa") maybeAwardRiding(next);
    let decided = decideIfPossible(next, now);
    if (decided) return decided;
    if (next.ruleset === "ncaa") {
      const advantage = ridingAdvantage(next);
      if (advantage.side && advantage.ms >= 1000) {
        return finishBout(next, advantage.side, "decision", now);
      }
      resetOvertimeRiding(next);
      addPeriod(next, suddenPeriod("ncaa", period.round + 1));
      next.position = "neutral";
      return next;
    }
    addPeriod(next, ultimatePeriod());
    next.position = "neutral";
    return next;
  }

  if (period.kind === "ultimate") {
    const decided = decideIfPossible(next, now);
    if (decided) return decided;
    if (next.position === "green" || next.position === "red") {
      award(next, next.position, next.position, "rideout", 1, "RT1", "Ride-out");
      return finishBout(next, next.position, "decision", now);
    }
    next.pending = "period";
    return next;
  }

  return next;
}

export function confirmPending(bout: Bout, now: number): Bout {
  const next = syncBout(cloneBout(bout), now);
  if (next.pending === "tech" && next.pendingSide) {
    return finishBout(next, next.pendingSide, "tech", now);
  }
  if (next.pending === "sudden") {
    const decided = decideIfPossible(next, now);
    if (decided) return decided;
  }
  if ((next.pending === "dq-stall" || next.pending === "dq-chart") && next.pendingSide) {
    return finishBout(next, otherSide(next.pendingSide), "dq", now);
  }
  next.pending = null;
  next.pendingSide = null;
  return next;
}

export function dismissPending(bout: Bout): Bout {
  const next = cloneBout(bout);
  next.pending = null;
  next.pendingSide = null;
  return next;
}

export function toBookEntry(bout: Bout): BookEntry {
  if (!bout.result) throw new Error("Bout is not finished");
  return {
    id: bout.id,
    finishedAt: bout.result.endedAt,
    ruleset: bout.ruleset,
    weight: bout.weight,
    green: bout.green,
    red: bout.red,
    greenScore: bout.result.greenScore,
    redScore: bout.result.redScore,
    winner: bout.result.winner,
    winType: bout.result.winType,
    resultLabel: bout.result.label,
    ...(bout.result.fallTimeMs != null ? { fallTimeMs: bout.result.fallTimeMs } : {}),
    periods: bout.periods.map((period) => ({
      id: period.id,
      short: period.short,
      green: periodNotation(bout, "green", period.id),
      red: periodNotation(bout, "red", period.id),
    })),
    actions: bout.actions,
    periodStarts: { ...bout.periodStarts },
  };
}

export function rulesetLabel(ruleset: Ruleset): string {
  return ruleset === "ncaa" ? "College" : "High School";
}

export function nearFallChoices(_ruleset: Ruleset): Array<2 | 3 | 4> {
  return [2, 3, 4];
}

export const WEIGHTS: Record<Ruleset, string[]> = {
  nfhs: ["106", "113", "120", "126", "132", "138", "144", "150", "157", "165", "175", "190", "215", "285"],
  ncaa: ["125", "133", "141", "149", "157", "165", "174", "184", "197", "285"],
};

export type ActionRevision =
  | { type: "nearfall"; points: 2 | 3 | 4 }
  | { type: "actor"; actor: Side };

export function actionsForCell(actions: ScoreAction[], side: Side, periodId: string): ScoreAction[] {
  return actions.filter((action) => action.periodId === periodId && action.actor === side);
}

export function deleteBoutAction(bout: Bout, actionId: string): Bout | null {
  if (!bout.actions.some((action) => action.id === actionId)) return bout;
  return replayBoutActions(
    bout,
    bout.actions.filter((action) => action.id !== actionId),
  );
}

export function reviseBoutAction(bout: Bout, actionId: string, revision: ActionRevision): Bout | null {
  const index = bout.actions.findIndex((action) => action.id === actionId);
  if (index < 0) return bout;
  const current = bout.actions[index];
  const revised = applyRevision(current, revision);
  if (!revised) return null;
  if (sameActionScore(current, revised)) return bout;
  const actions = bout.actions.map((action, i) => (i === index ? revised : action));
  return replayBoutActions(bout, actions);
}

export function deleteBookAction(entry: BookEntry, actionId: string): BookEntry | null {
  const bout = boutFromBookEntry(entry);
  const next = deleteBoutAction(bout, actionId);
  if (!next) return null;
  return bookFromCorrectedBout(entry, next);
}

export function reviseBookAction(entry: BookEntry, actionId: string, revision: ActionRevision): BookEntry | null {
  const bout = boutFromBookEntry(entry);
  const next = reviseBoutAction(bout, actionId, revision);
  if (!next) return null;
  return bookFromCorrectedBout(entry, next);
}

export function replayBoutActions(bout: Bout, actions: ScoreAction[]): Bout | null {
  const next = cloneBout(bout);
  next.actions = [];
  next.stalling = { green: 0, red: 0 };
  next.chart = { green: 0, red: 0 };
  next.lockedHands = { green: 0, red: 0 };
  next.cautions = { green: 0, red: 0 };
  next.ridingAwarded = false;
  next.periodStarts = filledPeriodStarts({ ...next, actions: bout.actions });

  let activePeriodId = next.periods[0]?.id ?? "p1";
  next.position = periodStartFor(next.periodStarts, activePeriodId, actions);

  for (const action of actions) {
    if (action.periodId !== activePeriodId) {
      activePeriodId = action.periodId;
      next.position = periodStartFor(next.periodStarts, activePeriodId, actions);
    }
    if (!applyRecordedAction(next, action)) return null;
  }

  const currentId = currentPeriod(next).id;
  if (!actions.some((action) => action.periodId === currentId)) {
    next.position = periodStartFor(next.periodStarts, currentId, actions, next.periodStarts[currentId] ?? "neutral");
  } else if (activePeriodId !== currentId) {
    next.position = periodStartFor(next.periodStarts, currentId, actions);
  }

  if (next.status === "live") recomputeLivePending(next);
  else if (!recomputeFinishedResult(next)) return null;
  return next;
}

function applyRevision(action: ScoreAction, revision: ActionRevision): ScoreAction | null {
  if (revision.type === "nearfall") {
    if (action.kind !== "nearfall") return null;
    return {
      ...action,
      points: revision.points,
      notation: `N${revision.points}`,
      label: `Near fall ${revision.points}`,
    };
  }
  if (revision.actor === action.actor) return action;
  if (action.kind === "takedown" || action.kind === "escape" || action.kind === "reversal" || action.kind === "nearfall") {
    return { ...action, actor: revision.actor, beneficiary: revision.actor };
  }
  if (action.kind === "pin" || action.kind === "rideout" || action.kind === "riding") {
    return {
      ...action,
      actor: revision.actor,
      beneficiary: action.beneficiary ? revision.actor : null,
    };
  }
  if (action.kind === "stalling" || action.kind === "caution" || action.kind === "penalty") {
    return {
      ...action,
      actor: revision.actor,
      beneficiary: action.beneficiary ? otherSide(revision.actor) : null,
    };
  }
  if (action.kind === "dq" || action.kind === "forfeit" || action.kind === "default") {
    return { ...action, actor: revision.actor };
  }
  return null;
}

function sameActionScore(a: ScoreAction, b: ScoreAction): boolean {
  return (
    a.actor === b.actor &&
    a.kind === b.kind &&
    a.points === b.points &&
    a.beneficiary === b.beneficiary &&
    a.notation === b.notation
  );
}

function penaltyTypeOf(action: ScoreAction): PenaltyType {
  const detail = action.detail;
  if (
    detail === "technical" ||
    detail === "locked" ||
    detail === "illegal" ||
    detail === "roughness" ||
    detail === "unsportsmanlike" ||
    detail === "flagrant"
  ) {
    return detail;
  }
  if (action.notation.startsWith("LH") || action.label === "Locked hands") return "locked";
  if (action.label === "Illegal hold") return "illegal";
  if (action.label === "Unnecessary roughness") return "roughness";
  if (action.label === "Unsportsmanlike conduct") return "unsportsmanlike";
  if (action.label === "Flagrant misconduct") return "flagrant";
  return "technical";
}

function applyRecordedAction(bout: Bout, recorded: ScoreAction): boolean {
  const actor = recorded.actor;
  if (recorded.kind === "takedown") {
    if (bout.position !== "neutral") return false;
    bout.actions.push({
      ...recorded,
      beneficiary: actor,
      points: 3,
      notation: "T3",
      label: "Takedown",
    });
    bout.position = actor;
    return true;
  }
  if (recorded.kind === "escape" || recorded.kind === "reversal") {
    if (!canScoreMove(bout.position, actor, recorded.kind)) return false;
    const points = recorded.kind === "reversal" ? 2 : 1;
    bout.actions.push({
      ...recorded,
      beneficiary: actor,
      points,
      notation: recorded.kind === "reversal" ? "R2" : "E1",
      label: recorded.kind === "reversal" ? "Reversal" : "Escape",
    });
    bout.position = recorded.kind === "escape" ? "neutral" : actor;
    return true;
  }
  if (recorded.kind === "nearfall") {
    const points = recorded.points;
    if (points !== 2 && points !== 3 && points !== 4) return false;
    if (!canScoreNearFall(bout.position, actor)) return false;
    bout.actions.push({
      ...recorded,
      beneficiary: actor,
      points,
      notation: `N${points}`,
      label: `Near fall ${points}`,
    });
    bout.position = actor;
    return true;
  }
  if (recorded.kind === "pin") {
    if (!canAwardPin(bout.position, actor)) return false;
    bout.actions.push({ ...recorded, beneficiary: null, points: 0, notation: "F", label: "Fall" });
    return true;
  }
  if (recorded.kind === "stalling") {
    bout.stalling[actor] += 1;
    const count = bout.stalling[actor];
    const opponent = otherSide(actor);
    if (count === 1) {
      bout.actions.push({ ...recorded, beneficiary: null, points: 0, notation: "Sw", label: "Stalling warning" });
    } else if (count === 2 || count === 3) {
      bout.actions.push({ ...recorded, beneficiary: opponent, points: 1, notation: "S1", label: "Stalling" });
    } else if (count === 4) {
      bout.actions.push({ ...recorded, beneficiary: opponent, points: 2, notation: "S2", label: "Stalling" });
    } else {
      bout.actions.push({
        ...recorded,
        beneficiary: null,
        points: 0,
        notation: "DQ",
        label: "Stalling disqualification",
      });
    }
    return true;
  }
  if (recorded.kind === "caution") {
    bout.cautions[actor] += 1;
    const count = bout.cautions[actor];
    if (count <= FREE_CAUTION_WARNINGS) {
      bout.actions.push({ ...recorded, beneficiary: null, points: 0, notation: "C", label: "Caution" });
    } else {
      bout.actions.push({
        ...recorded,
        beneficiary: otherSide(actor),
        points: 1,
        notation: "C1",
        label: "Caution penalty",
      });
    }
    return true;
  }
  if (recorded.kind === "penalty" || (recorded.kind === "dq" && recorded.label !== "Flagrant misconduct" && recorded.label !== "Stalling disqualification")) {
    const type = penaltyTypeOf(recorded);
    if (type === "flagrant" || recorded.kind === "dq") {
      bout.actions.push({
        ...recorded,
        kind: "dq",
        beneficiary: null,
        points: 0,
        notation: "DQ",
        label: recorded.label || "Flagrant misconduct",
      });
      return true;
    }
    if (!bout.lockedHands) bout.lockedHands = { green: 0, red: 0 };
    if (type === "locked") {
      bout.lockedHands[actor] += 1;
      const outcome = lockedHandsOutcome(bout.lockedHands[actor]);
      if (outcome === "dq") {
        bout.actions.push({
          ...recorded,
          kind: "penalty",
          beneficiary: null,
          points: 0,
          notation: penaltyNotation(type, "dq"),
          label: PENALTY_LABEL[type],
          detail: type,
        });
        return true;
      }
      bout.actions.push({
        ...recorded,
        kind: "penalty",
        beneficiary: otherSide(actor),
        points: outcome,
        notation: penaltyNotation(type, outcome),
        label: PENALTY_LABEL[type],
        detail: type,
      });
      return true;
    }
    bout.chart[actor] += 1;
    const outcome = chartPoints(bout.chart[actor]);
    if (outcome === "dq") {
      bout.actions.push({
        ...recorded,
        kind: "penalty",
        beneficiary: null,
        points: 0,
        notation: penaltyNotation(type, "dq"),
        label: PENALTY_LABEL[type],
        detail: type,
      });
      return true;
    }
    bout.actions.push({
      ...recorded,
      kind: "penalty",
      beneficiary: otherSide(actor),
      points: outcome,
      notation: penaltyNotation(type, outcome),
      label: PENALTY_LABEL[type],
      detail: type,
    });
    return true;
  }
  if (recorded.kind === "dq") {
    bout.actions.push({ ...recorded, beneficiary: null, points: 0, notation: "DQ" });
    return true;
  }
  if (recorded.kind === "riding") {
    bout.actions.push({ ...recorded });
    bout.ridingAwarded = true;
    return true;
  }
  bout.actions.push({ ...recorded });
  return true;
}

function recomputeLivePending(bout: Bout): void {
  bout.pending = null;
  bout.pendingSide = null;
  const total = scores(bout);
  const lead = Math.abs(total.green - total.red);
  if (lead >= 15) {
    bout.pending = "tech";
    bout.pendingSide = total.green > total.red ? "green" : "red";
    bout.running = false;
    bout.anchorAt = null;
    return;
  }
  if (bout.stalling.green >= 5) {
    bout.pending = "dq-stall";
    bout.pendingSide = "green";
    bout.running = false;
    bout.anchorAt = null;
    return;
  }
  if (bout.stalling.red >= 5) {
    bout.pending = "dq-stall";
    bout.pendingSide = "red";
    bout.running = false;
    bout.anchorAt = null;
    return;
  }
  if (bout.chart.green >= 4 || (bout.lockedHands?.green ?? 0) >= 4) {
    bout.pending = "dq-chart";
    bout.pendingSide = "green";
    bout.running = false;
    bout.anchorAt = null;
    return;
  }
  if (bout.chart.red >= 4 || (bout.lockedHands?.red ?? 0) >= 4) {
    bout.pending = "dq-chart";
    bout.pendingSide = "red";
    bout.running = false;
    bout.anchorAt = null;
    return;
  }
  const period = currentPeriod(bout);
  if (period.kind === "sudden" || period.kind === "ultimate" || period.kind === "rideout") {
    const scoredHere = bout.actions.some(
      (action) =>
        action.periodId === period.id && action.points > 0 && action.kind !== "riding" && action.kind !== "rideout",
    );
    if (scoredHere && total.green !== total.red) {
      bout.pending = "sudden";
      bout.pendingSide = total.green > total.red ? "green" : "red";
      bout.running = false;
      bout.anchorAt = null;
      return;
    }
  }
  if (bout.remainingMs === 0) bout.pending = "period";
}

function recomputeFinishedResult(bout: Bout): boolean {
  if (!bout.result) return false;
  const total = scores(bout);
  const pin = [...bout.actions].reverse().find((action) => action.kind === "pin");
  if (pin) {
    bout.result = {
      ...bout.result,
      winner: pin.actor,
      winType: "fall",
      label: bout.result.fallTimeMs != null ? fallBookLabel(bout.result.fallTimeMs) : bout.result.label || "Fall",
      greenScore: total.green,
      redScore: total.red,
    };
    bout.status = "finished";
    return true;
  }
  const kept = bout.result.winType;
  if (kept === "forfeit" || kept === "default" || kept === "dq") {
    bout.result = {
      ...bout.result,
      greenScore: total.green,
      redScore: total.red,
    };
    return true;
  }
  if (total.green === total.red) return false;
  const winner: Side = total.green > total.red ? "green" : "red";
  const winType = classifyMargin(Math.abs(total.green - total.red));
  bout.result = {
    ...bout.result,
    winner,
    winType,
    label: resultLabel(winType),
    greenScore: total.green,
    redScore: total.red,
  };
  return true;
}

function periodSpecFromBook(ruleset: Ruleset, id: string, short: string): PeriodSpec {
  const regulation = regulationPeriods(ruleset);
  const listed = regulation.find((period) => period.id === id);
  if (listed) return listed;
  if (id === "utb") return ultimatePeriod();
  if (id === "ro1") return rideoutPeriod(1);
  if (id === "ro2") return rideoutPeriod(2);
  const sudden = /^sv(\d+)$/.exec(id);
  if (sudden) return suddenPeriod(ruleset, Number(sudden[1]));
  const tiebreak = /^tb(\d+)-([12])$/.exec(id);
  if (tiebreak) return tiebreakPeriod(Number(tiebreak[1]), tiebreak[2] === "2" ? 2 : 1);
  return {
    id,
    label: short,
    short,
    durationMs: 120_000,
    kind: "regulation",
    round: 0,
  };
}

function boutFromBookEntry(entry: BookEntry): Bout {
  const periods =
    entry.periods.length > 0
      ? entry.periods.map((period) => periodSpecFromBook(entry.ruleset, period.id, period.short))
      : regulationPeriods(entry.ruleset);
  const bout: Bout = {
    id: entry.id,
    ruleset: entry.ruleset,
    weight: entry.weight,
    green: entry.green,
    red: entry.red,
    status: "finished",
    periods,
    periodIndex: Math.max(0, periods.length - 1),
    remainingMs: 0,
    running: false,
    anchorAt: null,
    position: "neutral",
    ridingGreenMs: 0,
    ridingRedMs: 0,
    ridingPhase: "regulation",
    ridingAwarded: entry.actions.some((action) => action.kind === "riding"),
    stalling: { green: 0, red: 0 },
    chart: { green: 0, red: 0 },
    lockedHands: { green: 0, red: 0 },
    cautions: { green: 0, red: 0 },
    actions: entry.actions,
    result: {
      winner: entry.winner,
      winType: entry.winType,
      label: entry.resultLabel,
      greenScore: entry.greenScore,
      redScore: entry.redScore,
      endedAt: entry.finishedAt,
      clockMs: 0,
      periodId: periods[periods.length - 1]?.id ?? "p1",
      ...(entry.fallTimeMs != null ? { fallTimeMs: entry.fallTimeMs } : {}),
    },
    pending: null,
    pendingSide: null,
    injuryRemainingMs: { green: INJURY_LIMIT_MS, red: INJURY_LIMIT_MS },
    bloodRemainingMs: { green: BLOOD_LIMIT_MS, red: BLOOD_LIMIT_MS },
    medicalActive: null,
    startedAt: entry.finishedAt,
    periodStarts: entry.periodStarts ?? {},
  };
  bout.periodStarts = filledPeriodStarts(bout);
  const replayed = replayBoutActions(bout, bout.actions);
  return replayed ?? bout;
}

function bookFromCorrectedBout(original: BookEntry, bout: Bout): BookEntry | null {
  if (!bout.result) return null;
  const next: BookEntry = {
    ...original,
    greenScore: bout.result.greenScore,
    redScore: bout.result.redScore,
    winner: bout.result.winner,
    winType: bout.result.winType,
    resultLabel: bout.result.label,
    periods: bout.periods.map((period) => ({
      id: period.id,
      short: period.short,
      green: periodNotation(bout, "green", period.id),
      red: periodNotation(bout, "red", period.id),
    })),
    actions: bout.actions,
    periodStarts: { ...bout.periodStarts },
  };
  if (bout.result.fallTimeMs != null) next.fallTimeMs = bout.result.fallTimeMs;
  else if (bout.result.winType !== "fall") delete next.fallTimeMs;
  return next;
}
