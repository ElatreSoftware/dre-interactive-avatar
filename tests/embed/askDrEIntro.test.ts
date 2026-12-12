import { describe, expect, it } from "vitest";
import { askDrEIntro } from "@/embed/askDrEIntro";

describe("askDrEIntro", () => {
  it("shows the library questions on library pages", () => {
    const intro = askDrEIntro({ surface: "ask_dr_e", lang: "en", page_path: "/en/workspace" });
    expect(intro?.questions[0]).toBe("How do I send a treatment contract?");
  });

  it("shows three investor questions on Investors Corner, in the page's language", () => {
    const en = askDrEIntro({ surface: "ask_dr_e", lang: "en", page_path: "/v2/investors/comparison.html" });
    const fr = askDrEIntro({ surface: "ask_dr_e", lang: "fr", page_path: "/v2/investors/adent.html" });
    expect(en?.questions).toHaveLength(3);
    expect(en?.questions[1]).toMatch(/clinic networks/);
    expect(fr?.questions[1]).toMatch(/réseaux de cliniques/);
    expect(fr?.heading).toBe("Que souhaitez-vous faire ?");
  });

  it("does not take a look-alike path for Investors Corner", () => {
    const intro = askDrEIntro({ surface: "ask_dr_e", lang: "en", page_path: "/v2/investorsx" });
    expect(intro?.questions[0]).toBe("How do I send a treatment contract?");
  });

  it("is nothing for another surface", () => {
    expect(askDrEIntro({ surface: "lounge", page_path: "/v2/investors/" })).toBeNull();
  });
});
