import { describe, expect, it } from "vitest";
import { withPageContext } from "@/embed/pageVariables";

describe("withPageContext", () => {
  const keyVars = { surface: "ask_dr_e", lang: "en", page_title: "Home", page_path: "/en" };

  it("lets the page say which page and language, for a key that has those variables", () => {
    expect(withPageContext(keyVars, { lang: "fr", pageTitle: "Accueil", pagePath: "/fr/workspace" })).toEqual({
      surface: "ask_dr_e", lang: "fr", page_title: "Accueil", page_path: "/fr/workspace",
    });
  });

  it("changes nothing else, and nothing for a key without those variables", () => {
    expect(withPageContext(keyVars, { surface: "lounge" } as never)).toEqual(keyVars);
    expect(withPageContext({ brand: "Acme" }, { lang: "fr", pageTitle: "x", pagePath: "/x" })).toEqual({ brand: "Acme" });
  });

  it("refuses a language other than en or fr, and a path that is not one", () => {
    expect(withPageContext(keyVars, { lang: "de", pagePath: "https://evil.example" })).toEqual(keyVars);
    expect(withPageContext(keyVars, { pagePath: "/en/has space" })).toEqual(keyVars);
  });

  it("takes the session route's snake_case names too, and caps the length", () => {
    const long = "x".repeat(400);
    expect(withPageContext(keyVars, { page_title: long })!.page_title).toHaveLength(300);
  });
});
