"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/dashboard", label: "Дашборд" },
  { href: "/review", label: "Неделя" },
  { href: "/journal", label: "Журнал" },
  { href: "/health", label: "Здоровье" },
];

/**
 * The pathname is only known at request time, so the prerendered shell shows the same links
 * without a highlight and the current section lights up once it streams in.
 */
export function NavLinks() {
  return (
    <Suspense fallback={<NavList pathname={null} />}>
      <CurrentNavList />
    </Suspense>
  );
}

function CurrentNavList() {
  return <NavList pathname={usePathname()} />;
}

function NavList({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Разделы" className="flex min-w-0 items-center gap-0.5 overflow-x-auto [scrollbar-width:none]">
      {LINKS.map(({ href, label }) => {
        const current = pathname !== null && (pathname === href || pathname.startsWith(`${href}/`));
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-md px-1.5 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground sm:px-3",
              current && "bg-muted font-medium text-foreground",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
