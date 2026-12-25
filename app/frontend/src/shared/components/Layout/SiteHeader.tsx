import { NavLink } from "react-router-dom";

import { usePrivateAccess } from "@/shared/hooks/usePrivateAccess";
import { Badge, Button } from "@/ui";
import { useTheme } from "@/ui/theme/useTheme";

export function SiteHeader() {
  const { isPrivate } = usePrivateAccess();
  const { preference, cycleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur-xl">
      <div className="mx-auto flex min-h-[68px] w-[calc(100%-28px)] max-w-[1440px] items-center gap-2.5 sm:w-[calc(100%-40px)] sm:gap-7">
        <NavLink
          className="inline-flex items-center gap-2.5 whitespace-nowrap text-base font-extrabold tracking-[-0.4px]"
          to="/"
          aria-label="shen3340.com home"
        >
          <span className="grid size-[34px] shrink-0 place-items-center overflow-hidden rounded-[9px] border border-border bg-surface">
            <img className="block size-full object-contain" src="/favicon.ico" alt="" />
          </span>
          <span>Shen3340's Homelab</span>
        </NavLink>
        <nav className="ml-auto flex items-center gap-0.5" aria-label="Main navigation">
          <NavLink
            className={({ isActive }) =>
              `inline-flex items-center rounded-[7px] px-2 py-2 text-[13px] font-semibold transition-colors sm:px-[11px] ${isActive ? "bg-surface text-foreground" : "text-muted hover:bg-surface hover:text-foreground"}`
            }
            to="/"
            end
          >
            Home
          </NavLink>
        </nav>
        {isPrivate && <Badge tone="success">Tailnet</Badge>}
        <Button
          className="capitalize"
          variant="ghost"
          onClick={cycleTheme}
          aria-label={`Theme preference: ${preference}. Change theme`}
          title={`Theme: ${preference}`}
        >
          <span>Theme: {preference}</span>
        </Button>
      </div>
    </header>
  );
}
