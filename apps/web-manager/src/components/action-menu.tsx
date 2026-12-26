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
  floating?: boolean;
}

export default function ActionMenu({ items, pending = false, align = "right", triggerLabel, floating = false }: ActionMenuProps): React.ReactElement {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    const panel = panelRef.current;
    const trigger = rootRef.current?.querySelector("button");
    if (!open || !floating || !panel || !trigger || typeof panel.showPopover !== "function") return;

    panel.showPopover();
    function position() {
      if (!panel || !trigger) return;
      const anchor = trigger.getBoundingClientRect();
      const bounds = panel.getBoundingClientRect();
      const left = align === "left" ? anchor.left : anchor.right - bounds.width;
      const top = anchor.bottom + bounds.height + 8 > innerHeight
        ? anchor.top - bounds.height - 6 : anchor.bottom + 6;
      panel.style.left = `${Math.max(8, Math.min(left, innerWidth - bounds.width - 8))}px`;
      panel.style.top = `${Math.max(8, top)}px`;
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger?.focus();
    }
    position();
    panel.addEventListener("keydown", closeOnEscape);
    window.addEventListener("resize", position);
    document.addEventListener("scroll", position, true);
    return () => {
      panel.hidePopover();
      panel.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("resize", position);
      document.removeEventListener("scroll", position, true);
    };
  }, [align, floating, open]);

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
        <div ref={panelRef} popover={floating ? "manual" : undefined}
          className={`${floating ? "fixed inset-auto m-0 max-w-[calc(100vw-1rem)]" : `absolute ${panelPositionClassName} mt-2`} z-50 min-w-44 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900`}>
          {items.map((item) => {
            const content = <>{item.icon && <UiIcon name={item.icon} />}{item.label}</>;
            const className = `hh-menu-item w-full px-4 py-2.5 text-left text-sm transition ${
              item.tone === "danger"
                ? "text-red-600 hover:bg-red-50"
                : "text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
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