import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import {
  CalendarDays,
  ChevronLeft,
  ClipboardList,
  PanelRightClose,
  Pin,
  SquareCheckBig,
  Wrench,
  X,
} from "lucide-react";

import { Button } from "../Button/Button";
import { cx } from "../lib/cx";
import { OverlayPortal } from "../overlay/OverlayPortal";
import { useEscapeLayer } from "../overlay/useEscapeLayer";
import { useScrollLock } from "../overlay/useScrollLock";

import styles from "./SkyDrawer.module.css";
import { layoutStack, DRAWER_RAIL, type SkyBox } from "./sky-layout";
import { useSkyPresence, type SkyLive } from "./useSkyPresence";
import { useSkyDrawer } from "./useSkyDrawer";

const RAIL_ICONS = [Wrench, SquareCheckBig, ClipboardList, CalendarDays];
const RAIL_TONES = ["#d7f3e3", "#d7e6fb", "#f8e4d0", "#e5f6ee"];

function PinRail({
  items,
  frontId,
  onOpen,
}: {
  items: { id: string; titleText: string }[];
  frontId: string | null;
  onOpen: (id: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className={styles.pinRail} aria-label="Закреплённые панели">
      {items.map((pin, index) => {
        const Icon = RAIL_ICONS[index % RAIL_ICONS.length];
        return (
          <button
            key={pin.id}
            type="button"
            className={cx(styles.pinRailBtn, frontId === pin.id && styles.pinRailBtnOn)}
            title={pin.titleText}
            aria-label={`Открыть «${pin.titleText}»`}
            style={{ background: RAIL_TONES[index % RAIL_TONES.length] }}
            onClick={() => onOpen(pin.id)}
          >
            <Icon size={16} />
          </button>
        );
      })}
    </div>
  );
}

export function SkyDrawerHost() {
  const {
    stack,
    close,
    closeAll,
    focusLevel,
    frontId,
    pinnedIds,
    togglePin,
    hiddenPins,
    restorePin,
    setWidth,
  } = useSkyDrawer();
  const live = useSkyPresence(stack);
  const targets = useRef(new Map<string, SkyBox>());
  const [viewport, setViewport] = useState(() =>
    typeof window === "undefined" ? 1280 : window.innerWidth,
  );
  const [dragId, setDragId] = useState<string | null>(null);
  const active = live.filter((item) => item.phase !== "leave");
  const activeFrontIndex = frontId
    ? active.findIndex((item) => item.panel.id === frontId)
    : -1;
  const leavingSheet = live.some((item) => {
    if (item.phase !== "leave") return false;
    const frozen = targets.current.get(item.panel.id);
    return frozen ? !frozen.folded : true;
  });
  const modal = activeFrontIndex >= 0 || leavingSheet;

  useEffect(() => {
    const onResize = () => setViewport(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useScrollLock(modal);
  useEscapeLayer(live.length > 0, close);

  if (
    (live.length === 0 && hiddenPins.length === 0) ||
    typeof document === "undefined"
  ) {
    if (typeof document !== "undefined") {
      document.documentElement.style.setProperty("--drawer-rail", "0px");
    }
    return null;
  }

  const railInset =
    pinnedIds.length > 0 || hiddenPins.length > 0 ? DRAWER_RAIL : 0;
  const laid = layoutStack(
    active.map((item) => item.panel),
    viewport,
    activeFrontIndex,
    railInset,
    dragId,
  );
  active.forEach((item, index) => {
    const box = laid[index];
    if (box) targets.current.set(item.panel.id, box);
  });

  const compact = viewport < 768;
  const showCrumbs = compact && activeFrontIndex >= 0 && active.length > 1;
  const front = activeFrontIndex >= 0 ? active[activeFrontIndex] : undefined;
  const overlayLeave = activeFrontIndex < 0 && leavingSheet;

  const handleOverlayClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) closeAll();
  };

  const docked = active.flatMap((item) => {
    const box = boxFor(item, laid, active, targets.current);
    if (!box?.folded || box.parked) return [];
    return [{ id: item.panel.id, titleText: item.panel.titleText }];
  });
  const pinnedItems = pinnedIds.flatMap((id) => {
    const live = active.find((item) => item.panel.id === id);
    const hidden = hiddenPins.find((pin) => pin.id === id);
    const titleText = live?.panel.titleText ?? hidden?.titleText;
    if (!titleText) return [];
    return [{ id, titleText }];
  });
  const pinItems = [
    ...pinnedItems,
    ...docked.filter((item) => !pinnedIds.includes(item.id)),
  ];
  const pinRail = (
    <PinRail
      items={pinItems}
      frontId={frontId}
      onOpen={(id) => {
        if (hiddenPins.some((item) => item.id === id)) restorePin(id);
        else focusLevel(id);
      }}
    />
  );

  if (typeof document !== "undefined") {
    document.documentElement.style.setProperty(
      "--drawer-rail",
      pinItems.length > 0 ? `${DRAWER_RAIL}px` : "0px",
    );
  }

  if (live.length === 0) {
    return pinRail ? <OverlayPortal>{pinRail}</OverlayPortal> : null;
  }

  return (
    <OverlayPortal>
    <>
      {modal ? (
        <div
          className={cx(
            styles.overlay,
            front?.panel.stage && styles.overlayStage,
            overlayLeave && styles.overlayLeave,
          )}
          role="presentation"
          onClick={handleOverlayClick}
        />
      ) : null}
      <div className={styles.layer} aria-live="polite">
        {showCrumbs ? (
          <div className={styles.rail}>
            {active.map((item, index) => {
              const isFront = index === activeFrontIndex;
              const pinned = pinnedIds.includes(item.panel.id);
              return (
                <span key={`crumb-${item.panel.id}`} className={styles.crumbGroup}>
                  <button
                    type="button"
                    className={cx(styles.crumb, isFront && styles.crumbActive)}
                    title={item.panel.titleText}
                    onClick={() => focusLevel(item.panel.id)}
                  >
                    {item.panel.titleText}
                  </button>
                  {isFront ? null : (
                    <button
                      type="button"
                      className={cx(styles.crumbPin, pinned && styles.spinePinActive)}
                      aria-pressed={pinned}
                      aria-label={
                        pinned
                          ? `Открепить «${item.panel.titleText}»`
                          : `Закрепить «${item.panel.titleText}»`
                      }
                      onClick={() => togglePin(item.panel.id)}
                    >
                      <Pin size={12} fill={pinned ? "currentColor" : "none"} />
                    </button>
                  )}
                </span>
              );
            })}
          </div>
        ) : null}

        {live.map((item, index) => {
          const pinned = pinnedIds.includes(item.panel.id);
          const box = boxFor(item, laid, active, targets.current);
          if (box?.folded && !box.parked) return null;
          return (
          <SkyPanel
            key={item.panel.id}
            item={item}
            box={box}
            parentTitle={parentTitle(item, active, activeFrontIndex)}
            showCrumbs={showCrumbs}
            stackIndex={stackIndex(item, active)}
            pinned={pinned}
            elevated={item.phase === "leave" ? 80 + index : 20 + index}
            onFocusLevel={() => focusLevel(item.panel.id)}
            onTogglePin={() => togglePin(item.panel.id)}
            onClose={() => close(item.panel.id)}
            onBack={() => close()}
            onResize={(width) => setWidth(item.panel.id, width)}
            onDragStart={() => setDragId(item.panel.id)}
            onDragEnd={() => setDragId((current) => (current === item.panel.id ? null : current))}
            dragging={dragId === item.panel.id}
          />
          );
        })}
      </div>
      {pinRail}
    </>
    </OverlayPortal>
  );
}

function boxFor(
  item: SkyLive,
  laid: SkyBox[],
  active: SkyLive[],
  targets: Map<string, SkyBox>,
) {
  if (item.phase === "leave") {
    return (
      targets.get(item.panel.id) ?? {
        width: item.panel.width,
        right: 12,
        rest: item.panel.width,
        folded: false,
        parked: false,
        stage: item.panel.stage,
        alignStage: item.panel.stage,
      }
    );
  }
  const index = active.findIndex((entry) => entry.panel.id === item.panel.id);
  return laid[index] ?? targets.get(item.panel.id)!;
}

function parentTitle(item: SkyLive, active: SkyLive[], frontIndex: number) {
  const index = active.findIndex((entry) => entry.panel.id === item.panel.id);
  if (index !== frontIndex || index <= 0) return null;
  return active[index - 1]?.panel.titleText ?? null;
}

function stackIndex(item: SkyLive, active: SkyLive[]) {
  const index = active.findIndex((entry) => entry.panel.id === item.panel.id);
  return index < 0 ? active.length : index;
}

function SkyPanel({
  item,
  box,
  parentTitle: parent,
  showCrumbs,
  stackIndex: level,
  pinned,
  elevated,
  onFocusLevel,
  onTogglePin,
  onClose,
  onBack,
  onResize,
  onDragStart,
  onDragEnd,
  dragging,
}: {
  item: SkyLive;
  box: SkyBox;
  parentTitle: string | null;
  showCrumbs: boolean;
  stackIndex: number;
  pinned: boolean;
  elevated: number;
  onFocusLevel: () => void;
  onTogglePin: () => void;
  onClose: () => void;
  onBack: () => void;
  onResize: (width: number) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  dragging: boolean;
}) {
  const { panel, phase } = item;
  const leaving = phase === "leave";
  const folded = box.folded && !leaving;
  const spine = folded && !box.parked;
  const wideExit = box.width > 120;
  const isFront = !box.folded && !leaving;

  return (
    <aside
      className={cx(
        styles.panel,
        box.stage && styles.panelStage,
        box.alignStage && styles.alignStage,
        showCrumbs && styles.panelBelowRail,
        phase === "enter" && styles.panelEnter,
        leaving && (wideExit ? styles.panelLeave : styles.panelLeaveFolded),
        box.parked && !leaving && styles.compactParked,
        spine && styles.folded,
        isFront && styles.front,
        pinned && styles.pinned,
        dragging && styles.panelResizing,
      )}
      style={{
        width: box.width,
        right: box.right,
        zIndex: elevated,
      }}
      role={isFront ? "dialog" : undefined}
      aria-modal={isFront || undefined}
      aria-hidden={box.parked ? true : undefined}
      aria-labelledby={isFront ? `sky-drawer-title-${panel.id}` : undefined}
    >
      {isFront ? (
        <div
          className={styles.resizeHandle}
          role="separator"
          aria-orientation="vertical"
          aria-label="Изменить ширину"
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            event.stopPropagation();
            onDragStart();
            const startX = event.clientX;
            const startWidth = box.width;
            const move = (pointer: PointerEvent) => {
              onResize(startWidth + (startX - pointer.clientX));
            };
            const up = () => {
              window.removeEventListener("pointermove", move);
              window.removeEventListener("pointerup", up);
              window.removeEventListener("pointercancel", up);
              onDragEnd();
            };
            window.addEventListener("pointermove", move);
            window.addEventListener("pointerup", up);
            window.addEventListener("pointercancel", up);
          }}
        />
      ) : null}
      <button
        type="button"
        className={styles.spine}
        tabIndex={spine ? 0 : -1}
        aria-hidden={!spine}
        title={panel.titleText}
        aria-label={`Вернуться к «${panel.titleText}»`}
        onClick={onFocusLevel}
      >
        {pinned ? null : <span className={styles.spineIndex}>{level + 1}</span>}
        <span className={styles.spineTitle}>{panel.titleText}</span>
      </button>
      <button
        type="button"
        className={cx(styles.spinePin, pinned && styles.spinePinActive)}
        tabIndex={spine ? 0 : -1}
        aria-hidden={!spine}
        aria-pressed={pinned}
        aria-label={
          pinned ? `Открепить «${panel.titleText}»` : `Закрепить «${panel.titleText}»`
        }
        title={pinned ? "Открепить" : "Закрепить"}
        onClick={(event) => {
          event.stopPropagation();
          onTogglePin();
        }}
      >
        <Pin size={14} fill={pinned ? "currentColor" : "none"} />
      </button>

      <div
        className={styles.sheet}
        style={
          box.folded
            ? { width: box.rest, minWidth: box.rest }
            : { width: "100%", minWidth: 0 }
        }
        inert={box.folded || leaving ? true : undefined}
        aria-hidden={box.folded || leaving ? true : undefined}
      >
        <div className={styles.sheetMain}>
        <div
          className={cx(
            styles.header,
            Boolean(panel.headerActions) && styles.headerWithActions,
          )}
        >
          <div className={styles.headerTop}>
            {panel.kicker ? (
              <div className={styles.kickerSlot}>{panel.kicker}</div>
            ) : (
              <div className={styles.heading}>
                {parent ? (
                  <button type="button" className={styles.backLink} onClick={onBack}>
                    <ChevronLeft size={14} />
                    <span>{parent}</span>
                  </button>
                ) : null}
                <h2 id={`sky-drawer-title-${panel.id}`} className={styles.title}>
                  {panel.title}
                </h2>
                {panel.description ? (
                  <p className={styles.description}>{panel.description}</p>
                ) : null}
              </div>
            )}
            {panel.headerActions ? (
              <div className={styles.headerToolbar}>{panel.headerActions}</div>
            ) : null}
            <div className={styles.chrome}>
              {isFront ? (
                <Button
                  variant="ghost"
                  size="sm"
                  iconOnly
                  className={pinned ? styles.chromePinOn : undefined}
                  aria-pressed={pinned}
                  aria-label={
                    pinned
                      ? `Открепить «${panel.titleText}»`
                      : `Закрепить «${panel.titleText}»`
                  }
                  title={pinned ? "Открепить" : "Закрепить"}
                  onClick={onTogglePin}
                >
                  <Pin size={16} fill={pinned ? "currentColor" : "none"} />
                </Button>
              ) : null}
              {pinned && isFront ? (
                <Button
                  variant="ghost"
                  size="sm"
                  iconOnly
                  aria-label={`Свернуть «${panel.titleText}»`}
                  title="Свернуть"
                  onClick={onBack}
                >
                  <PanelRightClose size={16} />
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                aria-label="Закрыть"
                onClick={onClose}
              >
                <X size={16} />
              </Button>
            </div>
          </div>
          {panel.kicker ? (
            <div className={styles.heading}>
              {parent ? (
                <button type="button" className={styles.backLink} onClick={onBack}>
                  <ChevronLeft size={14} />
                  <span>{parent}</span>
                </button>
              ) : null}
              <h2 id={`sky-drawer-title-${panel.id}`} className={styles.title}>
                {panel.title}
              </h2>
            </div>
          ) : null}
          {panel.tabs ? <div className={styles.tabRow}>{panel.tabs}</div> : null}
        </div>
        <div
          className={cx(styles.body, box.stage && isFront && styles.bodyStage)}
        >
          {panel.content}
        </div>
        {panel.footer ? <div className={styles.footer}>{panel.footer}</div> : null}
        </div>
        {panel.aside ? <div className={styles.aside}>{panel.aside}</div> : null}
      </div>
    </aside>
  );
}
