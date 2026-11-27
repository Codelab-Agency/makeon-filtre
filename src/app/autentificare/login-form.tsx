"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function LoginForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="login-form"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError("");
        const form = new FormData(event.currentTarget);
        try {
          const response = await fetch("/api/auth/sign-in/email", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: form.get("email"),
              password: form.get("password"),
            }),
          });
          if (!response.ok) {
            setError(
              response.status === 503
                ? "Autentificarea nu este configurată pentru acest mediu."
                : response.status === 429
                  ? "Prea multe încercări. Așteaptă un minut și reîncearcă."
                  : "Emailul sau parola nu sunt corecte.",
            );
            setPending(false);
            return;
          }
          router.replace("/");
          router.refresh();
        } catch {
          setError("Conexiunea a eșuat. Încearcă din nou.");
          setPending(false);
        }
      }}
    >
      <div className="field">
        <label htmlFor="email">Email</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="nume@firma.ro"
          required
        />
      </div>
      <div className="field">
        <label htmlFor="password">Parolă</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <button className="button" disabled={pending}>
        {pending ? "Se verifică…" : "Autentificare"}
      </button>
    </form>
  );
}
