import { useEffect } from "react";

interface FetcherLike<T> {
  readonly state: "idle" | "loading" | "submitting";
  readonly data?: T;
}

/** Runs `onSuccess` once each time the fetcher settles on an answer with no error, such as to close an editor or clear a draft. */
export function useOnSuccess<T extends { readonly error: string | null }>(fetcher: FetcherLike<T>, onSuccess: (data: T) => void): void {
  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && !fetcher.data.error) onSuccess(fetcher.data);
  }, [fetcher.state, fetcher.data]);
}
