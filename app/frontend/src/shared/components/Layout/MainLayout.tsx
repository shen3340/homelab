import { Outlet } from "react-router-dom";

import { SiteHeader } from "./SiteHeader";

export function MainLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">
        <div className="mx-auto w-[calc(100%-28px)] max-w-[1440px] py-[26px] sm:w-[calc(100%-40px)] sm:pt-[34px] sm:pb-16">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
