import { describe, expect, it } from "vitest";
import { askDrEIntro } from "@/embed/askDrEIntro";

describe("askDrEIntro", () => {
  it("is only for Ask Dr. E keys, in the page's language", () => {
    expect(askDrEIntro({ surface: "lounge" })).toBeNull();
    expect(askDrEIntro(undefined)).toBeNull();
    expect(askDrEIntro({ surface: "ask_dr_e", lang: "en" })!.title).toBe("Ask Dr. E");
    expect(askDrEIntro({ surface: "ask_dr_e", lang: "fr" })!.title).toBe("Demandez au Dr E");
  });
});
