import Link from "next/link";

export default function NotFound() {
  return (
    <div className="standalone-state">
      <h1>Pagină negăsită</h1>
      <Link href="/" className="button">
        Mergi la panou
      </Link>
    </div>
  );
}
