import { Button, Input } from "@refs/design-system";
import { PencilSimpleIcon } from "@phosphor-icons/react";
import { MAX_TITLE_LENGTH } from "@refs/backend/contract";
import { useState } from "react";
import { useFetcher } from "react-router";
import { useOnSuccess } from "./use-on-success";

/** The title of a task or pull request, with an editor that posts `intent=title` to the page's action. */
export function TitleEditor({ title, number, meta }: { title: string; number: number; meta: (edit: React.ReactNode) => React.ReactNode }) {
  const fetcher = useFetcher<{ error: string | null }>();
  const [editing, setEditing] = useState(false);
  const saving = fetcher.state !== "idle";
  useOnSuccess(fetcher, () => setEditing(false));

  if (!editing) {
    return (
      <div className="flex flex-col gap-2.5">
        <h1 className="m-0 min-w-0 text-[22px] leading-tight font-semibold break-words sm:text-[26px]">
          {title} <span className="font-normal text-faint tabular-nums">#{number}</span>
        </h1>
        {meta(
          <Button variant="ghost" size="sm" shape="square" icon={<PencilSimpleIcon />} aria-label="Edit title" title="Edit title" onClick={() => setEditing(true)} />,
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2.5">
      <fetcher.Form method="post" className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="intent" value="title" />
        <div className="min-w-60 flex-1">
          <Input key={title} aria-label="Title" name="title" defaultValue={title} maxLength={MAX_TITLE_LENGTH} required autoFocus size="lg" />
        </div>
        <Button type="submit" variant="primary" size="lg" loading={saving}>
          Save
        </Button>
        <Button type="button" variant="secondary" size="lg" onClick={() => setEditing(false)}>
          Cancel
        </Button>
        {fetcher.data?.error && <p className="m-0 w-full text-[13px] text-danger">{fetcher.data.error}</p>}
      </fetcher.Form>
      {meta(null)}
    </div>
  );
}
