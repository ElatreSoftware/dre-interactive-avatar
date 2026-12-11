import { describe, expect, it } from "vitest";
import { loungeCopy, speakerName } from "@/components/lounge/copy";

const all = (value: unknown): string => JSON.stringify(value, (_k, v) => (typeof v === "function" ? v("x") : v));

describe("the lounge's wording", () => {
  it("speaks to patients, in English, for every customer's key", () => {
    expect(loungeCopy(undefined, "fr").lede).toMatch(/your teeth/);
    expect(loungeCopy({ brand: "Acme" }, "fr").lang).toBe("en");
  });

  it("speaks to clinicians for the SDB Library's Lounge, in its language", () => {
    expect(loungeCopy({ surface: "lounge" }, "en").lede).toMatch(/clinical question/);
    const fr = loungeCopy({ surface: "lounge" }, "fr");
    expect(fr.lang).toBe("fr");
    expect(fr.lede).toMatch(/question clinique/);
    expect(speakerName(fr)).toBe("Dr E");
  });

  it("offers clinicians no X-rays, reports, PDFs, appointments or patient work", () => {
    for (const lang of ["en", "fr"]) {
      const copy = loungeCopy({ surface: "lounge" }, lang);
      expect(copy.theme).toBe("sdb");
      expect(copy.credit?.href).toMatch(/^https:\/\/.*solutions\.dr-e\.com/);
      expect(all(copy.snippets) + copy.lede).not.toMatch(/x-ray|radio|report|rapport|pdf|appointment|rendez|patient/i);
    }
  });
});
