import { House, Server, SunMoon } from "lucide-react";
import { NavLink } from "react-router-dom";

import { usePrivateAccess } from "@/shared/hooks/usePrivateAccess";
import { Badge, Button } from "@/ui";
import { useTheme } from "@/ui/theme/useTheme";

export function SiteHeader() {
  const { isPrivate } = usePrivateAccess();
  const { preference, cycleTheme } = useTheme();

  return (
    <header className="site-header">
      <div className="header-inner">
        <NavLink className="brand" to="/" aria-label="shen3340.com home">
          <span className="brand-icon"><Server size={19} /></span>
          <span>shen3340<span className="brand-muted">.com</span></span>
        </NavLink>
        <nav className="main-navigation" aria-label="Main navigation">
          <NavLink to="/" end><House size={16} /><span>Services</span></NavLink>
        </nav>
        {isPrivate && <Badge tone="success">Tailnet</Badge>}
        <Button
          className="theme-button"
          variant="ghost"
          onClick={cycleTheme}
          aria-label={`Theme preference: ${preference}. Change theme`}
          title={`Theme: ${preference}`}
        >
          <SunMoon size={18} />
          <span className="theme-label">{preference}</span>
        </Button>
      </div>
    </header>
  );
}
