import { z } from "zod";

const activationResponse = z.object({
  success: z.boolean(),
  code: z.string().optional()
});

export async function activationError(response: Response): Promise<string | null> {
  const result = activationResponse.safeParse(await response.json().catch(() => null));
  if (response.ok && result.success && result.data.success) return null;
  if (response.status === 404) {
    return "Cette invitation est invalide, expirée ou déjà utilisée. Demandez un nouveau lien à votre gestionnaire.";
  }
  if (response.status === 409) {
    return "Essayez de vous connecter avec votre mot de passe habituel. Si le problème persiste, contactez votre gestionnaire.";
  }
  if (response.status === 400 && result.success && result.data.code === "VALIDATION_ERROR") {
    return "Choisissez un mot de passe plus robuste, avec au moins 8 caractères.";
  }
  if (response.status === 429) return "Trop de tentatives. Patientez quelques minutes avant de réessayer.";
  return "Activation temporairement indisponible. Réessayez dans quelques minutes.";
}
