/**
 * Obsidian-aware cleanup that runs before the shared Markdown tokenizer.
 * Frontmatter, comments, and wikilinks are optional so a plain Markdown
 * document can still be read unchanged.
 */

export type ObsidianCleanOptions = {
  /** Drop a leading `--- ... ---` YAML block. */
  skipFrontmatter?: boolean;
  /** Rewrite wikilinks, drop media embeds, and remove `%% comments %%`. */
  cleanSyntax?: boolean;
};

const CLOSED_FENCE = /```[\s\S]*?```/g;
const DOUBLE_TICK = /``[\s\S]*?``/g;
const INLINE_CODE = /`[^`\n]*`/g;
const COMMENT = /%%[\s\S]*?%%/g;
const WIKI = /(!)?\[\[([^\]\n]+?)\]\]/g;
const MEDIA_EXTENSION =
  /\.(?:png|jpe?g|gif|webp|svg|bmp|avif|ico|mp3|m4a|wav|ogg|flac|mp4|webm|mov|mkv|pdf)$/i;

export function stripYamlFrontmatter(markdown: string): string {
  const text = markdown.replace(/^\uFEFF/, "");
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  if ((lines[0] ?? "").trim() !== "---") return markdown;

  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === "---") {
      return lines.slice(i + 1).join(newline);
    }
  }
  return markdown;
}

function splitAlias(inner: string): { target: string; alias?: string } {
  const pipe = inner.indexOf("|");
  if (pipe === -1) return { target: inner.trim() };
  return {
    target: inner.slice(0, pipe).trim(),
    alias: inner.slice(pipe + 1).trim(),
  };
}

/** Readable label for `[[Page|Alias]]`, `[[Page]]`, and `[[folder/Page#Heading]]`. */
export function wikilinkLabel(inner: string): string {
  const { target, alias } = splitAlias(inner);
  if (alias) return alias;

  const hash = target.indexOf("#");
  const page = (hash === -1 ? target : target.slice(0, hash)).trim();
  const heading = hash === -1 ? "" : target.slice(hash + 1).split("^")[0].trim();
  if (!page && heading) return heading;
  const base = page.split("/").pop() ?? page;
  return base.replace(/\.md$/i, "").trim();
}

function isMediaTarget(target: string): boolean {
  const path = target.split("#")[0]?.trim() ?? "";
  return MEDIA_EXTENSION.test(path);
}

function maskRegions(markdown: string): { text: string; blocks: string[] } {
  const blocks: string[] = [];
  const stash = (match: string) => {
    const token = `\u0000STILLPOINT_CODE_${blocks.length}\u0000`;
    blocks.push(match);
    return token;
  };
  let text = markdown.replace(CLOSED_FENCE, stash);
  text = text.replace(DOUBLE_TICK, stash);
  text = text.replace(INLINE_CODE, stash);
  return { text, blocks };
}

function unmaskRegions(text: string, blocks: string[]): string {
  return text.replace(/\u0000STILLPOINT_CODE_(\d+)\u0000/g, (_, index: string) => {
    return blocks[Number(index)] ?? "";
  });
}

export function cleanObsidianSyntax(markdown: string): string {
  const masked = maskRegions(markdown);
  const withoutComments = masked.text.replace(COMMENT, "");
  const rewritten = withoutComments.replace(
    WIKI,
    (match, embed: string | undefined, inner: string) => {
      const { target } = splitAlias(inner);
      if (embed && isMediaTarget(target)) return "";
      const label = wikilinkLabel(inner);
      return label || match;
    },
  );
  return unmaskRegions(rewritten, masked.blocks);
}

export function preprocessObsidianMarkdown(
  markdown: string,
  options: ObsidianCleanOptions = {},
): string {
  let text = markdown ?? "";
  if (options.skipFrontmatter) text = stripYamlFrontmatter(text);
  if (options.cleanSyntax) text = cleanObsidianSyntax(text);
  return text;
}
