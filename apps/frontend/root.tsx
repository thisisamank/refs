import { Links, Meta, Outlet, Scripts, ScrollRestoration, isRouteErrorResponse, useNavigate, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/root";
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
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="1.5" y="1.5" width="21" height="21" rx="5.5" fill="#111113"/><path d="M6.5 8h11M6.5 12h7M6.5 16h3" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><circle cx="14.6" cy="16" r="2.1" fill="#f6821f"/></svg>`,
)}`;

export const middleware: Route.MiddlewareFunction[] = [
  async ({ request, params, context }, next) => {
    context.set(refsContext, await context.get(requestContext).backend.refs(request, params.ns));
    return next();
  },
];

export function loader({ context }: Route.LoaderArgs) {
  const viewer = context.get(refsContext)?.viewer;
  return {
    org: viewer?.namespace?.name ?? "",
    namespace: viewer?.namespace?.slug ?? null,
    namespaces: viewer?.namespaces ?? [],
    user: viewer?.person ?? null,
    can: viewer?.can ?? { createRepos: false, manageMembers: false, manageLabels: false, useTasks: false, reviewWaitlist: false },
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
