"use client";

import { ArrowDown, ArrowUp, Copy, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Order and housekeeping controls for one item of a list (design-system §4.1
 * `ui/move-buttons`): move up, move down, duplicate, remove. Plain buttons, so they work by
 * keyboard; the end positions are disabled rather than hidden.
 */
export function MoveButtons({
  noun,
  index,
  count,
  onMove,
  onDuplicate,
  onRemove,
  removable = true,
}: {
  noun: string;
  index: number;
  count: number;
  onMove: (direction: -1 | 1) => void;
  onDuplicate?: () => void;
  onRemove?: () => void;
  removable?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`${noun} actions`}>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={index <= 0}
        onClick={() => onMove(-1)}
      >
        <ArrowUp aria-hidden="true" />
        Move up
      </Button>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={index >= count - 1}
        onClick={() => onMove(1)}
      >
        <ArrowDown aria-hidden="true" />
        Move down
      </Button>
      {onDuplicate && (
        <Button type="button" variant="secondary" size="sm" onClick={onDuplicate}>
          <Copy aria-hidden="true" />
          Duplicate
        </Button>
      )}
      {onRemove && removable && (
        <Button type="button" variant="danger" size="sm" onClick={onRemove}>
          <Trash2 aria-hidden="true" />
          Remove {noun}
        </Button>
      )}
    </div>
  );
}
