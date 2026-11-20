import { AgentAvatar, Ago, Button, cn } from "@refs/design-system";
import { useFetcher } from "react-router";
import type { PermissionRequest } from "@refs/backend/contract";

import { taskLink } from "@refs/backend/contract";
import { Link } from "react-router";

type Request = PermissionRequest & { readonly repo?: string };

/** Tool approvals: the one place amber appears. The amber ring and dot show only when the viewer can decide. */
export function PermissionRequests({ requests, now }: { requests: readonly Request[]; now: number }) {
  if (!requests.length) return null;
  return (
    <section className="flex min-w-0 flex-col gap-3 [overflow-wrap:anywhere]" aria-label="Agents waiting for approval">
      {requests.map((request) => (
        <div key={`${request.session}:${request.requestId}`} className={cn("flex min-w-0 flex-col gap-3 rounded-panel bg-panel p-4", request.canDecide && "shadow-[inset_0_0_0_1px_var(--needs)]")}>
          <div className="flex min-w-0 items-start gap-2.5">
            <AgentAvatar name={request.agent} size="sm" />
            <p className="m-0 min-w-0 flex-1 text-[13px] leading-snug text-muted">
              <span className="font-medium text-ink">{request.agent}</span> wants to use <code className="font-mono text-xs text-ink">{request.tool}</code>
              <span className="block text-xs text-faint">
                <Ago at={request.at} now={now} />
                {request.repo && (
                  <>
                    {" · "}
                    <Link to={request.task === null ? `/${request.repo}` : taskLink(request.repo, request.task)} className="hover:text-accent-text">
                      {request.repo}
                      {request.task === null ? "" : `#${request.task}`}
                    </Link>
                  </>
                )}
              </span>
            </p>
            {request.canDecide && <span aria-label="Needs your answer" role="img" className="needs-pulse mt-1.5 size-2 shrink-0 rounded-full bg-needs" />}
          </div>
          {request.description && <p className="m-0 text-[13px] text-ink">{request.description}</p>}
          {request.preview && <pre className="m-0 max-h-48 min-w-0 overflow-auto rounded-control bg-sunken p-3 font-mono text-xs whitespace-pre-wrap text-muted [overflow-wrap:anywhere]">{request.preview}</pre>}
          {request.canDecide ? <Decide request={request} /> : <p className="m-0 text-[13px] text-muted">Waiting for the agent's human to answer.</p>}
        </div>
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
