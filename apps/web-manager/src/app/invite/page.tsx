"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { activationIssue } from "./activation-result";
import TenantPasswordScreen, { type LinkState } from "./tenant-password-screen";

const previewSchema = z.object({
  success: z.literal(true),
  data: z.object({ invitation: z.object({ tenantFullName: z.string(), organizationName: z.string() }) })
});

export default function InvitePage() {
  const [state, setState] = useState<LinkState>("loading");
  const [preview, setPreview] = useState<z.infer<typeof previewSchema>["data"]["invitation"]>();
  const [token, setToken] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(
      window.location.pathname === "/tenant/activate" ? window.location.hash.slice(1) : window.location.search
    );
    const value = params.get("token")?.trim();
    if (!value) {
      setState("invalid");
      return;
    }
    const controller = new AbortController();
    async function loadPreview(invitation: string) {
      try {
        const response = await fetch(`/api/mobile/invitations/validate?token=${encodeURIComponent(invitation)}`, {
          signal: controller.signal,
          cache: "no-store",
          referrerPolicy: "no-referrer"
        });
        if (!response.ok) {
          setState(response.status === 404 || response.status === 400 ? "invalid" : response.status === 429 ? "retry" : "unavailable");
          return;
        }
        const result = previewSchema.safeParse(await response.json());
        if (!result.success) {
          setState("unavailable");
          return;
        }
        setToken(invitation);
        setPreview(result.data.data.invitation);
        setState("form");
      } catch {
        if (!controller.signal.aborted) setState("network");
      }
    }
    void loadPreview(value);
    return () => controller.abort();
  }, []);

  return <TenantPasswordScreen state={state} name={preview?.tenantFullName} organization={preview?.organizationName}
    submit={async password => activationIssue(await fetch("/api/mobile/invitations/accept", {
      method: "POST",
      headers: { "content-type": "application/json" },
      referrerPolicy: "no-referrer",
      body: JSON.stringify({ token, password })
    }))}
    onSuccess={() => {
      setToken("");
      setPreview(undefined);
      setState("success");
    }} />;
}
