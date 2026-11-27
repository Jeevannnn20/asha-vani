"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { GlossToggle, T } from "./gloss";
import { MicIcon, NurseIcon, RegisterIcon } from "./icons";

const TABS = [
  { href: "/", hi: "विज़िट", en: "Visits", Icon: MicIcon },
  { href: "/register", hi: "रजिस्टर", en: "Register", Icon: RegisterIcon },
  { href: "/anm", hi: "एएनएम", en: "ANM page", Icon: NurseIcon },
];

/** The frame shared by the home, register and ANM pages. */
export function Shell({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  const path = usePathname();
  return (
    <div className={`mx-auto flex min-h-dvh w-full flex-col ${wide ? "max-w-3xl" : "max-w-md"}`}>
      <header className="no-print flex items-center justify-between px-4 pb-2 pt-4">
        <Link href="/" className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="h-9 w-9" />
          <span className="text-xl font-bold leading-none text-leaf-deep">
            आशा वाणी
            <span lang="en" className="block pt-1 text-[11px] font-medium tracking-wide text-muted">
              ASHA VANI
            </span>
          </span>
        </Link>
        <GlossToggle />
      </header>
      <nav className="no-print mx-4 mb-3 grid grid-cols-3 gap-1 rounded-2xl border border-line bg-card p-1">
        {TABS.map(({ href, hi, en, Icon }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-sm font-semibold ${active ? "bg-leaf text-white" : "text-muted"}`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <T hi={hi} en={en} className="text-center leading-tight" />
            </Link>
          );
        })}
      </nav>
      <main className="flex flex-1 flex-col px-4 pb-6">{children}</main>
    </div>
  );
}
