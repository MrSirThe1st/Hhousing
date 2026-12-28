import { z } from "zod";

export type Language = "fr" | "en";

export function tenantLanguage(value: string | null): Language | null {
  return value === "en" || value === "fr" ? value : null;
}

export const messages = {
  invalid: ["Cette invitation est invalide, expirée ou déjà utilisée. Demandez un nouveau lien à votre gestionnaire.", "This invitation is invalid, expired or already used. Ask your property manager for a new link."],
  recovery: ["Ce lien a expiré ou n’est plus valide. Demandez un nouveau lien depuis Mon Espace.", "This link is invalid or has expired. Request a new link in Mon Espace."],
  conflict: ["Essayez de vous connecter avec votre mot de passe habituel. Si le problème persiste, contactez votre gestionnaire.", "Try signing in with your usual password. If that fails, contact your property manager."],
  weak: ["Choisissez un mot de passe plus robuste, avec au moins 8 caractères.", "Choose a stronger password with at least 8 characters."],
  retry: ["Trop de tentatives. Patientez quelques minutes avant de réessayer.", "Too many attempts. Wait a few minutes and try again."],
  unavailable: ["Service temporairement indisponible. Réessayez dans quelques minutes.", "Service temporarily unavailable. Please try again in a few minutes."],
  network: ["Vérifiez votre connexion Internet puis réessayez.", "Check your internet connection and try again."],
  same: ["Choisissez un mot de passe différent du précédent.", "Choose a password different from your previous one."],
  mismatch: ["Les mots de passe ne correspondent pas.", "The passwords do not match."],
  length: ["Utilisez au moins 8 caractères.", "Use at least 8 characters."],
  spaces: ["Retirez les espaces au début et à la fin.", "Remove spaces at the beginning and end."]
} as const;
export type Issue = keyof typeof messages;

export function passwordIssue(password: string, confirmation: string): Issue | null {
  if (password !== password.trim()) return "spaces";
  if (password.length < 8) return "length";
  return password === confirmation ? null : "mismatch";
}

const activationResponse = z.object({ success: z.boolean(), code: z.string().optional() });

export async function activationIssue(response: Response): Promise<Issue | null> {
  const result = activationResponse.safeParse(await response.json().catch(() => null));
  if (response.ok && result.success && result.data.success) return null;
  if (response.status === 404) return "invalid";
  if (response.status === 409) return "conflict";
  if (response.status === 400 && result.success && result.data.code === "VALIDATION_ERROR") return "weak";
  if (response.status === 429) return "retry";
  return "unavailable";
}
