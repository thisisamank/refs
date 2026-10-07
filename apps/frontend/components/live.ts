import { useEffect, useRef } from "react";
import { useRevalidator } from "react-router";

const BACKOFF_MS = [1000, 2000, 5000, 10000, 30000];
const POLL_AFTER_FAILURES = 3;
const POLL_MS = 30000;
const PING_MS = 30000;

/**
 * Reloads the page's data whenever a new event lands on the repository or task. The repository's hub says so over
 * a socket; while the socket keeps failing, the page also polls slowly. A hidden tab reloads when it is shown again.
 */
export function useLive(repo: string, task?: number) {
  const { revalidate } = useRevalidator();
  const reload = useRef(revalidate);
  reload.current = revalidate;
  useEffect(() => {
    const path = `/${repo.split("/").map(encodeURIComponent).join("/")}/live${task ? `?task=${task}` : ""}`;
    let socket: WebSocket | null = null;
    let opens = 0;
    let failures = 0;
    let stale = false;
    let polled: number | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let poller: ReturnType<typeof setInterval> | undefined;

    const refresh = () => {
      if (document.hidden) stale = true;
      else reload.current();
    };
    const shown = () => {
      if (!document.hidden && stale) {
        stale = false;
        reload.current();
      }
    };
    const poll = async () => {
      const response = await fetch(path).catch(() => null);
      if (!response?.ok) return;
      const { latest } = (await response.json()) as { latest: number };
      if (polled !== null && latest !== polled) refresh();
      polled = latest;
    };
    const connect = () => {
      const opened = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${path}`);
      socket = opened;
      opened.onopen = () => {
        if (opens++) refresh();
        failures = 0;
        clearInterval(poller);
        poller = undefined;
      };
      opened.onmessage = (event) => {
        if (event.data !== "pong") refresh();
      };
      opened.onclose = () => {
        if (socket !== opened) return;
        failures++;
        if (failures >= POLL_AFTER_FAILURES && poller === undefined) {
          polled = null;
          poll();
          poller = setInterval(poll, POLL_MS);
        }
        const wait = BACKOFF_MS[Math.min(failures, BACKOFF_MS.length) - 1];
        retry = setTimeout(connect, wait * (0.5 + Math.random()));
      };
    };
    const pinger = setInterval(() => {
      if (socket?.readyState === WebSocket.OPEN) socket.send("ping");
    }, PING_MS);

    connect();
    document.addEventListener("visibilitychange", shown);
    return () => {
      const open = socket;
      socket = null;
      open?.close();
      clearTimeout(retry);
      clearInterval(poller);
      clearInterval(pinger);
      document.removeEventListener("visibilitychange", shown);
    };
  }, [repo, task]);
}
