import { Badge, Button, Shimmer, cn } from "@refs/design-system";
import { ChatCircleIcon, XIcon } from "@refs/design-system/icons";
import { Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { CodeToken } from "../highlight";
import type { CardLine, CodeModel } from "./model";
import { useFileHighlight, type FileSources } from "./sources";

const NAME = /(#?[A-Za-z_$][\w$]*)/;

export interface CardProps {
  readonly model: CodeModel;
  readonly index: number;
  readonly id: string;
  /** The head line that leads to the next card, when the reader chose it. */
  readonly via: number | null;
  readonly next: string | null;
  readonly active: boolean;
  readonly sources: FileSources;
  readonly commit: string;
  readonly fold: boolean;
  readonly onFollow: (index: number, line: number, to: string) => void;
  readonly onSelect: (index: number, locate: boolean) => void;
  readonly onCaller: (index: number, caller: string) => void;
  readonly onScroll: () => void;
  readonly onClose: (index: number) => void;
  readonly notes?: CardNotes;
}

/** Review comments in cards: the threads under a head line, and the form to start one. */
export interface CardNotes {
  threadsAt(path: string, line: number): readonly ReactNode[];
  composer(path: string, line: number, close: () => void): ReactNode;
}

/** One step of a trace: a declaration's code or a whole file, with each name it can follow as a link to the next step. */
export const CodeCard = memo(function CodeCard({ model, index, id, via, next, active, sources, commit, fold, onFollow, onSelect, onCaller, onScroll, onClose, notes }: CardProps) {
  const [composing, setComposing] = useState<number | null>(null);
  useEffect(() => setComposing(null), [notes]);
  const reviewable = notes && model.span(id) && model.change(model.span(id)!.file)?.status !== "deleted" && model.change(model.span(id)!.file) ? notes : undefined;
  const symbol = model.span(id)!;
  const source = sources.lines(symbol.file);
  const request = sources.request;
  useEffect(() => request([symbol.file]), [request, symbol.file]);
  const tokens = useFileHighlight(commit, symbol.file, source);
  const lines = useMemo(() => model.cardLines(id, source, fold), [model, id, source, fold]);
  const follow = useMemo(() => model.followable(id), [model, id]);
  const nextName = next ? model.symbol(next)?.name : undefined;
  const lead = via ?? (nextName ? firstMention(lines, nextName) : null);
  const body = useRef<HTMLDivElement>(null);
  const diff = model.diff(id);
  const status = model.status(id);
  const callers = useMemo(() => model.callers(id).slice(0, 6), [model, id]);

  useLayoutEffect(() => {
    const element = body.current;
    if (!element) return;
    const target = element.querySelector<HTMLElement>(lead !== null ? `[data-line="${lead}"]` : "[data-change]");
    if (target) element.scrollTop = Math.max(0, target.offsetTop - element.clientHeight * 0.35);
  }, [lead, lines.length]);

  const path = symbol.file.split("/");
  const name = path.pop();
  return (
    <article data-card={index} aria-current={active ? "step" : undefined} className={cn("flex h-full min-w-0 flex-1 basis-0 flex-col overflow-hidden rounded-panel bg-panel shadow-card", active && "shadow-[0_0_0_1px_var(--line),0_0_0_4px_color-mix(in_oklab,var(--porcelain)_14%,transparent)]")} onClick={() => !active && onSelect(index, false)}>
      <div className="flex h-10 shrink-0 items-center shadow-[inset_0_-1px_0_var(--hairline)]">
      <button type="button" className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 pl-3 text-left hover:bg-hover" onClick={(event) => (event.stopPropagation(), onSelect(index, true))} aria-label={`Step ${index + 1}: ${model.qualifiedName(id)}. Show it on the map.`}>
        <span aria-hidden className={cn("grid size-5 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums", active ? "shadow-[inset_0_0_0_3.5px_var(--porcelain)]" : "shadow-[inset_0_0_0_2px_var(--porcelain)]")}>
          {index + 1}
        </span>
        <Badge>{model.kind(id)}</Badge>
        <span className="shrink-0 font-mono text-compact font-medium text-ink">{model.qualifiedName(id)}</span>
        <span className="min-w-0 truncate font-mono text-xs text-faint">
          {path.length ? `${path.join("/")}/` : ""}
          {name}
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-1.5">
          {status === "added" && <Badge>New</Badge>}
          {status === "changed" && <Badge>Changed</Badge>}
          {(diff.added > 0 || diff.removed > 0) && (
            <span className="font-mono text-xs tabular-nums">
              {diff.added > 0 && <span className="text-success">+{diff.added}</span>} {diff.removed > 0 && <span className="text-danger">−{diff.removed}</span>}
            </span>
          )}
        </span>
      </button>
      <Button size="sm" variant="ghost" shape="square" className="hit-area mx-1.5" aria-label={`Close ${model.qualifiedName(id)}`} title="Close this card" icon={<XIcon />} onClick={(event) => (event.stopPropagation(), onClose(index))} />
      </div>
      <div
        ref={body}
        className="code-view min-h-0 flex-1 overflow-auto py-2"
        onScroll={onScroll}
        onPointerOver={(event) => {
          const to = (event.target as HTMLElement).closest<HTMLElement>(".code-map-ref")?.dataset.to;
          const file = to && model.symbol(to)?.file;
          if (file) sources.request([file]);
        }}
      >
        {!source && !sources.failed(symbol.file) && (
          <div className="flex flex-col gap-2 px-4 py-2">
            {["w-3/4", "w-1/2", "w-5/6", "w-2/5", "w-2/3"].map((width) => (
              <Shimmer key={width} className={cn("h-3", width)} />
            ))}
          </div>
        )}
        {sources.failed(symbol.file) && <p className="px-4 py-2 text-compact text-muted">This file could not be read. Open it from the Code tab.</p>}
        {lines.map((line, row) => (
          <Fragment key={row}>
            <Line line={line} tokens={line.kind === "line" ? tokens?.[line.number - 1] : undefined} follow={follow} lead={line.kind === "line" && line.number === lead} nextName={nextName} onFollow={(to) => line.kind === "line" && onFollow(index, line.number, to)} onComment={reviewable && line.kind === "line" ? () => setComposing(line.number) : undefined} />
            {reviewable && line.kind === "line" && <LineNotes notes={reviewable} path={symbol.file} line={line.number} composing={composing === line.number} onClose={() => setComposing(null)} />}
          </Fragment>
        ))}
      </div>
      {callers.length > 0 && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 px-3 py-2 text-xs text-faint shadow-[inset_0_1px_0_var(--hairline)]">
          <span className="caption">Used by</span>
          {callers.map((caller) => (
            <button key={caller} type="button" className="h-5 cursor-pointer rounded-chip bg-hover px-1.5 font-mono text-xs text-muted hover:bg-control-hover hover:text-ink" onClick={(event) => (event.stopPropagation(), onCaller(index, caller))} title={`Trace from ${model.qualifiedName(caller)} in ${model.symbol(caller)?.file}`}>
              {callerLabel(model, caller, callers)}
            </button>
          ))}
        </div>
      )}
    </article>
  );
});

function callerLabel(model: CodeModel, caller: string, all: readonly string[]): string {
  const name = model.qualifiedName(caller);
  if (all.filter((other) => model.qualifiedName(other) === name).length < 2) return name;
  return `${name} · ${model.symbol(caller)?.file.split("/").pop()}`;
}

function firstMention(lines: readonly CardLine[], name: string): number | null {
  const pattern = new RegExp(`(^|[^\\w$#])${name.replace(/[$#]/g, "\\$&")}([^\\w$]|$)`);
  const found = lines.slice(1).find((line) => line.kind === "line" && pattern.test(line.text)) ?? lines.find((line) => line.kind === "line" && pattern.test(line.text));
  return found && found.kind === "line" ? found.number : null;
}

function LineNotes({ notes, path, line, composing, onClose }: { notes: CardNotes; path: string; line: number; composing: boolean; onClose: () => void }) {
  const threads = notes.threadsAt(path, line);
  if (!threads.length && !composing) return null;
  return (
    <div className="sticky left-0 flex w-[min(100%,40rem)] flex-col gap-3 bg-raised px-3 py-3 font-sans whitespace-normal shadow-[inset_0_1px_0_var(--hairline),inset_0_-1px_0_var(--hairline)]">
      {threads}
      {composing && notes.composer(path, line, onClose)}
    </div>
  );
}

interface LineProps {
  readonly line: CardLine;
  readonly tokens: readonly CodeToken[] | undefined;
  readonly follow: ReadonlyMap<string, string>;
  readonly lead: boolean;
  readonly nextName: string | undefined;
  readonly onFollow: (to: string) => void;
  readonly onComment?: () => void;
}

function Line({ line, tokens, follow, lead, nextName, onFollow, onComment }: LineProps) {
  if (line.kind === "fold") {
    return (
      <div className="caption flex h-7 items-center bg-sunken px-4 text-faint shadow-[inset_0_1px_0_var(--hairline),inset_0_-1px_0_var(--hairline)]">
        {line.count} unchanged {line.count === 1 ? "line" : "lines"}
      </div>
    );
  }
  const removed = line.kind === "removed";
  const added = line.kind === "line" && line.added;
  return (
    <div data-line={line.kind === "line" ? line.number : undefined} data-change={removed || added || undefined} className={cn("flex min-w-max", added && "bg-success-tint", removed && "bg-danger-tint", lead && "bg-hover shadow-[inset_2px_0_0_var(--porcelain)]")}>
      {onComment && line.kind === "line" ? (
        <button type="button" className="line-number group/number relative shrink-0 cursor-pointer select-none hover:text-ink" title={`Comment on line ${line.number}`} aria-label={`Comment on line ${line.number}`} onClick={(event) => (event.stopPropagation(), onComment())}>
          <ChatCircleIcon size={12} className="absolute top-1/2 left-1.5 hidden -translate-y-1/2 text-accent-text group-hover/number:block" aria-hidden />
          {line.number}
        </button>
      ) : (
        <span className="line-number shrink-0 select-none">{line.kind === "line" ? line.number : ""}</span>
      )}
      <span aria-hidden className={cn("w-4 shrink-0 select-none", added ? "text-success" : removed ? "text-danger" : "text-faint")}>
        {added ? "+" : removed ? "−" : ""}
      </span>
      <span className={cn("line pl-0", removed && "line-through decoration-[color-mix(in_oklab,var(--danger)_55%,transparent)]")}>{removed ? line.text || " " : code(line.text, tokens, follow, lead ? nextName : undefined, onFollow)}</span>
    </div>
  );
}

/** A line's text in its token colours, with every name the card can follow made into a link. */
function code(text: string, tokens: readonly CodeToken[] | undefined, follow: ReadonlyMap<string, string>, next: string | undefined, onFollow: (to: string) => void): ReactNode {
  const runs = tokens ?? [{ text }];
  return runs.map((token, tokenIndex) =>
    token.text.split(NAME).map((part, partIndex) => {
      const key = `${tokenIndex}:${partIndex}`;
      const target = partIndex % 2 === 1 ? follow.get(part) : undefined;
      const style = token.light || token.dark ? { ["--token-light" as string]: token.light, ["--token-dark" as string]: token.dark } : undefined;
      if (!target) return part ? <span key={key} style={style}>{part}</span> : null;
      return (
        <button key={key} type="button" style={style} data-next={part === next || undefined} data-to={target} className="code-map-ref" onClick={(event) => (event.stopPropagation(), onFollow(target))}>
          {part}
        </button>
      );
    }),
  );
}
