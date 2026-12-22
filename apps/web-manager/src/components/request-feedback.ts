/** Feed rejected requests into the same UI error and pending cleanup as failed results. */
export function requestFailed() {
  return {
    success: false,
    code: "NETWORK_ERROR",
    error: "Connexion interrompue. Vérifiez le résultat avant de réessayer."
  } as const;
}
