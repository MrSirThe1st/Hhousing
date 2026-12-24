import { describe, expect, it } from "vitest";
import { filterSelectionOptions, type SelectionOption } from "./selection-options";

const options: SelectionOption[] = [
  { value: "1", label: "Élodie Mbala", description: "Résidence Équateur" },
  { value: "2", label: "Élodie Mbala", description: "Résidence du Parc", keywords: "Kinshasa" },
  { value: "3", label: "André", disabled: true }
];

describe("selection search", () => {
  it("ignores case and accents while distinguishing similar records", () => {
    expect(filterSelectionOptions(options, "ELODIE equateur")).toEqual([options[0]]);
    expect(filterSelectionOptions(options, "Élodie KINSHASA")).toEqual([options[1]]);
  });
  it("keeps unavailable records visible with their disabled state", () => {
    expect(filterSelectionOptions(options, "andre")).toEqual([options[2]]);
  });
  it("returns all options for blank search and none for an unknown record", () => {
    expect(filterSelectionOptions(options, "  ")).toEqual(options);
    expect(filterSelectionOptions(options, "Introuvable")).toEqual([]);
  });
});
