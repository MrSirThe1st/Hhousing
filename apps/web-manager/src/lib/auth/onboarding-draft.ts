export function readOnboardingDraft(userId: string, field: string): string | null {
  try {
    return sessionStorage.getItem(`haraka:onboarding:${userId}:${field}`);
  } catch {
    return null;
  }
}

export function writeOnboardingDraft(userId: string, field: string, value: string | null): void {
  try {
    const key = `haraka:onboarding:${userId}:${field}`;
    if (value === null) {
      sessionStorage.removeItem(key);
    } else {
      sessionStorage.setItem(key, value);
    }
  } catch {
    // The flow remains usable when browser storage is unavailable.
  }
}
