import { WarningCircleIcon } from "@refs/design-system/icons";
import type { DecisionRecord } from "@refs/protocol";

export interface DecisionPicks {
  readonly challenge: (assumption: string) => void;
  readonly takePath: (name: string) => void;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h4 className="caption m-0 text-faint">{title}</h4>
      {children}
    </section>
  );
}

function Pick({ label, onPick }: { label: string; onPick: () => void }) {
  return (
    <button type="button" onClick={onPick} className="shrink-0 cursor-pointer rounded-control text-compact text-accent-text opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent-hover max-sm:opacity-100">
      {label}
    </button>
  );
}

function basename(path: string): string {
  return path.split("/").filter(Boolean).pop() ?? path;
}

export function DecisionView({ record, picks, muted = false }: { record: DecisionRecord; picks?: DecisionPicks; muted?: boolean }) {
  const notTaken = [...new Set([...record.alternativesConsidered, ...Object.keys(record.rejected)])];

  return (
    <div className="flex min-w-0 flex-col gap-5 wrap-anywhere">
      <p className={`m-0 max-w-[60ch] text-headline leading-snug font-semibold text-balance ${muted ? "text-muted line-through decoration-1" : "text-ink"}`}>{record.decision}</p>

      {record.reason.length > 0 && (
        <Section title="Why">
          <ul className="m-0 flex max-w-[70ch] list-none flex-col gap-1.5 p-0 text-compact leading-relaxed">
            {record.reason.map((reason) => (
              <li key={reason} className="flex gap-2.5">
                <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-current opacity-50" />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {record.toReverse && (
        <Section title="If this changes later">
          <p className="m-0 max-w-[70ch] text-compact leading-relaxed">{record.toReverse}</p>
        </Section>
      )}

      {notTaken.length > 0 && (
        <Section title="Paths considered">
          <ol className="m-0 flex max-w-[70ch] list-none flex-col p-0 text-sm">
            <li className="relative flex items-center gap-3 pb-3">
              <span aria-hidden="true" className="relative z-1 size-2.5 shrink-0 rounded-full bg-accent-hover ring-4 ring-panel" />
              <span className="font-medium">Chosen</span>
              <span aria-hidden="true" className="absolute top-3 bottom-0 left-[4.5px] w-px bg-line" />
            </li>
            {notTaken.map((name, index) => (
              <li key={name} className="group relative flex items-start gap-3 pb-3 last:pb-0">
                <span aria-hidden="true" className="relative z-1 mt-1 size-2.5 shrink-0 rounded-full shadow-[inset_0_0_0_1px_var(--line)] bg-panel" />
                <span aria-hidden="true" className={`absolute top-0 left-[4.5px] w-px bg-line ${index < notTaken.length - 1 ? "bottom-0" : "h-2"}`} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-ink">{name}</span>
                  {record.rejected[name] && <span className="text-muted">{record.rejected[name]}</span>}
                </span>
                {picks && <Pick label="Take this path" onPick={() => picks.takePath(name)} />}
              </li>
            ))}
          </ol>
        </Section>
      )}

      {record.assumptions.length > 0 && (
        <Section title="Assumes">
          <ul className="m-0 flex max-w-[70ch] list-none flex-col gap-1.5 p-0 text-compact leading-relaxed">
            {record.assumptions.map((assumption) => (
              <li key={assumption} className="group flex items-start gap-2.5">
                <WarningCircleIcon size={16} className="mt-0.5 shrink-0 text-caution" aria-hidden="true" />
                <span className="min-w-0 flex-1">{assumption}</span>
                {picks && <Pick label="Challenge" onPick={() => picks.challenge(assumption)} />}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {record.affectedComponents.length > 0 && (
        <Section title="Touches">
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {record.affectedComponents.map((path) => (
              <li key={path}>
                <code title={path} className="rounded-chip bg-sunken px-1.5 py-0.5 shadow-[inset_0_0_0_1px_var(--hairline)] font-mono text-xs text-muted">
                  {basename(path)}
                </code>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {record.evidence.length > 0 && (
        <details className="group/evidence text-compact">
          <summary className="w-fit cursor-pointer rounded text-xs font-medium text-muted select-none hover:text-ink focus-visible:outline-2 focus-visible:outline-accent-hover">
            Evidence · {record.evidence.length}
          </summary>
          <ul className="m-0 mt-2 flex max-w-[70ch] list-none flex-col gap-1 p-0 text-muted">
            {record.evidence.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}
