"use client";

import UiIcon from "@/components/ui-icon";
import { useEffect } from "react";
import Link from "next/link";

interface ReportPrintTriggerProps {
  backHref: string;
}

export default function ReportPrintTrigger({ backHref }: ReportPrintTriggerProps): React.ReactElement {
  useEffect(() => {
    window.print();
  }, []);

  return (
    <div className="mb-6 flex items-center justify-between gap-3 print:hidden">
      <Link
        href={backHref}
        className="hh-btn hh-btn-outline"
      >
        <UiIcon name="arrow-left" /> Retour aux rapports
      </Link>
      <button
        type="button"
        onClick={() => window.print()}
        className="hh-btn hh-btn-primary"
      >
        Imprimer / Sauvegarder en PDF
      </button>
    </div>
  );
}