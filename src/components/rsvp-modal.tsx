"use client";

import { useCallback, useEffect, type ReactNode } from "react";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { WpmSlider } from "@/components/wpm-slider";
import { Switch } from "@/components/ui/switch";
import { HeadingColorPicker } from "@/components/heading-color-picker";
import { RsvpWord } from "@/components/rsvp-word";
import {
  MAX_WPM,
  MIN_WPM,
  WPM_STEP,
  clampWpm,
  formatClock,
  forwardSentence,
  readSlider,
  remainingMs,
  rewindSentence,
  shiftIndex,
} from "@/lib/playback";
import type { WordToken } from "@/lib/tokenize";

type RsvpModalProps = {
  open: boolean;
  words: WordToken[];
  position: number;
  wpm: number;
  playing: boolean;
  smart: boolean;
  onOpenChange: (open: boolean) => void;
  onToggle: () => void;
  onSeek: (index: number) => void;
  onWpm: (wpm: number) => void;
  onSmart: (smart: boolean) => void;
  headingColor: string;
  onHeadingColor: (id: string) => void;
  hasMore?: boolean;
  progressLabel?: string;
  endMessage?: string;
  chapterMenu?: ReactNode;
  onTransport?: (action: "word" | "chunk" | "sentence", direction: -1 | 1) => void;
};

export function RsvpModal({
  open,
  words,
  position,
  wpm,
  playing,
  smart,
  onOpenChange,
  onToggle,
  onSeek,
  onWpm,
  onSmart,
  headingColor,
  onHeadingColor,
  hasMore = false,
  progressLabel,
  endMessage,
  chapterMenu,
  onTransport,
}: RsvpModalProps) {
  const word = words[position];
  const total = words.length;
  const atEnd = !hasMore && total > 1 && position >= total - 1;
  const remaining = formatClock(remainingMs(words, position, wpm, smart));
  const countLabel =
    total === 0
      ? "0 / 0"
      : `${(position + 1).toLocaleString()} / ${total.toLocaleString()}`;

  const move = useCallback(
    (action: "word" | "chunk" | "sentence", direction: -1 | 1) => {
      if (onTransport) {
        onTransport(action, direction);
        return;
      }
      if (action === "sentence") {
        onSeek(
          direction < 0 ? rewindSentence(words, position) : forwardSentence(words, position),
        );
        return;
      }
      const amount = action === "chunk" ? 10 : 1;
      onSeek(shiftIndex(position, direction * amount, words.length));
    },
    [onSeek, onTransport, position, words],
  );

  useEffect(() => {
    if (!open) return;

    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLTextAreaElement) return;
      if (
        target instanceof HTMLInputElement &&
        target.dataset.testid === "wpm-slider" &&
        (event.key === "ArrowLeft" ||
          event.key === "ArrowRight" ||
          event.key === "ArrowUp" ||
          event.key === "ArrowDown")
      ) {
        return;
      }
      if (
        target instanceof HTMLInputElement &&
        target.type !== "range" &&
        target.type !== "hidden"
      ) {
        return;
      }

      if (event.key === " " || event.code === "Space") {
        event.preventDefault();
        event.stopPropagation();
        onToggle();
        return;
      }

      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        event.stopPropagation();
        const direction = event.key === "ArrowLeft" ? -1 : 1;
        if (event.shiftKey) {
          move("sentence", direction);
        } else if (event.altKey || event.metaKey) {
          move("chunk", direction);
        } else {
          move("word", direction);
        }
        return;
      }

      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        event.stopPropagation();
        const delta = event.key === "ArrowUp" ? WPM_STEP : -WPM_STEP;
        onWpm(clampWpm(wpm + delta));
      }
    };

    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [move, open, onToggle, onWpm, wpm]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        fullscreen
        data-testid="rsvp-modal"
        className="bg-background"
      >
        <DialogTitle className="sr-only">Speed reading</DialogTitle>
        <DialogDescription className="sr-only">
          One word at a time, anchored on its middle letter. Space plays and
          pauses. Arrow keys step through words and change speed. Escape closes.
        </DialogDescription>

        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex min-h-[42dvh] flex-1 items-center px-4 pt-12 sm:px-8">
            {word ? (
              <RsvpWord
                word={word}
                playing={playing}
                onToggle={onToggle}
                headingColor={headingColor}
              />
            ) : (
              <p className="w-full text-center text-muted-foreground">
                Nothing to read.
              </p>
            )}
          </div>

          <div className="max-h-[52dvh] overflow-y-auto border-t bg-card/80 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur sm:px-8">
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
              <div>
                <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
                  <p className="text-muted-foreground tabular-nums" data-testid="rsvp-progress">
                    {progressLabel ? `${progressLabel} · ${countLabel}` : countLabel}
                  </p>
                  <p className="tabular-nums text-muted-foreground">{remaining} left</p>
                </div>
                <Slider
                  aria-label="Reading position"
                  min={0}
                  max={Math.max(1, total - 1)}
                  step={1}
                  value={[total === 0 ? 0 : position]}
                  disabled={total < 2}
                  onValueChange={(value) => onSeek(readSlider(value))}
                />
                <p className="mt-2 h-10 text-center text-sm leading-5 text-muted-foreground">
                  {atEnd && !playing
                    ? (endMessage ??
                      "End of the document. Play starts again from the first word.")
                    : ""}
                </p>
              </div>

              {chapterMenu}
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Transport
                  label="Back one sentence"
                  onClick={() => move("sentence", -1)}
                >
                  − sent
                </Transport>
                <Transport
                  label="Back 10 words"
                  onClick={() => move("chunk", -1)}
                >
                  −10
                </Transport>
                <Transport
                  label="Back one word"
                  onClick={() => move("word", -1)}
                >
                  −1
                </Transport>
                <Button
                  type="button"
                  data-testid="rsvp-toggle"
                  aria-label={playing ? "Pause" : "Play"}
                  aria-pressed={playing}
                  className="h-12 min-w-16 rounded-full px-5"
                  onClick={onToggle}
                  disabled={total === 0}
                >
                  {playing ? <Pause /> : <Play />}
                  {playing ? "Pause" : atEnd ? "Replay" : "Play"}
                </Button>
                <Transport
                  label="Forward one word"
                  onClick={() => move("word", 1)}
                >
                  +1
                </Transport>
                <Transport
                  label="Forward 10 words"
                  onClick={() => move("chunk", 1)}
                >
                  +10
                </Transport>
                <Transport
                  label="Forward one sentence"
                  onClick={() => move("sentence", 1)}
                >
                  + sent
                </Transport>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 min-w-11"
                    aria-label="Decrease speed by 25 words per minute"
                    disabled={wpm <= MIN_WPM}
                    onClick={() => onWpm(clampWpm(wpm - WPM_STEP))}
                  >
                    −
                  </Button>
                  <p className="w-24 text-center text-sm font-medium tabular-nums">
                    {wpm} WPM
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 min-w-11"
                    aria-label="Increase speed by 25 words per minute"
                    disabled={wpm >= MAX_WPM}
                    onClick={() => onWpm(clampWpm(wpm + WPM_STEP))}
                  >
                    +
                  </Button>
                </div>
                <WpmSlider value={wpm} onChange={onWpm} />
              </div>

              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="smart-pauses" className="text-sm font-normal">
                  Smart pauses on punctuation, headings, and long words
                </Label>
                <Switch
                  id="smart-pauses"
                  data-testid="smart-pauses"
                  checked={smart}
                  onCheckedChange={onSmart}
                />
              </div>

              <HeadingColorPicker value={headingColor} onChange={onHeadingColor} />

              <p className="text-center text-xs leading-relaxed text-muted-foreground">
                Space play/pause · ← → word · Shift+← → sentence · Alt+← → 10 words · ↑ ↓ speed · Esc close
              </p>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Transport({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      className="h-11 min-w-11 px-2.5 text-sm"
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
