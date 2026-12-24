"use client";

import { useEffect, useId, useState, type ComponentPropsWithoutRef, type ReactElement } from "react";
import { useOptionalBrand } from "../contexts/brand-context";

type UniversalLoadingStateProps = {
  minHeightClassName?: string;
  className?: string;
  size?: "default" | "compact" | "button";
  scope?: "viewport" | "page" | "section" | "inline";
};

function ButtonSpinner(): ReactElement {
  const clipId = useId();
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 70 70" fill="none">
      <defs>
        <clipPath id={clipId}>
          <path d="M35,35 L0,14 L0,70 L35,35 L70,56 L70,0 Z" fill="currentColor" />
        </clipPath>
      </defs>
      <circle cx="35" cy="35" r="30" stroke="currentColor" strokeOpacity="0.2" strokeWidth="10" />
      <circle cx="35" cy="35" r="30" stroke="currentColor" strokeWidth="10"
        clipPath={`url(#${clipId})`} className="hhousing-loader-ring" />
    </svg>
  );
}

const squares = [
  { x: 0, y: 0, delay: 0 },
  { x: 20, y: 0, delay: 0.23 },
  { x: 0, y: 20, delay: 0.22 },
  { x: 20, y: 20, delay: 0.45 }
];

export default function UniversalLoadingState({
  minHeightClassName = "",
  className = "",
  size = "default",
  scope = "section"
}: UniversalLoadingStateProps): ReactElement {
  const brand = useOptionalBrand();
  const dimension = size === "compact" ? 24 : 40;
  const label = <span className="sr-only">Chargement</span>;

  if (size === "button") {
    // Inherit the button foreground, including white on filled buttons.
    return (
      <span role="status" aria-live="polite" className={`inline-flex shrink-0 align-middle ${className}`}>
        <ButtonSpinner />
        {label}
      </span>
    );
  }

  return (
    <div className={`hh-loader hh-loader--${scope} ${size === "compact" ? "hh-compact-wait" : ""} ${minHeightClassName} ${className}`.trim()} role="status" aria-live="polite">
      <svg aria-hidden="true" width={dimension} height={dimension} viewBox="0 0 40 40"
        fill="currentColor" className="shrink-0 text-primary"
        style={{ color: brand && !brand.isHarakaDirect ? brand.primaryColor : undefined }}>
        {squares.map(({ x, y, delay }) => (
          <rect key={delay} x={x} y={y} width="20" height="20" className="hhousing-loader-square"
            style={{ animationDelay: `${delay}s`, transformOrigin: `${x + 10}px ${y + 10}px` }} />
        ))}
      </svg>
      {label}
    </div>
  );
}

/** For controls sharing one pending flag, only the initiating button spins. */
export function PendingButton({
  pending, shared = false, disabled, className = "", children, onClick, ...props
}: ComponentPropsWithoutRef<"button"> & { pending: boolean; shared?: boolean }) {
  const [initiated, setInitiated] = useState(false);
  useEffect(() => {
    if (initiated && !pending) setInitiated(false);
  }, [initiated, pending]);
  const working = pending && (!shared || initiated);
  return (
    <button
      {...props}
      className={`${className} hh-pending-button`}
      disabled={disabled || pending}
      aria-busy={working || undefined}
      onClick={event => {
        if (shared) setInitiated(true);
        onClick?.(event);
      }}
    >
      {working && <UniversalLoadingState size="button" className="hh-action-spinner" />}
      {children}
    </button>
  );
}
