import { StrictMode } from "react";
import ReactDOM from "react-dom/client";

import { App } from "@/app/App";
import { AppProviders } from "@/app/providers/AppProviders";
import "@/ui/styles/index.css";

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Root element was not found");

ReactDOM.createRoot(rootElement).render(
  <StrictMode>
    <AppProviders>
      <App />
    </AppProviders>
  </StrictMode>,
);
