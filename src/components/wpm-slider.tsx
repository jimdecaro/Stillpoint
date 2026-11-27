"use client";

import { MAX_WPM, MIN_WPM, WPM_STEP, clampWpm } from "@/lib/playback";

export function WpmSlider({
  value,
  onChange,
}: {
  value: number;
  onChange: (wpm: number) => void;
}) {
  return (
    <input
      data-testid="wpm-slider"
      className="wpm-slider min-w-40 flex-1"
      type="range"
      min={MIN_WPM}
      max={MAX_WPM}
      step={WPM_STEP}
      value={value}
      aria-label="Words per minute"
      aria-valuemin={MIN_WPM}
      aria-valuemax={MAX_WPM}
      aria-valuenow={value}
      onChange={(event) => onChange(clampWpm(Number(event.currentTarget.value)))}
    />
  );
}
