"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

type PasteDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLoad: (markdown: string) => void;
};

export function PasteDialog({ open, onOpenChange, onLoad }: PasteDialogProps) {
  const [draft, setDraft] = useState("");
  const popupRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const popup = popupRef.current;
    const viewport = window.visualViewport;
    if (!popup || !viewport) return;

    const fit = () => {
      const margin = 16;
      const available = Math.max(180, viewport.height - margin * 2);
      popup.style.maxHeight = `${available}px`;
      popup.style.top = `${viewport.offsetTop + margin}px`;
      popup.style.transform = "translateX(-50%)";
    };

    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
      popup.style.maxHeight = "";
      popup.style.top = "";
      popup.style.transform = "";
    };
  }, [open]);

  function loadText() {
    if (!draft.trim()) return;
    onLoad(draft);
    setDraft("");
    onOpenChange(false);
  }

  function close() {
    setDraft("");
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setDraft("");
        onOpenChange(next);
      }}
    >
      <DialogContent
        ref={popupRef}
        data-testid="paste-dialog"
        className="top-4 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-xl"
      >
        <DialogHeader className="shrink-0 px-4 pt-4 pr-12 pb-2">
          <DialogTitle>Paste Markdown</DialogTitle>
          <DialogDescription>
            The text stays in this browser. Nothing is uploaded. Press Ctrl+Enter or Cmd+Enter to load it.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            loadText();
          }}
        >
          <div className="min-h-0 flex-1 basis-48 overflow-hidden px-4 py-2">
            <Textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                  event.preventDefault();
                  loadText();
                }
              }}
              placeholder={"# A chapter\n\nPaste Markdown here."}
              aria-label="Markdown text"
              style={{ fieldSizing: "fixed" }}
              className="h-full min-h-0 resize-none overflow-y-auto font-mono"
            />
          </div>
          <DialogFooter className="mx-0 mb-0 shrink-0">
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" data-testid="load-text" disabled={!draft.trim()}>
              Load text
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
