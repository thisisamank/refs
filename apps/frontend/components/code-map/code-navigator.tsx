import type { CodeChange, CodeGraph } from "@refs/backend/contract";
import { Button, Input, Tabs, cn } from "@refs/design-system";
import { ArrowUUpLeftIcon, ArrowUUpRightIcon, ArrowsInIcon, ArrowsOutIcon, CaretDownIcon, CaretUpIcon } from "@refs/design-system/icons";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChangesPanel } from "./changes-panel";
import { CodeCard, type CardNotes } from "./code-card";
import { useFillHeight } from "./fill";
import { layoutMap } from "./layout";
import { MapView, type FocusRequest } from "./map-view";
import { CodeModel } from "./model";
import { useFileSources } from "./sources";
import { TraceLine } from "./trace-line";

interface Step {
  readonly id: string;
  readonly via: number | null;
}

interface Trace {
  readonly steps: readonly Step[];
  readonly active: number;
}

const MAX_HISTORY = 100;
const NO_FILES: ReadonlyMap<string, string> = new Map();
const SVG = "http://www.w3.org/2000/svg";

function shape(name: string, attributes: Record<string, string | number>): SVGElement {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}
const SEARCH_RESULTS = 8;

export interface CodeNavigatorProps {
  readonly graph: CodeGraph;
  readonly repo: string;
  /** A pull request's changes. With them, the navigator marks the changed code and steps through it. */
  readonly changes?: readonly CodeChange[];
  /** Review comments on lines, on a pull request. */
  readonly notes?: CardNotes;
}

/**
 * The code navigator: a map of the commit on top and a trace below. Following a name in a card adds its
 * definition as the next card, so the reader builds a storyline without jumping around the code.
 */
export function CodeNavigator({ graph, repo, changes, notes }: CodeNavigatorProps) {
  const review = changes !== undefined;
  const model = useMemo(() => new CodeModel(graph, changes), [graph, changes]);
  const boxes = useMemo(() => layoutMap(model), [model]);
  const sources = useFileSources(repo, graph.commit, NO_FILES);
  const start = useMemo(() => (review ? (model.changedSymbols[0] ?? model.entryPoint()) : model.entryPoint()), [model, review]);

  const [trace, setTrace] = useState<Trace>(() => ({ steps: start ? [{ id: start, via: null }] : [], active: 0 }));
  const history = useRef<{ list: Trace[]; at: number }>({ list: [trace], at: 0 });
  const [fold, setFold] = useState(true);
  const [maxed, setMaxed] = useState(false);
  const [trayHeight, setTrayHeight] = useState<number | null>(null);
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  const [changesOpen, setChangesOpen] = useState(true);
  const [visited, setVisited] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState("");
  const root = useFillHeight<HTMLDivElement>();
  const canvas = useRef<HTMLDivElement>(null);
  const tray = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const links = useRef<SVGSVGElement>(null);
  const beam = useRef<SVGSVGElement>(null);
  const frame = useRef(0);

  useEffect(() => {
    if (matchMedia("(max-width: 767px)").matches) setChangesOpen(false);
  }, []);

  const record = useCallback((next: Trace) => {
    const past = history.current;
    const list = [...past.list.slice(0, past.at + 1), next].slice(-MAX_HISTORY);
    history.current = { list, at: list.length - 1 };
    setTrace(next);
  }, []);
  const locate = useCallback((id: string, minScale = 0.8) => setFocus({ id, minScale, nonce: Date.now() }), []);

  const latest = useRef(trace);
  latest.current = trace;
  const follow = useCallback((index: number, line: number, to: string) => {
    const steps = [...latest.current.steps.slice(0, index), { id: latest.current.steps[index].id, via: line }, { id: to, via: null }];
    record({ steps, active: steps.length - 1 });
  }, [record]);
  const select = useCallback((index: number, show: boolean) => {
    const step = latest.current.steps[index];
    if (!step) return;
    setTrace({ ...latest.current, active: index });
    if (show) locate(step.id);
  }, [locate]);
  const fromCaller = useCallback((index: number, caller: string) => record({ steps: [{ id: caller, via: null }, ...latest.current.steps.slice(index)], active: 0 }), [record]);
  const close = useCallback((index: number) => {
    const steps = latest.current.steps.filter((_, at) => at !== index).map((step, at, all) => (at === all.length - 1 ? { ...step, via: null } : step));
    record({ steps, active: Math.min(steps.length - 1, Math.max(0, latest.current.active - (index <= latest.current.active ? 1 : 0))) });
  }, [record]);
  const begin = useCallback((id: string, show: boolean) => {
    record({ steps: [{ id, via: null }], active: 0 });
    if (show) locate(id);
  }, [locate, record]);

  const current = trace.steps[trace.active]?.id ?? null;
  const changeIndex = current ? model.changedSymbols.indexOf(current) : -1;
  const goToChange = useCallback((id: string) => {
    setVisited((seen) => new Set(seen).add(id));
    const index = trace.steps.findIndex((step) => step.id === id);
    if (index >= 0) select(index, true);
    else begin(id, true);
  }, [begin, select, trace.steps]);
  const stepChange = useCallback((direction: 1 | -1) => {
    const list = model.changedSymbols;
    if (!list.length) return;
    const next = changeIndex < 0 ? (direction > 0 ? 0 : list.length - 1) : (changeIndex + direction + list.length) % list.length;
    goToChange(list[next]);
  }, [changeIndex, goToChange, model.changedSymbols]);
  const travel = (direction: 1 | -1) => {
    const past = history.current;
    const at = past.at + direction;
    if (at < 0 || at >= past.list.length) return;
    history.current = { ...past, at };
    setTrace(past.list[at]);
  };

  const onSymbol = useCallback((id: string) => {
    const index = trace.steps.findIndex((step) => step.id === id);
    if (index >= 0) select(index, false);
    else begin(id, false);
  }, [begin, select, trace.steps]);

  const drawBeam = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const svg = beam.current;
      const box = root.current?.getBoundingClientRect();
      if (!svg || !box) return;
      const id = trace.steps[trace.active]?.id;
      const node = id && !maxed ? (canvas.current?.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`) ?? null) : null;
      const card = content.current?.querySelector<HTMLElement>(`[data-card="${trace.active}"]`);
      const map = canvas.current?.getBoundingClientRect();
      const lane = tray.current?.getBoundingClientRect();
      if (!node || !card || !map || !lane || node.offsetParent === null) return void svg.replaceChildren();
      const from = node.getBoundingClientRect();
      const to = card.getBoundingClientRect();
      const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
      const x1 = clamp(from.left, map.left, map.right) - box.left;
      const x2 = clamp(from.right, map.left, map.right) - box.left;
      const y = clamp(from.bottom, map.top, map.bottom) - box.top;
      const cx1 = clamp(to.left, lane.left, lane.right) - box.left;
      const cx2 = clamp(to.right, lane.left, lane.right) - box.left;
      const cy = to.top - box.top;
      if (cx2 - cx1 < 4) return void svg.replaceChildren();
      svg.replaceChildren(
        shape("path", { d: `M${x1},${y} L${cx1},${cy} L${cx2},${cy} L${x2},${y} Z`, fill: "color-mix(in oklab, var(--porcelain) 6%, transparent)" }),
        ...[[x1, cx1], [x2, cx2]].map(([ax, bx]) => shape("line", { x1: ax, y1: y, x2: bx, y2: cy, stroke: "var(--porcelain)", "stroke-opacity": 0.45, "stroke-dasharray": "3 4" })),
      );
    });
  }, [maxed, trace]);

  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** The beam hides while the map moves and comes back once it rests, so zooming does not measure the page on every step. */
  const onMapMove = useCallback(() => {
    beam.current?.replaceChildren();
    clearTimeout(settle.current);
    settle.current = setTimeout(drawBeam, 140);
  }, [drawBeam]);

  const drawLinks = useCallback(() => {
    const svg = links.current;
    const holder = content.current;
    if (!svg || !holder) return;
    const base = holder.getBoundingClientRect();
    const shapes: SVGElement[] = [];
    for (let index = 0; index < trace.steps.length - 1; index++) {
      const card = holder.querySelector<HTMLElement>(`[data-card="${index}"]`);
      const next = holder.querySelector<HTMLElement>(`[data-card="${index + 1}"]`);
      if (!card || !next) continue;
      const body = card.querySelector<HTMLElement>(".code-view")!.getBoundingClientRect();
      const lead = card.querySelector<HTMLElement>(".code-map-ref[data-next]")?.closest<HTMLElement>("[data-line]");
      const rect = card.getBoundingClientRect();
      const head = next.firstElementChild!.getBoundingClientRect();
      const y1 = Math.max(body.top + 8, Math.min(body.bottom - 8, lead ? lead.getBoundingClientRect().top + lead.offsetHeight / 2 : body.top + 20)) - base.top;
      const x1 = rect.right - base.left;
      const x2 = head.left - base.left;
      const y2 = head.top + head.height / 2 - base.top;
      shapes.push(shape("path", { d: `M${x1},${y1} C${x1 + 44},${y1} ${x2 - 44},${y2} ${x2 - 6},${y2}`, fill: "none", stroke: "var(--porcelain)", "stroke-width": 3, "stroke-linecap": "round" }));
      shapes.push(shape("circle", { cx: x1, cy: y1, r: 4, fill: "var(--panel)", stroke: "var(--porcelain)", "stroke-width": 2 }));
    }
    svg.setAttribute("width", String(holder.scrollWidth));
    svg.setAttribute("height", String(holder.scrollHeight));
    svg.replaceChildren(...shapes);
  }, [trace.steps]);

  const redraw = useCallback(() => {
    drawLinks();
    drawBeam();
  }, [drawBeam, drawLinks]);

  useLayoutEffect(() => {
    redraw();
    const card = content.current?.querySelector<HTMLElement>(`[data-card="${trace.active}"]`);
    const lane = tray.current;
    if (card && lane) {
      const last = trace.active === trace.steps.length - 1;
      const left = card.offsetLeft - Math.max(16, (lane.clientWidth - card.offsetWidth) * (last ? 0.9 : 0.5));
      lane.scrollTo({ left: Math.max(0, left), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
    const late = setTimeout(redraw, 450);
    return () => clearTimeout(late);
  }, [redraw, trace, fold, maxed, trayHeight]);
  useEffect(() => {
    const resize = new ResizeObserver(redraw);
    if (root.current) resize.observe(root.current);
    return () => resize.disconnect();
  }, [redraw]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (target && target !== document.body && !root.current?.contains(target)) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        travel(event.shiftKey ? 1 : -1);
      } else if (event.key === "]" && review) stepChange(1);
      else if (event.key === "[" && review) stepChange(-1);
      else if (event.key === "ArrowRight" && trace.active < trace.steps.length - 1) select(trace.active + 1, true);
      else if (event.key === "ArrowLeft" && trace.active > 0) select(trace.active - 1, true);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const traceIds = useMemo(() => trace.steps.map((step) => step.id), [trace.steps]);
  const resizing = useRef<{ y: number; height: number } | null>(null);
  const names = trace.steps.map((step) => model.qualifiedName(step.id));
  const results = useMemo(() => model.search(query, SEARCH_RESULTS), [model, query]);

  return (
    <div ref={root} className="relative flex flex-col overflow-hidden rounded-panel bg-panel shadow-card">
      {!maxed && (
        <MapView
          model={model}
          boxes={boxes}
          sources={sources}
          review={review}
          trace={traceIds}
          active={current}
          current={changeIndex >= 0 ? current : null}
          focus={focus}
          insetLeft={review && changesOpen ? 320 : 0}
          canvasRef={canvas}
          onSymbol={onSymbol}
          onMove={onMapMove}
          overlay={review && <ChangesPanel model={model} current={changeIndex >= 0 ? current : null} visited={visited} open={changesOpen} onOpenChange={setChangesOpen} onChange={goToChange} onFile={(path) => begin(`file:${path}`, true)} />}
        />
      )}
      {!maxed && (
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize the trace"
          className="relative h-2 shrink-0 cursor-ns-resize bg-ground shadow-[inset_0_1px_0_var(--hairline)] after:absolute after:top-[3px] after:left-1/2 after:h-[3px] after:w-9 after:-translate-x-1/2 after:rounded-full after:bg-line"
          onPointerDown={(event) => {
            resizing.current = { y: event.clientY, height: tray.current?.parentElement?.offsetHeight ?? 320 };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const from = resizing.current;
            const total = root.current?.offsetHeight ?? 800;
            if (from) setTrayHeight(Math.max(200, Math.min(total - 160, from.height - (event.clientY - from.y))));
          }}
          onPointerUp={() => (resizing.current = null)}
        />
      )}
      <section aria-label="Trace" className={cn("flex min-h-[12.5rem] flex-col bg-ground", maxed ? "flex-1" : "shrink-0")} style={maxed ? undefined : { height: trayHeight ?? "44%" }}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1.5">
          <span className="caption text-faint">Trace</span>
          <Button size="sm" variant="ghost" shape="square" aria-label="Back" icon={<ArrowUUpLeftIcon />} disabled={history.current.at <= 0} onClick={() => travel(-1)} />
          <Button size="sm" variant="ghost" shape="square" aria-label="Forward" icon={<ArrowUUpRightIcon />} disabled={history.current.at >= history.current.list.length - 1} onClick={() => travel(1)} />
          <TraceLine names={names} active={trace.active} onSelect={(index) => select(index, true)} />
          <span className="caption text-faint tabular-nums">{trace.steps.length ? `${trace.active + 1} of ${trace.steps.length}` : ""}</span>
          {trace.steps.length === 1 && <span className="caption hidden text-faint lg:inline">Select an underlined name to follow it</span>}
          <span className="flex-1" />
          {review && model.changedSymbols.length > 0 && (
            <span className="flex items-center gap-0.5 rounded-control px-1 shadow-[inset_0_0_0_1px_var(--hairline)]">
              <Button size="sm" variant="ghost" shape="square" aria-label="Previous change" title="Previous change ( [ )" icon={<CaretUpIcon />} onClick={() => stepChange(-1)} />
              <span className="caption min-w-24 text-center text-muted tabular-nums">{changeIndex >= 0 ? `Change ${changeIndex + 1} of ${model.changedSymbols.length}` : `${model.changedSymbols.length} changes`}</span>
              <Button size="sm" variant="ghost" shape="square" aria-label="Next change" title="Next change ( ] )" icon={<CaretDownIcon />} onClick={() => stepChange(1)} />
            </span>
          )}
          {review && (
            <Tabs
              variant="segmented"
              value={fold ? "diff" : "all"}
              onValueChange={(value) => setFold(value === "diff")}
              tabs={[
                { value: "diff", label: "Diff only" },
                { value: "all", label: "All code" },
              ]}
            />
          )}
          <div className="relative">
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Trace from a symbol" aria-label="Trace from a symbol" className="w-44" onKeyDown={(event) => {
              if (event.key === "Enter" && results[0]) {
                begin(results[0].id, true);
                setQuery("");
              }
              if (event.key === "Escape") setQuery("");
            }} />
            {results.length > 0 && (
              <div className="material-popup absolute top-full right-0 z-30 mt-1 w-72 rounded-panel p-1 shadow-surface">
                {results.map((symbol) => (
                  <button key={symbol.id} type="button" className="flex h-8 w-full min-w-0 cursor-pointer items-center gap-2 rounded-control px-2 text-left text-compact hover:bg-hover" onClick={() => (begin(symbol.id, true), setQuery(""))}>
                    <span className="truncate font-mono text-xs text-ink">{model.qualifiedName(symbol.id)}</span>
                    <span className="ml-auto truncate font-mono text-xs text-faint">{symbol.file}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <Button size="sm" icon={maxed ? <ArrowsInIcon /> : <ArrowsOutIcon />} onClick={() => setMaxed(!maxed)}>
            {maxed ? "Show the map" : "Focus"}
          </Button>
        </div>
        <div ref={tray} className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden" onScroll={drawBeam}>
          <div ref={content} className="relative flex h-full gap-14 px-4 pt-1 pb-4" style={{ width: `max(100%, calc(${trace.steps.length} * min(30rem, 86vw) + ${Math.max(0, trace.steps.length - 1) * 3.5 + 2}rem))` }}>
            <svg ref={links} aria-hidden className="pointer-events-none absolute top-0 left-0 z-10 overflow-visible" />
            {trace.steps.map((step, index) => (
              <CodeCard
                key={`${index}:${step.id}`}
                model={model}
                index={index}
                id={step.id}
                via={step.via}
                next={trace.steps[index + 1]?.id ?? null}
                active={index === trace.active}
                sources={sources}
                commit={graph.commit}
                fold={review && fold}
                onFollow={follow}
                onSelect={select}
                onCaller={fromCaller}
                onScroll={redraw}
                onClose={close}
                notes={notes}
              />
            ))}
          </div>
        </div>
      </section>
      <svg ref={beam} aria-hidden className="pointer-events-none absolute inset-0 z-20 size-full overflow-visible" />
    </div>
  );
}
