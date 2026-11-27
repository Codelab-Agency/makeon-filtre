"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  LayoutDashboard,
  Settings2,
  SlidersHorizontal,
  Users,
  Layers3,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navigation = [
  { href: "/", label: "Panou", icon: LayoutDashboard },
  { href: "/clienti", label: "Clienți", icon: Users },
  { href: "/filtre", label: "Filtre", icon: SlidersHorizontal },
  { href: "/tipuri-filtre", label: "Tipuri de filtre", icon: Layers3 },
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
        <Image
          src="/makeon-logo-light.webp"
          alt=""
          width={168}
          height={56}
          loading="eager"
          unoptimized
        />
      </Link>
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
    </aside>
  );
}
