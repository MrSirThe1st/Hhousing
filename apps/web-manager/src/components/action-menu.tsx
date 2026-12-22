"use client";

import { useEffect, useRef, useState } from "react";
import { PendingButton } from "./universal-loading-state";
import UiIcon, { type IconName } from "./ui-icon";
import Link from "next/link";

type ActionMenuItem = {
  label: string;
  icon?: IconName;
  href?: string;
  onSelect?: () => void;
  tone?: "default" | "danger";
  disabled?: boolean;
};

interface ActionMenuProps {
  items: ActionMenuItem[];
  pending?: boolean;
  align?: "left" | "right";
  triggerLabel?: string;
}

export default function ActionMenu({ items, pending = false, align = "right", triggerLabel }: ActionMenuProps): React.ReactElement {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handlePointerDown(event: MouseEvent): void {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    if (open) {
      document.addEventListener("mousedown", handlePointerDown);
    }

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [open]);

  const panelPositionClassName = align === "left" ? "left-0" : "right-0";

  return (
    <div ref={rootRef} className="relative inline-block text-left">
      <PendingButton pending={pending}
        type="button"
        onClick={() => setOpen((current) => !current)}
        className={triggerLabel ? "hh-btn hh-btn-outline hh-btn-sm" : "hh-btn hh-btn-outline hh-btn-icon"}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={triggerLabel || "Ouvrir le menu d’actions"}
        title={triggerLabel || "Ouvrir le menu d’actions"}
      >
        {triggerLabel ? <span className="text-sm font-medium">{triggerLabel}</span> : null}
        <UiIcon name="ellipsis" />
      </PendingButton>

      {open ? (
        <div className={`absolute ${panelPositionClassName} z-50 mt-2 min-w-44 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg`}>
          {items.map((item) => {
            const content = <>{item.icon && <UiIcon name={item.icon} />}{item.label}</>;
            const className = `hh-menu-item w-full px-4 py-2.5 text-left text-sm transition ${
              item.tone === "danger"
                ? "text-red-600 hover:bg-red-50"
                : "text-slate-700 hover:bg-slate-50"
            } ${item.disabled ? "cursor-not-allowed opacity-60" : ""}`;

            if (item.href && !item.disabled) {
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={className}
                >
                  {content}
                </Link>
              );
            }

            if (item.href && item.disabled) {
              return (
                <span key={item.label} className={className}>
                  {content}
                </span>
              );
            }

            return (
              <button
                key={item.label}
                type="button"
                disabled={item.disabled}
                onClick={() => {
                  item.onSelect?.();
                  setOpen(false);
                }}
                className={className}
              >
                {content}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}