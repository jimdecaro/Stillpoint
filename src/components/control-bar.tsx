"use client";

import { Minus, Play, Plus } from "lucide-react";
import { HeadingColorPicker } from "@/components/heading-color-picker";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { WpmSlider } from "@/components/wpm-slider";
import {
  MAX_WPM,
  MIN_WPM,
  WPM_STEP,
  clampWpm,
  formatClock,
  readSlider,
  remainingMs,
} from "@/lib/playback";
import type { WordToken } from "@/lib/tokenize";

type ControlBarProps = {
  words: WordToken[];
  position: number;
  wpm: number;
  smart: boolean;
  onPlay: () => void;
  onSeek: (index: number) => void;
  onWpm: (wpm: number) => void;
  headingColor: string;
  onHeadingColor: (id: string) => void;
  progressLabel?: string;
  ended?: boolean;
};

export function ControlBar({
  words,
  position,
  wpm,
  smart,
  onPlay,
  onSeek,
  onWpm,
  headingColor,
  onHeadingColor,
  progressLabel,
  ended,
}: ControlBarProps) {
  const total = words.length;
  const atEnd = ended ?? (total > 1 && position >= total - 1);
  const current = words[position]?.text ?? "Nothing to read";
  const remaining = formatClock(remainingMs(words, position, wpm, smart));

  return (
    <div className="z-20 shrink-0 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-3xl rounded-2xl border bg-card/95 p-3 shadow-lg backdrop-blur sm:p-4">
        {progressLabel ? (
          <p data-testid="control-book-progress" className="mb-2 text-sm text-muted-foreground">
            {progressLabel}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            data-testid="play-button"
            className="h-11 min-w-[6.75rem] px-4 text-base"
            disabled={total === 0}
            onClick={onPlay}
          >
            <Play />
            {atEnd ? "Replay" : "Play"}
          </Button>
          <div className="min-w-[12rem] flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <p
                data-testid="current-word"
                className="truncate font-serif text-base"
              >
                {current}
              </p>
              <p
                data-testid="word-count"
                className="shrink-0 text-sm text-muted-foreground tabular-nums"
              >
                {total === 0
                  ? "0 / 0"
                  : `${(position + 1).toLocaleString()} / ${total.toLocaleString()}`}
              </p>
            </div>
            <Slider
              aria-label="Reading position"
              className="mt-2"
              min={0}
              max={Math.max(1, total - 1)}
              step={1}
              value={[total === 0 ? 0 : position]}
              disabled={total < 2}
              onValueChange={(value) => onSeek(readSlider(value))}
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Decrease speed by 25 words per minute"
              disabled={wpm <= MIN_WPM}
              onClick={() => onWpm(clampWpm(wpm - WPM_STEP))}
            >
              <Minus />
            </Button>
            <p data-testid="wpm-label" className="w-[5.5rem] text-center text-sm tabular-nums">
              {wpm} WPM
            </p>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Increase speed by 25 words per minute"
              disabled={wpm >= MAX_WPM}
              onClick={() => onWpm(clampWpm(wpm + WPM_STEP))}
            >
              <Plus />
            </Button>
          </div>
          <WpmSlider value={wpm} onChange={onWpm} />
          <p className="text-sm text-muted-foreground tabular-nums">{remaining} left</p>
        </div>
        <div className="mt-3 border-t pt-3">
          <HeadingColorPicker value={headingColor} onChange={onHeadingColor} />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Click any word in the page to move the reading position.
        </p>
      </div>
    </div>
  );
}
