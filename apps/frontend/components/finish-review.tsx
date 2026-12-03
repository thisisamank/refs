import { Banner, Button, InputArea, Popover, Radio } from "@refs/design-system";
import { CheckCircleIcon, XIcon } from "@refs/design-system/icons";
import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";

const VERDICTS = [
  { value: "comment", label: "Comment", description: "Give feedback without a verdict." },
  { value: "approve", label: "Approve", description: "Give feedback and approve the merge of this revision." },
  { value: "request-changes", label: "Request changes", description: "Give feedback that must be addressed before the merge." },
] as const;

/** The Review button of a pull request. It opens a form for a summary and a verdict on the revision `revision`. */
export function FinishReview({ action, revision }: { action: string; revision: string }) {
  const [open, setOpen] = useState(false);
  const fetcher = useFetcher<{ error?: string | null }>();
  const busy = fetcher.state !== "idle";
  const sent = useRef(false);
  useEffect(() => {
    if (busy) sent.current = true;
    else if (sent.current) {
      sent.current = false;
      if (!fetcher.data?.error) setOpen(false);
    }
  }, [busy, fetcher.data]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={
          <Button size="sm" variant="primary" icon={<CheckCircleIcon />}>
            Review
          </Button>
        }
      />
      <Popover.Content align="end" className="w-[34rem] max-w-[calc(100vw-2rem)] p-0">
        <fetcher.Form method="post" action={action} className="flex flex-col">
          <input type="hidden" name="intent" value="review" />
          <input type="hidden" name="revision" value={revision} />
          <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-2">
            <Popover.Title className="text-base">Finish your review</Popover.Title>
            <Button type="button" variant="ghost" shape="square" size="sm" aria-label="Close" onClick={() => setOpen(false)}>
              <XIcon size={16} />
            </Button>
          </div>
          <div className="flex flex-col gap-4 px-4 pb-4">
            <InputArea
              name="body"
              rows={5}
              autoFocus
              aria-label="Summary"
              placeholder="Summarize the revision and your verdict. Markdown works."
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) event.currentTarget.form?.requestSubmit();
              }}
            />
            <Radio.Group name="verdict" defaultValue="comment" appearance="card" legend="Verdict">
              {VERDICTS.map((verdict) => (
                <Radio.Item key={verdict.value} value={verdict.value} label={verdict.label} description={verdict.description} />
              ))}
            </Radio.Group>
            {fetcher.data?.error && <Banner variant="error" description={fetcher.data.error} />}
          </div>
          <div className="flex justify-end gap-2 px-4 py-3 shadow-[inset_0_1px_0_var(--hairline)]">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={busy}>
              Submit review
            </Button>
          </div>
        </fetcher.Form>
      </Popover.Content>
    </Popover>
  );
}
