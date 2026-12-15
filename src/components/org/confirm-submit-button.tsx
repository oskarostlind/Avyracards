"use client";

import type { ButtonHTMLAttributes } from "react";

/**
 * Submit-knapp som frågar först (window.confirm). Används för åtgärder som
 * inte går att ångra direkt, t.ex. "Ta bort medlem" i org-dashboarden.
 */
export function ConfirmSubmitButton({
  confirmText,
  children,
  ...props
}: { confirmText: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="submit"
      {...props}
      onClick={(event) => {
        if (!window.confirm(confirmText)) event.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
