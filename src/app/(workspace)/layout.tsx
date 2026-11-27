import { Droplets } from "lucide-react";
import { requireUser } from "@/lib/session";
import { Sidebar } from "@/components/sidebar";
import { SignOut } from "@/components/sign-out";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Sari la conținut
      </a>
      <Sidebar />
      <div className="main-shell">
        <header className="topbar">
          <div className="workspace-label">
            <Droplets size={18} />
            <span>Mentenanță filtre</span>
          </div>
          <div className="user-area">
            <span className="avatar">
              {user.name.trim().slice(0, 1).toUpperCase()}
            </span>
            <span className="user-name">{user.name}</span>
            <SignOut />
          </div>
        </header>
        <main id="main-content" className="main-content">
          {children}
        </main>
      </div>
    </div>
  );
}
