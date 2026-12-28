"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import UiIcon from "@/components/ui-icon";
import UniversalLoadingState from "@/components/universal-loading-state";
import { TenantDownloads } from "@/components/tenant-downloads";
import { messages, passwordIssue, tenantLanguage, type Issue, type Language } from "./activation-result";
import styles from "./tenant-password.module.css";

export type LinkState = "loading" | "form" | "success" | Issue;

type Props = {
  recovery?: boolean;
  state: LinkState;
  name?: string;
  organization?: string;
  submit: (password: string) => Promise<Issue | null>;
  onSuccess: () => void;
};

const languageKey = "mon-espace.language";

export default function TenantPasswordScreen({ recovery, state, name, organization, submit, onSuccess }: Props) {
  const [language, setLanguage] = useState<Language>("fr");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState([false, false]);
  const [issue, setIssue] = useState<Issue | null>(null);
  const [busy, setBusy] = useState(false);
  const alert = useRef<HTMLParagraphElement>(null);
  const en = language === "en";
  const text = (fr: string, english: string) => en ? english : fr;
  const success = state === "success";
  const loading = state === "loading";
  const failure = !success && !loading && state !== "form" ? state
    : issue === "invalid" || issue === "recovery" || issue === "conflict" ? issue : null;
  const fieldIssue = issue === "mismatch" || issue === "length" || issue === "weak" || issue === "spaces" || issue === "same";
  const spinner = <span aria-hidden="true"><UniversalLoadingState size="button" /></span>;

  function selectLanguage(value: Language) {
    setLanguage(value);
    try { localStorage.setItem(languageKey, value); } catch { /* Storage can be disabled. */ }
  }

  useEffect(() => {
    const requested = tenantLanguage(new URLSearchParams(window.location.search).get("lang"));
    if (requested) return selectLanguage(requested);
    let stored: Language | null = null;
    try { stored = tenantLanguage(localStorage.getItem(languageKey)); } catch { /* Private browsing. */ }
    setLanguage(stored ?? tenantLanguage(navigator.language.split("-")[0]) ?? "fr");
  }, []);

  useEffect(() => {
    if (issue && !fieldIssue) alert.current?.scrollIntoView({ block: "nearest" });
  }, [issue, fieldIssue]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const validation = passwordIssue(password, confirmation);
    setIssue(validation);
    if (validation) {
      document.getElementById(validation === "mismatch" ? "confirm" : "password")?.focus();
      return;
    }
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    setBusy(true);
    try {
      const problem = await submit(password);
      if (problem) setIssue(problem);
      else {
        setPassword("");
        setConfirmation("");
        onSuccess();
      }
    } catch {
      setIssue("network");
    } finally {
      setBusy(false);
    }
  }

  const openApp = <a className={`hh-btn hh-btn-primary ${styles.action}`} href="hhousing-tenant://login" rel="noreferrer">
    {text("Ouvrir Mon Espace", "Open Mon Espace")} <UiIcon name="arrow-right" />
  </a>;

  return (
    <main className={styles.page} lang={language} onPointerDown={(event) => {
      if (event.target instanceof Element && !event.target.closest("input,label,button,a,select") &&
        document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    }}>
      <section className={styles.panel} aria-labelledby="title">
        <header className={styles.header}>
          <div className={styles.brand}>
            <Image src="/brand/mon-espace-logo.png" alt="" width={30} height={45} priority />
            Mon Espace
          </div>
          <button type="button" className="hh-btn hh-btn-outline" lang={en ? "fr" : "en"}
            onClick={() => selectLanguage(en ? "fr" : "en")}>{en ? "Français" : "English"}</button>
        </header>

        <div aria-live="polite">
          {success && <div className={styles.check}><UiIcon name="check" className="size-7" /></div>}
          <h1 id="title">{loading ? text("Vérification du lien…", "Checking your link…")
            : failure ? text("Impossible de continuer", "Unable to continue")
            : success ? recovery ? text("Mot de passe modifié", "Password updated") : text("Compte activé", "Account activated")
            : recovery ? text("Nouveau mot de passe", "Reset your password") : text("Activez votre compte", "Activate your account")}</h1>
          {loading && spinner}
          {failure && <p>{messages[failure][en ? 1 : 0]}</p>}
          {success && <p>{recovery
            ? text("Connectez-vous avec votre nouveau mot de passe.", "Sign in with your new password.")
            : text("Connectez-vous avec votre numéro de téléphone. Si vous aviez déjà un compte, utilisez votre mot de passe habituel.",
              "Sign in with your phone number. If you already had an account, use your usual password.")}</p>}
        </div>
        {success && <>
          {openApp}
          <div className={styles.downloads}><TenantDownloads language={language} secondary /></div>
        </>}
        {failure && (failure === "network" || failure === "unavailable" || failure === "retry"
          ? <button className={`hh-btn hh-btn-primary ${styles.action}`} onClick={() => window.location.reload()}>{text("Réessayer", "Try again")}</button>
          : openApp)}

        {state === "form" && !failure && <>
          {recovery ? <p>{text("Choisissez un nouveau mot de passe pour Mon Espace.", "Choose a new password for Mon Espace.")}</p>
            : <p>{text("Bonjour", "Hello")} <strong>{name}</strong>. {text("Votre invitation vient de", "You were invited by")} <strong>{organization}</strong>.</p>}
          <form onSubmit={save} noValidate aria-busy={busy}>
            {[password, confirmation].map((value, index) => {
              const id = index ? "confirm" : "password";
              const label = index ? text("Confirmer le mot de passe", "Confirm password")
                : text("Nouveau mot de passe", "New password");
              const invalid = fieldIssue && (index === 1) === (issue === "mismatch");
              return <div key={id}>
                <label htmlFor={id}>{label}</label>
                <div className={styles.field}>
                  <input id={id} name={id} required minLength={8} autoComplete="new-password"
                    autoCapitalize="none" spellCheck={false} disabled={busy} value={value}
                    type={visible[index] ? "text" : "password"} aria-invalid={invalid}
                    aria-describedby={invalid ? "issue" : index ? undefined : "hint"}
                    onChange={event => {
                      (index ? setConfirmation : setPassword)(event.target.value);
                      setIssue(null);
                    }} />
                  <button type="button" aria-controls={id} aria-pressed={visible[index]}
                    aria-label={(visible[index] ? text("Masquer", "Hide") : text("Afficher", "Show")) + " · " + label}
                    onClick={() => setVisible(current => current.map((open, i) => i === index ? !open : open))}>
                    <UiIcon name="eye" className="size-5" />
                  </button>
                </div>
                {invalid && issue && <p role="alert" id="issue">{messages[issue][en ? 1 : 0]}</p>}
                {!index && !invalid && <p id="hint">{text("8 caractères minimum, sans espace au début ni à la fin.", "At least 8 characters. No leading or trailing spaces.")}</p>}
              </div>;
            })}
            {!recovery && <p>{text("Déjà un compte ? Votre mot de passe actuel restera inchangé.", "Already have an account? Your current password will stay the same.")}</p>}
            {issue && !fieldIssue && <p id="issue" role="alert" ref={alert}>{messages[issue][en ? 1 : 0]}</p>}
            <button type="submit" disabled={busy} className={`hh-btn hh-btn-primary ${styles.action}`}>
              {busy ? <>{spinner}{text("Enregistrement…", "Saving…")}</>
                : recovery ? text("Enregistrer le mot de passe", "Save password") : text("Activer mon compte", "Activate my account")}
            </button>
          </form>
        </>}
      </section>
    </main>
  );
}
