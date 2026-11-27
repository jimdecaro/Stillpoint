import { Modal } from "obsidian";
import {
  clampIndex,
  clampWpm,
  formatClock,
  forwardSentence,
  HEADING_COLORS,
  headingColorById,
  MAX_WPM,
  MIN_WPM,
  remainingMs,
  rewindSentence,
  rsvpDisplaySize,
  rsvpWordBoxHeight,
  shiftIndex,
  wordDelayMs,
  WPM_STEP,
  type WordToken,
} from "../../packages/core/src/index";
import type { StillpointPlugin } from "./main";

export class StillpointModal extends Modal {
  private readonly words: WordToken[];
  private readonly noteTitle: string;
  private index = 0;
  private wpm: number;
  private playing = false;
  private timer = 0;
  private closed = false;
  private keyToggledAt = 0;

  private stage!: HTMLButtonElement;
  private wordEl!: HTMLElement;
  private badge!: HTMLElement;
  private box!: HTMLElement;
  private before!: HTMLElement;
  private pivot!: HTMLElement;
  private after!: HTMLElement;
  private progress!: HTMLElement;
  private remaining!: HTMLElement;
  private scrubber!: HTMLInputElement;
  private playButton!: HTMLButtonElement;
  private wpmLabel!: HTMLElement;
  private wpmSlider!: HTMLInputElement;
  private slower!: HTMLButtonElement;
  private faster!: HTMLButtonElement;
  private endNote!: HTMLElement;
  private punctuation!: HTMLInputElement;
  private longWord!: HTMLInputElement;
  private swatches: HTMLButtonElement[] = [];

  constructor(private readonly plugin: StillpointPlugin, words: WordToken[], title: string) {
    super(plugin.app);
    this.words = words;
    this.noteTitle = title;
    this.wpm = clampWpm(plugin.settings.wpm);
  }

  onOpen() {
    const { contentEl, modalEl, titleEl } = this;
    modalEl.addClass("stillpoint-modal");
    contentEl.addClass("stillpoint-content");
    contentEl.empty();
    titleEl.setText(`Stillpoint — ${this.noteTitle}`);
    titleEl.addClass("stillpoint-sr");

    const header = contentEl.createDiv({ cls: "stillpoint-header" });
    header.createSpan({ cls: "stillpoint-title", text: this.noteTitle });

    this.stage = contentEl.createEl("button", {
      cls: "stillpoint-stage",
      attr: { type: "button", "data-testid": "rsvp-stage" },
    });
    this.stage.addEventListener("click", (event) => {
      if (event.detail === 0) return;
      if (Date.now() - this.keyToggledAt < 80) return;
      this.toggle();
    });

    this.wordEl = this.stage.createDiv({ cls: "stillpoint-word", attr: { "data-testid": "rsvp-word" } });
    const slot = this.wordEl.createDiv({ cls: "stillpoint-badge-slot" });
    this.badge = slot.createSpan({ cls: "stillpoint-badge", attr: { "data-testid": "heading-badge" } });
    this.wordEl.createDiv({ cls: "stillpoint-tick", attr: { "data-testid": "reticle-top" } });
    this.box = this.wordEl.createDiv({
      cls: "stillpoint-box",
      attr: { "data-testid": "rsvp-word-box" },
    });
    this.box.style.height = rsvpWordBoxHeight();
    this.before = this.box.createSpan({ cls: "stillpoint-before" });
    this.pivot = this.box.createSpan({
      cls: "stillpoint-pivot",
      attr: { "data-testid": "pivot-letter" },
    });
    this.after = this.box.createSpan({ cls: "stillpoint-after" });
    this.wordEl.createDiv({ cls: "stillpoint-tick stillpoint-tick-bottom", attr: { "data-testid": "reticle-bottom" } });
    this.wordEl.createEl("p", { cls: "stillpoint-sr" });

    const controls = contentEl.createDiv({ cls: "stillpoint-controls" });
    const meta = controls.createDiv({ cls: "stillpoint-meta" });
    this.progress = meta.createEl("p", { attr: { "data-testid": "rsvp-progress" } });
    this.remaining = meta.createEl("p");
    this.scrubber = controls.createEl("input", {
      cls: "stillpoint-scrubber",
      attr: {
        type: "range",
        min: "0",
        step: "1",
        "aria-label": "Reading position",
      },
    });
    this.scrubber.addEventListener("input", () => {
      this.seek(Number(this.scrubber.value));
    });
    this.endNote = controls.createEl("p", { cls: "stillpoint-end" });

    const transport = controls.createDiv({ cls: "stillpoint-transport" });
    this.transport(transport, "Back one sentence", "− sent", () => {
      this.seek(rewindSentence(this.words, this.index));
    });
    this.transport(transport, "Back 10 words", "−10", () => {
      this.seek(shiftIndex(this.index, -10, this.words.length));
    });
    this.transport(transport, "Back one word", "−1", () => {
      this.seek(shiftIndex(this.index, -1, this.words.length));
    });
    this.playButton = transport.createEl("button", {
      cls: "stillpoint-play",
      attr: { type: "button", "data-testid": "rsvp-toggle" },
    });
    this.playButton.addEventListener("click", (event) => {
      if (event.detail === 0) return;
      if (Date.now() - this.keyToggledAt < 80) return;
      this.toggle();
    });
    this.transport(transport, "Forward one word", "+1", () => {
      this.seek(shiftIndex(this.index, 1, this.words.length));
    });
    this.transport(transport, "Forward 10 words", "+10", () => {
      this.seek(shiftIndex(this.index, 10, this.words.length));
    });
    this.transport(transport, "Forward one sentence", "+ sent", () => {
      this.seek(forwardSentence(this.words, this.index));
    });
    this.transport(transport, "Restart", "Restart", () => {
      this.restart();
    });

    const speed = controls.createDiv({ cls: "stillpoint-speed" });
    this.slower = speed.createEl("button", {
      cls: "stillpoint-step",
      text: "−",
      attr: { type: "button", "aria-label": "Decrease speed by 25 words per minute" },
    });
    this.slower.addEventListener("click", () => {
      this.setWpm(this.wpm - WPM_STEP, true);
    });
    this.wpmLabel = speed.createEl("p", { cls: "stillpoint-wpm-label" });
    this.faster = speed.createEl("button", {
      cls: "stillpoint-step",
      text: "+",
      attr: { type: "button", "aria-label": "Increase speed by 25 words per minute" },
    });
    this.faster.addEventListener("click", () => {
      this.setWpm(this.wpm + WPM_STEP, true);
    });
    this.wpmSlider = speed.createEl("input", {
      cls: "stillpoint-wpm",
      attr: {
        type: "range",
        min: String(MIN_WPM),
        max: String(MAX_WPM),
        step: String(WPM_STEP),
        "aria-label": "Words per minute",
        "data-testid": "wpm-slider",
      },
    });
    this.wpmSlider.addEventListener("input", () => {
      this.setWpm(Number(this.wpmSlider.value), false);
    });
    this.wpmSlider.addEventListener("change", () => {
      this.setWpm(Number(this.wpmSlider.value), true);
    });

    const swatchRow = controls.createDiv({ cls: "stillpoint-color-row" });
    swatchRow.createEl("p", { cls: "stillpoint-label", text: "Heading border" });
    const group = swatchRow.createDiv({
      cls: "stillpoint-swatches",
      attr: { role: "radiogroup", "aria-label": "Heading border color" },
    });
    for (const color of HEADING_COLORS) {
      const button = group.createEl("button", {
        cls: "stillpoint-swatch",
        attr: {
          type: "button",
          role: "radio",
          "aria-label": color.name,
          "data-color-id": color.id,
        },
      });
      button.style.backgroundColor = color.hex;
      button.addEventListener("click", () => {
        this.plugin.settings.headingColor = color.id;
        void this.plugin.persist();
        this.render();
      });
      this.swatches.push(button);
    }

    const toggles = controls.createDiv({ cls: "stillpoint-toggles" });
    this.punctuation = this.toggleRow(
      toggles,
      "Smart pauses on punctuation and headings",
      this.plugin.settings.smartPunctuation,
      (checked) => {
        this.plugin.settings.smartPunctuation = checked;
        void this.plugin.persist();
        if (this.playing) this.schedule();
        this.updateRemaining();
      },
    );
    this.longWord = this.toggleRow(
      toggles,
      "Pause longer on long words",
      this.plugin.settings.longWordPause,
      (checked) => {
        this.plugin.settings.longWordPause = checked;
        void this.plugin.persist();
        if (this.playing) this.schedule();
        this.updateRemaining();
      },
    );

    controls.createEl("p", {
      cls: "stillpoint-hint",
      text: "Space play/pause · ← → word · Shift+← → sentence · Alt+← → 10 words · ↑ ↓ speed · R restart · Esc close",
    });

    document.addEventListener("keydown", this.onKey, true);
    this.render();
    this.stage.focus();
  }

  onClose() {
    if (this.closed) return;
    this.closed = true;
    this.playing = false;
    this.clearTimer();
    document.removeEventListener("keydown", this.onKey, true);
    this.contentEl.empty();
    if (this.plugin.modal === this) this.plugin.modal = null;
    void this.plugin.persist();
  }

  private transport(parent: HTMLElement, label: string, text: string, onClick: () => void) {
    const button = parent.createEl("button", {
      cls: "stillpoint-step",
      text,
      attr: { type: "button", "aria-label": label },
    });
    button.addEventListener("click", onClick);
  }

  private toggleRow(
    parent: HTMLElement,
    label: string,
    checked: boolean,
    onChange: (checked: boolean) => void,
  ): HTMLInputElement {
    const row = parent.createDiv({ cls: "stillpoint-toggle" });
    const input = row.createEl("input", { attr: { type: "checkbox" } });
    input.checked = checked;
    row.createEl("span", { text: label });
    input.addEventListener("change", () => onChange(input.checked));
    return input;
  }

  private onKey = (event: KeyboardEvent) => {
    if (this.closed) return;
    const target = event.target;
    if (target instanceof HTMLTextAreaElement) return;
    if (
      target instanceof HTMLInputElement &&
      target.type === "range" &&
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
      this.keyToggledAt = Date.now();
      this.toggle();
      return;
    }

    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      event.stopPropagation();
      const direction = event.key === "ArrowLeft" ? -1 : 1;
      if (event.shiftKey) {
        this.seek(
          direction < 0
            ? rewindSentence(this.words, this.index)
            : forwardSentence(this.words, this.index),
        );
      } else if (event.altKey || event.metaKey) {
        this.seek(shiftIndex(this.index, direction * 10, this.words.length));
      } else {
        this.seek(shiftIndex(this.index, direction, this.words.length));
      }
      return;
    }

    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      const delta = event.key === "ArrowUp" ? WPM_STEP : -WPM_STEP;
      this.setWpm(this.wpm + delta, true);
      return;
    }

    if (event.key === "r" || event.key === "R") {
      event.preventDefault();
      event.stopPropagation();
      this.restart();
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      this.close();
    }
  };

  private toggle() {
    if (this.playing) {
      this.playing = false;
      this.clearTimer();
      this.render();
      return;
    }
    this.play();
  }

  private play() {
    if (this.words.length === 0) return;
    if (this.words.length === 1) {
      this.index = 0;
      this.playing = false;
      this.clearTimer();
      this.render();
      return;
    }
    if (this.index >= this.words.length - 1) this.index = 0;
    this.playing = true;
    this.render();
    this.schedule();
  }

  private restart() {
    this.index = 0;
    if (this.words.length > 1) {
      this.playing = true;
      this.render();
      this.schedule();
      return;
    }
    this.playing = false;
    this.clearTimer();
    this.render();
  }

  private seek(next: number) {
    this.index = clampIndex(next, this.words.length);
    if (this.words.length > 1 && this.index >= this.words.length - 1) this.playing = false;
    if (this.playing) this.schedule();
    else this.clearTimer();
    this.render();
  }

  private setWpm(value: number, persist: boolean) {
    this.wpm = clampWpm(value);
    this.plugin.settings.wpm = this.wpm;
    if (this.playing) this.schedule();
    this.render();
    if (persist) void this.plugin.persist();
  }

  private schedule() {
    this.clearTimer();
    if (this.closed || !this.playing) return;
    if (this.index >= this.words.length - 1) {
      this.playing = false;
      this.render();
      return;
    }
    const word = this.words[this.index];
    const delay = wordDelayMs(word, this.wpm, {
      punctuation: this.plugin.settings.smartPunctuation,
      longWord: this.plugin.settings.longWordPause,
    });
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      if (this.closed || !this.playing) return;
      this.index += 1;
      if (this.index >= this.words.length - 1) this.playing = false;
      this.render();
      if (this.playing) this.schedule();
    }, delay);
  }

  private clearTimer() {
    if (this.timer) {
      window.clearTimeout(this.timer);
      this.timer = 0;
    }
  }

  private pauses() {
    return {
      punctuation: this.plugin.settings.smartPunctuation,
      longWord: this.plugin.settings.longWordPause,
    };
  }

  private updateRemaining() {
    const total = this.words.length;
    this.progress.textContent =
      total === 0 ? "0 / 0" : `${(this.index + 1).toLocaleString()} / ${total.toLocaleString()}`;
    this.remaining.textContent = `${formatClock(
      remainingMs(this.words, this.index, this.wpm, this.pauses()),
    )} left`;
  }

  private render() {
    const word = this.words[this.index];
    const total = this.words.length;
    const atEnd = total > 1 && this.index >= total - 1;
    const accent = headingColorById(this.plugin.settings.headingColor).hex;
    this.updateRemaining();

    if (word) {
      const size = rsvpDisplaySize(Array.from(word.text).length);
      const heading = word.format.heading > 0;
      this.wordEl.dataset.word = word.text;
      this.box.style.fontSize = size.font;
      this.box.style.height = size.box;
      this.box.dataset.bold = word.format.bold ? "true" : "false";
      this.box.dataset.italic = word.format.italic ? "true" : "false";
      this.box.dataset.strike = word.format.strike ? "true" : "false";
      this.box.dataset.code = word.format.code ? "true" : "false";
      this.box.dataset.heading = String(word.format.heading);
      this.box.style.borderColor = heading ? accent : "";
      this.before.textContent = word.before;
      this.pivot.textContent = word.pivotChar;
      this.after.textContent = word.after;
      const spoken = this.wordEl.querySelector(".stillpoint-sr");
      if (spoken) spoken.textContent = word.text;
      this.badge.textContent = heading ? `Heading ${word.format.heading}` : "";
      this.badge.style.color = accent;
      this.badge.style.borderColor = accent;
      this.badge.style.backgroundColor = `color-mix(in srgb, ${accent} 16%, transparent)`;
      this.badge.classList.toggle("is-on", heading);
      for (const span of [this.before, this.pivot, this.after]) {
        span.classList.toggle("is-bold", word.format.bold);
        span.classList.toggle("is-semibold", !word.format.bold && heading);
        span.classList.toggle("is-italic", word.format.italic && !word.format.code);
        span.classList.toggle("is-strike", word.format.strike);
        span.classList.toggle("is-code", word.format.code);
      }
    }

    const max = Math.max(1, total - 1);
    this.scrubber.max = String(max);
    this.scrubber.value = String(total === 0 ? 0 : this.index);
    this.scrubber.disabled = total < 2;
    this.wpmSlider.value = String(this.wpm);
    this.wpmSlider.setAttribute("aria-valuenow", String(this.wpm));
    this.wpmSlider.setAttribute("aria-valuemin", String(MIN_WPM));
    this.wpmSlider.setAttribute("aria-valuemax", String(MAX_WPM));
    this.wpmLabel.textContent = `${this.wpm} WPM`;
    this.slower.disabled = this.wpm <= MIN_WPM;
    this.faster.disabled = this.wpm >= MAX_WPM;
    this.playButton.textContent = this.playing ? "Pause" : atEnd ? "Replay" : "Play";
    this.playButton.setAttribute("aria-label", this.playing ? "Pause" : "Play");
    this.playButton.setAttribute("aria-pressed", this.playing ? "true" : "false");
    this.stage.setAttribute("aria-label", this.playing ? "Pause reading" : "Play reading");
    this.stage.setAttribute("aria-pressed", this.playing ? "true" : "false");
    this.endNote.textContent =
      atEnd && !this.playing
        ? "End of the document. Play starts again from the first word."
        : "";
    const selected = headingColorById(this.plugin.settings.headingColor).id;
    for (const swatch of this.swatches) {
      const on = swatch.dataset.colorId === selected;
      swatch.classList.toggle("is-selected", on);
      swatch.setAttribute("aria-checked", on ? "true" : "false");
    }
    this.punctuation.checked = this.plugin.settings.smartPunctuation;
    this.longWord.checked = this.plugin.settings.longWordPause;
  }
}
