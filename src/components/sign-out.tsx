"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function SignOut() {
  const router = useRouter();
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);
  return (
    <div>
      <button
        type="button"
        className="icon-button"
        aria-label="Deconectare"
        title="Deconectare"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          setError(false);
          try {
            const response = await fetch("/api/auth/sign-out", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: "{}",
            });
            if (!response.ok) throw new Error();
            router.replace("/autentificare");
            router.refresh();
          } catch {
            setError(true);
            setPending(false);
          }
        }}
      >
        <LogOut size={18} />
      </button>
      {error && (
        <span role="alert" className="field-error">
          Reîncearcă deconectarea.
        </span>
      )}
    </div>
  );
}
