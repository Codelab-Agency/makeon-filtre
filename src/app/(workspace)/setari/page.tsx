import { FileText, Mail } from "lucide-react";
import { PageHeading } from "@/components/ui";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Setări" };

export default async function SettingsPage() {
  await requireUser();
  const settings = [
    {
      icon: Mail,
      title: "Emailuri",
      status: "Trimitere neactivată",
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
        {settings.map(({ icon: Icon, title, status }) => (
          <section className="panel settings-card" key={title}>
            <span className="settings-icon">
              <Icon size={23} />
            </span>
            <h2>{title}</h2>
            <span className="badge badge-neutral">{status}</span>
          </section>
        ))}
      </div>
    </>
  );
}
