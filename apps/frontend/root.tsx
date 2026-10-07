import { Links, Meta, Outlet, Scripts, ScrollRestoration, isRouteErrorResponse, redirect, useNavigate, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/root";
import { refsErrorCode } from "@refs/backend/contract";
import { refsContext, requestContext } from "./context";
import { DesignSystemProvider } from "@refs/design-system";
import { AppLink } from "./components/link";
import { AppShell } from "./components/shell";
import "./app.css";

const THEME_SCRIPT = `(() => {
  const query = matchMedia("(prefers-color-scheme: dark)");
  const apply = () => { document.documentElement.dataset.mode = query.matches ? "dark" : "light"; };
  apply();
  query.addEventListener("change", apply);
})();`;

const FAVICON = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#1C1E22"/><text x="16" y="21.5" font-family="ui-monospace,Menlo,monospace" font-size="14" font-weight="700" fill="#F38020" text-anchor="middle">://</text></svg>`,
)}`;

function routePath(request: Request): string {
  const path = new URL(request.url).pathname.replace(/\.data$/, "");
  return path === "/_" ? "/" : path;
}

export const middleware: Route.MiddlewareFunction[] = [
  async ({ request, params, context }, next) => {
    const path = routePath(request);
    const refs = await context
      .get(requestContext)
      .backend.refs(request, params.ns)
      .catch((error) => {
        if (refsErrorCode(error) === "setup_required") return null;
        throw error;
      });
    if (!refs && path !== "/setup") throw redirect("/setup");
    if (refs && path === "/setup") throw redirect("/");
    context.set(refsContext, refs);
    return next();
  },
];

export function loader({ context }: Route.LoaderArgs) {
  const viewer = context.get(refsContext)?.viewer;
  return {
    org: viewer?.namespace?.name ?? "",
    namespace: viewer?.namespace?.slug ?? null,
    user: viewer?.person ?? null,
    can: viewer?.can ?? { createRepos: false, manageMembers: false, manageLabels: false, useTasks: false },
    nonce: import.meta.env.DEV ? undefined : context.get(requestContext).nonce,
  };
}

export const links: Route.LinksFunction = () => [{ rel: "icon", href: FAVICON }];

export function Layout({ children }: { children: React.ReactNode }) {
  const nonce = useRouteLoaderData<typeof loader>("root")?.nonce;
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <Meta />
        <Links />
      </head>
      <body className="min-h-screen bg-kumo-canvas text-kumo-default">
        {children}
        <ScrollRestoration nonce={nonce} />
        <Scripts nonce={nonce} />
      </body>
    </html>
  );
}

function Providers({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  return (
    <DesignSystemProvider link={AppLink} navigate={(href) => navigate(href)}>
      {children}
    </DesignSystemProvider>
  );
}

export default function App() {
  return (
    <Providers>
      <Outlet />
    </Providers>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  if (!notFound) console.error(error);
  return (
    <Providers>
      <AppShell>
        <div className="mx-auto flex max-w-xl flex-col gap-2 py-16 text-center">
          <h1 className="m-0 text-3xl font-semibold">{notFound ? "Page not found" : "Something went wrong"}</h1>
          <p className="m-0 text-lg text-kumo-subtle">
            {notFound ? "It doesn't exist, or you need to sign in to see it." : "The request failed. Try again in a moment."}
          </p>
        </div>
      </AppShell>
    </Providers>
  );
}
