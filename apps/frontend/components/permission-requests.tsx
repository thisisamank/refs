import { Button } from "@cloudflare/kumo/components/button";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { ShieldWarningIcon } from "@phosphor-icons/react";
import { useFetcher } from "react-router";
import type { PermissionRequest } from "@refs/backend/contract";
import { formatAgo } from "@refs/design-system";
import { taskLink } from "@refs/backend/contract";
import { Link } from "react-router";

type Request = PermissionRequest & { readonly repo?: string };

export function PermissionRequests({ requests, now }: { requests: readonly Request[]; now: number }) {
  if (!requests.length) return null;
  return (
    <section className="flex min-w-0 flex-col gap-3 [overflow-wrap:anywhere]" aria-label="Agents waiting for approval">
      {requests.map((request) => (
        <LayerCard key={`${request.session}:${request.requestId}`} className="min-w-0">
          <LayerCard.Secondary className="flex items-start gap-2 font-normal">
            <ShieldWarningIcon size={18} className="mt-0.5 shrink-0 text-kumo-warning" />
            <span className="min-w-0">
              <span className="font-semibold text-kumo-default">{request.agent}</span> wants to use <span className="font-mono text-kumo-default">{request.tool}</span>
              <span className="text-kumo-subtle"> · {formatAgo(request.at, now)}</span>
              {request.repo && (
                <span className="text-kumo-subtle">
                  {" · "}
                  <Link to={request.task === null ? `/${request.repo}` : taskLink(request.repo, request.task)} className="hover:text-kumo-link">
                    {request.repo}
                    {request.task === null ? "" : `#${request.task}`}
                  </Link>
                </span>
              )}
            </span>
          </LayerCard.Secondary>
          <LayerCard.Primary className="flex min-w-0 flex-col gap-3">
            {request.description && <p className="m-0 text-sm">{request.description}</p>}
            {request.preview && <pre className="m-0 max-h-48 min-w-0 overflow-auto rounded-md bg-kumo-recessed p-3 font-mono text-xs whitespace-pre-wrap [overflow-wrap:anywhere]">{request.preview}</pre>}
            {request.canDecide ? (
              <Decide request={request} />
            ) : (
              <p className="m-0 text-sm text-kumo-subtle">Waiting for the agent's human to answer.</p>
            )}
          </LayerCard.Primary>
        </LayerCard>
      ))}
    </section>
  );
}

function Decide({ request }: { request: Request }) {
  const fetcher = useFetcher();
  const deciding = fetcher.formData?.get("behavior");
  return (
    <fetcher.Form method="post" className="flex flex-wrap gap-2">
      <input type="hidden" name="intent" value="permission" />
      <input type="hidden" name="session" value={request.session} />
      <input type="hidden" name="request" value={request.requestId} />
      {request.repo && <input type="hidden" name="repo" value={request.repo} />}
      <Button type="submit" name="behavior" value="allow" variant="primary" loading={deciding === "allow"} disabled={deciding !== undefined}>
        Allow
      </Button>
      <Button type="submit" name="behavior" value="deny" variant="secondary" loading={deciding === "deny"} disabled={deciding !== undefined}>
        Deny
      </Button>
    </fetcher.Form>
  );
}
