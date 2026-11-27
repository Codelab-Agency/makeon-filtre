"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="standalone-state">
      <h1>Pagina nu a putut fi încărcată</h1>
      <p>
        Verifică disponibilitatea bazei de date și încearcă din nou. Datele
        salvate rămân păstrate.
      </p>
      <button className="button" onClick={reset}>
        Încearcă din nou
      </button>
    </main>
  );
}
