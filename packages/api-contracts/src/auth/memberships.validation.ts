import { z } from "zod";
import { TeamFunctionCode } from "../permissions.types";
import type { ApiResult } from "../api-result.types";
import type {
  AcceptTeamMemberInvitationInput,
  InviteOperatorInput,
  TeamInviteRole
} from "./memberships.types";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asNonEmptyText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function asTeamInviteRole(value: unknown): TeamInviteRole | null {
  if (value === undefined || value === null || value === "operator") {
    return "operator";
  }

  return null;
}

const invitationDetails = z.object({
  fullName: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(32).transform(value => value.replace(/[ ().-]/g, ""))
    .pipe(z.string().regex(/^[+]?[0-9]{7,15}$/)),
  functionCodes: z.array(z.enum(TeamFunctionCode)).min(1)
    .max(Object.values(TeamFunctionCode).length)
    .refine(codes => new Set(codes).size === codes.length)
});

export function parseInviteOperatorInput(
  input: unknown,
  sessionOrganizationId: string
): ApiResult<InviteOperatorInput> {
  if (!isObject(input)) {
    return { success: false, code: "VALIDATION_ERROR", error: "Body must be an object" };
  }

  const email = asNonEmptyText(input.email);
  if (email === null) {
    return { success: false, code: "VALIDATION_ERROR", error: "email is required" };
  }

  if (!z.email().safeParse(email).success) {
    return { success: false, code: "VALIDATION_ERROR", error: "email is not valid" };
  }

  // Preserve email-only requests from older clients without silently dropping partial details.
  const details = ["fullName", "phone", "functionCodes"].some(key => key in input)
    ? invitationDetails.safeParse(input) : null;
  if (details && !details.success) {
    return { success: false, code: "VALIDATION_ERROR", error: "Vérifiez le nom, le téléphone et les fonctions sélectionnées." };
  }
  const role = asTeamInviteRole(input.role);
  if (role === null) {
    return {
      success: false,
      code: "VALIDATION_ERROR",
      error: "role must be operator"
    };
  }

  return {
    success: true,
    data: {
      ...details?.data,
      organizationId: sessionOrganizationId,
      email: email.toLowerCase(),
      role,
      canOwnProperties: false
    }
  };
}

export function parseAcceptTeamMemberInvitationInput(
  input: unknown
): ApiResult<AcceptTeamMemberInvitationInput> {
  if (!isObject(input)) {
    return { success: false, code: "VALIDATION_ERROR", error: "Body must be an object" };
  }

  const token = asNonEmptyText(input.token);
  if (token === null) {
    return { success: false, code: "VALIDATION_ERROR", error: "token is required" };
  }

  const fullNameValue = input.fullName === undefined ? undefined : asNonEmptyText(input.fullName);
  const passwordValue = input.password === undefined ? undefined : asNonEmptyText(input.password);

  if (input.fullName !== undefined && fullNameValue === null) {
    return {
      success: false,
      code: "VALIDATION_ERROR",
      error: "fullName is required when creating a new account"
    };
  }

  if (input.password !== undefined && passwordValue === null) {
    return {
      success: false,
      code: "VALIDATION_ERROR",
      error: "password is required when creating a new account"
    };
  }

  const fullName = fullNameValue ?? undefined;
  const password = passwordValue ?? undefined;

  if ((fullName === undefined) !== (password === undefined)) {
    return {
      success: false,
      code: "VALIDATION_ERROR",
      error: "fullName and password are both required when creating a new account"
    };
  }

  if (password !== undefined && password.length < 8) {
    return {
      success: false,
      code: "VALIDATION_ERROR",
      error: "password must contain at least 8 characters"
    };
  }

  return {
    success: true,
    data: {
      token,
      fullName,
      password
    }
  };
}

export function parseLookupUserByEmailInput(
  input: unknown
): ApiResult<{ email: string }> {
  if (!isObject(input)) {
    return { success: false, code: "VALIDATION_ERROR", error: "Body must be an object" };
  }

  const email = asNonEmptyText(input.email);
  if (email === null) {
    return { success: false, code: "VALIDATION_ERROR", error: "email is required" };
  }

  // Basic email validation
  if (!email.includes("@") || email.length < 5) {
    return { success: false, code: "VALIDATION_ERROR", error: "email is not valid" };
  }

  return {
    success: true,
    data: { email }
  };
}
