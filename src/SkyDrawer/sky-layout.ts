import type { SkyDrawerPanel } from "./types";

/** Keep in sync with --sky-move in SkyDrawer.module.css */
export const SKY_MOVE_MS = 220;

const PEEK = 46;
const GAP = 8;
const SIDE_GAP = 12;
const EDGE = 12;
const MIN_SHEET = 300;
/** Width of the pinned-drawer rail. Sheets only inset by this when the rail is open. */
export const DRAWER_RAIL = 52;

export type SkyBox = {
  width: number;
  right: number;
  /** Content width. Stays put while the shell folds so text does not reflow. */
  rest: number;
  folded: boolean;
  /** Phone: parked under the front panel instead of a side spine. */
  parked: boolean;
  stage: boolean;
  /** Match the near-fullscreen vertical frame (spines included). */
  alignStage: boolean;
};

/** Opened pin wins. Otherwise the last panel that is not pinned. */
export function frontIndexOf(
  panels: { id: string }[],
  pinnedIds: readonly string[],
  openedPinId: string | null,
) {
  if (openedPinId) {
    const opened = panels.findIndex((panel) => panel.id === openedPinId);
    if (opened >= 0) return opened;
  }
  const pinned = new Set(pinnedIds);
  for (let index = panels.length - 1; index >= 0; index -= 1) {
    if (!pinned.has(panels[index].id)) return index;
  }
  return -1;
}

export function layoutStack(
  panels: SkyDrawerPanel[],
  viewport: number,
  frontIndex = panels.length - 1,
  railInset = 0,
  lockId: string | null = null,
): SkyBox[] {
  if (panels.length === 0) return [];
  if (frontIndex < 0) return layoutDock(panels, viewport);

  const visual = panels.filter((_, index) => index !== frontIndex);
  visual.push(panels[frontIndex]);
  const boxes = layoutVisual(visual, viewport, railInset, lockId);
  const byId = new Map(visual.map((panel, index) => [panel.id, boxes[index]]));
  return panels.map((panel) => byId.get(panel.id) ?? boxes[0]);
}

function layoutDock(panels: SkyDrawerPanel[], viewport: number): SkyBox[] {
  const compact = viewport < 768;
  const peek = compact ? 42 : PEEK;
  const edge = compact ? 8 : EDGE;
  return panels.map((panel, index) => ({
    width: peek,
    right: edge + (panels.length - 1 - index) * (peek + GAP),
    rest: Math.min(panel.width, Math.max(280, viewport - 24)),
    folded: true,
    parked: false,
    stage: false,
    alignStage: false,
  }));
}

function layoutVisual(
  panels: SkyDrawerPanel[],
  viewport: number,
  railInset = 0,
  lockId: string | null = null,
): SkyBox[] {
  const count = panels.length;
  const compact = viewport < 768;
  const top = panels[count - 1];

  if (compact) {
    const width = Math.max(280, viewport - 16);
    return panels.map((panel, index) => {
      const isTop = index === count - 1;
      return {
        width,
        right: 8,
        rest: width,
        folded: !isTop,
        parked: !isTop,
        stage: Boolean(panel.stage && isTop),
        alignStage: Boolean(top.stage),
      };
    });
  }

  const edge = railInset > 0 ? EDGE + railInset : EDGE;
  const available = Math.max(MIN_SHEET, viewport - edge - EDGE);
  const widths = fitRow(
    panels.map((panel) => panel.width),
    available,
    panels.findIndex((panel) => panel.id === lockId),
  );
  let cursor = edge;
  const boxes: SkyBox[] = new Array(count);
  for (let index = count - 1; index >= 0; index -= 1) {
    const width = widths[index];
    boxes[index] = {
      width,
      right: cursor,
      rest: width,
      folded: false,
      parked: false,
      stage: Boolean(panels[index].stage),
      alignStage: Boolean(top.stage) && count === 1,
    };
    cursor += width + SIDE_GAP;
  }
  return boxes;
}

/** Keep every open sheet on screen. The card being dragged keeps its width; the others give way. */
function fitRow(wanted: number[], available: number, lockIndex = -1) {
  const count = wanted.length;
  const gaps = SIDE_GAP * Math.max(0, count - 1);
  const widths = wanted.map((width) =>
    Math.min(Math.max(width, MIN_SHEET), available),
  );
  let overflow =
    widths.reduce((sum, width) => sum + width, 0) + gaps - available;
  if (overflow <= 0) return widths;

  const order = widths.map((_, index) => index).filter((index) => index !== lockIndex);
  if (lockIndex >= 0) order.push(lockIndex);
  for (const index of order) {
    if (overflow <= 0) break;
    const room = widths[index] - MIN_SHEET;
    if (room <= 0) continue;
    const shrink = Math.min(room, overflow);
    widths[index] -= shrink;
    overflow -= shrink;
  }
  if (overflow <= 0) return widths;

  const scale = (available - gaps) / widths.reduce((sum, width) => sum + width, 0);
  return widths.map((width) => Math.max(220, Math.floor(width * scale)));
}
