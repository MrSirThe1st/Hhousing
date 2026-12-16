import type { CustomerRegistrationMode, Reseller } from "@hhousing/domain";

export function registrationModeAllowsPublic(
  mode: CustomerRegistrationMode | null | undefined
): boolean {
  return mode === "public" || mode === "both";
}

export function registrationModeAllowsInvitation(
  mode: CustomerRegistrationMode | null | undefined
): boolean {
  return mode === "invitation_only" || mode === "both";
}

/** Fail closed when reseller mode is missing or public-only. */
export function canCreateCustomerInvitation(input: {
  reseller: Pick<Reseller, "customerRegistrationMode" | "status"> | null;
}): boolean {
  if (!input.reseller || input.reseller.status !== "active") {
    return false;
  }
  return registrationModeAllowsInvitation(input.reseller.customerRegistrationMode);
}

/** Public self-serve is allowed for Haraka-direct; for resellers only when mode permits. */
export function canPublicSelfServe(input: {
  isHarakaDirect: boolean;
  reseller: Pick<Reseller, "customerRegistrationMode" | "status"> | null;
}): boolean {
  if (input.isHarakaDirect) {
    return true;
  }
  if (!input.reseller || input.reseller.status !== "active") {
    return false;
  }
  return registrationModeAllowsPublic(input.reseller.customerRegistrationMode);
}
