import { useQuery } from "@tanstack/react-query";

import { apiGet } from "@/shared/api/client";
import type { PrivateAccessPayload } from "@/shared/api/types";

export function usePrivateAccess() {
  const query = useQuery({
    queryKey: ["private-access"],
    queryFn: ({ signal }) => apiGet<PrivateAccessPayload>("/api/private/access", signal),
    retry: false,
    staleTime: 60_000,
  });
  return { isPrivate: query.isSuccess && query.data.tailnet, isLoading: query.isPending };
}
