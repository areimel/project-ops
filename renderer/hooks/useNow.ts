import { useEffect, useMemo, useState } from "react";

/**
 * The current time in ms, refreshed each minute and whenever `deps` change (e.g. the data it is shown with),
 * so "as of", relative times and week buckets follow the clock as well as the data.
 */
export function useNow(deps: readonly unknown[] = []): number {
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 60_000); return () => clearInterval(t); }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => Date.now(), [tick, ...deps]);
}
