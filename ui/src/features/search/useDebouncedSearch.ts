import { useEffect, useState } from "react";
import { SEARCH_DELAY_MS } from "./search-delay";

/** Keep the last results while typing. A cleared field or a different view
 * must never show results from the previous query. */
export function useDebouncedSearch(query: string, scope?: string) {
  const [applied, setApplied] = useState({ query, scope });
  const reset = !query.trim() || applied.scope !== scope;
  const search = reset ? query : applied.query;
  const pending = search !== query;

  useEffect(() => {
    if (applied.query === query && applied.scope === scope) return;
    if (reset) {
      setApplied({ query, scope });
      return;
    }
    const timer = window.setTimeout(
      () => setApplied({ query, scope }),
      SEARCH_DELAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [query, scope, applied, reset]);

  function flush() {
    if (pending) setApplied({ query, scope });
  }

  return { search, pending, flush };
}
