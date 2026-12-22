"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const LINKS = [
  { href: "/map", label: "Map", match: (path: string) => path === "/map" },
  { href: "/leads", label: "Leads", match: (path: string) => path.startsWith("/leads") || path.startsWith("/venues") },
  { href: "/contacts", label: "Contacts", match: (path: string) => path.startsWith("/contacts") },
  { href: "/activities", label: "Activities", match: (path: string) => path.startsWith("/activities") },
  { href: "/follow", label: "Facebook", match: (path: string) => path.startsWith("/follow") },
];

export function AppBar({ email }: { email: string }) {
  const path = usePathname();
  const nav = useRef<HTMLElement>(null);
  // On a narrow phone the bar scrolls: keep the current section in view.
  useEffect(() => {
    nav.current?.querySelector<HTMLElement>("[aria-current=page]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [path]);
  return (
    <header className="appbar">
      <nav aria-label="Sections" ref={nav}>
        {LINKS.map((link) => (
          // The map is a plain page (ui/map.html), not part of this app's router.
          link.href === "/map"
            ? <a key={link.href} href="/map" className="nav-link">{link.label}</a>
            : <Link key={link.href} href={link.href} className="nav-link" aria-current={link.match(path) ? "page" : undefined}>
              {link.label}
            </Link>
        ))}
      </nav>
      <span className="who" title={email}>{email}</span>
      <a className="nav-link signout" href="/api/auth/signout">Sign out</a>
    </header>
  );
}
