import { useEffect, useState } from "react";

type HealthResponse = { status: string };

export default function HomePage() {
  const [apiStatus, setApiStatus] = useState<"checking" | "healthy" | "error">("checking");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/health", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Health check failed");
        return response.json() as Promise<HealthResponse>;
      })
      .then((data) => setApiStatus(data.status === "healthy" ? "healthy" : "error"))
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setApiStatus("error");
      });
    return () => controller.abort();
  }, []);

  const statusLabel = {
    checking: "Checking API",
    healthy: "API connected",
    error: "API unavailable"
  }[apiStatus];

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-6 py-8 sm:px-10">
        <header className="flex items-center justify-between border-b border-slate-800 pb-6">
          <div>
            <p className="text-sm font-medium tracking-[0.2em] text-blue-400 uppercase">
              Self-hosted infrastructure
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight">My Homelab</h1>
          </div>
          <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300">
            Portal foundation
          </span>
        </header>
        <section className="flex flex-1 flex-col justify-center py-20">
          <div className="max-w-2xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-blue-400/20 bg-blue-400/10 px-3 py-1.5 text-sm text-blue-300">
              <span className="h-2 w-2 rounded-full bg-blue-400" />
              Phase 1 · Application skeleton
            </div>
            <h2 className="text-4xl font-semibold tracking-tight sm:text-6xl">
              Your homelab,<span className="block text-blue-400">one place.</span>
            </h2>
            <p className="mt-6 max-w-xl text-base leading-7 text-slate-400 sm:text-lg">
              The portal foundation is running. Service catalog, monitoring, and private
              administration will be added in subsequent phases.
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-4 py-3">
                <span className={`h-2.5 w-2.5 rounded-full ${
                  apiStatus === "healthy" ? "bg-emerald-400" :
                  apiStatus === "error" ? "bg-rose-400" : "bg-amber-400"
                }`} />
                <span className="text-sm text-slate-300">{statusLabel}</span>
              </div>
              <span className="text-sm text-slate-500">React frontend · FastAPI backend</span>
            </div>
          </div>
        </section>
        <footer className="border-t border-slate-800 pt-5 text-sm text-slate-500">
          My Homelab
        </footer>
      </div>
    </main>
  );
}
