"use client";

import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import TenantPasswordScreen, { type LinkState } from "../../invite/tenant-password-screen";

export default function TenantResetPasswordPage() {
  const [state, setState] = useState<LinkState>("loading");

  useEffect(() => {
    let mounted = true;
    const supabase = createSupabaseBrowserClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
      if (mounted && (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN")) {
        setState(current => current === "success" ? current : "form");
      }
    });

    void supabase.auth.getSession().then(({ data: { session } }) => {
      if (mounted) setState(current => current === "loading" ? (session ? "form" : "recovery") : current);
    }).catch(() => {
      if (mounted) setState(current => current === "loading" ? "network" : current);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  return <TenantPasswordScreen recovery state={state}
    submit={async password => {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        if (error.code === "same_password") return "same";
        if (error.code === "weak_password") return "weak";
        if (error.status === 429) return "retry";
        if (error.status === 401 || error.status === 403) return "recovery";
        return "unavailable";
      }
      await supabase.auth.signOut();
      return null;
    }}
    onSuccess={() => setState("success")} />;
}
