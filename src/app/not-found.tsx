import Link from "next/link";

export default function NotFound() {
  return (
    <div className="standalone-state">
      <span className="eyebrow">PAGINĂ INEXISTENTĂ</span>
      <h1>Nu am găsit această pagină</h1>
      <p>
        Adresa poate fi incorectă sau înregistrarea nu mai este disponibilă.
      </p>
      <Link href="/" className="button">
        Deschide panoul
      </Link>
    </div>
  );
}
