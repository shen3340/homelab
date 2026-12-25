import { Route, Routes } from "react-router-dom";

import { HomePage } from "@/features/home/pages/HomePage";
import { MainLayout } from "@/shared/components/Layout/MainLayout";

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route index element={<HomePage />} />
        <Route path="*" element={<HomePage />} />
      </Route>
    </Routes>
  );
}
