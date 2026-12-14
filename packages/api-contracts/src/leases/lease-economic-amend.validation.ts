import { z } from "zod";
import type { ApiResult } from "../api-result.types";
import type { AmendLeaseEconomicsInput } from "./lease-economic-amend.types";

const amendLeaseEconomicsInputSchema = z.object({
  organizationId: z.string().trim().min(1),
  leaseId: z.string().trim().min(1),
  effectiveDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "effectiveDate must be YYYY-MM-DD"),
  monthlyRentAmount: z.number().finite().positive(),
  note: z.string().trim().min(1).nullable().optional()
});

export function parseAmendLeaseEconomicsInput(
  input: unknown,
  sessionOrganizationId: string,
  leaseIdFromPath?: string
): ApiResult<AmendLeaseEconomicsInput> {
  const parsed = amendLeaseEconomicsInputSchema.safeParse(input);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      success: false,
      code: "VALIDATION_ERROR",
      error: firstIssue?.message ?? "Invalid amend lease economics input"
    };
  }

  if (parsed.data.organizationId !== sessionOrganizationId) {
    return {
      success: false,
      code: "FORBIDDEN",
      error: "Organization mismatch"
    };
  }

  if (leaseIdFromPath && parsed.data.leaseId !== leaseIdFromPath) {
    return {
      success: false,
      code: "VALIDATION_ERROR",
      error: "leaseId path/body mismatch"
    };
  }

  return {
    success: true,
    data: {
      organizationId: parsed.data.organizationId,
      leaseId: parsed.data.leaseId,
      effectiveDate: parsed.data.effectiveDate,
      monthlyRentAmount: parsed.data.monthlyRentAmount,
      note: parsed.data.note ?? null
    }
  };
}
