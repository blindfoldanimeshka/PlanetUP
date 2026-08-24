/**
 * Admin layout responsive defaults.
 *
 * The client's admin laptop is 1366x768. The shadcn sidebar in expanded mode is
 * 16rem (256px); collapsing to the icon rail (3rem / 48px) frees ~208px of
 * horizontal space on her screen, which is the single highest-value responsive
 * win for the dense admin forms (photo previews, wide tables).
 *
 * We default the sidebar to COLLAPSED at widths <= 1366 and EXPANDED above it.
 * The user can still toggle it at any time (preference is sticky via the
 * sidebar's own cookie once toggled).
 */
export const SIDEBAR_COLLAPSE_BREAKPOINT = 1366;

/** True when the admin sidebar should render expanded by default. */
export function shouldSidebarDefaultOpen(width: number): boolean {
  return width > SIDEBAR_COLLAPSE_BREAKPOINT;
}
