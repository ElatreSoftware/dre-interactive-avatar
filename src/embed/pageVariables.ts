import type { PageContext } from "./protocol";

/**
 * The page the visitor is on, as agent variables.
 *
 * A key's variables come from the registry, and a caller does not get to describe itself — with one exception: a key
 * that already has a `lang`, `page_title` or `page_path` variable lets the host page say which page the visitor is on
 * (the SDB Library does). Only those three, only when the key has them, and only in a safe shape: `lang` is en or fr,
 * a path starts with `/`, and nothing is longer than 300 characters. The widget, the lounge and the session route all
 * apply this same rule.
 */
export function withPageContext(
  variables: Record<string, string> | undefined,
  context: PageContext | Record<string, unknown> | undefined,
): Record<string, string> | undefined {
  if (!variables || !context) return variables;
  const ctx = context as Record<string, unknown>;
  const read = (...keys: string[]) => {
    for (const key of keys) if (typeof ctx[key] === "string") return (ctx[key] as string).trim().slice(0, 300);
    return undefined;
  };
  const next = { ...variables };
  const lang = read("lang");
  if ("lang" in variables && (lang === "en" || lang === "fr")) next.lang = lang;
  const title = read("pageTitle", "page_title");
  if ("page_title" in variables && title) next.page_title = title;
  const path = read("pagePath", "page_path");
  if ("page_path" in variables && path && /^\/[^\s]*$/.test(path)) next.page_path = path;
  return next;
}
