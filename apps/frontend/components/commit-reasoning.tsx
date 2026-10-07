import { PathIcon, WarningIcon } from "@phosphor-icons/react";
import { narrative, parseDecisions, type DecisionRecord } from "@refs/protocol";

function Decision({ record }: { record: DecisionRecord }) {
  const alternatives = [...new Set([...record.alternativesConsidered, ...Object.keys(record.rejected)])];
  const fields = [
    { label: "Why", items: record.reason },
    { label: "Assumes", items: record.assumptions },
    { label: "Not taken", items: alternatives.map((name) => record.rejected[name] ? `${name} — ${record.rejected[name]}` : name) },
    { label: "Touches", items: record.affectedComponents },
    { label: "Evidence", items: record.evidence },
    { label: "Supersedes", items: record.supersedes },
  ].filter((field) => field.items.length > 0);
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <h3 className="m-0 text-sm font-semibold">{record.decision}</h3>
      <dl className="m-0 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[6.5rem_minmax(0,1fr)]">
        {fields.map(({ label, items }) => (
          <div key={label} className="contents">
            <dt className="text-kumo-subtle max-sm:-mb-2">{label}</dt>
            <dd className="m-0 min-w-0">
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {items.map((item, index) => <li key={index}>{item}</li>)}
              </ul>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function CommitReasoning({ message, hash }: { message: string; hash: string }) {
  const story = narrative(message);
  const { decisions, problems } = parseDecisions(message, hash);
  if (!story && decisions.length === 0 && problems.length === 0) {
    return <p className="m-0 mt-2 text-xs text-kumo-subtle">No reasoning recorded.</p>;
  }
  const preview = decisions[0]?.decision ?? (problems.length === 0 ? story.split(/\r?\n/)[0] : "A decision record could not be read.");
  return (
    <details className="group mt-2 min-w-0 text-sm">
      <summary className="cursor-pointer rounded text-kumo-subtle hover:text-kumo-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kumo-brand">
        <span className="inline-flex max-w-full items-center gap-1.5 align-middle">
          <PathIcon className="shrink-0" aria-hidden="true" />
          <span className="min-w-0 wrap-anywhere font-medium text-kumo-default">Reasoning{decisions.length > 0 ? ` · ${decisions.length} ${decisions.length === 1 ? "decision" : "decisions"}` : ""}</span>
        </span>
        <span className="mt-1 block truncate text-kumo-subtle group-open:hidden">{preview}</span>
      </summary>
      <div className="mt-3 flex min-w-0 flex-col gap-5 border-t border-kumo-hairline pt-4 wrap-anywhere">
        {story && <p className="m-0 max-w-[72ch] leading-relaxed whitespace-pre-line text-kumo-strong">{story}</p>}
        {problems.map((problem, index) => (
          <p key={index} className="m-0 flex items-start gap-1.5 text-kumo-warning">
            <WarningIcon className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>A decision record here could not be read. {problem.message}</span>
          </p>
        ))}
        {decisions.map((record, index) => <Decision key={`${record.decisionId}-${index}`} record={record} />)}
      </div>
    </details>
  );
}
