import Image from "next/image";
import { LoginForm } from "./login-form";

export const metadata = { title: "Autentificare" };
export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <main className="login-page">
      <div className="panel login-card">
        <Image
          src="/makeon-logo.webp"
          alt="Makeon"
          width={216}
          height={72}
          className="login-brand"
          loading="eager"
          unoptimized
        />
        <h1>Autentificare</h1>
        <LoginForm />
      </div>
    </main>
  );
}
