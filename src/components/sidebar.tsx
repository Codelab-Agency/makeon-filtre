"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Droplets,
  LayoutDashboard,
  Settings2,
  SlidersHorizontal,
  Users,
  Layers3,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navigation = [
  { href: "/", label: "Panou principal", icon: LayoutDashboard },
  { href: "/clienti", label: "Clienți", icon: Users },
  { href: "/filtre", label: "Filtre", icon: SlidersHorizontal },
  { href: "/tipuri-filtre", label: "Tipuri filtre", icon: Layers3 },
  { href: "/notificari", label: "Notificări", icon: Bell },
  { href: "/setari", label: "Setări", icon: Settings2 },
];

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="sidebar">
      <Link
        href="/"
        className="brand"
        aria-label="Makeon Service, panou principal"
      >
        <span className="brand-icon">
          <Droplets size={25} strokeWidth={1.8} />
        </span>
        <span>
          makeon<span className="brand-subtitle">SERVICE</span>
        </span>
      </Link>
      <p className="nav-label">SPAȚIU DE LUCRU</p>
      <nav aria-label="Navigație principală">
        {navigation.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/" ? pathname === href : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn("nav-link", active && "active")}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={19} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="sidebar-footer">
        <span className="footer-mark">
          <Droplets size={18} />
        </span>
        <div>
          <strong>Grijă pentru fiecare filtru.</strong>
          <p>Totul, într-un singur loc.</p>
        </div>
      </div>
    </aside>
  );
}
