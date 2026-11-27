import { Droplets } from "lucide-react";
import { isLocalDatabase } from "@/db";
import { LoginForm } from "./login-form";

export const metadata = { title: "Autentificare" };
export const dynamic = "force-dynamic";

export default function LoginPage() {
  const local =
    isLocalDatabase() &&
    process.env.NODE_ENV !== "production" &&
    !process.env.VERCEL;
  return (
    <main className="login-page">
      <div className="login-art">
        <span className="login-brand">
          <Droplets size={30} />
          makeon<span>SERVICE</span>
        </span>
        <div className="login-art-copy">
          <span className="eyebrow">MAI MULTĂ CLARITATE. ZI DE ZI.</span>
          <h1>
            Grijă pentru apă.
            <br />
            Ordine în fiecare
            <br />
            intervenție.
          </h1>
          <p>
            Clienții, filtrele și termenele tale,
            <br />
            într-un singur spațiu de lucru.
          </p>
        </div>
        <div className="water-rings" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <span className="login-art-footer">MENTENANȚĂ FILTRE DE APĂ</span>
      </div>
      <div className="login-content">
        <div className="login-card">
          <span className="login-mobile-brand">
            <Droplets size={25} />
            makeon service
          </span>
          <p className="eyebrow">BINE AI REVENIT</p>
          <h2>Intră în spațiul de lucru</h2>
          <p className="muted">Folosește contul intern pentru a continua.</p>
          <LoginForm />
          {local && (
            <div className="local-login-help">
              <strong>Mediu local de dezvoltare</strong>
              <p>După inițializarea datelor demonstrative:</p>
              <p>
                Email: <code>demo@example.test</code>
                <br />
                Parolă: <code>Demo-local-2026!</code>
              </p>
            </div>
          )}
          <p className="login-footer">Acces rezervat echipei Makeon.</p>
        </div>
      </div>
    </main>
  );
}
