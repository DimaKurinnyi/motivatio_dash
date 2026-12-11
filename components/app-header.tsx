import Link from "next/link";
import { LogOut } from "lucide-react";
import { signOut } from "@/auth";
import { Logo } from "@/components/logo";
import { NavLinks } from "@/components/nav-links";
import { Button } from "@/components/ui/button";

/** `nav`: links between the sections of a running plan; onboarding has none yet. */
export function AppHeader({ nav = true }: { nav?: boolean }) {
  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-1 px-3 sm:gap-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-2 sm:gap-6">
          <Link href="/dashboard" className="flex shrink-0 items-center gap-2 font-semibold" aria-label="Цели на 6 месяцев">
            <Logo />
            <span className={nav ? "max-md:hidden" : undefined}>Цели на 6 месяцев</span>
          </Link>
          {nav && <NavLinks />}
        </div>
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/login" });
          }}
        >
          <Button variant="ghost" size="sm" type="submit" aria-label="Выйти">
            <LogOut />
            <span className="max-sm:hidden">Выйти</span>
          </Button>
        </form>
      </div>
    </header>
  );
}
