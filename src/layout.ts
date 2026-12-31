export type BoutLayout = "phone" | "tablet" | "laptop";

/** Widths below this use the phone layout. */
export const PHONE_MAX_WIDTH = 699;
/** Widths at or above this use the laptop layout, even when the window is short. */
export const LAPTOP_MIN_WIDTH = 1100;
/** A short landscape window under laptop width uses the phone layout. */
export const PHONE_LANDSCAPE_MAX_HEIGHT = 499;

export function boutLayout(width: number, height: number): BoutLayout {
  if (width >= LAPTOP_MIN_WIDTH) return "laptop";
  if (width <= PHONE_MAX_WIDTH) return "phone";
  if (height <= PHONE_LANDSCAPE_MAX_HEIGHT) return "phone";
  return "tablet";
}

export function readBoutLayout(view: {
  innerWidth: number;
  innerHeight: number;
}): BoutLayout {
  return boutLayout(view.innerWidth, view.innerHeight);
}
