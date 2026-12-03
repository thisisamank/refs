import type { HostedAgent, HostedAgents, ModelProvider } from "@refs/backend/contract";
import { AgentAvatar, Badge, Banner, Button, Input, InputArea, LayerCard, LinkButton, Select } from "@refs/design-system";
import { PlusIcon } from "@refs/design-system/icons";
import { useState } from "react";
import { Form, redirect, useNavigation } from "react-router";
import { failed, formText } from "../lib/session";

const PROVIDERS: Record<"" | ModelProvider, { label: string; example: string }> = {
  "": { label: "Workers AI (default)", example: "" },
  anthropic: { label: "Anthropic", example: "claude-sonnet-5-5" },
  openai: { label: "OpenAI", example: "gpt-5.5" },
  openrouter: { label: "OpenRouter", example: "anthropic/claude-sonnet-5-5" },
};

const SCOPE_LABEL: Record<HostedAgent["scope"], string> = { builtin: "Built in", namespace: "Shared", repo: "This repository" };

export type Level = "namespace" | "repo";

/** Handles the save and remove forms of an agents page, then goes back to the list. */
export async function agentsAction(agents: HostedAgents, request: Request, back: string) {
  const form = await request.formData();
  const intent = formText(form, "intent");
  const outcome =
    intent === "save"
      ? await agents.save({
          handle: formText(form, "handle"),
          description: formText(form, "description"),
          instructions: String(form.get("instructions") ?? ""),
          provider: formText(form, "provider"),
          model: formText(form, "model"),
          key: String(form.get("key") ?? ""),
        })
      : intent === "remove"
        ? await agents.remove(formText(form, "handle"))
        : null;
  if (!outcome) return failed({ code: "invalid", message: "Unknown action." }, {});
  return outcome.ok ? redirect(back) : failed(outcome.problem, {});
}

/** The agent being edited: `?edit=new` for a new one, `?edit=<handle>` for one in the list. */
export function editingFrom(request: Request, list: readonly HostedAgent[], level: Level): { agent: HostedAgent | null; fresh: boolean } | null {
  const edit = new URL(request.url).searchParams.get("edit");
  if (!edit) return null;
  if (edit === "new") return { agent: null, fresh: true };
  const agent = list.find((entry) => entry.handle === edit && (entry.scope === level || !entry.replaced)) ?? null;
  return agent ? { agent, fresh: agent.scope !== level } : null;
}

export function HostedAgentsPage({ list, canEdit, level, editing, error }: { list: readonly HostedAgent[]; canEdit: boolean; level: Level; editing: ReturnType<typeof editingFrom>; error: string | null }) {
  return (
    <div className="flex max-w-4xl flex-col gap-5">
      {error && <Banner variant="error" description={error} />}
      {canEdit && editing ? (
        <AgentEditor key={editing.agent?.handle ?? "new"} agent={editing.agent} customizing={editing.fresh && editing.agent !== null} level={level} />
      ) : (
        canEdit && (
          <div>
            <LinkButton href="?edit=new" variant="secondary" icon={<PlusIcon size={16} />}>
              Add agent
            </LinkButton>
          </div>
        )
      )}
      <LayerCard className="divide-y divide-hairline">
        {list.map((agent) => (
          <AgentRow key={`${agent.scope}:${agent.handle}`} agent={agent} canEdit={canEdit} level={level} />
        ))}
      </LayerCard>
    </div>
  );
}

function modelLabel(agent: HostedAgent): string {
  return agent.model ? `${PROVIDERS[agent.model.provider].label} · ${agent.model.model} · key ending in ${agent.model.keyHint}` : "GLM-5.3 on Workers AI";
}

function AgentRow({ agent, canEdit, level }: { agent: HostedAgent; canEdit: boolean; level: Level }) {
  const own = agent.scope === level;
  return (
    <div className={`flex flex-wrap items-center gap-3 p-4 ${agent.replaced ? "opacity-60" : ""}`}>
      <AgentAvatar name={agent.handle} size="base" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium">@{agent.handle}</span>
          <Badge variant="outline">{SCOPE_LABEL[agent.scope]}</Badge>
          {agent.replaced && <span className="text-compact text-muted">Replaced here</span>}
        </span>
        {agent.description && <span className="text-compact text-muted">{agent.description}</span>}
        <span className="text-xs text-faint">{modelLabel(agent)}</span>
      </div>
      {canEdit && own && (
        <div className="flex gap-2">
          <LinkButton href={`?edit=${agent.handle}`} variant="secondary" size="sm">
            Edit
          </LinkButton>
          <Form method="post" className="inline-flex">
            <input type="hidden" name="intent" value="remove" />
            <input type="hidden" name="handle" value={agent.handle} />
            <Button type="submit" variant="secondary-destructive" size="sm">
              Remove
            </Button>
          </Form>
        </div>
      )}
      {canEdit && !own && !agent.replaced && (
        <LinkButton href={`?edit=${agent.handle}`} variant="secondary" size="sm">
          Customize
        </LinkButton>
      )}
    </div>
  );
}

function AgentEditor({ agent, customizing, level }: { agent: HostedAgent | null; customizing: boolean; level: Level }) {
  const navigation = useNavigation();
  const saving = navigation.state === "submitting" && navigation.formData?.get("intent") === "save";
  const saved = agent && !customizing ? agent.model : null;
  const [provider, setProvider] = useState<"" | ModelProvider>(saved?.provider ?? "");
  const title = !agent ? "Add agent" : customizing ? `Customize @${agent.handle} for this ${level === "repo" ? "repository" : "namespace"}` : `Edit @${agent.handle}`;
  return (
    <LayerCard className="p-4">
      <Form method="post" className="flex flex-col gap-4" autoComplete="off">
        <h2 className="m-0 text-base font-semibold">{title}</h2>
        {customizing && <p className="m-0 text-compact text-muted">Your copy replaces @{agent!.handle} here. Remove it to go back to the original.</p>}
        <input type="hidden" name="intent" value="save" />
        <div className="flex flex-wrap gap-3">
          <div className="min-w-48 flex-1">
            <Input label="Handle" name="handle" defaultValue={agent?.handle ?? ""} readOnly={agent !== null} placeholder="For example, security" description="People mention the agent as @handle." maxLength={32} required />
          </div>
          <div className="min-w-60 flex-[2]">
            <Input label="Description" name="description" defaultValue={agent?.description ?? ""} placeholder="What the agent does, in one line" maxLength={200} />
          </div>
        </div>
        <InputArea label="Instructions" name="instructions" defaultValue={agent?.instructions ?? ""} rows={10} description="What the agent does when someone mentions it. It can read the code and the code map, and it answers with one comment." maxLength={8000} required />
        <div className="flex flex-wrap gap-3">
          <Select label="Model" name="provider" value={provider} onValueChange={(value) => setProvider(value as "" | ModelProvider)} items={Object.fromEntries(Object.entries(PROVIDERS).map(([value, entry]) => [value, entry.label]))} />
          {provider && (
            <div className="min-w-60 flex-1">
              <Input label="Model ID" name="model" defaultValue={saved?.provider === provider ? saved.model : ""} placeholder={`For example, ${PROVIDERS[provider].example}`} maxLength={200} required />
            </div>
          )}
        </div>
        {provider ? (
          <Input
            label="API key"
            name="key"
            type="password"
            placeholder={saved?.provider === provider ? `Saved key ending in ${saved.keyHint}` : undefined}
            description={`${saved?.provider === provider ? "Leave empty to keep the saved key. " : ""}refs tests the key with one short request, then stores it encrypted. No one can read it back. Each run of this agent uses this key.`}
            maxLength={500}
          />
        ) : (
          <p className="m-0 text-compact text-muted">The agent runs GLM-5.3 on Workers AI, and refs pays for it.</p>
        )}
        <div className="flex gap-2">
          <Button type="submit" variant="primary" loading={saving}>
            Save agent
          </Button>
          <LinkButton href="?" variant="secondary">
            Cancel
          </LinkButton>
        </div>
      </Form>
    </LayerCard>
  );
}
