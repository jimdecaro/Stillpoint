import { PluginSettingTab, Setting } from "obsidian";
import {
  HEADING_COLORS,
  MAX_WPM,
  MIN_WPM,
  WPM_STEP,
  clampWpm,
} from "../../packages/core/src/index";
import type { StillpointPlugin } from "./main";

export class StillpointSettingTab extends PluginSettingTab {
  constructor(private readonly plugin: StillpointPlugin) {
    super(plugin.app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Stillpoint" });

    new Setting(containerEl)
      .setName("Default speed")
      .setDesc("Words per minute when a note opens. Range 150–1000, in steps of 25.")
      .addSlider((slider) => {
        slider
          .setLimits(MIN_WPM, MAX_WPM, WPM_STEP)
          .setValue(this.plugin.settings.wpm)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.wpm = clampWpm(value);
            await this.plugin.persist();
          });
      });

    const color = new Setting(containerEl)
      .setName("Heading highlight")
      .setDesc("Border and badge color for headings. Electric blue is the default.");
    color.settingEl.style.flexWrap = "wrap";
    const swatches = color.settingEl.createDiv({ cls: "stillpoint-swatches stillpoint-setting-swatches" });
    swatches.setAttr("role", "radiogroup");
    swatches.setAttr("aria-label", "Heading border color");
    for (const swatch of HEADING_COLORS) {
      const button = swatches.createEl("button", {
        cls: "stillpoint-swatch",
        attr: {
          type: "button",
          role: "radio",
          "aria-label": swatch.name,
          "aria-checked": swatch.id === this.plugin.settings.headingColor ? "true" : "false",
        },
      });
      button.style.backgroundColor = swatch.hex;
      button.classList.toggle("is-selected", swatch.id === this.plugin.settings.headingColor);
      button.addEventListener("click", async () => {
        this.plugin.settings.headingColor = swatch.id;
        await this.plugin.persist();
        this.display();
      });
    }

    this.toggle(
      "Smart punctuation pauses",
      "Hold longer on commas, sentence endings, paragraph breaks, and headings.",
      this.plugin.settings.smartPunctuation,
      async (value) => {
        this.plugin.settings.smartPunctuation = value;
        await this.plugin.persist();
      },
    );
    this.toggle(
      "Long-word pauses",
      "Hold longer on words with many letters.",
      this.plugin.settings.longWordPause,
      async (value) => {
        this.plugin.settings.longWordPause = value;
        await this.plugin.persist();
      },
    );
    this.toggle(
      "Skip YAML frontmatter",
      "Remove the opening --- block before reading a note.",
      this.plugin.settings.skipFrontmatter,
      async (value) => {
        this.plugin.settings.skipFrontmatter = value;
        await this.plugin.persist();
      },
    );
    this.toggle(
      "Clean Obsidian links and embeds",
      "Read [[Page|Alias]] as Alias, [[Page]] as Page, drop image and media embeds, and remove %% comments %%.",
      this.plugin.settings.cleanObsidian,
      async (value) => {
        this.plugin.settings.cleanObsidian = value;
        await this.plugin.persist();
      },
    );
  }

  private toggle(
    name: string,
    desc: string,
    value: boolean,
    onChange: (value: boolean) => Promise<void>,
  ) {
    new Setting(this.containerEl)
      .setName(name)
      .setDesc(desc)
      .addToggle((toggle) => {
        toggle.setValue(value).onChange((next) => {
          void onChange(next);
        });
      });
  }
}
