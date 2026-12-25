import { Outlet } from "react-router-dom";

import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

export function MainLayout() {
  return <div className="site-shell"><SiteHeader /><main className="main-content"><div className="page-container"><Outlet /></div></main><SiteFooter /></div>;
}
