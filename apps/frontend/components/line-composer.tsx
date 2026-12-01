import { Button, DropdownMenu, InputArea } from "@refs/design-system";
import { UserIcon, XIcon } from "@refs/design-system/icons";
import { useState } from "react";
import { Form } from "react-router";
import type { ReviewContext } from "./diff-view";
import { MentionTools } from "./mentions";

export type LineSide = "deletions" | "additions";
export type LineSelection = { start: number; side: LineSide; end: number; endSide: LineSide };

function label(side: LineSide, line: number): string {
  return `${side === "deletions" ? "L" : "R"}${line}`;
}

/** The form for a review comment on a range of lines. It posts to the page's action with the `inline-comment` intent. */
export function LineComposer({ path, range, revision, review, onClose }: { path: string; range: LineSelection; revision: string; review: Pick<ReviewContext, "agents" | "people" | "task">; onClose: () => void }) {
  const [body, setBody] = useState("");
  const single = range.start === range.end && range.side === range.endSide;
  const insert = (text: string) => setBody(`${body}${body && !/\s$/.test(body) ? " " : ""}${text} `);
  return (
    <div className="bg-raised p-4 font-sans shadow-[inset_0_1px_0_var(--hairline),inset_0_-1px_0_var(--hairline)]">
      <Form method="post" className="mx-auto flex max-w-3xl flex-col gap-3">
        <input type="hidden" name="intent" value="inline-comment" />
        <input type="hidden" name="revision" value={revision} />
        <input type="hidden" name="path" value={path} />
        <input type="hidden" name="start" value={range.start} />
        <input type="hidden" name="side" value={range.side} />
        <input type="hidden" name="end" value={range.end} />
        <input type="hidden" name="endSide" value={range.endSide} />
        <div className="flex items-center justify-between gap-3">
          <strong className="text-compact font-semibold">
            Comment on {single ? `line ${label(range.side, range.start)}` : `lines ${label(range.side, range.start)}–${label(range.endSide, range.end)}`}
          </strong>
          <Button type="button" variant="ghost" size="sm" shape="square" className="hit-area" aria-label="Cancel line comment" onClick={onClose}>
            <XIcon />
          </Button>
        </div>
        <InputArea label="Review comment" name="body" value={body} onValueChange={setBody} rows={4} required autoFocus description={review.task === null ? "Markdown is supported. Link a task to mention agents." : "Markdown is supported."} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <DropdownMenu>
              <DropdownMenu.Trigger
                render={
                  <Button type="button" variant="secondary" size="sm" icon={<UserIcon size={16} />} disabled={review.people.length === 0}>
                    Mention teammate
                  </Button>
                }
              />
              <DropdownMenu.Content align="start">
                {review.people.map((person) => (
                  <DropdownMenu.Item key={person.id} onClick={() => insert(`@${person.name}`)}>
                    {person.name}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu>
            {review.task !== null && <MentionTools agents={review.agents} body={body} onBody={setBody} canAssign />}
          </div>
          <Button type="submit" variant="primary" disabled={!body.trim()}>
            Add review comment
          </Button>
        </div>
      </Form>
    </div>
  );
}
