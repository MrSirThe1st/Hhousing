"use client";

import { PendingButton } from "@/components/universal-loading-state";
import UiIcon from "@/components/ui-icon";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ServiceProviderAdminListItem } from "@hhousing/data-access";

interface AdminServiceProviderRowActionsProps {
  provider: ServiceProviderAdminListItem;
}

export default function AdminServiceProviderRowActions({
  provider
}: AdminServiceProviderRowActionsProps): React.ReactElement {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function toggleStatus(event: React.MouseEvent): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    setPending(true);
    const nextStatus = provider.status === "suspended" ? "active" : "suspended";
    try {
      await fetch(`/api/admin/service-providers/${provider.id}/status`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: nextStatus })
      });
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="flex items-center justify-end gap-3" onClick={(event) => event.stopPropagation()}>
        <Link
          href={`/admin/service-providers/${provider.id}`}
          className="hh-btn hh-btn-ghost hh-btn-sm hh-btn-muted"
        >
          <UiIcon name="eye" /> Voir
        </Link>
        <Link
          href={`/admin/service-providers/${provider.id}/edit`}
          className="hh-btn hh-btn-ghost hh-btn-sm hh-btn-muted"
        >
          <UiIcon name="pencil" /> Modifier
        </Link>
        <PendingButton pending={pending}
          type="button"
          onClick={(event) => void toggleStatus(event)}
          className={`text-xs font-medium hover:underline disabled:opacity-60 ${
            provider.status === "suspended" ? "text-emerald-600" : "text-red-600"
          }`}
        >
          {provider.status === "suspended" ? "Activer" : "Suspendre"}
        </PendingButton>
      </div>
    </>
  );
}
