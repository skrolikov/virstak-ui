import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  type RefObject,
} from "react";

const GAP = 4;
const MARGIN = 8;
const MAX_MENU = 260;

export type PopoverCoords = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
};

function place(anchor: DOMRect, menuHeight: number): PopoverCoords {
  const width = Math.min(
    Math.max(anchor.width, 220),
    window.innerWidth - MARGIN * 2,
  );
  let left = anchor.left;
  if (left + width > window.innerWidth - MARGIN) {
    left = window.innerWidth - MARGIN - width;
  }
  if (left < MARGIN) left = MARGIN;

  const spaceBelow = window.innerHeight - anchor.bottom - GAP - MARGIN;
  const spaceAbove = anchor.top - GAP - MARGIN;
  const wanted = menuHeight > 0 ? menuHeight : MAX_MENU;
  const placeAbove = spaceBelow < wanted && spaceAbove > spaceBelow;
  const maxHeight = Math.max(
    96,
    Math.floor(Math.min(MAX_MENU, placeAbove ? spaceAbove : spaceBelow)),
  );
  const used = Math.min(wanted, maxHeight);
  const top = placeAbove
    ? Math.max(MARGIN, anchor.top - GAP - used)
    : anchor.bottom + GAP;

  return { top, left, width, maxHeight };
}

function same(prev: PopoverCoords | null, next: PopoverCoords) {
  return (
    prev !== null &&
    Math.abs(prev.top - next.top) < 1 &&
    Math.abs(prev.left - next.left) < 1 &&
    prev.width === next.width &&
    prev.maxHeight === next.maxHeight
  );
}

export function usePopoverMenu(
  open: boolean,
  anchorRef: RefObject<HTMLElement | null>,
  menuRef: RefObject<HTMLElement | null>,
) {
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  const update = useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const next = place(el.getBoundingClientRect(), menuRef.current?.offsetHeight ?? 0);
    setCoords((prev) => (same(prev, next) ? prev : next));
  }, [anchorRef, menuRef]);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    update();
  }, [open, update, coords]);

  useEffect(() => {
    if (!open) return;
    const onMove = () => update();
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open, update]);

  return coords;
}
