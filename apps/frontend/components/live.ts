import { useEffect, useRef } from "react";
import { useRevalidator } from "react-router";

const POLL_MS = 2000;

/** Reloads the page's data whenever a new event lands on the repository or task, while the tab is visible. */
export function useLive(repo: string, task?: number) {
  const { revalidate, state } = useRevalidator();
  const seen = useRef<number | null>(null);
  const busy = useRef(state);
  busy.current = state;
  useEffect(() => {
    seen.current = null;
    const url = `/${repo.split("/").map(encodeURIComponent).join("/")}/live${task ? `?task=${task}` : ""}`;
    const check = async () => {
      if (document.hidden || busy.current !== "idle") return;
      const response = await fetch(url).catch(() => null);
      if (!response?.ok) return;
      const { latest } = (await response.json()) as { latest: number };
      if (seen.current !== null && latest !== seen.current) revalidate();
      seen.current = latest;
    };
    check();
    const timer = setInterval(check, POLL_MS);
    return () => clearInterval(timer);
  }, [repo, task, revalidate]);
}
