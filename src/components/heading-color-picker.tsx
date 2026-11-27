"use client";

import { cn } from "@/lib/utils";
import { HEADING_COLORS } from "@/lib/heading-colors";

export function HeadingColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div data-testid="heading-color-picker">
      <p className="text-xs font-medium text-muted-foreground">Heading border</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Heading border color">
        {HEADING_COLORS.map((color) => {
          const selected = color.id === value;
          return (
            <button
              key={color.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={color.name}
              data-color-id={color.id}
              data-selected={selected ? "true" : "false"}
              className={cn(
                "size-6 shrink-0 rounded-full border-2",
                selected ? "border-foreground" : "border-black/15",
              )}
              style={{ backgroundColor: color.hex }}
              onClick={() => onChange(color.id)}
            />
          );
        })}
      </div>
    </div>
  );
}
