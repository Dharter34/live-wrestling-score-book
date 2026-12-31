import {
  adjustPeriodClock,
  boutHasMaterialProgress,
  canAwardPin,
  canScoreMove,
  canScoreNearFall,
  cautionStatus,
  confirmPending,
  controlLabel,
  actionsForCell,
  createBout,
  currentPeriod,
  deleteBookAction,
  deleteBoutAction,
  dismissPending,
  endPeriod,
  finishBout,
  formatClock,
  formatRiding,
  leader,
  medicalClockLabel,
  bookResultLabel,
  uiResultLabel,
  chronologicalSequence,
  firstPointActionIds,
  formatChoices,
  recordDefault,
  recordInjuryChoice,
  recordPeriodChoice,
  scoreCoachCall,
  startMedicalClock,
  ultimateTiebreakChooser,
  nearFallChoices,
  otherSide,
  periodNotation,
  readableNotation,
  positionChoiceLabel,
  recordPin,
  reviseBookAction,
  reviseBoutAction,
  ridingAdvantage,
  rulesetLabel,
  scoreCaution,
  scoreMove,
  scoreNearFall,
  scorePenalty,
  scoreStalling,
  scores,
  setPosition,
  setRunning,
  stopMedicalClock,
  syncBout,
  toBookEntry,
  type ActionRevision,
  type BookEntry,
  type Bout,
  type MedicalKind,
  type PenaltyType,
  type PeriodSpec,
  type Position,
  type Ruleset,
  type ScoreAction,
  type Side,
  type WinType,
} from "./rules.ts";
import {
  addRosterWrestler,
  findRosterWrestler,
  groupWrestlersByTeamAndWeight,
  sortWrestlersByWeightClass,
  patchRosterWrestlers,
  removeRosterWrestler,
  renameRosterTeam,
  rosterPickLabel,
  updateRosterWrestler,
  wrestlersOnTeam,
  type RosterState,
  type RosterWrestler,
} from "./roster.ts";
import {
  bookToCsv,
  bookToPlainText,
  downloadTextFile,
  exportFilename,
  openPrintableSummary,
} from "./export.ts";
import {
  buildScoutingReport,
  WIN_TYPE_LABELS,
  type ScoutingReport,
} from "./scouting.ts";
import {
  loadBook,
  loadCurrent,
  loadDeletePassword,
  loadNextDualPending,
  loadRoster,
  loadRuleset,
  loadSavedMatches,
  loadTeamScore,
  loadWeights,
  restoreDefaultWeights,
  saveBook,
  saveCurrent,
  saveDeletePassword,
  saveNextDualPending,
  saveRoster,
  saveRuleset,
  saveSavedMatches,
  saveTeamScore,
  saveWeights,
} from "./storage.ts";
import {
  addWeightClass,
  defaultWeightList,
  listedWeightOrFirst,
  moveWeight,
  removeWeightClass,
  replaceWeightClass,
  sortWeightList,
} from "./weights.ts";
import {
  finishDual,
  finishMatchReady,
  formatMatchDate,
  matchLogLabel,
  missingWeights,
  removeSavedMatch,
  sessionRuleset,
  type RefereeVerification,
  type SavedMatch,
} from "./dual.ts";
import {
  createPasswordRecord,
  passwordIsSet,
  passwordMatches,
} from "./deletepass.ts";
import {
  addTeamDeduction,
  awardTeamPointsForBout,
  parseDeductionPoints,
  deleteBoutFromBook,
  rebuildBoutActionDeductions,
  reconcileTeamScore,
  replaceBoutTeamPoints,
  removeTeamScoreEntry,
  teamTotals,
  type TeamIndex,
  type TeamScoreEntry,
} from "./teamscore.ts";
import {
  TAP_PAUSE_MS,
  applyKeyboardScore,
  isTypingTarget,
} from "./keyboard.ts";
import { readBoutLayout } from "./layout.ts";
import {
  currentDualTabView,
  listCompletedDuals,
  reviewCompletedDual,
} from "./review.ts";

type View = "home" | "setup" | "live" | "detail" | "roster" | "scouting" | "saved" | "completed" | "nextDual" | "weights";
type ReviewReturnView = "home" | "completed" | "nextDual";

type DeleteTarget = { kind: "current" } | { kind: "saved"; id: string };

type DeleteGate =
  | { step: "set"; target: DeleteTarget; error: string }
  | { step: "enter"; target: DeleteTarget; error: string }
  | { step: "confirm"; target: DeleteTarget }
  | null;

type Sheet =
  | { kind: "near"; side: Side }
  | { kind: "penalty"; side: Side }
  | { kind: "end" }
  | { kind: "choice" }
  | { kind: "injury-choice"; chooser: Side }
  | { kind: "forfeit" }
  | { kind: "verify" }
  | { kind: "cell"; source: "live" | "detail"; side: Side; periodId: string }
  | null;

interface SetupDraft {
  ruleset: Ruleset;
  weight: string;
  customWeight: string;
  greenName: string;
  greenTeam: string;
  redName: string;
  redTeam: string;
  greenRosterPick: string;
  redRosterPick: string;
  /** Which roster team (index in teamNames) maps to green; red gets the other. */
  greenTeamSlot: 0 | 1;
}

const PENALTIES: Array<{ type: PenaltyType; label: string }> = [
  { type: "technical", label: "Technical violation" },
  { type: "locked", label: "Locked hands · 1 pt, 1 pt, 2 pts, then DQ" },
  { type: "illegal", label: "Illegal hold" },
  { type: "roughness", label: "Unnecessary roughness" },
  { type: "unsportsmanlike", label: "Unsportsmanlike" },
  { type: "flagrant", label: "Flagrant misconduct" },
];

export function mount(root: HTMLElement): void {
  let view: View = "home";
  let bout = loadCurrent();
  let book = loadBook();
  let roster = loadRoster();
  let teamScore = reconcileTeamScore(loadTeamScore(), book, roster.teamNames);
  let matches = loadSavedMatches();
  let nextDualPending = loadNextDualPending();
  let savedMatchId: string | null = null;
  let detailFromSaved = false;
  let reviewReturnView: ReviewReturnView = "home";
  let deleteGate: DeleteGate = null;
  let nextDualNames: [string, string] = ["", ""];
  let detailId: string | null = null;
  let sheet: Sheet = null;
  let undo: Bout[] = [];
  let detailUndo: Array<{ book: BookEntry[]; teamScore: TeamScoreEntry[] }> = [];
  let draft: SetupDraft = emptyDraft(loadRuleset());
  let rosterEditId: string | null = null;
  let rosterForm = { name: "", weight: "", teamIndex: 0 as 0 | 1 };
  let rosterTeamPage: 0 | 1 = 0;
  let rosterReturnView: View = "home";
  let weightsReturnView: View = "home";
  let weightsRuleset: Ruleset = loadRuleset();
  let weightsAdd = "";
  let rosterCustomWeight = "";
  let choiceChooser: Side | null = null;
  let choiceDiskWinner: Side | null = null;
  let choiceDeferred = false;
  /** Wrestler designated to have period-2 choice (before any defer); period 3 goes to the other. */
  let period2DesignatedChooser: Side | null = null;
  /** Wrestler who chose the start of the first ride-out; the other wrestler chooses the second. */
  let rideout1Chooser: Side | null = null;
  let tb1Chooser: Side | null = null;
  let verifyDraft: RefereeVerification = { name: "", verified: false };
  let liveTab: "score" | "cautions" = "score";
  let pendingTaps: { side: Side; count: number } | null = null;
  let tapTimer = 0;
  let raf = 0;

  if (nextDualPending) view = "nextDual";
  else if (bout?.status === "live") view = "live";

  const openChoiceSheet = () => {
    sheet = { kind: "choice" };
    choiceDeferred = false;
    choiceDiskWinner = null;
    if (!bout) {
      choiceChooser = null;
      return;
    }
    const period = currentPeriod(bout);
    if (period.id === "p3" && period2DesignatedChooser) {
      choiceChooser = otherSide(period2DesignatedChooser);
    } else if (period.id === "ro2" && rideout1Chooser) {
      choiceChooser = otherSide(rideout1Chooser);
    } else if ((period.id === "tb1-2" || period.short === "TB2") && tb1Chooser) {
      choiceChooser = otherSide(tb1Chooser);
    } else if (period.kind === "ultimate") {
      choiceChooser = ultimateTiebreakChooser(bout);
      choiceDiskWinner = choiceChooser;
    } else if (period.id === "p2" || period.kind === "tiebreak" || period.kind === "rideout") {
      choiceChooser = null;
    } else {
      choiceChooser = null;
    }
    if (choiceChooser) choiceDiskWinner = choiceChooser;
  };

  const returnLiveToSetup = () => {
    if (!bout) return;
    roster = loadRoster();
    const live = syncBout(bout, now());
    if (boutHasMaterialProgress(live)) {
      const ok = window.confirm(
        "Going back clears this live bout and returns to bout setup so you can fix the wrestlers or weight. Scores and clock on this bout will be lost. The session scorebook is not changed. Continue?",
      );
      if (!ok) return;
    }
    draft = boutToSetupDraft(live, roster);
    bout = null;
    undo = [];
    sheet = null;
    liveTab = "score";
    clearPendingTaps();
    choiceChooser = null;
    choiceDeferred = false;
    period2DesignatedChooser = null;
    rideout1Chooser = null;
    view = "setup";
    persist();
    render();
  };

  const persist = () => {
    saveCurrent(bout && bout.status === "live" ? bout : null);
    saveBook(book);
    saveTeamScore(teamScore);
    saveSavedMatches(matches);
    saveNextDualPending(nextDualPending);
  };

  const currentRuleset = () => sessionRuleset(book, loadRuleset());

  const clearLiveBout = () => {
    if (bout) teamScore = teamScore.filter((item) => item.boutId !== bout?.id);
    bout = null;
    undo = [];
    sheet = null;
    liveTab = "score";
    clearPendingTaps();
    choiceChooser = null;
    choiceDeferred = false;
    period2DesignatedChooser = null;
    rideout1Chooser = null;
  };

  const clearCurrentDual = () => {
    clearLiveBout();
    book = [];
    teamScore = [];
    detailId = null;
    detailFromSaved = false;
    persist();
  };

  const applySavedSession = () => {
    book = [];
    teamScore = [];
    clearLiveBout();
    detailId = null;
    detailFromSaved = false;
  };

  const removeFinishedBout = (boutId: string) => {
    const next = deleteBoutFromBook(book, teamScore, boutId);
    book = next.book;
    teamScore = next.teamScore;
    if (detailId === boutId) detailId = null;
    persist();
  };

  const clearPendingTaps = () => {
    if (tapTimer) {
      window.clearTimeout(tapTimer);
      tapTimer = 0;
    }
    pendingTaps = null;
  };

  const flushPendingTaps = (rerender = true) => {
    if (tapTimer) {
      window.clearTimeout(tapTimer);
      tapTimer = 0;
    }
    const pending = pendingTaps;
    pendingTaps = null;
    if (!pending) return;
    if (!bout || bout.status !== "live" || view !== "live") {
      if (rerender) render();
      return;
    }
    const live = syncBout(bout, now());
    const next = applyKeyboardScore(live, pending.side, pending.count, now());
    if (next.actions.length > live.actions.length) {
      commit(next);
      return;
    }
    if (rerender) render();
  };

  const scheduleTapScore = () => {
    if (tapTimer) window.clearTimeout(tapTimer);
    tapTimer = window.setTimeout(() => {
      tapTimer = 0;
      flushPendingTaps();
    }, TAP_PAUSE_MS);
  };

  const handleScoreTap = (side: Side) => {
    if (pendingTaps && pendingTaps.side !== side) flushPendingTaps(false);
    const count = pendingTaps?.side === side ? pendingTaps.count + 1 : 1;
    pendingTaps = { side, count };
    scheduleTapScore();
    render();
  };

  const pendingTapHtml = (side: Side) => {
    if (!pendingTaps || pendingTaps.side !== side) return "";
    return `<div class="tap-pending ${side}" data-tap-pending="${side}" aria-live="polite">${pendingTaps.count}</div>`;
  };

  const syncTeamScore = () => {
    roster = loadRoster();
    teamScore = reconcileTeamScore(teamScore, book, roster.teamNames);
  };

  const commit = (next: Bout, remember = true) => {
    if (remember && bout) undo.push(structuredClone(bout));
    bout = next;
    syncBoutDeductions(bout);
    if (bout.status === "finished" && bout.result) {
      const entry = toBookEntry(bout);
      book = [entry, ...book.filter((item) => item.id !== entry.id)];
      roster = loadRoster();
      teamScore = awardTeamPointsForBout(teamScore, entry, roster.teamNames);
      teamScore = rebuildBoutActionDeductions(teamScore, entry, roster.teamNames);
      detailId = entry.id;
      view = "detail";
      undo = [];
      detailUndo = [];
      liveTab = "score";
    }
    persist();
    render();
  };

  const syncBoutDeductions = (live: Bout) => {
    roster = loadRoster();
    teamScore = rebuildBoutActionDeductions(teamScore, live, roster.teamNames);
  };

  const now = () => Date.now();

  const tick = () => {
    if (bout?.status === "live" && (bout.running || bout.medicalActive?.running)) {
      const before = bout;
      const synced = syncBout(bout, now());
      const periodExpired = synced.remainingMs === 0 && before.remainingMs !== 0;
      const medicalExpired =
        before.medicalActive?.running &&
        (!synced.medicalActive?.running || synced.medicalActive.side !== before.medicalActive.side);
      const ridingChanged =
        synced.ridingGreenMs !== bout.ridingGreenMs || synced.ridingRedMs !== bout.ridingRedMs;
      bout = synced;
      if (periodExpired || medicalExpired) {
        persist();
        render();
      } else {
        const clock = root.querySelector("[data-clock]");
        if (clock) {
          clock.textContent = formatClock(bout.remainingMs);
          clock.classList.toggle("low", bout.remainingMs <= 10_000);
        }
        if (ridingChanged) {
          const riding = root.querySelector("[data-riding]");
          if (riding) riding.textContent = ridingText(bout);
        }
        updateMedicalDisplay(bout);
        const secondTick =
          Math.floor(synced.remainingMs / 1000) !== Math.floor((synced.remainingMs + 250) / 1000) ||
          medicalSecondChanged(before, synced);
        if (secondTick) persist();
      }
    }
    raf = window.requestAnimationFrame(tick);
  };

  window.addEventListener("resize", () => {
    if (view !== "live") return;
    const next = readBoutLayout(window);
    const shell = root.querySelector(".live-shell");
    if (!(shell instanceof HTMLElement) || shell.dataset.boutLayout !== next) render();
  });

  const render = () => {
    if (bout?.status === "live") bout = syncBout(bout, now());
    root.innerHTML = "";
    const shell = document.createElement("div");
    shell.className = view === "live" ? "shell live-shell" : "shell";
    if (view === "live") {
      const layout = readBoutLayout(window);
      shell.dataset.boutLayout = layout;
      document.documentElement.dataset.boutLayout = layout;
    } else {
      delete document.documentElement.dataset.boutLayout;
    }
    if (view === "home") shell.append(renderHome());
    else if (view === "setup") shell.append(renderSetup());
    else if (view === "live" && bout) shell.append(renderLive(bout));
    else if (view === "detail") shell.append(renderDetail());
    else if (view === "roster") shell.append(renderRoster());
    else if (view === "scouting") shell.append(renderScouting());
    else if (view === "saved") shell.append(renderSavedMatch());
    else if (view === "completed") shell.append(renderCompletedDuals());
    else if (view === "nextDual") shell.append(renderNextDual());
    else if (view === "weights") shell.append(renderWeights());
    root.append(shell);
    if (sheet?.kind === "cell") root.append(renderCellSheet());
    else if (sheet?.kind === "forfeit") root.append(renderSheet(createBout(draftBout())));
    else if (sheet?.kind === "verify") root.append(renderVerifySheet());
    else if (sheet && bout) root.append(renderSheet(bout));
    if (deleteGate) root.append(renderDeleteGate());
  };

  const renderHome = () => {
    const wrap = document.createElement("div");
    wrap.className = "stack";
    wrap.innerHTML = `
      <header class="hero">
        <p class="kicker">Folkstyle</p>
        <h1>Score Book</h1>
        <p>Live mat-side scoring for high school and college. The current bout and this session's book stay in this browser.</p>
      </header>
    `;
    wrap.append(renderAppTabs("current"));
    wrap.append(renderDualCard());
    const start = button("New bout", "primary block", () => {
      if (nextDualPending) {
        view = "nextDual";
        render();
        return;
      }
      if (bout?.status === "live" && !window.confirm("A bout is still live. Start a new one and leave the current bout?")) return;
      draft = emptyDraft(loadRuleset());
      roster = loadRoster();
      view = "setup";
      sheet = null;
      render();
    });
    wrap.append(renderTeamScoreCard());
    wrap.append(renderWeightTeamScore());
    wrap.append(start);
    wrap.append(button("Wrestler roster", "block", () => {
      roster = loadRoster();
      rosterEditId = null;
      rosterTeamPage = 0;
      rosterForm = { name: "", weight: "", teamIndex: 0 };
      rosterCustomWeight = "";
      rosterReturnView = "home";
      view = "roster";
      render();
    }));
    wrap.append(button("Weight classes", "block", () => {
      weightsRuleset = currentRuleset();
      weightsAdd = "";
      weightsReturnView = "home";
      view = "weights";
      render();
    }));
    wrap.append(button("Scouting report", "block", () => {
      book = loadBook();
      view = "scouting";
      render();
    }));
    if (bout?.status === "live") {
      wrap.append(button("Resume live bout", "block", () => {
        view = "live";
        render();
      }));
    }
    const heading = document.createElement("p");
    heading.className = "kicker";
    heading.textContent = "Session scorebook";
    wrap.append(heading);
    if (book.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No finished bouts yet.";
      wrap.append(empty);
    } else {
      const list = document.createElement("div");
      list.className = "book";
      for (const entry of book) list.append(bookButton(entry));
      wrap.append(list);
    }
    const exportKicker = document.createElement("p");
    exportKicker.className = "kicker";
    exportKicker.textContent = "Export";
    wrap.append(exportKicker);
    const exportRow = document.createElement("div");
    exportRow.className = "row export-row";
    exportRow.append(
      button("Download CSV", "block flex", () => {
        book = loadBook();
        if (book.length === 0) {
          window.alert("No finished bouts to export. Finish a bout first.");
          return;
        }
        downloadTextFile(exportFilename("csv"), bookToCsv(book, teamScoreExport()), "text/csv;charset=utf-8");
      }),
      button("Print summary", "block flex", () => {
        book = loadBook();
        if (book.length === 0) {
          window.alert("No finished bouts to export. Finish a bout first.");
          return;
        }
        openPrintableSummary(bookToPlainText(book, teamScoreExport()));
      }),
    );
    wrap.append(exportRow);
    wrap.append(renderMatchLog());
    return wrap;
  };

  const renderDualCard = () => {
    roster = loadRoster();
    const ruleset = currentRuleset();
    const weights = loadWeights(ruleset);
    const open = missingWeights(book, ruleset, weights);
    const ready = finishMatchReady(book, ruleset, weights);
    const totals = teamTotals(teamScore);
    const card = document.createElement("section");
    card.className = "card dual-card";
    card.dataset.dualCard = "true";
    card.innerHTML = `
      <p class="kicker">Current dual</p>
      <p><strong>${esc(roster.teamNames[0])}</strong> ${totals[0]} – ${totals[1]} <strong>${esc(roster.teamNames[1])}</strong></p>
      <p class="muted">${esc(ruleset === "ncaa" ? "College" : "High School")} · ${book.length} finished bout${book.length === 1 ? "" : "s"}</p>
    `;
    if (ready) {
      const done = document.createElement("p");
      done.className = "muted";
      done.dataset.dualComplete = "true";
      done.textContent = "Every weight in this ruleset has a finished bout.";
      card.append(done);
    } else {
      const openNote = document.createElement("p");
      openNote.className = "open-weights";
      openNote.dataset.openWeights = open.join(",");
      openNote.textContent = `Still open: ${open.join(", ")}`;
      card.append(openNote);
    }
    if (book.length > 0) {
      const finish = button("Finish match", "primary block", () => {
        void beginFinishDual();
      });
      finish.dataset.finishMatch = "true";
      card.append(finish);
      const remove = button("Delete this dual", "danger block", () => {
        beginDelete({ kind: "current" });
      });
      remove.dataset.deleteCurrentDual = "true";
      card.append(remove);
    } else if (bout?.status === "live" || teamScore.length > 0) {
      const remove = button("Delete this dual", "danger block", () => {
        beginDelete({ kind: "current" });
      });
      remove.dataset.deleteCurrentDual = "true";
      card.append(remove);
    }
    return card;
  };

  const beginFinishDual = async () => {
    roster = loadRoster();
    syncTeamScore();
    if (book.length === 0) {
      window.alert("Finish at least one bout before saving the dual.");
      return;
    }
    if (bout?.status === "live") {
      if (!window.confirm("A bout is still live. Finish the dual and discard the live bout?")) return;
    }
    const ruleset = currentRuleset();
    const open = missingWeights(book, ruleset, loadWeights(ruleset));
    if (open.length > 0) {
      const ok = window.confirm(
        `These weights have not wrestled: ${open.join(", ")}. Finish the match anyway and save this dual?`,
      );
      if (!ok) return;
    }
    verifyDraft = { name: "", verified: false };
    sheet = { kind: "verify" };
    render();
  };

  const finishCurrentDual = (referee?: RefereeVerification) => {
    roster = loadRoster();
    syncTeamScore();
    const ruleset = currentRuleset();
    const saved = finishDual(matches, {
      teamNames: roster.teamNames,
      ruleset,
      book,
      teamScore,
      referee,
    });
    matches = saved.matches;
    applySavedSession();
    nextDualPending = true;
    nextDualNames = ["", ""];
    sheet = null;
    persist();
    view = "nextDual";
    render();
  };

  const renderMatchLog = () => {
    const wrap = document.createElement("section");
    wrap.className = "stack";
    wrap.dataset.matchLog = "true";
    const heading = document.createElement("p");
    heading.className = "kicker";
    heading.textContent = "Match log";
    wrap.append(heading);
    if (matches.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No saved matches yet. Finish a dual to keep it here.";
      wrap.append(empty);
      return wrap;
    }
    const list = document.createElement("div");
    list.className = "book";
    for (const match of matches) {
      list.append(savedMatchButton(match));
    }
    wrap.append(list);
    return wrap;
  };

  const savedMatchButton = (match: SavedMatch) => {
    const item = document.createElement("div");
    item.className = "book-item";
    item.dataset.savedMatch = match.id;
    const open = document.createElement("button");
    open.type = "button";
    open.className = "book-open";
    open.innerHTML = `
      <span>
        <b>${esc(matchLogLabel(match))}</b>
        <span class="muted">${esc(formatMatchDate(match.finishedAt))}</span>
        <span class="muted">${match.book.length} bout${match.book.length === 1 ? "" : "s"} · ${esc(match.ruleset === "ncaa" ? "College" : "High School")}</span>
      </span>
    `;
    open.addEventListener("click", () => {
      openCompletedDual(match.id, view === "completed" ? "completed" : view === "nextDual" ? "nextDual" : "home");
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn danger book-delete";
    remove.dataset.deleteSavedMatch = match.id;
    remove.textContent = "Delete";
    remove.setAttribute("aria-label", `Delete saved match ${matchLogLabel(match)}`);
    remove.addEventListener("click", (event) => {
      event.stopPropagation();
      beginDelete({ kind: "saved", id: match.id });
    });
    item.append(open, remove);
    return item;
  };

  const renderNextDual = () => {
    const wrap = document.createElement("form");
    wrap.className = "stack";
    wrap.dataset.nextDual = "true";
    wrap.innerHTML = `
      <header class="hero">
        <p class="kicker">Next dual</p>
        <h1>New schools</h1>
        <p>The last dual is saved. Use Completed duals to review it without starting a new dual. Set the two school names only when you are ready for the next dual. Roster wrestlers stay unless you replace a school name.</p>
      </header>
    `;
    wrap.append(textField("Team 1 school", "team0", nextDualNames[0], "School"));
    wrap.append(textField("Team 2 school", "team1", nextDualNames[1], "School"));
    const go = document.createElement("button");
    go.className = "btn primary block";
    go.type = "submit";
    go.textContent = "Start next dual";
    wrap.append(go);
    wrap.insertBefore(renderAppTabs("current"), wrap.firstChild);
    wrap.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = new FormData(wrap);
      const team0 = String(data.get("team0") ?? "").trim();
      const team1 = String(data.get("team1") ?? "").trim();
      nextDualNames = [team0, team1];
      if (!team0 || !team1) {
        window.alert("Enter both school names for the next dual.");
        return;
      }
      if (team0.toLowerCase() === team1.toLowerCase()) {
        window.alert("Enter two different school names.");
        return;
      }
      roster = loadRoster();
      roster = renameRosterTeam(roster, 0, team0);
      roster = renameRosterTeam(roster, 1, team1);
      saveRoster(roster);
      nextDualPending = false;
      persist();
      view = "home";
      render();
    });
    return wrap;
  };

  const savedMatchById = () => matches.find((item) => item.id === savedMatchId) ?? null;

  const reviewContext = () => ({
    session: { book, teamScore, current: bout },
    nextDualPending,
    rosterTeamNames: loadRoster().teamNames,
  });

  const applyReviewContext = (opened: ReturnType<typeof reviewCompletedDual>) => {
    book = opened.session.book;
    teamScore = opened.session.teamScore;
    bout = opened.session.current;
    nextDualPending = opened.nextDualPending;
  };

  const leaveCompletedReview = () => {
    savedMatchId = null;
    detailFromSaved = false;
    view = reviewReturnView === "completed"
      ? "completed"
      : currentDualTabView(nextDualPending);
    render();
  };

  const openCompletedDual = (id: string, from: ReviewReturnView) => {
    roster = loadRoster();
    const opened = reviewCompletedDual(reviewContext(), matches, id);
    applyReviewContext(opened);
    reviewReturnView = from;
    savedMatchId = opened.match?.id ?? id;
    detailFromSaved = false;
    sheet = null;
    view = "saved";
    render();
  };

  const renderAppTabs = (active: "current" | "completed") => {
    const tabs = document.createElement("div");
    tabs.className = "app-tabs";
    tabs.setAttribute("role", "tablist");
    tabs.dataset.appTabs = "true";
    const current = button(nextDualPending ? "Next dual" : "Current dual", "app-tab", () => {
      view = currentDualTabView(nextDualPending);
      savedMatchId = null;
      detailFromSaved = false;
      sheet = null;
      render();
    });
    current.dataset.appTab = "current";
    current.setAttribute("role", "tab");
    current.setAttribute("aria-selected", active === "current" ? "true" : "false");
    const completed = button("Completed duals", "app-tab", () => {
      view = "completed";
      savedMatchId = null;
      detailFromSaved = false;
      sheet = null;
      render();
    });
    completed.dataset.appTab = "completed";
    completed.setAttribute("role", "tab");
    completed.setAttribute("aria-selected", active === "completed" ? "true" : "false");
    tabs.append(current, completed);
    return tabs;
  };

  const renderCompletedDuals = () => {
    matches = loadSavedMatches();
    const wrap = document.createElement("div");
    wrap.className = "stack";
    wrap.dataset.completedDuals = "true";
    wrap.append(renderAppTabs("completed"));
    const hero = document.createElement("header");
    hero.className = "hero";
    hero.innerHTML = `
      <p class="kicker">Review</p>
      <h1>Completed duals</h1>
      <p>Open any finished dual to review bouts, scores, and results. This does not start a new dual or replace the current dual.</p>
    `;
    wrap.append(hero);
    const listed = listCompletedDuals(matches);
    if (listed.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No completed duals yet. Finish a match to keep it here.";
      wrap.append(empty);
      return wrap;
    }
    const list = document.createElement("div");
    list.className = "book";
    for (const match of listed) list.append(savedMatchButton(match));
    wrap.append(list);
    return wrap;
  };

  const renderSavedMatch = () => {
    const match = savedMatchById();
    const wrap = document.createElement("div");
    wrap.className = "stack";
    wrap.dataset.savedMatchView = match?.id ?? "";
    wrap.append(renderAppTabs("completed"));
    const top = document.createElement("div");
    top.className = "topbar";
    top.append(button("Back", "", () => {
      leaveCompletedReview();
    }));
    const title = document.createElement("strong");
    title.textContent = "Completed dual review";
    top.append(title);
    top.append(document.createElement("span"));
    wrap.append(top);
    if (!match) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "That saved match is no longer in the log.";
      wrap.append(empty);
      return wrap;
    }
    const hero = document.createElement("section");
    hero.className = "hero";
    hero.innerHTML = `
      <p class="kicker">${esc(formatMatchDate(match.finishedAt))}</p>
      <h1>${esc(match.teamNames[0])} vs ${esc(match.teamNames[1])}</h1>
      <div class="result-score"><span>${match.teamTotals[0]}</span> – <span>${match.teamTotals[1]}</span></div>
      <p>${esc(match.ruleset === "ncaa" ? "College" : "High School")} · ${match.book.length} bout${match.book.length === 1 ? "" : "s"}</p>
    `;
    wrap.append(hero);
    wrap.append(refereeCard(match.referee));
    const list = document.createElement("div");
    list.className = "book";
    if (match.book.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "This saved match has no bouts.";
      wrap.append(empty);
    } else {
      for (const entry of match.book) {
        const item = document.createElement("div");
        item.className = "book-item";
        const winner = entry.winner === "green" ? entry.green.name : entry.red.name;
        const open = document.createElement("button");
        open.type = "button";
        open.className = "book-open";
        open.innerHTML = `
          <span>
            <b>${esc(entry.weight)} · ${esc(entry.green.name)} vs ${esc(entry.red.name)}</b>
            <span class="muted">${esc(winner)} wins · ${esc(uiResultLabel(entry))} · ${esc(bookResultLabel(entry))}</span>
            <span class="muted">${entry.greenScore}-${entry.redScore}</span>
          </span>
        `;
        open.addEventListener("click", () => {
          detailId = entry.id;
          detailFromSaved = true;
          view = "detail";
          sheet = null;
          detailUndo = [];
          render();
        });
        item.append(open);
        list.append(item);
      }
      wrap.append(list);
    }
    const exportRow = document.createElement("div");
    exportRow.className = "row export-row";
    const savedExport = () => ({
      teamNames: match.teamNames,
      entries: match.teamScore,
      referee: match.referee,
    });
    exportRow.append(
      button("Download CSV", "block flex", () => {
        downloadTextFile(exportFilename("csv"), bookToCsv(match.book, savedExport()), "text/csv;charset=utf-8");
      }),
      button("Print summary", "block flex", () => {
        openPrintableSummary(bookToPlainText(match.book, savedExport()));
      }),
    );
    wrap.append(exportRow);
    const remove = button("Delete saved match", "danger block", () => {
      beginDelete({ kind: "saved", id: match.id });
    });
    remove.dataset.deleteSavedMatch = match.id;
    wrap.append(remove);
    return wrap;
  };

  const beginDelete = (target: DeleteTarget) => {
    const record = loadDeletePassword();
    deleteGate = passwordIsSet(record)
      ? { step: "enter", target, error: "" }
      : { step: "set", target, error: "" };
    render();
  };

  const performDelete = (target: DeleteTarget) => {
    if (target.kind === "current") {
      clearCurrentDual();
      deleteGate = null;
      view = "home";
      render();
      return;
    }
    matches = removeSavedMatch(matches, target.id);
    if (savedMatchId === target.id) {
      savedMatchId = null;
      detailFromSaved = false;
      view = reviewReturnView === "completed"
        ? "completed"
        : currentDualTabView(nextDualPending);
    }
    persist();
    deleteGate = null;
    render();
  };

  const renderDeleteGate = () => {
    const back = document.createElement("div");
    back.className = "sheet-back";
    const panel = document.createElement("form");
    panel.className = "sheet";
    panel.dataset.deleteGate = deleteGate?.step ?? "";
    const close = () => {
      deleteGate = null;
      render();
    };
    back.addEventListener("click", (event) => {
      if (event.target === back) close();
    });
    const gate = deleteGate;
    if (!gate) return back;

    const targetLabel =
      gate.target.kind === "current" ? "this dual" : "this saved match";

    if (gate.step === "set") {
      panel.innerHTML = `
        <h2>Set delete password</h2>
        <p class="muted">The first time a whole match is deleted, set a password. It stays in this browser. Single-bout deletes do not need it.</p>
      `;
      const passwordField = textField("New password", "deletePassword", "", "Password");
      passwordField.querySelector("input")?.setAttribute("type", "password");
      const confirmField = textField("Confirm password", "deletePasswordConfirm", "", "Password");
      confirmField.querySelector("input")?.setAttribute("type", "password");
      panel.append(passwordField, confirmField);
      if (gate.error) {
        const err = document.createElement("p");
        err.className = "delete-error";
        err.dataset.deleteError = "true";
        err.textContent = gate.error;
        panel.append(err);
      }
      const save = document.createElement("button");
      save.className = "btn primary block";
      save.type = "submit";
      save.textContent = "Save password";
      panel.append(save);
      panel.addEventListener("submit", (event) => {
        event.preventDefault();
        void (async () => {
          const data = new FormData(panel);
          const password = String(data.get("deletePassword") ?? "");
          const confirmPassword = String(data.get("deletePasswordConfirm") ?? "");
          if (!password.trim()) {
            deleteGate = { step: "set", target: gate.target, error: "Enter a password." };
            render();
            return;
          }
          if (password.trim() !== confirmPassword.trim()) {
            deleteGate = { step: "set", target: gate.target, error: "Those passwords do not match." };
            render();
            return;
          }
          const record = await createPasswordRecord(password);
          if (!record) {
            deleteGate = { step: "set", target: gate.target, error: "Enter a password." };
            render();
            return;
          }
          saveDeletePassword(record);
          deleteGate = { step: "confirm", target: gate.target };
          render();
        })();
      });
    } else if (gate.step === "enter") {
      panel.innerHTML = `
        <h2>Delete password</h2>
        <p class="muted">Enter the delete password to remove ${esc(targetLabel)}.</p>
      `;
      const field = textField("Password", "deletePassword", "", "Password");
      field.querySelector("input")?.setAttribute("type", "password");
      panel.append(field);
      if (gate.error) {
        const err = document.createElement("p");
        err.className = "delete-error";
        err.dataset.deleteError = "true";
        err.textContent = gate.error;
        panel.append(err);
      }
      const unlock = document.createElement("button");
      unlock.className = "btn danger block";
      unlock.type = "submit";
      unlock.textContent = "Continue";
      panel.append(unlock);
      panel.addEventListener("submit", (event) => {
        event.preventDefault();
        void (async () => {
          const data = new FormData(panel);
          const password = String(data.get("deletePassword") ?? "");
          const ok = await passwordMatches(loadDeletePassword(), password);
          if (!ok) {
            deleteGate = {
              step: "enter",
              target: gate.target,
              error: "That password is wrong. Nothing was deleted.",
            };
            render();
            return;
          }
          deleteGate = { step: "confirm", target: gate.target };
          render();
        })();
      });
    } else {
      panel.innerHTML = `
        <h2>Confirm delete</h2>
        <p class="muted">${
          gate.target.kind === "current"
            ? "Delete this dual? The session book and team score will be cleared. The roster stays."
            : "Delete this saved match from the match log?"
        }</p>
      `;
      const confirm = button("Delete", "danger block", () => {
        performDelete(gate.target);
      });
      confirm.dataset.confirmDelete = "true";
      panel.append(confirm);
    }

    panel.append(button("Cancel", "ghost block", close));
    back.append(panel);
    return back;
  };

  const renderScouting = () => {
    book = loadBook();
    const wrap = document.createElement("div");
    wrap.className = "stack";
    const top = document.createElement("div");
    top.className = "topbar";
    top.append(button("Back", "", () => {
      view = "home";
      render();
    }));
    const title = document.createElement("h1");
    title.textContent = "Scouting";
    top.append(title);
    top.append(document.createElement("span"));
    wrap.append(top);

    if (book.length === 0) {
      const empty = document.createElement("div");
      empty.className = "card";
      empty.innerHTML = `<p class="muted">No finished bouts yet. Finish bouts in the scorebook to build a scouting report.</p>`;
      wrap.append(empty);
      return wrap;
    }

    const report = buildScoutingReport(book);
    wrap.append(scoutingSummaryCard(report));

    const hasNamedTeams = report.teams.some((team) => team.team !== "—");
    if (hasNamedTeams) {
      for (const team of report.teams) {
        wrap.append(scoutingTeamCard(team));
      }
    } else {
      wrap.append(scoutingWrestlerCard("All wrestlers", report.wrestlers));
    }

    return wrap;
  };

  const scoutingSummaryCard = (report: ScoutingReport) => {
    const card = document.createElement("div");
    card.className = "card scouting-card";
    const results = document.createElement("div");
    results.className = "scouting-results";
    for (const type of Object.keys(WIN_TYPE_LABELS) as WinType[]) {
      const count = report.resultCounts[type];
      if (count === 0) continue;
      const pill = document.createElement("span");
      pill.className = "pill";
      pill.textContent = `${WIN_TYPE_LABELS[type]}: ${count}`;
      results.append(pill);
    }
    card.innerHTML = `
      <p class="kicker">Session totals</p>
      <p><strong>${report.boutCount}</strong> bout${report.boutCount === 1 ? "" : "s"} wrestled</p>
    `;
    card.append(results);
    return card;
  };

  const scoutingTeamCard = (team: ScoutingReport["teams"][number]) => {
    const card = document.createElement("div");
    card.className = "card scouting-card";
    const head = document.createElement("p");
    head.innerHTML = `<span class="kicker">Team</span><br><strong>${esc(team.team)}</strong>`;
    card.append(head);
    card.append(scoutingTeamStats(team));
    if (team.wrestlers.length > 0) card.append(scoutingWrestlerTable(team.wrestlers));
    return card;
  };

  const scoutingTeamStats = (team: ScoutingReport["teams"][number]) => {
    const grid = document.createElement("div");
    grid.className = "scouting-stat-grid";
    const stats: Array<[string, string]> = [
      ["Bouts", String(team.bouts)],
      ["W-L", `${team.wins}-${team.losses}`],
      ["Points scored", String(team.pointsFor)],
      ["Points allowed", String(team.pointsAgainst)],
    ];
    for (const [label, value] of stats) {
      const cell = document.createElement("div");
      cell.className = "scouting-stat";
      cell.innerHTML = `<span>${esc(label)}</span><strong>${esc(value)}</strong>`;
      grid.append(cell);
    }
    return grid;
  };

  const scoutingWrestlerCard = (title: string, wrestlers: ScoutingReport["wrestlers"]) => {
    const card = document.createElement("div");
    card.className = "card scouting-card";
    const head = document.createElement("p");
    head.innerHTML = `<span class="kicker">Wrestlers</span><br><strong>${esc(title)}</strong>`;
    card.append(head);
    card.append(scoutingWrestlerTable(wrestlers));
    return card;
  };

  const scoutingWrestlerTable = (wrestlers: ScoutingReport["wrestlers"]) => {
    const table = document.createElement("table");
    table.className = "scouting-table";
    table.innerHTML = `
      <thead>
        <tr>
          <th>Name</th>
          <th>W-L</th>
          <th>Bouts</th>
          <th>PF</th>
          <th>PA</th>
        </tr>
      </thead>
    `;
    const body = document.createElement("tbody");
    for (const w of wrestlers) {
      const row = document.createElement("tr");
      row.innerHTML = `
        <td>${esc(w.name)}</td>
        <td>${w.wins}-${w.losses}</td>
        <td>${w.bouts}</td>
        <td>${w.pointsFor}</td>
        <td>${w.pointsAgainst}</td>
      `;
      body.append(row);
    }
    table.append(body);
    return table;
  };

  const bookButton = (entry: BookEntry) => {
    const item = document.createElement("div");
    item.className = "book-item";
    item.dataset.bookId = entry.id;
    const winner = entry.winner === "green" ? entry.green.name : entry.red.name;
    const boutLabel = `${entry.weight} · ${entry.green.name} vs ${entry.red.name}`;
    const open = document.createElement("button");
    open.type = "button";
    open.className = "book-open";
    open.innerHTML = `
      <span>
        <b>${esc(entry.weight)} · ${esc(entry.green.name)} vs ${esc(entry.red.name)}</b>
            <span class="muted">${esc(winner)} wins · <span class="result-label">${esc(uiResultLabel(entry))} · ${esc(bookResultLabel(entry))}</span></span>
        <span class="muted">${entry.greenScore}-${entry.redScore}</span>
      </span>
      <span class="pill">${esc(rulesetLabel(entry.ruleset))}</span>
    `;
    open.addEventListener("click", () => {
      detailId = entry.id;
      view = "detail";
      sheet = null;
      detailUndo = [];
      render();
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn danger book-delete";
    remove.dataset.deleteBout = entry.id;
    remove.textContent = "Delete";
    remove.setAttribute("aria-label", `Delete ${boutLabel}`);
    remove.addEventListener("click", (event) => {
      event.stopPropagation();
      if (!window.confirm(`Delete ${boutLabel} from the session scorebook?`)) return;
      removeFinishedBout(entry.id);
      view = "home";
      sheet = null;
      render();
    });
    item.append(open, remove);
    return item;
  };

  const renderSetup = () => {
    if (nextDualPending) {
      view = "nextDual";
      return renderNextDual();
    }
    const wrap = document.createElement("form");
    wrap.className = "stack";
    wrap.innerHTML = `
      <header class="topbar">
        <button type="button" class="btn ghost" data-back>Book</button>
        <strong>Bout setup</strong>
        <span></span>
      </header>
      <div class="seg">
        <button type="button" class="btn" data-rules="nfhs" aria-pressed="${draft.ruleset === "nfhs"}">High School</button>
        <button type="button" class="btn" data-rules="ncaa" aria-pressed="${draft.ruleset === "ncaa"}">College</button>
      </div>
    `;
    const setupWeights = loadWeights(draft.ruleset);
    draft.weight = listedWeightOrFirst(setupWeights, draft.weight);
    const weightField = selectField("Weight", "weight", draft.weight, setupWeights);
    weightField.querySelector("select")?.setAttribute("data-weight-select", "true");
    wrap.append(weightField);
    wrap.append(textField("Custom weight", "customWeight", draft.customWeight, "Optional"));
    wrap.append(button("Edit weight classes", "block", () => {
      readDraft(wrap);
      weightsRuleset = draft.ruleset;
      weightsAdd = "";
      weightsReturnView = "setup";
      view = "weights";
      render();
    }));
    const greenTeamName = roster.teamNames[draft.greenTeamSlot];
    const redTeamName = roster.teamNames[draft.greenTeamSlot === 0 ? 1 : 0];
    const teamBar = document.createElement("div");
    teamBar.className = "roster-team-bar card";
    teamBar.innerHTML = `
      <p class="kicker">Roster teams</p>
      <div class="roster-team-sides">
        <span class="pill green-pill">Green · ${esc(greenTeamName)}</span>
        <button type="button" class="btn" data-swap-teams>Swap green / red teams</button>
        <span class="pill red-pill">Red · ${esc(redTeamName)}</span>
      </div>
    `;
    wrap.append(teamBar);
    wrap.append(
      rosterPickField(
        `Green — pick from ${greenTeamName} (optional)`,
        "greenRosterPick",
        draft.greenRosterPick,
        wrestlersOnTeam(roster, greenTeamName),
      ),
    );
    wrap.append(textFieldWithRosterClear("Green wrestler", "greenName", draft.greenName, "Name"));
    wrap.append(textField("Green team or school", "greenTeam", draft.greenTeam, "Team"));
    wrap.append(
      rosterPickField(
        `Red — pick from ${redTeamName} (optional)`,
        "redRosterPick",
        draft.redRosterPick,
        wrestlersOnTeam(roster, redTeamName),
      ),
    );
    wrap.append(textFieldWithRosterClear("Red wrestler", "redName", draft.redName, "Name"));
    wrap.append(textField("Red team or school", "redTeam", draft.redTeam, "Team"));
    const rosterLink = button("Edit wrestler roster", "block", () => {
      readDraft(wrap);
      roster = loadRoster();
      rosterEditId = null;
      rosterTeamPage = 0;
      rosterForm = { name: "", weight: "", teamIndex: 0 };
      rosterCustomWeight = "";
      rosterReturnView = "setup";
      view = "roster";
      render();
    });
    wrap.append(rosterLink);
    const go = document.createElement("button");
    go.className = "btn primary block";
    go.type = "submit";
    go.textContent = "Start bout";
    wrap.append(go);
    wrap.append(button("Record a forfeit", "block", () => {
      readDraft(wrap);
      if (!draftReady()) return;
      sheet = { kind: "forfeit" };
      render();
    }));

    wrap.querySelector("[data-back]")?.addEventListener("click", () => {
      view = "home";
      sheet = null;
      render();
    });
    teamBar.querySelector("[data-swap-teams]")?.addEventListener("click", () => {
      readDraft(wrap);
      draft.greenTeamSlot = draft.greenTeamSlot === 0 ? 1 : 0;
      draft.greenRosterPick = "";
      draft.redRosterPick = "";
      render();
    });
    wrap.querySelectorAll("[data-rules]").forEach((node) => {
      node.addEventListener("click", () => {
        readDraft(wrap);
        draft.ruleset = (node as HTMLElement).dataset.rules === "ncaa" ? "ncaa" : "nfhs";
        draft.weight = loadWeights(draft.ruleset)[0] ?? "";
        saveRuleset(draft.ruleset);
        render();
      });
    });
    wrap.querySelectorAll("[data-roster-pick]").forEach((node) => {
      node.addEventListener("change", () => {
        readDraft(wrap);
        const key = (node as HTMLSelectElement).name;
        const id = String((node as HTMLSelectElement).value);
        const side = key === "greenRosterPick" ? "green" : "red";
        if (id) {
          const wrestler = findRosterWrestler(roster.wrestlers, id);
          if (wrestler) applyRosterToDraft(side, wrestler);
          if (side === "green") draft.greenRosterPick = id;
          else draft.redRosterPick = id;
        } else if (side === "green") draft.greenRosterPick = "";
        else draft.redRosterPick = "";
        render();
      });
    });
    wrap.querySelectorAll("[data-clear-roster-pick]").forEach((node) => {
      node.addEventListener("input", () => {
        const name = (node as HTMLInputElement).name;
        if (name === "greenName") draft.greenRosterPick = "";
        if (name === "redName") draft.redRosterPick = "";
      });
    });
    wrap.addEventListener("submit", (event) => {
      event.preventDefault();
      readDraft(wrap);
      if (!draftReady()) return;
      saveRuleset(draft.ruleset);
      bout = createBout(draftBout());
      undo = [];
      period2DesignatedChooser = null;
      choiceChooser = null;
      choiceDeferred = false;
      view = "live";
      sheet = null;
      persist();
      render();
    });
    return wrap;
  };

  const persistWeightList = (weights: string[]) => {
    saveWeights(weightsRuleset, weights);
    render();
  };

  const renderWeights = () => {
    const wrap = document.createElement("div");
    wrap.className = "stack";
    wrap.dataset.weightEditor = "true";
    const weights = loadWeights(weightsRuleset);
    wrap.innerHTML = `
      <header class="topbar">
        <button type="button" class="btn ghost" data-back>Back</button>
        <strong>Weight classes</strong>
        <span></span>
      </header>
      <div class="seg">
        <button type="button" class="btn" data-rules="nfhs" aria-pressed="${weightsRuleset === "nfhs"}">High School</button>
        <button type="button" class="btn" data-rules="ncaa" aria-pressed="${weightsRuleset === "ncaa"}">College</button>
      </div>
      <div class="card">
        <p class="kicker">${esc(weightsRuleset === "ncaa" ? "College" : "High School")}</p>
        <p class="muted">Add, change, remove, or reorder classes for this ruleset. The list stays in this browser and is used for bout setup, roster entry, and Finish match.</p>
      </div>
    `;

    const list = document.createElement("div");
    list.className = "weight-list";
    weights.forEach((weight, index) => {
      const row = document.createElement("div");
      row.className = "weight-row";
      row.dataset.weightRow = weight;
      row.innerHTML = `
        <input data-weight-input value="${esc(weight)}" autocomplete="off" aria-label="Weight class ${index + 1}" />
        <div class="row weight-row-actions">
          <button type="button" class="btn" data-up ${index === 0 ? "disabled" : ""}>Up</button>
          <button type="button" class="btn" data-down ${index === weights.length - 1 ? "disabled" : ""}>Down</button>
          <button type="button" class="btn danger" data-remove>Remove</button>
        </div>
      `;
      row.querySelector("[data-weight-input]")?.addEventListener("change", (event) => {
        const value = (event.target as HTMLInputElement).value;
        const next = replaceWeightClass(weights, index, value);
        if (!next) {
          window.alert("Enter a unique weight class.");
          render();
          return;
        }
        persistWeightList(next);
      });
      row.querySelector("[data-up]")?.addEventListener("click", () => {
        persistWeightList(moveWeight(weights, index, -1));
      });
      row.querySelector("[data-down]")?.addEventListener("click", () => {
        persistWeightList(moveWeight(weights, index, 1));
      });
      row.querySelector("[data-remove]")?.addEventListener("click", () => {
        const next = removeWeightClass(weights, index);
        if (!next) {
          window.alert("Keep at least one weight class.");
          return;
        }
        persistWeightList(next);
      });
      list.append(row);
    });
    wrap.append(list);

    const addForm = document.createElement("form");
    addForm.className = "stack";
    addForm.append(textField("Add weight class", "weightAdd", weightsAdd, "e.g. 130"));
    const addBtn = document.createElement("button");
    addBtn.className = "btn primary block";
    addBtn.type = "submit";
    addBtn.textContent = "Add weight class";
    addForm.append(addBtn);
    addForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = new FormData(addForm);
      weightsAdd = String(data.get("weightAdd") ?? "");
      const next = addWeightClass(weights, weightsAdd);
      if (!next) {
        window.alert("Enter a unique weight class.");
        return;
      }
      weightsAdd = "";
      persistWeightList(next);
    });
    wrap.append(addForm);

    wrap.append(button("Sort lowest to highest", "block", () => {
      persistWeightList(sortWeightList(weights));
    }));
    wrap.append(button("Restore default list", "block", () => {
      const defaults = defaultWeightList(weightsRuleset);
      if (!window.confirm(`Restore the default ${weightsRuleset === "ncaa" ? "college" : "high school"} weights: ${defaults.join(", ")}?`)) {
        return;
      }
      restoreDefaultWeights(weightsRuleset);
      weightsAdd = "";
      render();
    }));

    wrap.querySelector("[data-back]")?.addEventListener("click", () => {
      view = weightsReturnView;
      render();
    });
    wrap.querySelectorAll("[data-rules]").forEach((node) => {
      node.addEventListener("click", () => {
        weightsRuleset = (node as HTMLElement).dataset.rules === "ncaa" ? "ncaa" : "nfhs";
        weightsAdd = "";
        render();
      });
    });
    return wrap;
  };

  const draftReady = () => {
    const weight = draft.customWeight.trim() || draft.weight;
    if (!draft.greenName.trim() || !draft.redName.trim() || !weight) {
      window.alert("Enter both wrestlers and a weight class.");
      return false;
    }
    return true;
  };

  const draftBout = () => ({
    ruleset: draft.ruleset,
    weight: draft.customWeight.trim() || draft.weight,
    green: { name: draft.greenName, team: draft.greenTeam },
    red: { name: draft.redName, team: draft.redTeam },
  });

  const readDraft = (form: HTMLFormElement) => {
    const data = new FormData(form);
    draft.weight = String(data.get("weight") ?? draft.weight);
    draft.customWeight = String(data.get("customWeight") ?? "");
    draft.greenName = String(data.get("greenName") ?? "");
    draft.greenTeam = String(data.get("greenTeam") ?? "");
    draft.redName = String(data.get("redName") ?? "");
    draft.redTeam = String(data.get("redTeam") ?? "");
    draft.greenRosterPick = String(data.get("greenRosterPick") ?? draft.greenRosterPick);
    draft.redRosterPick = String(data.get("redRosterPick") ?? draft.redRosterPick);
  };

  const applyRosterToDraft = (side: Side, wrestler: RosterWrestler) => {
    if (side === "green") {
      draft.greenName = wrestler.name;
      draft.greenTeam = wrestler.team;
    } else {
      draft.redName = wrestler.name;
      draft.redTeam = wrestler.team;
    }
  };

  const renderRoster = () => {
    const wrap = document.createElement("div");
    wrap.className = "stack";
    const teamPage = rosterTeamPage;
    const otherTeamPage = teamPage === 0 ? 1 : 0;
    const teamName = roster.teamNames[teamPage];
    const otherTeamName = roster.teamNames[otherTeamPage];
    wrap.innerHTML = `
      <header class="topbar">
        <button type="button" class="btn ghost" data-back>Back</button>
        <strong>${esc(teamName)}</strong>
        <span class="muted topbar-meta">Team ${teamPage + 1}</span>
      </header>
      <div class="card roster-note">
        <p class="kicker">Sample roster</p>
        <p class="muted">Fictional schools and wrestlers ship with the app for practice. Add, edit, or remove entries — your list stays in this browser.</p>
      </div>
    `;

    const teamEditors = document.createElement("div");
    teamEditors.className = "stack roster-team-editors";
    teamEditors.innerHTML = `<p class="kicker">Team name</p>`;
    const field = textField(`Team ${teamPage + 1}`, `teamName${teamPage}`, teamName, "School or club");
    field.querySelector("input")?.setAttribute("data-team-name-index", String(teamPage));
    teamEditors.append(field);
    wrap.append(teamEditors);
    teamEditors.querySelector("[data-team-name-index]")?.addEventListener("change", () => {
      const node = teamEditors.querySelector("[data-team-name-index]") as HTMLInputElement;
      const value = node.value;
      roster = renameRosterTeam(roster, teamPage, value);
      saveRoster(roster);
      render();
    });

    const form = document.createElement("form");
    form.className = "stack roster-form";
    form.append(textField("Name", "rosterName", rosterForm.name, "Wrestler name"));
    const rosterWeights = loadWeights(currentRuleset());
    const rosterListed = rosterWeights.includes(rosterForm.weight);
    const rosterSelectValue = rosterListed ? rosterForm.weight : (rosterWeights[0] ?? "");
    const rosterCustomValue = rosterCustomWeight || (rosterForm.weight && !rosterListed ? rosterForm.weight : "");
    const rosterWeightField = selectField("Weight class", "rosterWeight", rosterSelectValue, rosterWeights);
    rosterWeightField.querySelector("select")?.setAttribute("data-roster-weight-select", "true");
    form.append(rosterWeightField);
    form.append(textField("Custom weight", "rosterCustomWeight", rosterCustomValue, "Optional"));
    const save = document.createElement("button");
    save.className = "btn primary block";
    save.type = "submit";
    save.textContent = rosterEditId ? "Save changes" : `Add to ${teamName}`;
    form.append(save);
    if (rosterEditId) {
      form.append(button("Cancel edit", "ghost block", () => {
        rosterEditId = null;
        rosterForm = { name: "", weight: "", teamIndex: teamPage };
        rosterCustomWeight = "";
        render();
      }));
    }
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const wrestlerTeamIndex = (rosterEditId ? rosterForm.teamIndex : teamPage) as 0 | 1;
      const selectedWeight = String(data.get("rosterWeight") ?? "");
      const customWeight = String(data.get("rosterCustomWeight") ?? "").trim();
      const entry = {
        name: String(data.get("rosterName") ?? ""),
        team: roster.teamNames[wrestlerTeamIndex] ?? roster.teamNames[teamPage],
        weight: customWeight || selectedWeight,
      };
      if (!entry.name.trim()) {
        window.alert("Enter a wrestler name.");
        return;
      }
      const wrestlers = rosterEditId
        ? updateRosterWrestler(roster.wrestlers, rosterEditId, entry)
        : addRosterWrestler(roster.wrestlers, entry);
      roster = patchRosterWrestlers(roster, wrestlers);
      saveRoster(roster);
      rosterEditId = null;
      rosterForm = { name: "", weight: "", teamIndex: teamPage };
      rosterCustomWeight = "";
      render();
    });
    wrap.append(form);

    const groups = groupWrestlersByTeamAndWeight(roster);
    const group =
      groups.find((g) => g.team === teamName) ??
      groups[teamPage] ?? { team: teamName, weightGroups: [] as ReturnType<typeof groupWrestlersByTeamAndWeight>[0]["weightGroups"] };

    const section = document.createElement("section");
    section.className = "roster-team-section";
    const heading = document.createElement("h2");
    heading.className = "roster-team-heading";
    heading.textContent = "Weight classes";
    section.append(heading);
    const list = document.createElement("div");
    list.className = "roster-list";
    const hasWrestlersOnTeam = group.weightGroups.some((wg) => wg.wrestlers.length > 0);
    if (!hasWrestlersOnTeam) {
      const emptyTeam = document.createElement("p");
      emptyTeam.className = "muted";
      emptyTeam.textContent = "No wrestlers on this team yet.";
      list.append(emptyTeam);
    }
    for (const weightGroup of group.weightGroups) {
      if (weightGroup.wrestlers.length === 0) continue;
      const weightHeading = document.createElement("h3");
      weightHeading.className = "roster-weight-heading";
      weightHeading.textContent = weightGroup.displayLabel;
      list.append(weightHeading);
      for (const wrestler of weightGroup.wrestlers) {
        const row = document.createElement("div");
        row.className = "roster-row";
        row.innerHTML = `
            <div class="roster-meta">
              <strong>${esc(wrestler.name)}</strong>
            </div>
            <div class="row roster-actions">
              <button type="button" class="btn" data-edit>Edit</button>
              <button type="button" class="btn danger" data-delete>Remove</button>
            </div>
          `;
        row.querySelector("[data-edit]")?.addEventListener("click", () => {
          rosterEditId = wrestler.id;
          const ti = roster.teamNames.indexOf(wrestler.team) as 0 | 1;
          rosterForm = {
            name: wrestler.name,
            weight: wrestler.weight,
            teamIndex: ti >= 0 ? ti : teamPage,
          };
          rosterCustomWeight = loadWeights(currentRuleset()).includes(wrestler.weight) ? "" : wrestler.weight;
          if (ti >= 0 && ti !== teamPage) rosterTeamPage = ti;
          render();
        });
        row.querySelector("[data-delete]")?.addEventListener("click", () => {
          if (!window.confirm(`Remove ${wrestler.name} from the roster?`)) return;
          roster = patchRosterWrestlers(roster, removeRosterWrestler(roster.wrestlers, wrestler.id));
          saveRoster(roster);
          if (rosterEditId === wrestler.id) {
            rosterEditId = null;
            rosterForm = { name: "", weight: "", teamIndex: teamPage };
            rosterCustomWeight = "";
          }
          render();
        });
        list.append(row);
      }
      const quickAddWeight = button(`Add at ${weightGroup.displayLabel}`, "ghost block roster-add-weight", () => {
        rosterEditId = null;
        rosterForm = {
          name: "",
          weight: weightGroup.weightClass,
          teamIndex: teamPage,
        };
        rosterCustomWeight = loadWeights(currentRuleset()).includes(weightGroup.weightClass)
          ? ""
          : weightGroup.weightClass;
        render();
        form.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
      list.append(quickAddWeight);
    }
    const quickAdd = button(`Add wrestler to ${teamName}`, "ghost block", () => {
      rosterEditId = null;
      rosterForm = { name: "", weight: "", teamIndex: teamPage };
      rosterCustomWeight = "";
      render();
      form.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    section.append(list);
    section.append(quickAdd);
    wrap.append(section);

    const switchLabel =
      teamPage === 0
        ? `Team 2 roster · ${otherTeamName}`
        : `Team 1 roster · ${otherTeamName}`;
    wrap.append(
      button(switchLabel, "block roster-team-nav", () => {
        rosterTeamPage = otherTeamPage;
        rosterEditId = null;
        rosterForm = { name: "", weight: "", teamIndex: otherTeamPage };
        rosterCustomWeight = "";
        render();
      }),
    );

    wrap.querySelector("[data-back]")?.addEventListener("click", () => {
      view = rosterReturnView;
      render();
    });
    return wrap;
  };

  const renderLive = (live: Bout) => {
    const total = scores(live);
    const period = currentPeriod(live);
    const wrap = document.createElement("div");
    wrap.className = "board";
    wrap.dataset.liveBoard = "true";
    wrap.dataset.liveTab = liveTab;
    wrap.innerHTML = `
      <header class="topbar topbar-live">
        <button type="button" class="btn ghost" data-home>Book</button>
        <button type="button" class="btn ghost" data-setup-back>Back</button>
        <span class="muted topbar-meta">${esc(live.weight)} · ${esc(rulesetLabel(live.ruleset))}</span>
        <button type="button" class="btn ghost" data-undo ${undo.length ? "" : "disabled"}>Undo</button>
      </header>
      <div class="names">
        <div class="side-name"><strong class="green-text">${esc(live.green.name)}</strong><span>${esc(live.green.team || "Green")}</span></div>
        <span></span>
        <div class="side-name red"><strong class="red-text">${esc(live.red.name)}</strong><span>${esc(live.red.team || "Red")}</span></div>
      </div>
      ${teamScoreStripHtml()}
      <div class="scores">
        <div class="score-wrap">
          <div class="score green-text">${total.green}</div>
          ${pendingTapHtml("green")}
        </div>
        <div class="clockbox">
          <div class="clock ${live.remainingMs <= 10_000 ? "low" : ""}" data-clock>${formatClock(live.remainingMs)}</div>
          <div class="period-label">${esc(period.label)}</div>
        </div>
        <div class="score-wrap red">
          <div class="score red red-text">${total.red}</div>
          ${pendingTapHtml("red")}
        </div>
      </div>
    `;

    const stage = document.createElement("div");
    stage.className = "live-stage";
    const center = document.createElement("div");
    center.className = "live-center";

    const control = document.createElement("div");
    control.className = `control-banner ${live.position === "neutral" ? "neutral" : live.position}`;
    control.dataset.control = live.position;
    control.innerHTML = `
      <span class="kicker">Control</span>
      <strong>${esc(controlLabel(live.position))}</strong>
      <span class="muted">${
        live.position === "neutral"
          ? "Neither wrestler is in control"
          : `${live.position === "green" ? "Green" : "Red"} is on top`
      }</span>
    `;
    center.append(control);

    const clockAdjust = document.createElement("div");
    clockAdjust.className = "clock-adjust";
    clockAdjust.innerHTML = `<p class="kicker">Correct clock</p>`;
    const clockRow = document.createElement("div");
    clockRow.className = "clock-adjust-row";
    const adjust = (deltaMs: number) => {
      if (!bout) return;
      flushPendingTaps(false);
      if (!bout) return;
      commit(adjustPeriodClock(bout, deltaMs, now()));
    };
    for (const [label, delta] of [
      ["−5s", -5_000],
      ["−1s", -1_000],
      ["+1s", 1_000],
      ["+5s", 5_000],
    ] as const) {
      const btn = button(label, "clock-adjust-btn", () => adjust(delta));
      btn.dataset.clockAdjust = String(delta);
      clockRow.append(btn);
    }
    clockAdjust.append(clockRow);
    center.append(clockAdjust);

    if (live.ruleset === "ncaa") {
      const riding = document.createElement("div");
      riding.className = "riding";
      riding.dataset.riding = "true";
      riding.textContent = ridingText(live);
      center.append(riding);
    }

    if (live.pending) center.append(renderBanner(live));

    const controls = document.createElement("div");
    controls.className = "controls";
    const runClock = button(live.running ? "Pause" : "Start", "primary", () => {
      if (!bout) return;
      commit(setRunning(bout, !bout.running, now()), false);
    });
    runClock.dataset.runClock = "true";
    controls.append(runClock);
    controls.append(button("End period", "", () => {
      if (!bout) return;
      flushPendingTaps(false);
      if (!bout) return;
      const synced = syncBout(bout, now());
      if (synced.remainingMs > 0 && !window.confirm("End this period before the clock reaches zero?")) return;
      const next = endPeriod(synced, now());
      commit(next, false);
      if (next.status === "live") {
        openChoiceSheet();
        render();
      }
    }));
    center.append(controls);
    center.append(renderMedicalPanel(live));
    center.append(renderLiveTabs());

    if (liveTab === "cautions") {
      stage.append(center);
      stage.append(renderCautionsPanel(live));
    } else {
      const pos = document.createElement("div");
      pos.className = "pos";
      if (periodChoiceSheetAvailable(period)) {
        pos.append(button("Wrestler's choice", "", () => {
          flushPendingTaps(false);
          openChoiceSheet();
          render();
        }));
      }
      pos.append(posButton("Neutral", "neutral", live.position));
      pos.append(posButton("Green top", "green", live.position));
      pos.append(posButton("Red top", "red", live.position));
      center.append(pos);

      const pads = document.createElement("div");
      pads.className = "pads";
      pads.append(renderPad(live, "green"));
      pads.append(renderPad(live, "red"));
      stage.append(center);
      stage.append(pads);
    }

    wrap.append(stage);

    const support = document.createElement("div");
    support.className = "live-support";
    const tableWrap = document.createElement("div");
    tableWrap.className = "live-table";
    tableWrap.append(renderSheetTable(live));
    support.append(tableWrap);
    support.append(boutLogCard({
      ...toPreviewEntry(live),
    }));
    support.append(renderCoachPanel(live));
    const matchActions = button("Match actions", "block", () => {
      flushPendingTaps(false);
      sheet = { kind: "end" };
      render();
    });
    matchActions.dataset.matchActions = "true";
    support.append(matchActions);
    wrap.append(support);

    wrap.querySelector("[data-home]")?.addEventListener("click", () => {
      flushPendingTaps(false);
      view = "home";
      sheet = null;
      persist();
      render();
    });
    wrap.querySelector("[data-team-score-strip]")?.addEventListener("click", () => {
      flushPendingTaps(false);
      view = "home";
      sheet = null;
      persist();
      render();
    });
    wrap.querySelector("[data-setup-back]")?.addEventListener("click", () => {
      flushPendingTaps(false);
      returnLiveToSetup();
    });
    wrap.querySelector("[data-undo]")?.addEventListener("click", () => {
      clearPendingTaps();
      const previous = undo.pop();
      if (!previous) return;
      bout = previous;
      persist();
      render();
    });
    return wrap;
  };

  const renderMedicalPanel = (live: Bout) => {
    const panel = document.createElement("section");
    panel.className = "medical";
    panel.dataset.medical = "true";
    const active = live.medicalActive;
    panel.innerHTML = `
      <p class="kicker">${live.ruleset === "nfhs" ? "Injury, blood & HNC" : "Injury & blood"}</p>
      ${active?.running ? `<div class="medical-active" data-medical-banner><strong>${esc(medicalActiveText(live))}</strong></div>` : ""}
      <div class="medical-grid">
        ${medicalRow(live, "green")}
        ${medicalRow(live, "red")}
      </div>
    `;
    panel.querySelectorAll("[data-med-start]").forEach((node) => {
      node.addEventListener("click", () => {
        if (!bout) return;
        const el = node as HTMLElement;
        const side = el.dataset.side === "red" ? "red" : "green";
        const kind = el.dataset.kind === "blood" ? "blood" : el.dataset.kind === "hnc" ? "hnc" : "injury";
        const running =
          bout.medicalActive?.running &&
          bout.medicalActive.side === side &&
          bout.medicalActive.kind === kind;
        const next = running
          ? stopMedicalClock(bout, now())
          : startMedicalClock(bout, side, kind as MedicalKind, now());
        commit(next, false);
        if (next.pending === "injury-choice" && next.pendingSide) {
          sheet = { kind: "injury-choice", chooser: next.pendingSide };
          render();
        }
      });
    });
    return panel;
  };

  const renderLiveTabs = () => {
    const tabs = document.createElement("div");
    tabs.className = "live-tabs";
    tabs.setAttribute("role", "tablist");
    tabs.dataset.liveTabs = "true";
    const addTab = (id: "score" | "cautions", label: string) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn live-tab";
      btn.dataset.liveTab = id;
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", liveTab === id ? "true" : "false");
      btn.textContent = label;
      btn.addEventListener("click", () => {
        flushPendingTaps(false);
        liveTab = id;
        render();
      });
      tabs.append(btn);
    };
    addTab("score", "Score");
    addTab("cautions", "Cautions");
    return tabs;
  };

  const recordCaution = (side: Side) => {
    flushPendingTaps(false);
    if (bout) commit(scoreCaution(bout, side, now()));
  };

  const renderCautionsPanel = (live: Bout) => {
    const panel = document.createElement("section");
    panel.className = "cautions";
    panel.dataset.cautionsPanel = "true";
    panel.setAttribute("role", "tabpanel");
    panel.innerHTML = `
      <p class="kicker">Cautions</p>
      <p class="muted">The first two cautions for each wrestler are warnings. Every later caution awards 1 point to the opponent.</p>
      <div class="cautions-grid">
        ${cautionSideHtml(live, "green")}
        ${cautionSideHtml(live, "red")}
      </div>
    `;
    panel.querySelectorAll("[data-caution-record]").forEach((node) => {
      node.addEventListener("click", () => {
        const side = (node as HTMLElement).dataset.side === "red" ? "red" : "green";
        recordCaution(side);
      });
    });
    return panel;
  };

  const cautionSideHtml = (live: Bout, side: Side) => {
    const name = side === "green" ? live.green.name : live.red.name;
    const status = cautionStatus(live, side);
    const nextLabel =
      status.next === "warning"
        ? "Next caution: warning, no point"
        : "Next caution: 1 point to the opponent";
    const slot = (used: boolean, label: string) =>
      `<span class="caution-slot ${used ? "used" : "open"}" data-caution-warning="${label}">${used ? `${label} used` : `${label} open`}</span>`;
    return `
      <div class="cautions-side ${side}" data-cautions-side="${side}">
        <div class="cautions-name ${side}-text">${esc(name)}</div>
        <div class="cautions-count" data-caution-count="${side}">${status.count} caution${status.count === 1 ? "" : "s"}</div>
        <div class="caution-slots">
          ${slot(status.firstWarningUsed, "Warning 1")}
          ${slot(status.secondWarningUsed, "Warning 2")}
        </div>
        <p class="cautions-next" data-caution-next="${side}">${nextLabel}</p>
        <button type="button" class="btn cautions-btn ${side}" data-caution-record data-side="${side}">
          Record caution
          <small>${status.next === "warning" ? "warning, no point" : "1 pt next"}</small>
        </button>
      </div>
    `;
  };

  const medicalRow = (live: Bout, side: Side) => {
    const name = side === "green" ? live.green.name : live.red.name;
    const injury = live.injuryRemainingMs[side];
    const blood = live.bloodRemainingMs[side];
    const active = live.medicalActive;
    const injuryRunning = active?.running && active.side === side && active.kind === "injury";
    const bloodRunning = active?.running && active.side === side && active.kind === "blood";
    const hnc = live.hncRemainingMs?.[side] ?? 300_000;
    const hncRunning = active?.running && active.side === side && active.kind === "hnc";
    const timeouts = live.injuryTimeouts?.[side] ?? 0;
    return `
      <div class="medical-side ${side}">
        <div class="medical-name ${side}-text">${esc(name)}</div>
        <div class="medical-times">
          <span class="medical-time ${injury <= 0 ? "expired" : ""} ${injuryRunning ? "live" : ""}" data-med-injury="${side}">
            ${injury <= 0 ? "Injury expired" : `Injury ${formatClock(injury)}`}
          </span>
          <span class="medical-time ${blood <= 0 ? "expired" : ""} ${bloodRunning ? "live" : ""}" data-med-blood="${side}">
            ${blood <= 0 ? "Blood expired" : `${medicalClockLabel("blood", live.ruleset)} ${formatClock(blood)}`}
          </span>
          ${
            live.ruleset === "nfhs"
              ? `<span class="medical-time ${hnc <= 0 ? "expired" : ""} ${hncRunning ? "live" : ""}" data-med-hnc="${side}">
            ${live.hncUsed?.[side] && !hncRunning ? "HNC used" : hnc <= 0 ? "HNC expired" : `HNC ${formatClock(hnc)}`}
          </span>
          <span class="medical-time" data-med-timeouts="${side}">Injury time-outs ${timeouts}/2</span>`
              : ""
          }
        </div>
        <div class="medical-actions ${live.ruleset === "nfhs" ? "with-hnc" : ""}">
          <button type="button" class="btn medical-btn" data-med-start data-side="${side}" data-kind="injury" ${injury <= 0 ? "disabled" : ""} aria-pressed="${injuryRunning ? "true" : "false"}">${injuryRunning ? "Stop injury" : "Injury"}</button>
          <button type="button" class="btn medical-btn" data-med-start data-side="${side}" data-kind="blood" ${blood <= 0 ? "disabled" : ""} aria-pressed="${bloodRunning ? "true" : "false"}">${bloodRunning ? "Stop blood" : "Blood"}</button>
          ${
            live.ruleset === "nfhs"
              ? `<button type="button" class="btn medical-btn" data-med-start data-side="${side}" data-kind="hnc" aria-pressed="${hncRunning ? "true" : "false"}">${hncRunning ? "Stop HNC" : "HNC"}</button>`
              : ""
          }
        </div>
      </div>
    `;
  };

  const posButton = (label: string, position: Position, current: Position) => {
    return button(label, "", () => {
      if (!bout) return;
      flushPendingTaps(false);
      if (!bout) return;
      commit(setPosition(syncBout(bout, now()), position), false);
    }, current === position);
  };

  const renderPad = (live: Bout, side: Side) => {
    const pad = document.createElement("div");
    pad.className = `pad ${side}`;
    const add = (label: string, points: string, onClick: () => void, enabled = true) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.innerHTML = `${label}<small>${points}</small>`;
      btn.dataset.action = label.toLowerCase().replace(/\s+/g, "-");
      btn.dataset.side = side;
      btn.disabled = !enabled;
      if (enabled) btn.addEventListener("click", onClick);
      pad.append(btn);
    };
    add("Takedown", "3", () => {
      flushPendingTaps(false);
      if (bout) commit(scoreMove(bout, side, "takedown", now()));
    }, canScoreMove(live.position, side, "takedown"));
    add("Escape", "1", () => {
      flushPendingTaps(false);
      if (bout) commit(scoreMove(bout, side, "escape", now()));
    }, canScoreMove(live.position, side, "escape"));
    add("Reversal", "2", () => {
      flushPendingTaps(false);
      if (bout) commit(scoreMove(bout, side, "reversal", now()));
    }, canScoreMove(live.position, side, "reversal"));
    add("Near fall", "2 · 3 · 4", () => {
      flushPendingTaps(false);
      sheet = { kind: "near", side };
      render();
    }, canScoreNearFall(live.position, side));
    add("Stalling", stallHint(live, side), () => {
      flushPendingTaps(false);
      if (bout) commit(scoreStalling(bout, side, now()));
    });
    add("Penalty", "chart", () => {
      flushPendingTaps(false);
      sheet = { kind: "penalty", side };
      render();
    });
    add("Caution", cautionHint(live, side), () => {
      recordCaution(side);
    });
    add("Pin", "fall", () => {
      flushPendingTaps(false);
      if (!bout) return;
      if (!window.confirm(`Award the fall to ${sideName(bout, side)}?`)) return;
      commit(recordPin(bout, side, now()));
    }, canAwardPin(live.position, side));
    return pad;
  };

  const renderBanner = (live: Bout) => {
    const banner = document.createElement("div");
    banner.className = "banner";
    const text = document.createElement("strong");
    text.textContent = pendingText(live);
    banner.append(text);
    const row = document.createElement("div");
    row.className = "row";
    if (live.pending === "period") {
      row.append(button("Continue", "primary", () => {
        if (!bout) return;
        const synced = syncBout(bout, now());
        const period = currentPeriod(synced);
        const rideoutDecide =
          (period.kind === "ultimate" || (period.kind === "rideout" && period.id === "ro2")) &&
          synced.position === "neutral" &&
          !leader(synced);
        if (rideoutDecide) {
          openChoiceSheet();
          render();
          return;
        }
        const next = endPeriod(synced, now());
        commit(next, false);
        if (next.status === "live") {
          openChoiceSheet();
          render();
        }
      }));
    } else if (live.pending === "injury-choice" && live.pendingSide) {
      row.append(button("Opponent choice", "primary", () => {
        if (!live.pendingSide) return;
        sheet = { kind: "injury-choice", chooser: live.pendingSide };
        render();
      }));
    } else if (live.pending === "tech" || live.pending === "sudden" || live.pending === "dq-stall" || live.pending === "dq-chart" || live.pending === "default") {
      row.append(button("Confirm", "primary", () => bout && commit(confirmPending(bout, now()))));
      row.append(button("Keep wrestling", "", () => bout && commit(dismissPending(bout), false)));
    }
    banner.append(row);
    return banner;
  };

  const notationHtml = (actions: ScoreAction[], side: Side, periodId: string) => {
    const circled = firstPointActionIds(actions);
    const tokens = actions
      .filter((action) => action.periodId === periodId && action.actor === side && action.notation)
      .map((action) => {
        const mark = esc(readableNotation(action.notation));
        return circled.has(action.id) ? `<span class="first-points" data-first-points="true">${mark}</span>` : mark;
      });
    return tokens.join(" ") || "—";
  };

  const notationCell = (
    source: "live" | "detail",
    side: Side,
    periodId: string,
    notation: string,
    editable = true,
    actions?: ScoreAction[],
  ) => {
    const cell = document.createElement("td");
    cell.className = "note";
    const html = actions ? notationHtml(actions, side, periodId) : esc(notation || "—");
    if (!editable) {
      cell.innerHTML = html;
      return cell;
    }
    const tap = document.createElement("button");
    tap.type = "button";
    tap.className = "note-cell";
    tap.dataset.scoreCell = "true";
    tap.dataset.side = side;
    tap.dataset.period = periodId;
    tap.innerHTML = html;
    tap.setAttribute("aria-label", `Edit ${side} ${periodId} scoring`);
    tap.addEventListener("click", () => {
      if (source === "live") flushPendingTaps(false);
      sheet = { kind: "cell", source, side, periodId };
      render();
    });
    cell.append(tap);
    return cell;
  };

  const renderScoreTable = (
    source: "live" | "detail",
    names: { green: string; red: string },
    periods: Array<{ id: string; short: string; green?: string; red?: string }>,
    totals: { green: number; red: number },
    live?: Bout,
    editable = true,
    entry?: BookEntry,
  ) => {
    const table = document.createElement("table");
    table.dataset.scoreTable = source;
    const head = document.createElement("thead");
    const headRow = document.createElement("tr");
    headRow.innerHTML = `<th>Wrestler</th>${periods.map((period) => `<th>${esc(period.short)}</th>`).join("")}<th>Pts</th>`;
    head.append(headRow);
    table.append(head);
    const body = document.createElement("tbody");
    for (const side of ["green", "red"] as const) {
      const row = document.createElement("tr");
      const name = document.createElement("td");
      name.className = `${side}-text`;
      name.textContent = names[side];
      row.append(name);
      for (const period of periods) {
        const notation =
          live != null
            ? periodNotation(live, side, period.id)
            : side === "green"
              ? period.green ?? ""
              : period.red ?? "";
        row.append(notationCell(source, side, period.id, notation, editable, live?.actions ?? entry?.actions));
      }
      const pts = document.createElement("td");
      pts.textContent = String(totals[side]);
      pts.dataset.scoreTotal = side;
      row.append(pts);
      body.append(row);
    }
    table.append(body);
    return table;
  };

  const renderSheetTable = (live: Bout) => {
    return renderScoreTable(
      "live",
      { green: live.green.name, red: live.red.name },
      live.periods,
      scores(live),
      live,
    );
  };

  const renderDetail = () => {
    const saved = detailFromSaved ? savedMatchById() : null;
    const sourceBook = saved ? saved.book : book;
    const sourceScore = saved ? saved.teamScore : teamScore;
    const sourceTeams = saved ? saved.teamNames : roster.teamNames;
    const entry = sourceBook.find((item) => item.id === detailId) ?? sourceBook[0];
    const wrap = document.createElement("div");
    wrap.className = "stack";
    if (!entry) {
      wrap.append(button("Back to book", "block", () => {
        view = saved ? "saved" : currentDualTabView(nextDualPending);
        render();
      }));
      return wrap;
    }
    const winner = entry.winner === "green" ? entry.green : entry.red;
    wrap.innerHTML = `
      <header class="topbar">
        <button type="button" class="btn ghost" data-home>${saved ? "Review" : "Book"}</button>
        <span class="muted">${esc(entry.weight)} · ${esc(rulesetLabel(entry.ruleset))}</span>
        <button type="button" class="btn ghost" data-detail-undo ${!saved && detailUndo.length ? "" : "disabled"}>Undo</button>
      </header>
      <section class="hero">
        <p class="kicker">${esc(uiResultLabel(entry))} · ${esc(bookResultLabel(entry))}</p>
        <h1>${esc(winner.name)}</h1>
        <div class="result-score"><span class="green-text">${entry.greenScore}</span> – <span class="red-text">${entry.redScore}</span></div>
        <p>${esc(entry.green.name)} (${esc(entry.green.team || "Green")}) vs ${esc(entry.red.name)} (${esc(entry.red.team || "Red")})</p>
      </section>
    `;
    const award = sourceScore.find((item) => item.kind === "bout" && item.boutId === entry.id);
    if (award) {
      const awarded = document.createElement("p");
      awarded.className = "team-award-note";
      awarded.textContent = `Team points: ${sourceTeams[award.teamIndex]} +${award.points} · ${award.resultLabel ?? bookResultLabel(entry)}`;
      wrap.append(awarded);
    }
    if (!saved) wrap.append(renderTeamScoreStrip());
    wrap.append(
      renderScoreTable(
        "detail",
        { green: entry.green.name, red: entry.red.name },
        entry.periods,
        { green: entry.greenScore, red: entry.redScore },
        undefined,
        !saved,
        entry,
      ),
    );
    wrap.append(boutLogCard(entry));
    if (!saved) {
      wrap.append(button("Delete from book", "danger block", () => {
        if (!window.confirm("Delete this bout from the session scorebook?")) return;
        removeFinishedBout(entry.id);
        view = "home";
        sheet = null;
        detailUndo = [];
        render();
      }));
    }
    wrap.querySelector("[data-home]")?.addEventListener("click", () => {
      view = saved ? "saved" : "home";
      sheet = null;
      if (!saved) detailFromSaved = false;
      render();
    });
    wrap.querySelector("[data-detail-undo]")?.addEventListener("click", () => {
      if (saved) return;
      const previous = detailUndo.pop();
      if (!previous) return;
      book = previous.book;
      teamScore = previous.teamScore;
      persist();
      render();
    });
    return wrap;
  };

  const cellContext = () => {
    const open = sheet;
    if (open?.kind !== "cell") return null;
    if (open.source === "live") {
      if (!bout || bout.status !== "live") return null;
      return {
        source: "live" as const,
        side: open.side,
        periodId: open.periodId,
        names: { green: bout.green.name, red: bout.red.name },
        periodLabel: bout.periods.find((period) => period.id === open.periodId)?.label ?? open.periodId,
        actions: actionsForCell(bout.actions, open.side, open.periodId),
      };
    }
    const entry = book.find((item) => item.id === detailId) ?? book[0];
    if (!entry) return null;
    return {
      source: "detail" as const,
      side: open.side,
      periodId: open.periodId,
      names: { green: entry.green.name, red: entry.red.name },
      periodLabel: entry.periods.find((period) => period.id === open.periodId)?.short ?? open.periodId,
      actions: actionsForCell(entry.actions, open.side, open.periodId),
      entry,
    };
  };

  const applyLiveCorrection = (next: Bout | null) => {
    if (!bout) return;
    if (!next) {
      window.alert("That correction is not legal for the position at that moment. The score is unchanged.");
      return;
    }
    sheet = null;
    commit(next);
  };

  const applyDetailCorrection = (entry: BookEntry, next: BookEntry | null) => {
    if (!next) {
      window.alert("That correction is not legal for the position at that moment. The score is unchanged.");
      return;
    }
    detailUndo.push({
      book: structuredClone(book),
      teamScore: structuredClone(teamScore),
    });
    book = book.map((item) => (item.id === entry.id ? next : item));
    roster = loadRoster();
    teamScore = replaceBoutTeamPoints(teamScore, next, roster.teamNames);
    teamScore = rebuildBoutActionDeductions(teamScore, next, roster.teamNames);
    sheet = null;
    persist();
    render();
  };

  const correctCellAction = (actionId: string, revision?: ActionRevision) => {
    const context = cellContext();
    if (!context) return;
    if (context.source === "live") {
      if (!bout) return;
      const next = revision
        ? reviseBoutAction(syncBout(bout, now()), actionId, revision)
        : deleteBoutAction(syncBout(bout, now()), actionId);
      applyLiveCorrection(next);
      return;
    }
    const next = revision
      ? reviseBookAction(context.entry, actionId, revision)
      : deleteBookAction(context.entry, actionId);
    applyDetailCorrection(context.entry, next);
  };

  const renderCellSheet = () => {
    const back = document.createElement("div");
    back.className = "sheet-back";
    const panel = document.createElement("div");
    panel.className = "sheet";
    panel.dataset.cellSheet = "true";
    const close = () => {
      sheet = null;
      render();
    };
    back.addEventListener("click", (event) => {
      if (event.target === back) close();
    });
    const context = cellContext();
    if (!context) {
      panel.innerHTML = `<h2>Scoring</h2><p class="muted">That scoring cell is no longer available.</p>`;
      panel.append(button("Close", "ghost block", close));
      back.append(panel);
      return back;
    }
    const wrestler = context.names[context.side];
    panel.innerHTML = `<h2>${esc(context.periodLabel)} · ${esc(wrestler)}</h2>`;
    if (context.actions.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No scoring actions in this cell.";
      panel.append(empty);
    }
    for (const action of context.actions) {
      panel.append(renderCellAction(action, context.side, context.names));
    }
    panel.append(button("Close", "ghost block", close));
    back.append(panel);
    return back;
  };

  const renderCellAction = (
    action: ScoreAction,
    side: Side,
    names: { green: string; red: string },
  ) => {
    const card = document.createElement("div");
    card.className = "cell-action";
    card.dataset.actionId = action.id;
    const title = document.createElement("p");
    title.innerHTML = `<strong>${esc(action.label)}</strong> <span class="muted">${esc(action.notation)}${action.points ? ` · ${action.points}` : ""}</span>`;
    card.append(title);
    if (action.kind === "nearfall") {
      const row = document.createElement("div");
      row.className = "cell-action-row";
      for (const points of [2, 3, 4] as const) {
        const choice = button(`Near fall ${points}`, points === action.points ? "primary" : "", () => {
          correctCellAction(action.id, { type: "nearfall", points });
        });
        choice.dataset.reviseNearfall = String(points);
        row.append(choice);
      }
      card.append(row);
    }
    const other = otherSide(side);
    const award = button(`Award to ${names[other]}`, "block", () => {
      correctCellAction(action.id, { type: "actor", actor: other });
    });
    award.dataset.reviseActor = other;
    card.append(award);
    const remove = button("Delete action", "danger block", () => {
      correctCellAction(action.id);
    });
    remove.dataset.deleteAction = action.id;
    card.append(remove);
    return card;
  };

  const renderSheet = (live: Bout) => {
    const back = document.createElement("div");
    back.className = "sheet-back";
    const panel = document.createElement("div");
    panel.className = "sheet";
    const close = () => {
      sheet = null;
      render();
    };
    back.addEventListener("click", (event) => {
      if (event.target === back) close();
    });

    if (sheet?.kind === "near") {
      panel.innerHTML = `<h2>Near fall · ${esc(sideName(live, sheet.side))}</h2>`;
      for (const points of nearFallChoices(live.ruleset)) {
        panel.append(button(`Near fall ${points}`, "block", () => {
          const side = sheet?.kind === "near" ? sheet.side : null;
          sheet = null;
          if (side && bout) commit(scoreNearFall(bout, side, points, now()));
        }));
      }
    } else if (sheet?.kind === "penalty") {
      panel.innerHTML = `<h2>Penalty · ${esc(sideName(live, sheet.side))}</h2>`;
      for (const penalty of PENALTIES) {
        const choice = button(penalty.label, "block", () => {
          const side = sheet?.kind === "penalty" ? sheet.side : null;
          sheet = null;
          if (side && bout) commit(scorePenalty(bout, side, penalty.type, now()));
        });
        choice.dataset.penalty = penalty.type;
        panel.append(choice);
      }
    } else if (sheet?.kind === "injury-choice") {
      const chooser = sheet.chooser;
      panel.innerHTML = `<h2>Second injury time-out</h2><p class="muted">${esc(sideName(live, chooser))} chooses the restart position.</p>`;
      const pick = (selected: "top" | "bottom" | "neutral") => {
        sheet = null;
        if (bout) commit(recordInjuryChoice(bout, chooser, selected, now()), false);
      };
      panel.append(button(positionChoiceLabel("top", chooser), "block", () => pick("top")));
      panel.append(button(positionChoiceLabel("down", chooser), "block", () => pick("bottom")));
      if (currentPeriod(live).kind === "regulation" || currentPeriod(live).kind === "sudden") {
        panel.append(button(`${chooser === "green" ? "Green" : "Red"} selects neutral`, "block", () => pick("neutral")));
      }
    } else if (sheet?.kind === "choice") {
      const period = currentPeriod(live);
      const allowsNeutral = period.kind === "regulation" || period.kind === "sudden";
      const allowsDefer = period.id === "p2" || period.id === "p3" || period.kind === "tiebreak";
      const needsChooserPick =
        choiceChooser == null &&
        (period.id === "p2" || period.id === "p3" || period.kind === "tiebreak" || period.kind === "rideout");

      const persistChoice = (chooser: Side, selected: "top" | "bottom" | "neutral") => {
        if (!bout) return;
        flushPendingTaps(false);
        if (!bout) return;
        const diskWinner = choiceDiskWinner ?? choiceChooser ?? chooser;
        const deferred = choiceDeferred;
        sheet = null;
        choiceChooser = null;
        choiceDiskWinner = null;
        choiceDeferred = false;
        commit(recordPeriodChoice(syncBout(bout, now()), diskWinner, deferred, chooser, selected, now()), false);
      };
      const start = (position: Position) => {
        const chooser = choiceChooser ?? (position === "neutral" ? "green" : position);
        persistChoice(chooser, position === "neutral" ? "neutral" : position === chooser ? "top" : "bottom");
      };
      const startChoice = (kind: "top" | "down", side: Side) => {
        persistChoice(side, kind === "top" ? "top" : "bottom");
      };
      const appendPositionChoices = (includeDown: boolean) => {
        panel.append(button(positionChoiceLabel("top", "green"), "block choice-green", () => startChoice("top", "green")));
        panel.append(button(positionChoiceLabel("top", "red"), "block choice-red", () => startChoice("top", "red")));
        if (includeDown) {
          panel.append(button(positionChoiceLabel("down", "green"), "block choice-green", () => startChoice("down", "green")));
          panel.append(button(positionChoiceLabel("down", "red"), "block choice-red", () => startChoice("down", "red")));
        }
      };

      panel.innerHTML = `<h2>${esc(period.label)}</h2>`;

      if (period.kind === "ultimate") {
        const chooser = choiceChooser;
        panel.innerHTML += `<p class="muted">Ultimate tiebreaker. First regulation points or unsportsmanlike conduct set the choice. If nobody scores, the wrestler on top wins by ride-out.</p>`;
        if (chooser) {
          panel.innerHTML += `<p class="choice-heading"><strong class="${chooser}-text">${chooser === "green" ? "Green" : "Red"}</strong> has the choice</p>`;
        }
        appendPositionChoices(true);
        if (chooser) {
          panel.append(button("Defer", "block", () => {
            if (!choiceChooser) return;
            if (!choiceDiskWinner) choiceDiskWinner = choiceChooser;
            choiceChooser = otherSide(choiceChooser);
            choiceDeferred = true;
            render();
          }));
        }
      } else if (period.kind === "rideout" && needsChooserPick) {
        panel.innerHTML += `<p class="muted">Tap the wrestler who chooses the starting position for this 30-second ride-out.</p>`;
        const pickChooser = (side: Side) => {
          choiceChooser = side;
          if (period.id === "ro1") rideout1Chooser = side;
          render();
        };
        panel.append(button("Green", "block choice-green", () => pickChooser("green")));
        panel.append(button("Red", "block choice-red", () => pickChooser("red")));
      } else if (period.kind === "rideout") {
        const chooser = choiceChooser ?? "green";
        panel.innerHTML += `<p class="choice-heading"><strong class="${chooser}-text">${chooser === "green" ? "Green" : "Red"}</strong> has the choice</p>`;
        panel.innerHTML += `<p class="muted">That wrestler chooses top or down for this 30-second ride-out. After the second ride-out, if the score is still tied, the wrestler on top wins by riding out.</p>`;
        appendPositionChoices(true);
      } else if (needsChooserPick) {
        panel.innerHTML += `<p class="muted">Tap the corner that has the choice for this period.</p>`;
        const pickChooser = (side: Side) => {
          choiceChooser = side;
          choiceDiskWinner = side;
          if (period.id === "p2") period2DesignatedChooser = side;
          if (period.id === "ro1") rideout1Chooser = side;
          if (period.id === "tb1-1" || period.short === "TB1") tb1Chooser = side;
          render();
        };
        panel.append(button("Green", "block choice-green", () => pickChooser("green")));
        panel.append(button("Red", "block choice-red", () => pickChooser("red")));
      } else {
        const chooser = choiceChooser ?? "green";
        panel.innerHTML += `<p class="choice-heading"><strong class="${chooser}-text">${chooser === "green" ? "Green" : "Red"}</strong> has the choice</p>`;
        if (choiceDeferred) {
          const deferredNote = document.createElement("p");
          deferredNote.className = "muted";
          deferredNote.textContent = `${chooser === "green" ? "Green" : "Red"} chooses after the defer.`;
          panel.append(deferredNote);
        }
        if (allowsDefer && !choiceDeferred && choiceChooser) {
          panel.append(button("Defer", "block", () => {
            if (!choiceChooser) return;
            if (!choiceDiskWinner) choiceDiskWinner = choiceChooser;
            choiceChooser = otherSide(choiceChooser);
            choiceDeferred = true;
            render();
          }));
        }
        if (allowsNeutral) panel.append(button("Neutral", "block", () => start("neutral")));
        appendPositionChoices(true);
      }
    } else if (sheet?.kind === "end") {
      panel.innerHTML = `<h2>End match</h2>`;
      const finish = (winner: Side, winType: WinType) => {
        sheet = null;
        if (bout) commit(finishBout(bout, winner, winType, now()));
      };
      const win = leader(live);
      if (win) {
        panel.append(button(`Confirm ${resultWord(live)}`, "primary block", () => {
          const winner = leader(live);
          if (!winner || !bout) return;
          const total = scores(bout);
          const gap = Math.abs(total.green - total.red);
          const type: WinType = gap >= 15 ? "tech" : gap >= 8 ? "major" : "decision";
          finish(winner, type);
        }));
      }
      panel.append(button(`Technical fall · ${live.green.name}`, "block", () => finish("green", "tech")));
      panel.append(button(`Technical fall · ${live.red.name}`, "block", () => finish("red", "tech")));
      panel.append(button(`Default · ${live.green.name} wins`, "block", () => {
        sheet = null;
        if (bout) commit(recordDefault(bout, "green", now(), live.pendingReason ?? undefined));
      }));
      panel.append(button(`Default · ${live.red.name} wins`, "block", () => {
        sheet = null;
        if (bout) commit(recordDefault(bout, "red", now(), live.pendingReason ?? undefined));
      }));
      if (live.injuryRemainingMs.green <= 0 || live.bloodRemainingMs.green <= 0 || live.hncRemainingMs?.green <= 0) {
        panel.append(button(`Default · injury/blood/HNC time expired · ${live.red.name} wins`, "block", () => {
          sheet = null;
          if (bout) commit(recordDefault(bout, "red", now(), "Injury, blood, or HNC time expired"));
        }));
      }
      if (live.injuryRemainingMs.red <= 0 || live.bloodRemainingMs.red <= 0 || live.hncRemainingMs?.red <= 0) {
        panel.append(button(`Default · injury/blood/HNC time expired · ${live.green.name} wins`, "block", () => {
          sheet = null;
          if (bout) commit(recordDefault(bout, "green", now(), "Injury, blood, or HNC time expired"));
        }));
      }
      panel.append(button(`Disqualification · ${live.green.name} wins`, "block", () => finish("green", "dq")));
      panel.append(button(`Disqualification · ${live.red.name} wins`, "block", () => finish("red", "dq")));
      panel.append(button(`Forfeit · ${live.green.name} wins`, "block", () => finish("green", "forfeit")));
      panel.append(button(`Forfeit · ${live.red.name} wins`, "block", () => finish("red", "forfeit")));
    } else if (sheet?.kind === "forfeit") {
      panel.innerHTML = `<h2>Forfeit</h2>`;
      const saveForfeit = (winner: Side) => {
        const created = createBout(draftBout());
        sheet = null;
        bout = created;
        commit(finishBout(created, winner, "forfeit", now()), false);
      };
      panel.append(button(`${draft.greenName || "Green"} wins by forfeit`, "block", () => saveForfeit("green")));
      panel.append(button(`${draft.redName || "Red"} wins by forfeit`, "block", () => saveForfeit("red")));
    }

    panel.append(button("Close", "ghost block", close));
    back.append(panel);
    return back;
  };

  const teamScoreExport = () => {
    roster = loadRoster();
    syncTeamScore();
    return { teamNames: roster.teamNames, entries: teamScore };
  };

  const teamScoreStripHtml = () => {
    roster = loadRoster();
    const totals = teamTotals(teamScore);
    return `
      <button type="button" class="team-score-strip" data-team-score-strip>
        <span><b>${esc(roster.teamNames[0])}</b> ${totals[0]}</span>
        <span class="muted">Team score</span>
        <span><b>${esc(roster.teamNames[1])}</b> ${totals[1]}</span>
      </button>
    `;
  };

  const renderTeamScoreStrip = () => {
    const strip = document.createElement("div");
    strip.innerHTML = teamScoreStripHtml();
    return strip.firstElementChild as HTMLElement;
  };

  const renderWeightTeamScore = () => {
    const card = document.createElement("section");
    card.className = "card";
    card.dataset.weightTeamScore = "true";
    card.innerHTML = `<p class="kicker">Team score by weight</p>`;
    if (book.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "Finish a bout to keep the running dual score by weight class.";
      card.append(empty);
      return card;
    }
    const list = document.createElement("div");
    list.className = "weight-score-list";
    for (const entry of [...book].reverse()) {
      const row = document.createElement("p");
      row.className = "muted";
      row.textContent = `${entry.weight} · ${entry.green.name} ${entry.greenScore}-${entry.redScore} ${entry.red.name} · ${bookResultLabel(entry)}`;
      list.append(row);
    }
    card.append(list);
    return card;
  };

  const renderTeamScoreCard = () => {
    roster = loadRoster();
    syncTeamScore();
    persist();
    const totals = teamTotals(teamScore);
    const card = document.createElement("section");
    card.className = "card team-score-card";
    card.dataset.teamScore = "true";
    card.innerHTML = `
      <p class="kicker">Team score</p>
      <div class="team-score-board">
        <div>
          <span class="muted">${esc(roster.teamNames[0])}</span>
          <strong data-team-total="0">${totals[0]}</strong>
        </div>
        <div class="team-score-board-right">
          <span class="muted">${esc(roster.teamNames[1])}</span>
          <strong data-team-total="1">${totals[1]}</strong>
        </div>
      </div>
    `;

    const list = document.createElement("div");
    list.className = "team-score-list";
    if (teamScore.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No team points yet. Finish a bout to award dual-meet points.";
      list.append(empty);
    } else {
      for (const item of [...teamScore].reverse()) {
        list.append(teamScoreRow(item));
      }
    }
    card.append(list);

    const form = document.createElement("form");
    form.className = "stack team-deduct-form";
    form.innerHTML = `
      <p class="kicker">Deduct team points</p>
      <label class="field">
        <span>Team</span>
        <select name="deductTeam">
          <option value="0">${esc(roster.teamNames[0])}</option>
          <option value="1">${esc(roster.teamNames[1])}</option>
        </select>
      </label>
      <label class="field">
        <span>Points to deduct</span>
        <input name="deductPoints" type="number" min="1" step="1" inputmode="numeric" placeholder="1" />
      </label>
      <label class="field">
        <span>Violation note</span>
        <input name="deductNote" type="text" placeholder="Optional" autocomplete="off" />
      </label>
    `;
    const submit = document.createElement("button");
    submit.className = "btn danger block";
    submit.type = "submit";
    submit.textContent = "Deduct team points";
    form.append(submit);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const teamIndex: TeamIndex = String(data.get("deductTeam")) === "1" ? 1 : 0;
      const points = parseDeductionPoints(String(data.get("deductPoints") ?? ""));
      if (points == null) {
        window.alert("Enter a whole number of team points to deduct. Zero and negative amounts are not allowed.");
        return;
      }
      const next = addTeamDeduction(teamScore, {
        teamIndex,
        points,
        note: String(data.get("deductNote") ?? ""),
      });
      if (!next) {
        window.alert("Enter a whole number of team points to deduct. Zero and negative amounts are not allowed.");
        return;
      }
      teamScore = next;
      persist();
      render();
    });
    card.append(form);
    return card;
  };

  const teamScoreRow = (item: TeamScoreEntry) => {
    const row = document.createElement("div");
    row.className = `team-score-row ${item.kind}`;
    const team = roster.teamNames[item.teamIndex];
    const signed = item.points > 0 ? `+${item.points}` : String(item.points);
    const detail =
      item.kind === "deduction"
        ? `Violation${item.note ? ` · ${item.note}` : ""}`
        : `${item.boutLabel ?? "Bout"} · ${item.resultLabel ?? "Result"}`;
    row.innerHTML = `
      <span>
        <b>${esc(team)} ${esc(signed)}</b>
        <span class="muted">${esc(detail)}</span>
      </span>
    `;
    if (item.kind === "deduction") {
      row.append(button("Remove", "ghost", () => {
        teamScore = removeTeamScoreEntry(teamScore, item.id);
        persist();
        render();
      }));
    }
    return row;
  };

  const renderCoachPanel = (live: Bout) => {
    const panel = document.createElement("section");
    panel.className = "card coach-panel";
    panel.dataset.coachPanel = "true";
    panel.innerHTML = `<p class="kicker">Coach and team calls</p><p class="muted">CMw is a warning. CM and UCT deduct dual team points. FMC disqualifies and deducts 3 team points.</p>`;
    const grid = document.createElement("div");
    grid.className = "coach-grid";
    for (const side of ["green", "red"] as const) {
      const col = document.createElement("div");
      col.className = `coach-side ${side}`;
      col.innerHTML = `<div class="medical-name ${side}-text">${esc(sideName(live, side))}</div>`;
      const add = (label: string, kind: "cmw" | "cm" | "uct") => {
        const btn = button(label, "block", () => {
          flushPendingTaps(false);
          if (bout) commit(scoreCoachCall(bout, side, kind, now()));
        });
        btn.dataset.coachCall = kind;
        btn.dataset.side = side;
        col.append(btn);
      };
      add("CMw warning", "cmw");
      add("CM", "cm");
      add("UCT", "uct");
      grid.append(col);
    }
    panel.append(grid);
    return panel;
  };

  const renderVerifySheet = () => {
    const back = document.createElement("div");
    back.className = "sheet-back";
    const panel = document.createElement("div");
    panel.className = "sheet verify-sheet";
    panel.dataset.verifySheet = "true";
    const totals = teamTotals(teamScore);
    roster = loadRoster();
    panel.innerHTML = `
      <h2>Referee verification</h2>
      <p class="muted">Present the official book before the dual is saved. Saving without a signature is allowed if the referee is not present.</p>
      <p><strong>${esc(roster.teamNames[0])}</strong> ${totals[0]} – ${totals[1]} <strong>${esc(roster.teamNames[1])}</strong></p>
      <p class="muted">${esc(formatMatchDate(new Date().toISOString()))}</p>
    `;
    const nameField = textField("Referee name", "refereeName", verifyDraft.name, "Referee");
    panel.append(nameField);
    const canvas = document.createElement("canvas");
    canvas.className = "signature-pad";
    canvas.width = 320;
    canvas.height = 120;
    canvas.dataset.signaturePad = "true";
    panel.append(canvas);
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#0c0f14";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = "#f4f1ea";
      ctx.lineWidth = 2;
    }
    let drawing = false;
    const point = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    canvas.addEventListener("pointerdown", (event) => {
      drawing = true;
      canvas.setPointerCapture(event.pointerId);
      const p = point(event);
      ctx?.beginPath();
      ctx?.moveTo(p.x, p.y);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!drawing || !ctx) return;
      const p = point(event);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    });
    canvas.addEventListener("pointerup", () => {
      drawing = false;
    });
    const readName = () => {
      const input = nameField.querySelector("input");
      verifyDraft.name = input?.value.trim() ?? "";
    };
    panel.append(button("Clear signature", "ghost block", () => {
      if (!ctx) return;
      ctx.fillStyle = "#0c0f14";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }));
    panel.append(button("Verified · save dual", "primary block", () => {
      readName();
      finishCurrentDual({
        name: verifyDraft.name,
        verified: true,
        signature: canvas.toDataURL("image/png"),
        verifiedAt: new Date().toISOString(),
      });
    }));
    panel.append(button("Save unsigned", "block", () => {
      readName();
      finishCurrentDual({
        name: verifyDraft.name,
        verified: false,
        verifiedAt: new Date().toISOString(),
      });
    }));
    panel.append(button("Cancel", "ghost block", () => {
      sheet = null;
      render();
    }));
    back.append(panel);
    return back;
  };

  persist();
  render();
  raf = window.requestAnimationFrame(tick);
  window.addEventListener("keydown", (event) => {
    if (view !== "live" || !bout || bout.status !== "live") return;
    if (isTypingTarget(event.target)) return;

    if (event.code === "Space" || event.key === " ") {
      event.preventDefault();
      if (event.repeat) return;
      const live = syncBout(bout, now());
      if (sheet && !live.running) return;
      commit(setRunning(live, !live.running, now()), false);
      return;
    }

    const side: Side | null =
      event.key === "ArrowLeft" ? "green" : event.key === "ArrowRight" ? "red" : null;
    if (!side) return;
    event.preventDefault();
    if (event.repeat || sheet) return;
    handleScoreTap(side);
  });
  window.addEventListener("beforeunload", () => {
    if (bout?.status === "live") {
      bout = syncBout(bout, now());
      persist();
    }
  });
  void raf;
}

function emptyDraft(ruleset: Ruleset): SetupDraft {
  return {
    ruleset,
    weight: loadWeights(ruleset)[0] ?? "",
    customWeight: "",
    greenName: "",
    greenTeam: "",
    redName: "",
    redTeam: "",
    greenRosterPick: "",
    redRosterPick: "",
    greenTeamSlot: 0,
  };
}

function button(label: string, extra: string, onClick: () => void, pressed?: boolean): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `btn ${extra}`.trim();
  btn.textContent = label;
  if (pressed != null) btn.setAttribute("aria-pressed", pressed ? "true" : "false");
  btn.addEventListener("click", onClick);
  return btn;
}

function textField(label: string, name: string, value: string, placeholder: string): HTMLLabelElement {
  const field = document.createElement("label");
  field.className = "field";
  field.innerHTML = `<span>${esc(label)}</span><input name="${esc(name)}" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" />`;
  return field;
}

function selectField(label: string, name: string, value: string, options: string[]): HTMLLabelElement {
  const field = document.createElement("label");
  field.className = "field";
  const select = options.map((option) => `<option value="${esc(option)}" ${option === value ? "selected" : ""}>${esc(option)}</option>`).join("");
  field.innerHTML = `<span>${esc(label)}</span><select name="${esc(name)}">${select}</select>`;
  return field;
}

function rosterPickField(
  label: string,
  name: string,
  value: string,
  wrestlers: RosterWrestler[],
): HTMLLabelElement {
  const field = document.createElement("label");
  field.className = "field";
  const sorted = sortWrestlersByWeightClass(wrestlers);
  const options = [
    `<option value="">Type a name below or choose…</option>`,
    ...sorted.map(
      (w) => `<option value="${esc(w.id)}" ${w.id === value ? "selected" : ""}>${esc(rosterPickLabel(w))}</option>`,
    ),
  ].join("");
  field.innerHTML = `<span>${esc(label)}</span><select name="${esc(name)}" data-roster-pick>${options}</select>`;
  return field;
}

function textFieldWithRosterClear(
  label: string,
  name: string,
  value: string,
  placeholder: string,
): HTMLLabelElement {
  const field = textField(label, name, value, placeholder);
  field.querySelector("input")?.setAttribute("data-clear-roster-pick", "true");
  return field;
}

function esc(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function sideName(bout: Bout, side: Side): string {
  return side === "green" ? bout.green.name : bout.red.name;
}

function stallHint(bout: Bout, side: Side): string {
  const count = bout.stalling[side];
  if (count === 0) return "warning next";
  if (count === 1 || count === 2) return "1 pt next";
  if (count === 3) return "2 pts next";
  return "DQ next";
}

function cautionHint(bout: Bout, side: Side): string {
  return cautionStatus(bout, side).next === "warning" ? "no point" : "1 pt next";
}

function ridingText(bout: Bout): string {
  const advantage = ridingAdvantage(bout);
  const phase = bout.ridingPhase === "overtime" ? "OT riding" : "Riding";
  if (!advantage.side) return `${phase} even · G ${formatRiding(bout.ridingGreenMs)} · R ${formatRiding(bout.ridingRedMs)}`;
  const name = advantage.side === "green" ? bout.green.name : bout.red.name;
  return `${phase} ${name} +${formatRiding(advantage.ms)} · G ${formatRiding(bout.ridingGreenMs)} · R ${formatRiding(bout.ridingRedMs)}`;
}

function pendingText(bout: Bout): string {
  if (bout.pending === "default") {
    return `${bout.pendingReason ?? "The bout can end by default"}. Confirm the default, or keep wrestling if the wrestler can continue.`;
  }
  if (bout.pending === "injury-choice" && bout.pendingSide) {
    return `Second injury time-out. ${sideName(bout, bout.pendingSide)} has choice of position.`;
  }
  if (bout.pending === "period" && currentPeriod(bout).kind === "ultimate") {
    return "Ultimate tiebreaker ended with no score. Put the offensive wrestler on top, then continue so the ride-out can be awarded.";
  }
  if (bout.pending === "period" && currentPeriod(bout).kind === "rideout" && currentPeriod(bout).id === "ro2") {
    return "Second ride-out ended with the score still tied. Put the offensive wrestler on top, then continue so the ride-out can be awarded.";
  }
  if (bout.pending === "period") return `${currentPeriod(bout).label} is over.`;
  if (bout.pending === "tech" && bout.pendingSide) return `${sideName(bout, bout.pendingSide)} has a 15-point lead. Confirm the technical fall when the action is over.`;
  if (bout.pending === "sudden" && bout.pendingSide) {
    if (currentPeriod(bout).kind === "rideout") {
      return `Ride-out: ${sideName(bout, bout.pendingSide)} scored. Confirm the win, or keep wrestling if near fall is still coming.`;
    }
    return `Sudden victory: ${sideName(bout, bout.pendingSide)} scored. Confirm the win, or keep wrestling if near fall is still coming.`;
  }
  if (bout.pending === "dq-stall" && bout.pendingSide) return `${sideName(bout, bout.pendingSide)} has a fifth stalling call.`;
  if (bout.pending === "dq-chart" && bout.pendingSide) {
    if ((bout.lockedHands?.[bout.pendingSide] ?? 0) >= 4) {
      return `${sideName(bout, bout.pendingSide)} reached the fourth locked-hands call.`;
    }
    return `${sideName(bout, bout.pendingSide)} reached the fourth penalty-chart offense.`;
  }
  return "";
}

function medicalActiveText(bout: Bout): string {
  const active = bout.medicalActive;
  if (!active?.running) return "";
  const name = active.side === "green" ? bout.green.name : bout.red.name;
  const kind = active.kind === "injury" ? "injury" : "blood";
  const left =
    active.kind === "injury"
      ? bout.injuryRemainingMs[active.side]
      : bout.bloodRemainingMs[active.side];
  return `${name} · ${kind} clock · ${formatClock(left)} left`;
}

function updateMedicalDisplay(bout: Bout): void {
  const panel = document.querySelector("[data-medical]");
  if (!panel) return;
  for (const side of ["green", "red"] as const) {
    const injury = panel.querySelector(`[data-med-injury="${side}"]`);
    const blood = panel.querySelector(`[data-med-blood="${side}"]`);
    const injuryMs = bout.injuryRemainingMs[side];
    const bloodMs = bout.bloodRemainingMs[side];
    const active = bout.medicalActive;
    const injuryRunning = active?.running && active.side === side && active.kind === "injury";
    const bloodRunning = active?.running && active.side === side && active.kind === "blood";
    if (injury) {
      injury.textContent = injuryMs <= 0 ? "Injury expired" : `Injury ${formatClock(injuryMs)}`;
      injury.classList.toggle("expired", injuryMs <= 0);
      injury.classList.toggle("live", !!injuryRunning);
    }
    if (blood) {
      blood.textContent =
        bloodMs <= 0
          ? "Blood expired"
          : `${medicalClockLabel("blood", bout.ruleset)} ${formatClock(bloodMs)}`;
      blood.classList.toggle("expired", bloodMs <= 0);
      blood.classList.toggle("live", !!bloodRunning);
    }
  }
  const banner = panel.querySelector("[data-medical-banner]");
  if (bout.medicalActive?.running) {
    if (banner) banner.innerHTML = `<strong>${esc(medicalActiveText(bout))}</strong>`;
  }
}

function medicalSecondChanged(before: Bout, after: Bout): boolean {
  if (!after.medicalActive?.running) return false;
  const side = after.medicalActive.side;
  const kind = after.medicalActive.kind;
  const key = kind === "injury" ? "injuryRemainingMs" : "bloodRemainingMs";
  return Math.floor(after[key][side] / 1000) !== Math.floor(before[key][side] / 1000);
}

function resultWord(bout: Bout): string {
  const total = scores(bout);
  const gap = Math.abs(total.green - total.red);
  if (gap >= 15) return "technical fall";
  if (gap >= 8) return "major decision";
  return "decision";
}

function periodChoiceSheetAvailable(period: PeriodSpec): boolean {
  return period.id === "p2" || period.id === "p3" || period.kind === "tiebreak" || period.kind === "rideout" || period.kind === "ultimate";
}

function rosterPickIdForWrestler(roster: RosterState, name: string, team: string): string {
  const exact = roster.wrestlers.find((w) => w.name === name && w.team === team);
  if (exact) return exact.id;
  const byName = roster.wrestlers.find((w) => w.name === name);
  return byName?.id ?? "";
}

function toPreviewEntry(live: Bout): Pick<BookEntry, "actions" | "choices" | "green" | "red"> {
  return {
    actions: live.actions,
    choices: live.choices,
    green: live.green,
    red: live.red,
  };
}

function boutLogCard(entry: Pick<BookEntry, "actions" | "choices" | "green" | "red">): HTMLElement {
  const card = document.createElement("section");
  card.className = "card bout-log";
  card.dataset.boutLog = "true";
  const choices = formatChoices(entry.choices);
  const sequence = chronologicalSequence(entry.actions);
  card.innerHTML = `
    <p class="kicker">Bout log</p>
    <p class="muted">${choices ? esc(choices) : "No period choices recorded yet."}</p>
    <p class="log-sequence">${sequence ? esc(sequence) : "No actions yet."}</p>
  `;
  return card;
}

function refereeCard(referee?: RefereeVerification): HTMLElement {
  const card = document.createElement("section");
  card.className = `card referee-card ${referee?.verified ? "verified" : "unsigned"}`;
  card.dataset.refereeCard = "true";
  if (!referee || !referee.verified) {
    card.innerHTML = `
      <p class="kicker">Referee verification</p>
      <p class="unsigned-flag" data-unsigned="true">Unsigned · referee not verified</p>
      <p class="muted">${esc(referee?.name?.trim() || "No referee name recorded.")}</p>
    `;
    return card;
  }
  card.innerHTML = `
    <p class="kicker">Referee verification</p>
    <p><strong>${esc(referee.name || "Referee")}</strong> verified</p>
    <p class="muted">${esc(referee.verifiedAt ? formatMatchDate(referee.verifiedAt) : "")}</p>
    ${referee.signature ? `<img class="signature-preview" alt="Referee signature" src="${referee.signature}" />` : ""}
  `;
  return card;
}

function boutToSetupDraft(bout: Bout, roster: RosterState): SetupDraft {
  const weights = loadWeights(bout.ruleset);
  const listed = weights.includes(bout.weight);
  const greenIdx = roster.teamNames.indexOf(bout.green.team);
  const greenTeamSlot: 0 | 1 = greenIdx === 1 ? 1 : 0;
  return {
    ruleset: bout.ruleset,
    weight: listed ? bout.weight : weights[0],
    customWeight: listed ? "" : bout.weight,
    greenName: bout.green.name,
    greenTeam: bout.green.team,
    redName: bout.red.name,
    redTeam: bout.red.team,
    greenRosterPick: rosterPickIdForWrestler(roster, bout.green.name, bout.green.team),
    redRosterPick: rosterPickIdForWrestler(roster, bout.red.name, bout.red.team),
    greenTeamSlot,
  };
}
