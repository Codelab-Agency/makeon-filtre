import { Database, FileText, Mail } from "lucide-react";
import { PageHeading } from "@/components/ui";
import { isLocalDatabase } from "@/db";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Setări" };

export default async function SettingsPage() {
  await requireUser();
  let resendStatus = "Cheie lipsă";
  if (process.env.RESEND_API_KEY?.trim()) {
    resendStatus = process.env.EMAIL_FROM?.trim()
      ? "Configurat"
      : "Expeditor lipsă";
  }
  const settings = [
    {
      icon: Database,
      title: "Bază de date",
      status: isLocalDatabase() ? "Locală" : "Neon configurat",
    },
    {
      icon: Mail,
      title: "Resend",
      status: resendStatus,
      detail: "Trimitere inactivă",
    },
    {
      icon: FileText,
      title: "Oblio",
      status: "Neconectat",
    },
  ];
  return (
    <>
      <PageHeading title="Setări" />
      <div className="settings-grid">
        {settings.map(({ icon: Icon, title, status, detail }) => (
          <section className="panel settings-card" key={title}>
            <span className="settings-icon">
              <Icon size={23} />
            </span>
            <h2>{title}</h2>
            <span className="badge badge-neutral">{status}</span>
            {detail && <p className="table-secondary">{detail}</p>}
          </section>
        ))}
      </div>
    </>
  );
}
