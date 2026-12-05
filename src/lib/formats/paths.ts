export function normalizePath(path: string): string {
  const parts: string[] = [];
  for (const part of path.replace(/\\/g, "/").split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      parts.pop();
      continue;
    }
    parts.push(part);
  }
  return parts.join("/");
}

export function directoryOf(path: string): string {
  const index = path.lastIndexOf("/");
  return index >= 0 ? path.slice(0, index + 1) : "";
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Resolve an href against the file that contains it. External URLs return an empty path. */
export function resolveHref(
  fromFile: string,
  href: string,
): { path: string; fragment: string | null } {
  const hash = href.indexOf("#");
  const fragment = hash >= 0 ? safeDecode(href.slice(hash + 1)) : null;
  const raw = (hash >= 0 ? href.slice(0, hash) : href).split("?")[0].trim();
  if (!raw) return { path: normalizePath(fromFile), fragment };
  const decoded = safeDecode(raw);
  if (/^[a-z][a-z0-9+.-]*:/i.test(decoded)) return { path: "", fragment };
  const joined = decoded.startsWith("/")
    ? decoded.slice(1)
    : `${directoryOf(fromFile)}${decoded}`;
  return { path: normalizePath(joined), fragment };
}
