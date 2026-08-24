import { describe, it, expect } from "vitest";
import {
  shouldSidebarDefaultOpen,
  SIDEBAR_COLLAPSE_BREAKPOINT,
} from "../src/lib/sidebarDefaults";

describe("shouldSidebarDefaultOpen (admin responsive)", () => {
  it("collapses exactly at the breakpoint width (1366 — her laptop)", () => {
    expect(shouldSidebarDefaultOpen(SIDEBAR_COLLAPSE_BREAKPOINT)).toBe(false);
  });

  it("collapses below the breakpoint (1280, 1024)", () => {
    expect(shouldSidebarDefaultOpen(1280)).toBe(false);
    expect(shouldSidebarDefaultOpen(1024)).toBe(false);
  });

  it("expands above the breakpoint (1367, 1920)", () => {
    expect(shouldSidebarDefaultOpen(1367)).toBe(true);
    expect(shouldSidebarDefaultOpen(1920)).toBe(true);
  });
});
