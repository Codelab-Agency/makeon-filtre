import { Database, FileText, Mail, ShieldCheck } from "lucide-react";
import { isLocalDatabase } from "@/db";
import { PageHeading } from "@/components/ui";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Setări" };

export default async function SettingsPage() {
  await requireUser();
  const settings = [
    {
      icon: Database,
      title: "Bază de date",
      status: isLocalDatabase() ? "Dezvoltare locală" : "Conexiune configurată",
      description: isLocalDatabase()
        ? "Datele din acest mediu sunt locale și separate de Neon."
        : "Aplicația folosește baza PostgreSQL configurată pentru acest mediu.",
    },
    {
      icon: ShieldCheck,
      title: "Acces intern",
      status: "Autentificare activă",
      description:
        "Accesul necesită un cont intern. Înregistrarea publică este închisă.",
    },
    {
      icon: Mail,
      title: "Emailuri",
      status: "Trimitere neactivată",
      description:
        "Mesajele pot fi pregătite și verificate înainte de conectarea furnizorului de email.",
    },
    {
      icon: FileText,
      title: "Oblio",
      status: "Integrare planificată",
      description:
        "Conectarea la facturare urmează după validarea fluxului de clienți și filtre.",
    },
  ];
  return (
    <>
      <PageHeading
        title="Setări"
        description="Starea aplicației și a serviciilor conectate."
      />
      <div className="settings-grid">
        {settings.map(({ icon: Icon, title, status, description }) => (
          <section className="panel settings-card" key={title}>
            <span className="settings-icon">
              <Icon size={23} />
            </span>
            <h2>{title}</h2>
            <span className="badge badge-neutral">{status}</span>
            <p className="muted">{description}</p>
          </section>
        ))}
      </div>
      <p className="muted settings-footnote">
        Calendarul folosește fusul orar Europe/Bucharest. Termenul fiecărui
        filtru se calculează după data instalării și valabilitatea tipului.
      </p>
    </>
  );
}
