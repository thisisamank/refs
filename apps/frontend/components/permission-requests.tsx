import { Button } from "@cloudflare/kumo/components/button";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { ShieldWarningIcon } from "@phosphor-icons/react";
import { Form } from "react-router";
import type { PermissionRequest } from "@refs/backend/contract";
import { formatAgo } from "@refs/design-system";

export function PermissionRequests({ requests, now }: { requests: readonly PermissionRequest[]; now: number }) {
  if (!requests.length) return null;
  return (
    <section className="flex min-w-0 flex-col gap-3 [overflow-wrap:anywhere]" aria-label="Agents waiting for approval">
      {requests.map((request) => (
        <LayerCard key={`${request.session}:${request.requestId}`} className="min-w-0 border-l-4 border-kumo-warning p-4">
          <div className="flex min-w-0 flex-col gap-3">
            <p className="m-0 flex items-start gap-2">
              <ShieldWarningIcon size={18} className="mt-0.5 shrink-0 text-kumo-warning" />
              <span className="min-w-0">
                <span className="font-semibold">{request.agent}</span> wants to use <span className="font-mono">{request.tool}</span>
                <span className="text-kumo-subtle"> · {formatAgo(request.at, now)}</span>
              </span>
            </p>
            {request.description && <p className="m-0 text-sm">{request.description}</p>}
            {request.preview && <pre className="m-0 max-h-48 min-w-0 overflow-auto rounded-md bg-kumo-recessed p-3 font-mono text-xs whitespace-pre-wrap [overflow-wrap:anywhere]">{request.preview}</pre>}
            {request.canDecide ? (
              <Form method="post" className="flex flex-wrap gap-2">
                <input type="hidden" name="intent" value="permission" />
                <input type="hidden" name="session" value={request.session} />
                <input type="hidden" name="request" value={request.requestId} />
                <Button type="submit" name="behavior" value="allow" variant="primary" size="sm">
                  Allow
                </Button>
                <Button type="submit" name="behavior" value="deny" variant="secondary" size="sm">
                  Deny
                </Button>
              </Form>
            ) : (
              <p className="m-0 text-sm text-kumo-subtle">Waiting for the agent's human to answer.</p>
            )}
          </div>
        </LayerCard>
      ))}
    </section>
  );
}
