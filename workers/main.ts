import { RouterContextProvider, createRequestHandler } from "react-router";
import { createBackend } from "@refs/backend";

export { TaskHub } from "@refs/backend";
import { requestContext } from "../apps/frontend/context";

const requestHandler = createRequestHandler(() => import("virtual:react-router/server-build"), import.meta.env.MODE);

function contentSecurityPolicy(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "object-src 'none'",
  ].join("; ");
}

function nonce(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export default {
  async fetch(request, env, ctx) {
    const backend = createBackend(env, ctx);
    const git = await backend.git(request);
    if (git) return git;
    const api = await backend.api(request);
    if (api) return api;

    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") {
      const origin = request.headers.get("origin");
      if (origin && origin !== url.origin) return new Response("Cross-origin request blocked\n", { status: 403 });
    }

    const scriptNonce = nonce();
    const context = new RouterContextProvider();
    context.set(requestContext, { backend, nonce: scriptNonce });
    const response = await requestHandler(request, context);

    if (!response.headers.get("content-type")?.startsWith("text/html") || import.meta.env.DEV) return response;
    const secured = new Response(response.body, response);
    secured.headers.set("content-security-policy", contentSecurityPolicy(scriptNonce));
    secured.headers.set("x-content-type-options", "nosniff");
    return secured;
  },
} satisfies ExportedHandler<Env>;
