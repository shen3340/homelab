import { apiGet } from "@/shared/api/client";
import type { SitePayload, StatusPayload } from "@/shared/api/types";

export const getSite = (signal?: AbortSignal) => apiGet<SitePayload>("/api/services", signal);
export const getStatuses = (signal?: AbortSignal) => apiGet<StatusPayload>("/api/status", signal);
