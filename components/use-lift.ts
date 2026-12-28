import { useEffect, useRef, useState } from "react";
import type { DragControls } from "motion/react";

/** Starts dragging: with a mouse as soon as it moves, with a finger after a short hold, so that scrolling still works. */
export function useLift(controls: DragControls) {
  const target = useRef<HTMLButtonElement>(null);
  const press = useRef<{ x: number; y: number; timer?: ReturnType<typeof setTimeout> }>(undefined);
  const started = useRef(false);
  const [lifted, setLifted] = useState(false);

  useEffect(() => {
    // The page must not scroll under a lifted record.
    const hold = (e: TouchEvent) => { if (started.current && press.current) e.preventDefault(); };
    const end = () => {
      clearTimeout(press.current?.timer);
      press.current = undefined;
      setLifted(false);
    };
    const el = target.current;
    el?.addEventListener("touchmove", hold, { passive: false });
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
    return () => {
      el?.removeEventListener("touchmove", hold);
      removeEventListener("pointerup", end);
      removeEventListener("pointercancel", end);
      clearTimeout(press.current?.timer);
    };
  });

  const start = (e: PointerEvent) => {
    started.current = true;
    setLifted(true);
    controls.start(e);
  };
  return {
    lifted,
    /** True for the click that ends a drag. */
    dragged: () => started.current,
    bind: {
      ref: target,
      onPointerDown: (e: React.PointerEvent) => {
        started.current = false;
        if (e.button > 0 || !e.isPrimary) return;
        const native = e.nativeEvent;
        press.current = { x: e.clientX, y: e.clientY, timer: e.pointerType === "mouse" ? undefined : setTimeout(() => start(native), 350) };
      },
      onPointerMove: (e: React.PointerEvent) => {
        const p = press.current;
        if (!p || started.current || Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) return;
        if (e.pointerType === "mouse") start(e.nativeEvent);
        else {
          clearTimeout(p.timer);
          press.current = undefined;
        }
      },
      onContextMenu: (e: React.MouseEvent) => { if (press.current) e.preventDefault(); },
    },
  };
}
