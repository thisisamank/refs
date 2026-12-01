import { cn } from "@refs/design-system";
import { CaretDownIcon, CaretUpIcon, CheckIcon } from "@refs/design-system/icons";
import type { CodeModel, LineDiff } from "./model";

function Counts({ diff }: { diff: LineDiff }) {
  return (
    <span className="flex shrink-0 gap-1.5 font-mono text-xs tabular-nums">
      {diff.added > 0 && <span className="text-success">+{diff.added}</span>}
      {diff.removed > 0 && <span className="text-danger">−{diff.removed}</span>}
    </span>
  );
}

/** Every file a pull request changed, with the declarations it changed in each. A row takes the reader to that change. */
export function ChangesPanel({ model, current, visited, open, onOpenChange, onChange, onFile }: { model: CodeModel; current: string | null; visited: ReadonlySet<string>; open: boolean; onOpenChange: (open: boolean) => void; onChange: (id: string) => void; onFile: (path: string) => void }) {
  const byFile = new Map<string, string[]>();
  for (const id of model.changedSymbols) {
    const file = model.symbol(id)!.file;
    byFile.set(file, [...(byFile.get(file) ?? []), id]);
  }
  const files = model.changes();
  const total = files.reduce((sum, file) => ({ added: sum.added + file.additions, removed: sum.removed + file.deletions }), { added: 0, removed: 0 });
  return (
    <aside data-map-chrome aria-label="Changes" className={cn("material-popup absolute top-16 left-3 z-10 flex w-[min(19rem,calc(100%-1.5rem))] flex-col overflow-hidden rounded-panel shadow-surface", open && "bottom-3")}>
      <button type="button" className="flex h-10 shrink-0 cursor-pointer items-center gap-2 px-3 text-left text-compact font-medium hover:bg-hover" aria-expanded={open} onClick={() => onOpenChange(!open)}>
        Changes
        <span className="caption truncate text-faint">
          {model.changedSymbols.length} {model.changedSymbols.length === 1 ? "block" : "blocks"} · {files.length} {files.length === 1 ? "file" : "files"}
        </span>
        <span className="ml-auto" />
        <Counts diff={total} />
        {open ? <CaretUpIcon size={14} className="text-faint" /> : <CaretDownIcon size={14} className="text-faint" />}
      </button>
      {open && (
        <div className="min-h-0 flex-1 overflow-y-auto p-1 shadow-[inset_0_1px_0_var(--hairline)]">
          {files.map((file) => {
            const symbols = byFile.get(file.path) ?? [];
            const slash = file.path.lastIndexOf("/");
            const mapped = model.parent(`file:${file.path}`) !== null;
            return (
              <div key={file.path} className="mt-1 first:mt-0">
                <button type="button" disabled={!mapped} className="flex h-7 w-full min-w-0 cursor-pointer items-center gap-2 rounded-control px-2 text-left font-mono text-xs hover:bg-hover disabled:cursor-default disabled:hover:bg-transparent" onClick={() => onFile(file.path)} title={mapped ? file.path : `${file.path} is not in the map`}>
                  <span className="min-w-0 truncate">
                    <span className="text-faint">{file.path.slice(0, slash + 1)}</span>
                    <span className={mapped ? "text-ink" : "text-muted"}>{file.path.slice(slash + 1)}</span>
                  </span>
                  <span className="ml-auto" />
                  {file.status === "deleted" && <span className="caption text-faint">Deleted</span>}
                  <Counts diff={{ added: file.additions, removed: file.deletions }} />
                </button>
                {symbols.map((id) => (
                  <button key={id} type="button" aria-current={id === current ? "true" : undefined} className={cn("flex h-7 w-full min-w-0 cursor-pointer items-center gap-2 rounded-control pr-2 pl-5 text-left font-mono text-xs text-muted hover:bg-hover hover:text-ink", id === current && "bg-control font-medium text-ink shadow-control hover:bg-control")} onClick={() => onChange(id)}>
                    <span className="min-w-0 truncate">{model.qualifiedName(id)}</span>
                    <span className="ml-auto" />
                    {visited.has(id) && id !== current && <CheckIcon size={12} className="shrink-0 text-faint" aria-label="Visited" />}
                    <Counts diff={model.diff(id)} />
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
