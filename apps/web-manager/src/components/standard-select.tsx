import type { ComponentPropsWithRef } from "react";

/** Keeps native keyboard, mobile picker, validation and form submission behaviour. */
export function StandardSelect({ className, ...props }: ComponentPropsWithRef<"select">) {
  return <select {...props} className={["hh-select", className].filter(Boolean).join(" ")} />;
}
