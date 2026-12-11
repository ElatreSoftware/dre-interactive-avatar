"use client";

import { useCallback, useRef, type PointerEvent as ReactPointerEvent } from "react";

export type DragPhase = "start" | "move" | "end";
export type DragHandler = (phase: DragPhase, dx: number, dy: number) => void;

/**
 * Pointer drags reported as screen distances from where they started.
 *
 * Screen coordinates, not client ones: the embedder moves or resizes the frame
 * this runs in while the drag goes on, and client coordinates would shift with
 * it. The pointer is captured, so the drag keeps going outside the handle.
 * A press on a button inside the handle is a click, not a drag.
 */
export function usePointerDrag(onDrag: DragHandler | undefined) {
  const origin = useRef<{ x: number; y: number; id: number } | null>(null);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (!onDrag || event.button !== 0) return;
      if ((event.target as Element).closest("button, a, input, textarea")) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      origin.current = { x: event.screenX, y: event.screenY, id: event.pointerId };
      onDrag("start", 0, 0);
    },
    [onDrag],
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const start = origin.current;
      if (!onDrag || !start || start.id !== event.pointerId) return;
      onDrag("move", event.screenX - start.x, event.screenY - start.y);
    },
    [onDrag],
  );

  const finish = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const start = origin.current;
      if (!onDrag || !start || start.id !== event.pointerId) return;
      origin.current = null;
      onDrag("end", event.screenX - start.x, event.screenY - start.y);
    },
    [onDrag],
  );

  return { onPointerDown, onPointerMove, onPointerUp: finish, onPointerCancel: finish };
}
