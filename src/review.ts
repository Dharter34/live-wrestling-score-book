import type { DualSession, SavedMatch } from "./dual.ts";

export type ReviewContext = {
  session: DualSession;
  nextDualPending: boolean;
  rosterTeamNames: [string, string];
};

export type OpenedReview = ReviewContext & {
  match: SavedMatch | null;
};

/** Finished duals stay in the order they were saved. */
export function listCompletedDuals(matches: SavedMatch[]): SavedMatch[] {
  return matches.slice();
}

/** After Finish match, the current-dual tab still asks for the next schools. */
export function currentDualTabView(nextDualPending: boolean): "home" | "nextDual" {
  return nextDualPending ? "nextDual" : "home";
}

/**
 * Open a saved dual for review without starting a new dual or replacing the
 * current dual. School names and next-dual pending stay as they were.
 */
export function reviewCompletedDual(
  context: ReviewContext,
  matches: SavedMatch[],
  id: string,
): OpenedReview {
  return {
    session: {
      book: context.session.book,
      teamScore: context.session.teamScore,
      current: context.session.current,
    },
    nextDualPending: context.nextDualPending,
    rosterTeamNames: [context.rosterTeamNames[0], context.rosterTeamNames[1]],
    match: matches.find((item) => item.id === id) ?? null,
  };
}
