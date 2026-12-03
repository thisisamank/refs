import { Links, Meta, Outlet, Scripts, ScrollRestoration, isRouteErrorResponse, useNavigate, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/root";
import { refsContext, requestContext } from "./context";
import { DesignSystemProvider, BOOT_SCRIPT } from "@refs/design-system";
import { AppLink } from "./components/link";
import { AppShell } from "./components/shell";
import "./app.css";

const FAVICON = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><style>.r{stroke:#18181b}@media (prefers-color-scheme:dark){.r{stroke:#f2f2f3}}</style><circle cx="9" cy="12" r="5.6" fill="#f6821f"/><circle class="r" cx="15" cy="12" r="5.6" fill="none" stroke-width="2.2"/></svg>`,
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
    can: viewer?.can ?? { createRepos: false, manageMembers: false, manageCiSecrets: false, manageLabels: false, useTasks: false, viewAdmin: false },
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
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
        <Meta />
        <Links />
      </head>
      <body className="min-h-screen bg-ground text-ink">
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
          <h1 className="m-0 text-title leading-[1.2] font-semibold">{notFound ? "Page not found" : "Something went wrong"}</h1>
          <p className="m-0 text-base text-muted">
            {notFound ? "It doesn't exist, or you need to sign in to see it." : "The request failed. Try again in a moment."}
          </p>
        </div>
      </AppShell>
    </Providers>
  );
}
