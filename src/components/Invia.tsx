"use client";
import { useFormStatus } from "react-dom";

/** Pulsante di invio che si disattiva mentre il modulo viene salvato. */
export function Invia({ children, className, conferma }: { children: React.ReactNode; className?: string; conferma?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className ?? "btn"}
      disabled={pending}
      onClick={(e) => {
        if (conferma && !window.confirm(conferma)) e.preventDefault();
      }}
    >
      {pending ? "Attendi…" : children}
    </button>
  );
}
