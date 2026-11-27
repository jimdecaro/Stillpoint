import { Editor, MarkdownView, Notice, Plugin } from "obsidian";
import { preprocessObsidianMarkdown, tokenizeMarkdown } from "../../packages/core/src/index";
import { StillpointModal } from "./modal";
import { DEFAULT_SETTINGS, normalizeSettings, type StillpointSettings } from "./settings-model";
import { StillpointSettingTab } from "./settings-tab";

export class StillpointPlugin extends Plugin {
  settings: StillpointSettings = { ...DEFAULT_SETTINGS };
  modal: StillpointModal | null = null;

  async onload() {
    await this.loadSettings();
    this.addSettingTab(new StillpointSettingTab(this));

    this.addRibbonIcon("book-open", "Speed-read current note", () => {
      this.speedReadNote();
    });

    this.addCommand({
      id: "speed-read-current-note",
      name: "Speed-read current note",
      editorCallback: (editor, view) => {
        this.openText(editor.getValue(), view.file?.basename ?? "Untitled");
      },
    });

    this.addCommand({
      id: "speed-read-from-cursor",
      name: "Speed-read from cursor",
      editorCallback: (editor, view) => {
        const text = editor.getValue().slice(editor.posToOffset(editor.getCursor()));
        if (!text.trim()) {
          new Notice("Nothing to read from the cursor.");
          return;
        }
        this.openText(text, view.file?.basename ?? "From cursor");
      },
    });

    this.addCommand({
      id: "speed-read-selection",
      name: "Speed-read selection",
      editorCallback: (editor, view) => {
        this.openSelection(editor, view.file?.basename ?? "Selection");
      },
    });

    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu, editor) => {
        if (!editor.getSelection().trim()) return;
        menu.addItem((item) => {
          item
            .setTitle("Speed-read selection")
            .setIcon("book-open")
            .onClick(() => {
              this.openSelection(editor, "Selection");
            });
        });
      }),
    );
  }

  onunload() {
    this.modal?.close();
  }

  async loadSettings() {
    this.settings = normalizeSettings(await this.loadData());
  }

  async persist() {
    await this.saveData(this.settings);
  }

  private speedReadNote() {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    const editor = view?.editor;
    if (!view || !editor) {
      new Notice("Open a Markdown note to speed-read.");
      return;
    }
    this.openText(editor.getValue(), view.file?.basename ?? "Untitled");
  }

  private openSelection(editor: Editor, title: string) {
    const text = editor.getSelection();
    if (!text.trim()) {
      new Notice("Select some text to speed-read.");
      return;
    }
    this.openText(text, title);
  }

  openText(markdown: string, title: string) {
    const prepared = preprocessObsidianMarkdown(markdown, {
      skipFrontmatter: this.settings.skipFrontmatter,
      cleanSyntax: this.settings.cleanObsidian,
    });
    const words = tokenizeMarkdown(prepared).words;
    if (words.length === 0) {
      new Notice("Nothing to read.");
      return;
    }
    this.modal?.close();
    this.modal = new StillpointModal(this, words, title);
    this.modal.open();
  }
}

export default StillpointPlugin;
