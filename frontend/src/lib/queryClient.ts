import { QueryClient } from "@tanstack/react-query";

// Exported so the session bridge can wipe it at session boundaries — cached data
// outlives logout otherwise.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});
