import { repoLink, type LastChanges } from "@refs/backend/contract";
import { useEffect } from "react";
import { useFetcher } from "react-router";

export function useLastChanges(repo: string, ref: string | null, path: readonly string[]): LastChanges | undefined {
  const fetcher = useFetcher<LastChanges>();
  const url = ref ? repoLink(repo, "last-commits", ref, path) : null;
  useEffect(() => {
    if (url) fetcher.load(url);
  }, [url]);
  return fetcher.data;
}
