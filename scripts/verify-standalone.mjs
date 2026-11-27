import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import path from "node:path";
import puppeteer from "puppeteer-core";

const file = path.resolve(process.argv[2] ?? "dist-standalone/stillpoint.html");
const url = pathToFileURL(file).href;

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome-stable",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

const page = await browser.newPage();
const errors = [];
const requests = [];

page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(`console: ${message.text()}`);
});
page.on("request", (request) => requests.push(request.url()));
page.on("requestfailed", (request) => {
  errors.push(`request failed: ${request.url()} ${request.failure()?.errorText ?? ""}`);
});

await page.setViewport({ width: 1280, height: 900 });
await page.goto(url, { waitUntil: "load", timeout: 20000 });
await page.waitForSelector("[data-testid='document-view']");
await page.screenshot({ path: "/tmp/stillpoint-color-picker.png" });

const formatting = await page.evaluate(() => {
  const one = document.querySelector("[data-word-text='one']");
  const style = one ? getComputedStyle(one) : null;
  return {
    title: document.body.innerText.includes("The Letter That Stays"),
    weight: style?.fontWeight ?? null,
    family: style?.fontFamily ?? null,
  };
});

await page.evaluate(() => document.querySelector("[data-word-text='one']")?.click());
await page.click("[data-testid='play-button']");
await page.waitForSelector("[data-testid='rsvp-modal']");
await page.keyboard.press("Space");
await page.waitForFunction(
  () =>
    document.querySelector("[data-testid='rsvp-toggle']")?.getAttribute("aria-label") ===
    "Play",
);

async function alignment() {
  return page.evaluate(() => {
    const center = (element) => {
      const box = element.getBoundingClientRect();
      return box.left + box.width / 2;
    };
    const pivot = document.querySelector("[data-testid='pivot-letter']");
    const tick = document.querySelector("[data-testid='reticle-top']");
    const stage = document.querySelector("[data-testid='rsvp-word']");
    if (!pivot || !tick || !stage) return { missing: true };
    const pivotCenter = center(pivot);
    const viewportCenter = window.innerWidth / 2;
    return {
      word: stage.getAttribute("data-word"),
      deltaTick: Math.abs(pivotCenter - center(tick)),
      deltaViewport: Math.abs(pivotCenter - viewportCenter),
      italic: getComputedStyle(pivot).fontStyle,
      weight: getComputedStyle(pivot).fontWeight,
    };
  });
}

const shortWord = await alignment();
await page.click("[data-testid='rsvp-stage']");
await page.waitForFunction(
  () =>
    document.querySelector("[data-testid='rsvp-toggle']")?.getAttribute("aria-label") ===
    "Pause",
);
await page.click("[data-testid='rsvp-stage']");
await page.waitForFunction(
  () =>
    document.querySelector("[data-testid='rsvp-toggle']")?.getAttribute("aria-label") ===
    "Play",
);
await page.keyboard.press("Space");
await page.waitForFunction(
  () =>
    document.querySelector("[data-testid='rsvp-toggle']")?.getAttribute("aria-label") ===
    "Pause",
);
await page.keyboard.press("Space");
await page.waitForFunction(
  () =>
    document.querySelector("[data-testid='rsvp-toggle']")?.getAttribute("aria-label") ===
    "Play",
);
const stageToggle = await page.$eval("[data-testid='rsvp-stage']", (node) =>
  node.getAttribute("aria-pressed"),
);

await page.evaluate(() =>
  document.querySelector("[data-word-text='electroencephalograph.']")?.click(),
);
const longWord = await alignment();

async function showWord(text) {
  await page.evaluate((value) => {
    const word = document.querySelector(`[data-word-text="${value}"]`);
    if (!word) throw new Error(`missing word ${value}`);
    word.click();
  }, text);
  if (!(await page.$("[data-testid='rsvp-modal']"))) {
    await page.evaluate(() => document.querySelector("[data-testid='play-button']")?.click());
    await page.waitForSelector("[data-testid='rsvp-stage']");
    await page.keyboard.press("Space");
  }
  await page.waitForFunction(
    (value) =>
      document.querySelector("[data-testid='rsvp-word']")?.getAttribute("data-word") === value,
    {},
    text,
  );
  await page.evaluate(() => document.fonts.ready);
}

async function descenderMargins() {
  return page.evaluate(() => {
    const box = document.querySelector("[data-testid='rsvp-word-box']");
    const spans = [...box.querySelectorAll("span")].filter((span) => span.textContent);
    const spansReport = spans.map((span) => {
      const style = getComputedStyle(span);
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");
      context.font = style.font;
      const metrics = context.measureText(span.textContent);
      const spanRect = span.getBoundingClientRect();
      const contentHeight = metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent;
      const parsedLine = Number.parseFloat(style.lineHeight);
      const lineBox = Number.isFinite(parsedLine) ? parsedLine : contentHeight;
      const lineTop = spanRect.top + (spanRect.height - lineBox) / 2;
      const contentTop = lineTop + (lineBox - contentHeight) / 2;
      const baseline = contentTop + metrics.fontBoundingBoxAscent;
      const inkBottom = baseline + metrics.actualBoundingBoxDescent;
      return {
        text: span.textContent,
        bottomMargin: spanRect.bottom - inkBottom,
      };
    });
    const pivot = document.querySelector("[data-testid='pivot-letter']");
    const tick = document.querySelector("[data-testid='reticle-top']");
    const center = (element) => {
      const rect = element.getBoundingClientRect();
      return rect.left + rect.width / 2;
    };
    const frame = getComputedStyle(box);
    const toRgb = (color) => {
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
      return `${r},${g},${b}`;
    };
    return {
      word: document.querySelector("[data-testid='rsvp-word']")?.getAttribute("data-word"),
      bold: box.getAttribute("data-bold"),
      italic: box.getAttribute("data-italic"),
      code: box.getAttribute("data-code"),
      heading: box.getAttribute("data-heading"),
      borderWidth: frame.borderTopWidth,
      borderColor: frame.borderTopColor,
      borderRgb: toRgb(frame.borderTopColor),
      pivotRgb: toRgb(getComputedStyle(pivot).color),
      background: frame.backgroundColor,
      pivot: center(pivot),
      tick: center(tick),
      spans: spansReport,
    };
  });
}

const descenders = [];
for (const viewport of [
  { width: 1280, height: 900, name: "desktop" },
  { width: 390, height: 844, name: "mobile" },
]) {
  await page.setViewport(viewport);
  for (const text of ["jumping.", "Stays", "electroencephalograph."]) {
    await showWord(text);
    const measured = { viewport: viewport.name, ...(await descenderMargins()) };
    descenders.push(measured);
    if (text === "Stays" && viewport.name === "desktop") {
      await page.screenshot({ path: "/tmp/stillpoint-heading-border.png" });
    }
  }
}
await page.setViewport({ width: 1280, height: 900 });
const swatchCount = await page.$$eval(
  "[data-testid='rsvp-modal'] [data-testid='heading-color-picker'] [data-color-id]",
  (nodes) => nodes.length,
);
await page.evaluate(() => {
  document
    .querySelector("[data-testid='rsvp-modal'] [data-color-id='green']")
    ?.click();
});
await showWord("Stays");
const recolored = await descenderMargins();
await page.screenshot({ path: "/tmp/stillpoint-heading-green.png" });
await page.keyboard.press("Escape");
await page.waitForFunction(() => !document.querySelector("[data-testid='rsvp-modal']"));
await page.reload({ waitUntil: "load" });
await page.waitForSelector("[data-testid='document-view']");
await showWord("Stays");
const persisted = await descenderMargins();
await page.keyboard.press("Escape");
await page.waitForFunction(() => !document.querySelector("[data-testid='rsvp-modal']"));
const highlighted = await page.evaluate(
  () => document.querySelector("[aria-current='true']")?.getAttribute("data-word-text") ?? null,
);

await page.evaluate(() => {
  const button = [...document.querySelectorAll("button")].find((node) => node.textContent === "Paste");
  button?.click();
});
await page.waitForSelector("textarea");
await page.type(
  "textarea",
  "# Playing joy\n\n**typography** and *glyph* and `jpeg` jumping.\n",
);
await page.evaluate(() => {
  const button = [...document.querySelectorAll("button")].find((node) => node.textContent === "Load text");
  button?.click();
});
await page.waitForFunction(() => document.body.innerText.includes("Playing joy"));
await page.setViewport({ width: 1280, height: 900 });
for (const text of ["Playing", "typography", "glyph", "jpeg"]) {
  await showWord(text);
  descenders.push({ viewport: "desktop-styled", ...(await descenderMargins()) });
}
await page.keyboard.press("Escape");
await page.waitForFunction(() => !document.querySelector("[data-testid='rsvp-modal']"));

const input = await page.$("input[type=file]");
const fixtureDir = mkdtempSync(path.join(tmpdir(), "stillpoint-"));
const fixture = path.join(fixtureDir, "opened.md");
writeFileSync(fixture, "# Opened from disk\n\nA local file, with a **bold** word.\n");
await input.uploadFile(fixture);
await page.waitForFunction(() => document.body.innerText.includes("Opened from disk"));

const dropProbe = await page.evaluate(() => {
  const target = document.querySelector(".flex.h-dvh");
  const transfer = new DataTransfer();
  transfer.items.add(
    new File(["# Dropped note\n\nA dropped **word**."], "dropped.md", {
      type: "text/markdown",
    }),
  );
  for (const type of ["dragenter", "dragover", "drop"]) {
    target.dispatchEvent(
      new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer }),
    );
  }
  return { files: transfer.files.length, types: [...transfer.types] };
});
let dropped = false;
try {
  await page.waitForFunction(() => document.body.innerText.includes("Dropped note"), {
    timeout: 2000,
  });
  dropped = true;
} catch {
  dropped = false;
}

await page.setViewport({ width: 1280, height: 900 });
const hugeLines = Array.from(
  { length: 600 },
  (_, index) =>
    `Line ${String(index).padStart(3, "0")} The quick brown fox jumps over the lazy dog.`,
);
const hugePaste = `${hugeLines.join("\n")}\nUNIQUE_END_MARKER_stillpoint\n`;

async function openPaste(text) {
  await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find((node) => node.textContent === "Paste");
    button?.click();
  });
  await page.waitForSelector("[data-testid='paste-dialog'] textarea");
  await page.evaluate((value) => {
    const textarea = document.querySelector("[data-testid='paste-dialog'] textarea");
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
    setter.call(textarea, value);
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  }, text);
}

async function loadButtonBox() {
  return page.evaluate(() => {
    const button = document.querySelector("[data-testid='load-text']");
    const box = button.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + Math.min(box.height / 2, box.height - 1));
    return {
      top: box.top,
      bottom: box.bottom,
      height: box.height,
      viewport: window.innerHeight,
      chars: document.querySelector("textarea")?.value.length ?? 0,
      inside: box.top >= 0 && box.bottom <= window.innerHeight + 0.5 && box.height > 8,
      clickable: hit === button || button.contains(hit),
      disabled: button.disabled,
    };
  });
}

await openPaste(hugePaste);
const largePasteDesktop = await loadButtonBox();
await page.setViewport({ width: 390, height: 520 });
await new Promise((resolve) => setTimeout(resolve, 50));
const largePasteMobile = await loadButtonBox();
await page.evaluate(() => document.querySelector("[data-testid='load-text']")?.click());
await page.waitForFunction(() => document.body.innerText.includes("UNIQUE_END_MARKER_stillpoint"));

await page.setViewport({ width: 1280, height: 900 });
await openPaste("Shortcut chapter\n\nCMD_ENTER_MARKER");
await page.focus("[data-testid='paste-dialog'] textarea");
await page.keyboard.down("Control");
await page.keyboard.press("Enter");
await page.keyboard.up("Control");
await page.waitForFunction(() => document.body.innerText.includes("CMD_ENTER_MARKER"));

const stableMarkdown = `# Typography

## juggling

pumping **boldly** *glyph* \`jpeg\` supercalifragilisticexpialidocious
`;
const stableWords = [
  "Typography",
  "juggling",
  "pumping",
  "boldly",
  "glyph",
  "jpeg",
  "supercalifragilisticexpialidocious",
];

async function measureStableBox() {
  return page.evaluate(async () => {
    await document.fonts.ready;
    const box = document.querySelector("[data-testid='rsvp-word-box']");
    const rect = box.getBoundingClientRect();
    const frame = getComputedStyle(box);
    const borderTop = Number.parseFloat(frame.borderTopWidth);
    const borderBottom = Number.parseFloat(frame.borderBottomWidth);
    const contentTop = rect.top + borderTop;
    const contentBottom = rect.bottom - borderBottom;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    const spans = [...box.querySelectorAll("span")].filter((span) => span.textContent);
    let textWidth = 0;
    let minClearance = Infinity;
    let clipped = false;
    for (const span of spans) {
      const style = getComputedStyle(span);
      context.font = style.font;
      const metrics = context.measureText(span.textContent);
      textWidth += metrics.width;
      const spanRect = span.getBoundingClientRect();
      const contentHeight = metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent;
      const parsedLine = Number.parseFloat(style.lineHeight);
      const lineBox = Number.isFinite(parsedLine) ? parsedLine : contentHeight;
      const lineTop = spanRect.top + (spanRect.height - lineBox) / 2;
      const glyphTop = lineTop + (lineBox - contentHeight) / 2;
      const baseline = glyphTop + metrics.fontBoundingBoxAscent;
      const inkTop = baseline - metrics.actualBoundingBoxAscent;
      const inkBottom = baseline + metrics.actualBoundingBoxDescent;
      minClearance = Math.min(minClearance, inkTop - contentTop, contentBottom - inkBottom);
      if (inkTop < contentTop - 0.5 || inkBottom > contentBottom + 0.5) clipped = true;
    }
    const pivot = document.querySelector("[data-testid='pivot-letter']");
    const tick = document.querySelector("[data-testid='reticle-top']");
    const center = (element) => {
      const bounds = element.getBoundingClientRect();
      return bounds.left + bounds.width / 2;
    };
    return {
      word: document.querySelector("[data-testid='rsvp-word']")?.getAttribute("data-word"),
      top: rect.top,
      height: rect.height,
      bottom: rect.bottom,
      pivotDrift: Math.abs(center(pivot) - center(tick)),
      clipped,
      horizontalClip: textWidth > box.clientWidth + 0.5,
      minClearance,
    };
  });
}

const stableBox = [];
for (const viewport of [
  { width: 1280, height: 900, name: "desktop" },
  { width: 390, height: 700, name: "mobile" },
]) {
  await page.setViewport(viewport);
  await openPaste(stableMarkdown);
  await page.evaluate(() => document.querySelector("[data-testid='load-text']")?.click());
  await page.waitForFunction(() => document.body.innerText.includes("supercalifragilisticexpialidocious"));
  const samples = [];
  for (const text of stableWords) {
    await showWord(text);
    samples.push(await measureStableBox());
  }
  const first = samples[0];
  const steady = samples.every(
    (sample) =>
      Math.abs(sample.top - first.top) < 0.01 &&
      Math.abs(sample.height - first.height) < 0.01 &&
      Math.abs(sample.bottom - first.bottom) < 0.01 &&
      sample.pivotDrift < 0.01 &&
      !sample.clipped &&
      !sample.horizontalClip &&
      sample.minClearance >= 4,
  );
  stableBox.push({ viewport: viewport.name, steady, height: first?.height, samples });
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("[data-testid='rsvp-modal']"));
}

async function readSpeed() {
  return page.evaluate(() => {
    const slider = document.querySelector("[data-testid='rsvp-modal'] [data-testid='wpm-slider']");
    const label = [...document.querySelectorAll("[data-testid='rsvp-modal'] p")]
      .map((node) => node.textContent)
      .find((text) => text?.includes("WPM"));
    const progress = document.querySelector("[data-testid='rsvp-progress']")?.textContent ?? "";
    return {
      value: Number(slider.value),
      label,
      index: Number.parseInt(progress, 10),
    };
  });
}

async function sliderPoint(fraction) {
  await page.evaluate(() => {
    document
      .querySelector("[data-testid='rsvp-modal'] [data-testid='wpm-slider']")
      ?.scrollIntoView({ block: "center" });
  });
  const box = await page.evaluate(() => {
    const slider = document.querySelector("[data-testid='rsvp-modal'] [data-testid='wpm-slider']");
    const rect = slider.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  });
  return {
    x: box.x + Math.min(box.width - 2, Math.max(2, box.width * fraction)),
    y: box.y + box.height / 2,
  };
}

async function hitAt(point) {
  return page.evaluate(
    (x, y) => {
      const element = document.elementFromPoint(x, y);
      return {
        testid: element?.getAttribute("data-testid") ?? null,
        tag: element?.tagName ?? null,
      };
    },
    point.x,
    point.y,
  );
}

async function exerciseSpeedSlider({ touch = false } = {}) {
  const points = {
    low: await sliderPoint(0.08),
    mid: await sliderPoint(0.5),
    high: await sliderPoint(0.92),
  };
  const hits = {
    low: await hitAt(points.low),
    mid: await hitAt(points.mid),
    high: await hitAt(points.high),
  };
  const before = await readSpeed();
  await page.mouse.click(points.low.x, points.low.y);
  await new Promise((resolve) => setTimeout(resolve, 30));
  const afterClick = await readSpeed();
  const thumb = await sliderPoint(0.08);
  const destination = await sliderPoint(0.92);
  await page.mouse.move(thumb.x, thumb.y);
  await page.mouse.down();
  await page.mouse.move(destination.x, destination.y, { steps: 18 });
  await page.mouse.up();
  await new Promise((resolve) => setTimeout(resolve, 40));
  const afterDrag = await readSpeed();
  let afterTouch = null;
  if (touch) {
    const from = await sliderPoint(0.92);
    const to = await sliderPoint(0.12);
    await page.touchscreen.touchStart(from.x, from.y);
    await page.touchscreen.touchMove(to.x, to.y);
    await page.touchscreen.touchEnd();
    await new Promise((resolve) => setTimeout(resolve, 40));
    afterTouch = await readSpeed();
  }
  return { hits, before, afterClick, afterDrag, afterTouch };
}

await page.setViewport({ width: 1280, height: 900 });
await page.evaluate(() => document.querySelector("[data-testid='play-button']")?.click());
await page.waitForSelector("[data-testid='rsvp-modal'] [data-testid='wpm-slider']");
const speedDesktop = await exerciseSpeedSlider();
await page.focus("[data-testid='rsvp-modal'] [data-testid='wpm-slider']");
await page.keyboard.press("ArrowDown");
const afterArrow = await page.$eval(
  "[data-testid='rsvp-modal'] [data-testid='wpm-slider']",
  (node) => Number(node.value),
);
await page.evaluate(() => {
  const button = [...document.querySelectorAll("[data-testid='rsvp-modal'] button")].find((node) =>
    node.getAttribute("aria-label")?.startsWith("Increase speed"),
  );
  button?.click();
});
const afterPlus = await page.$eval(
  "[data-testid='rsvp-modal'] [data-testid='wpm-slider']",
  (node) => Number(node.value),
);
await page.keyboard.press("Space");
await page.keyboard.press("Escape");
await page.waitForFunction(() => !document.querySelector("[data-testid='rsvp-modal']"));
await page.reload({ waitUntil: "load" });
await page.waitForSelector("[data-testid='wpm-slider']");
const persistedWpm = await page.$eval("[data-testid='wpm-slider']", (node) => Number(node.value));

await page.setViewport({ width: 390, height: 700, isMobile: true, hasTouch: true });
await page.evaluate(() => document.querySelector("[data-testid='play-button']")?.click());
await page.waitForSelector("[data-testid='rsvp-modal'] [data-testid='wpm-slider']");
const speedMobile = await exerciseSpeedSlider({ touch: true });
await page.keyboard.press("Escape");
await page.waitForFunction(() => !document.querySelector("[data-testid='rsvp-modal']"));

const external = requests.filter(
  (requestUrl) => !requestUrl.startsWith("file:") && !requestUrl.startsWith("data:"),
);

const report = {
  url,
  formatting,
  shortWord,
  longWord,
  stageToggle,
  highlighted,
  descenders,
  swatchCount,
  recolored: { word: recolored.word, borderRgb: recolored.borderRgb, pivot: recolored.pivot },
  persisted: { word: persisted.word, borderRgb: persisted.borderRgb },
  dropProbe,
  dropped,
  largePasteDesktop,
  largePasteMobile,
  stableBox,
  speedDesktop: {
    hits: speedDesktop.hits,
    before: speedDesktop.before,
    afterClick: speedDesktop.afterClick,
    afterDrag: speedDesktop.afterDrag,
    afterArrow,
    afterPlus,
    persistedWpm,
  },
  speedMobile: {
    hits: speedMobile.hits,
    before: speedMobile.before,
    afterClick: speedMobile.afterClick,
    afterDrag: speedMobile.afterDrag,
    afterTouch: speedMobile.afterTouch,
  },
  external,
  errors,
};

console.log(JSON.stringify(report, null, 2));

const aligned =
  shortWord.deltaTick < 0.01 &&
  longWord.deltaTick < 0.01 &&
  shortWord.deltaViewport < 0.01 &&
  longWord.deltaViewport < 0.01;
const descendersClear = descenders.every((entry) =>
  entry.spans.every((span) => span.bottomMargin >= 4),
);
const headingFrame = descenders.find(
  (entry) => entry.viewport === "desktop" && entry.word === "Stays",
);
const bodyFrame = descenders.find(
  (entry) => entry.viewport === "desktop" && entry.word === "jumping.",
);
const headingMarked =
  headingFrame &&
  bodyFrame &&
  headingFrame.heading !== "0" &&
  bodyFrame.heading === "0" &&
  headingFrame.borderWidth === bodyFrame.borderWidth &&
  headingFrame.borderWidth === "3px" &&
  headingFrame.borderColor !== bodyFrame.borderColor &&
  headingFrame.background === bodyFrame.background &&
  Math.abs(headingFrame.pivot - bodyFrame.pivot) < 0.01 &&
  Math.abs(headingFrame.tick - bodyFrame.tick) < 0.01 &&
  Math.abs(headingFrame.pivot - headingFrame.tick) < 0.01 &&
  headingFrame.borderRgb === "0,123,255" &&
  headingFrame.pivotRgb !== headingFrame.borderRgb;
const colorChoice =
  swatchCount === 16 &&
  recolored.word === "Stays" &&
  recolored.borderRgb === "34,197,94" &&
  Math.abs(recolored.pivot - headingFrame.pivot) < 0.01 &&
  persisted.word === "Stays" &&
  persisted.borderRgb === "34,197,94";
const ok =
  formatting.title &&
  formatting.weight === "700" &&
  shortWord.word === "one" &&
  longWord.word === "electroencephalograph." &&
  longWord.italic === "italic" &&
  stageToggle === "false" &&
  highlighted === "Stays" &&
  descendersClear &&
  headingMarked &&
  colorChoice &&
  dropped &&
  largePasteDesktop.inside &&
  largePasteDesktop.clickable &&
  largePasteDesktop.chars > 20000 &&
  largePasteMobile.inside &&
  largePasteMobile.clickable &&
  stableBox.every((entry) => entry.steady) &&
  Object.values(speedDesktop.hits).every((hit) => hit.testid === "wpm-slider" && hit.tag === "INPUT") &&
  speedDesktop.afterClick.value <= 300 &&
  speedDesktop.afterClick.label === `${speedDesktop.afterClick.value} WPM` &&
  speedDesktop.afterDrag.value >= speedDesktop.afterClick.value + 400 &&
  speedDesktop.afterDrag.label === `${speedDesktop.afterDrag.value} WPM` &&
  speedDesktop.afterDrag.index >= speedDesktop.before.index &&
  speedDesktop.afterDrag.index < speedDesktop.before.index + 30 &&
  afterArrow === speedDesktop.afterDrag.value - 25 &&
  afterPlus === afterArrow + 25 &&
  persistedWpm === afterPlus &&
  Object.values(speedMobile.hits).every((hit) => hit.testid === "wpm-slider" && hit.tag === "INPUT") &&
  speedMobile.afterClick.value <= 300 &&
  speedMobile.afterClick.label === `${speedMobile.afterClick.value} WPM` &&
  speedMobile.afterDrag.value >= speedMobile.afterClick.value + 400 &&
  speedMobile.afterDrag.label === `${speedMobile.afterDrag.value} WPM` &&
  speedMobile.afterTouch.value <= speedMobile.afterDrag.value - 400 &&
  speedMobile.afterTouch.label === `${speedMobile.afterTouch.value} WPM` &&
  aligned &&
  external.length === 0 &&
  errors.length === 0;

await browser.close();
if (!ok) process.exit(1);
