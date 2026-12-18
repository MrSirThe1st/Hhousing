import { describe, expect, it } from "vitest";
import { landlordAccountDeletionDecision } from "./landlord-deletion-guard";

describe("landlord account deletion safeguard", () => {
  it("refuses the wipe when the caller is landlord of an organization", () => {
    expect(landlordAccountDeletionDecision(1)).toBe("refuse");
    expect(landlordAccountDeletionDecision(2)).toBe("refuse");
  });

  it("leaves the non-landlord path available", () => {
    expect(landlordAccountDeletionDecision(0)).toBe("continue");
  });
});
