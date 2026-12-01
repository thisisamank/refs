import { Button, Shimmer, Tabs, cn } from "@refs/design-system";
import { FrameCornersIcon, MinusIcon, PlusIcon } from "@refs/design-system/icons";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { CODE_TOP, LINE_HEIGHT, codeLineCount, type Box } from "./layout";
import type { CodeModel, DiffStatus, NodeId, NodeKind } from "./model";
import type { FileSources } from "./sources";

export type Level = "architecture" | "package" | "module" | "code";

const LEVELS: readonly { value: Level; label: string }[] = [
  { value: "architecture", label: "Architecture" },
  { value: "package", label: "Package" },
  { value: "module", label: "Module" },
  { value: "code", label: "Code" },
];
const LEVEL_SCALE: Record<Exclude<Level, "architecture">, number> = { package: 0.3, module: 0.6, code: 1 };
const MIN_SCALE = 0.004;
const MAX_SCALE = 3;
const MAX_CODE_BLOCKS = 80;
/** Labels that keep their size on screen are resized only when the zoom moves this much, so zooming stays smooth. */
const INVERSE_STEP = 0.2;
/** Labels and code fill in once the map has rested this long, so a zoom moves only one layer. */
const SETTLE_MS = 120;
const PLACEHOLDER_WIDTHS = ["w-3/4", "w-1/2", "w-5/6", "w-2/5", "w-2/3", "w-3/5"];

export function levelAt(scale: number): Level {
  return scale < 0.2 ? "architecture" : scale < 0.42 ? "package" : scale < 0.78 ? "module" : "code";
}

/** A request to bring a block into view. A new `nonce` repeats the request for the same block. */
export interface FocusRequest {
  readonly id: NodeId;
  readonly minScale?: number;
  readonly nonce: number;
}

interface View {
  scale: number;
  tx: number;
  ty: number;
}

export interface MapViewProps {
  readonly model: CodeModel;
  readonly boxes: ReadonlyMap<NodeId, Box>;
  readonly sources: FileSources;
  readonly review: boolean;
  readonly trace: readonly string[];
  readonly active: string | null;
  readonly current: string | null;
  readonly focus: FocusRequest | null;
  /** Room on the leading side that a panel covers, so fitting leaves it clear. */
  readonly insetLeft: number;
  readonly canvasRef: RefObject<HTMLDivElement | null>;
  readonly onSymbol: (id: string) => void;
  readonly onMove: () => void;
  readonly overlay?: ReactNode;
}

/** The map: every block of the commit on one canvas. Zooming changes the level of detail, from folders down to the code. */
export function MapView({ model, boxes, sources, review, trace, active, current, focus, insetLeft, canvasRef, onSymbol, onMove, overlay }: MapViewProps) {
  const world = useRef<HTMLDivElement>(null);
  const view = useRef<View>({ scale: 1, tx: 0, ty: 0 });
  const [level, setLevel] = useState<Level>("architecture");
  const [visible, setVisible] = useState<ReadonlySet<NodeId>>(new Set());
  const frame = useRef(0);
  const rest = useRef(0);
  const [settling, setSettling] = useState(false);
  const inverse = useRef(1);
  const shownLevel = useRef<Level | null>(null);
  const root = boxes.get("root")!;

  const labels = useRef<LabelLayer>({});
  const candidates = useMemo(() => labelCandidates(model, boxes, review), [model, boxes, review]);
  const leaves = useMemo(() => [...boxes].filter(([id]) => model.symbol(id) && !model.kids(id).length), [boxes, model]);
  const size = useRef({ width: 0, height: 0 });
  const bounds = useRef<DOMRect | null>(null);
  /** Until the reader pans or zooms, the map keeps fitting itself as its frame changes size. */
  const touched = useRef(false);
  const measureVisible = useCallback(() => {
    const { width, height } = size.current;
    labels.current.set?.(placeLabels(candidates, view.current, width, height));
    if (!width || levelAt(view.current.scale) !== "code") return setVisible((was) => (was.size ? new Set() : was));
    const { scale, tx, ty } = view.current;
    const x0 = -tx / scale;
    const y0 = -ty / scale;
    const x1 = x0 + width / scale;
    const y1 = y0 + height / scale;
    const seen = new Set<NodeId>();
    for (const [id, box] of leaves) {
      if (seen.size >= MAX_CODE_BLOCKS) break;
      if (box.x < x1 && box.x + box.w > x0 && box.y < y1 && box.y + box.h > y0) seen.add(id);
    }
    setVisible((was) => (was.size === seen.size && [...seen].every((id) => was.has(id)) ? was : seen));
    sources.request([...new Set([...seen].map((id) => model.symbol(id)!.file))]);
  }, [canvasRef, candidates, leaves, model, sources]);

  const apply = useCallback(
    (animate: boolean) => {
      const element = world.current;
      if (!element) return;
      const { scale, tx, ty } = view.current;
      const animated = animate && !matchMedia("(prefers-reduced-motion: reduce)").matches;
      element.style.transition = animated ? "transform 380ms var(--ease-out)" : "none";
      clearTimeout(rest.current);
      if (animated) {
        element.style.willChange = "transform";
        setSettling(true);
        rest.current = window.setTimeout(() => {
          element.style.willChange = "auto";
          setSettling(false);
        }, 420);
      }
      element.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
      const next = levelAt(scale);
      if (next !== shownLevel.current || Math.abs(inverse.current * scale - 1) > INVERSE_STEP) {
        inverse.current = 1 / scale;
        shownLevel.current = next;
        element.style.setProperty("--inv", String(inverse.current));
        setLevel(next);
      }
      onMove();
      labels.current.hide?.();
      clearTimeout(frame.current);
      frame.current = window.setTimeout(measureVisible, animate ? 400 : SETTLE_MS);
    },
    [measureVisible, onMove],
  );

  const fit = useCallback(
    (animate: boolean) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const width = canvas.clientWidth - insetLeft;
      const scale = Math.max(MIN_SCALE, Math.min((width - 64) / root.w, (canvas.clientHeight - 88) / root.h, 1));
      view.current = { scale, tx: insetLeft + (width - root.w * scale) / 2, ty: (canvas.clientHeight - root.h * scale) / 2 + 20 };
      apply(animate);
    },
    [apply, canvasRef, insetLeft, root],
  );

  const zoomTo = useCallback(
    (id: NodeId, minScale = 0) => {
      touched.current = true;
      const canvas = canvasRef.current;
      const box = boxes.get(id);
      if (!canvas || !box) return;
      const width = canvas.clientWidth - insetLeft;
      const scale = Math.min(MAX_SCALE, Math.max(minScale, Math.min((width - 80) / box.w, (canvas.clientHeight - 96) / box.h, 1.1)));
      const shownHeight = Math.min(box.h, (canvas.clientHeight - 96) / scale);
      view.current = { scale, tx: insetLeft + width / 2 - (box.x + box.w / 2) * scale, ty: canvas.clientHeight / 2 - (box.y + shownHeight / 2) * scale + 20 };
      apply(true);
    },
    [apply, boxes, canvasRef, insetLeft],
  );

  const zoomBy = useCallback(
    (factor: number, cx?: number, cy?: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const x = cx ?? canvas.clientWidth / 2;
      const y = cy ?? canvas.clientHeight / 2;
      const { scale, tx, ty } = view.current;
      const next = Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale * factor));
      view.current = { scale: next, tx: x - ((x - tx) * next) / scale, ty: y - ((y - ty) * next) / scale };
      apply(false);
    },
    [apply, canvasRef],
  );

  const chooseLevel = (next: Level) => {
    touched.current = next !== "architecture";
    if (next === "architecture") return fit(true);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const anchor = active ? boxes.get(active) : undefined;
    const { scale, tx, ty } = view.current;
    const cx = anchor ? anchor.x + anchor.w / 2 : (insetLeft + (canvas.clientWidth - insetLeft) / 2 - tx) / scale;
    const cy = anchor ? anchor.y + Math.min(anchor.h / 2, 160) : (canvas.clientHeight / 2 - ty) / scale;
    const target = LEVEL_SCALE[next];
    view.current = { scale: target, tx: insetLeft + (canvas.clientWidth - insetLeft) / 2 - cx * target, ty: canvas.clientHeight / 2 - cy * target };
    apply(true);
  };

  const latest = useRef({ apply, fit, zoomTo, zoomBy, measureVisible });
  latest.current = { apply, fit, zoomTo, zoomBy, measureVisible };
  useLayoutEffect(() => latest.current.fit(false), [root.w, root.h, insetLeft]);
  useEffect(() => {
    if (focus) latest.current.zoomTo(focus.id, focus.minScale);
  }, [focus]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      if ((event.target as Element).closest("[data-map-chrome]")) return;
      event.preventDefault();
      touched.current = true;
      const rect = bounds.current ?? (bounds.current = canvas.getBoundingClientRect());
      if (!event.ctrlKey && Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        view.current = { ...view.current, tx: view.current.tx - event.deltaX };
        return latest.current.apply(false);
      }
      latest.current.zoomBy(Math.exp(-event.deltaY * (event.ctrlKey ? 0.012 : 0.0018)), event.clientX - rect.left, event.clientY - rect.top);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    size.current = { width: canvas.clientWidth, height: canvas.clientHeight };
    const forget = () => (bounds.current = null);
    window.addEventListener("scroll", forget, { passive: true });
    window.addEventListener("resize", forget);
    canvas.addEventListener("pointerenter", forget);
    const resize = new ResizeObserver(() => {
      size.current = { width: canvas.clientWidth, height: canvas.clientHeight };
      bounds.current = null;
      if (touched.current) latest.current.measureVisible();
      else latest.current.fit(false);
    });
    resize.observe(canvas);
    return () => {
      canvas.removeEventListener("wheel", onWheel);
      window.removeEventListener("scroll", forget);
      window.removeEventListener("resize", forget);
      canvas.removeEventListener("pointerenter", forget);
      resize.disconnect();
    };
  }, [canvasRef]);

  const drag = useRef<{ x: number; y: number; tx: number; ty: number; moved: boolean } | null>(null);
  const moved = useRef(false);
  const onPointerDown = (event: React.PointerEvent) => {
    if ((event.target as Element).closest("[data-map-chrome]")) return;
    drag.current = { x: event.clientX, y: event.clientY, tx: view.current.tx, ty: view.current.ty, moved: false };
    moved.current = false;
  };
  const onPointerMove = (event: React.PointerEvent) => {
    const start = drag.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    if (!start.moved) (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    touched.current = true;
    start.moved = moved.current = true;
    view.current = { ...view.current, tx: start.tx + dx, ty: start.ty + dy };
    apply(false);
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  const traced = useMemo(() => new Map(trace.map((id, index) => [id, index])), [trace]);
  const holders = useMemo(() => new Set(trace.flatMap((id) => model.chain(id).slice(0, -1))), [model, trace]);
  const order = useMemo(() => [...boxes.keys()].filter((id) => id !== "root").sort((a, b) => model.chain(a).length - model.chain(b).length), [boxes, model]);

  const choose = useRef({ onSymbol, zoomTo });
  choose.current = { onSymbol, zoomTo };
  const pick = useCallback(
    (id: NodeId) => {
      if (moved.current) return;
      if (id.startsWith("dir:")) choose.current.zoomTo(id);
      else choose.current.onSymbol(id);
    },
    [model],
  );

  const nodes = useMemo(
    () =>
      order.map((id) => (
          <MapNode
            key={id}
            id={id}
            model={model}
            box={boxes.get(id)!}
            kind={model.kind(id)}
            status={review ? model.status(id) : "none"}
            trace={traced.get(id)}
            holds={holders.has(id)}
            active={id === active}
            current={id === current}
            lines={visible.has(id) ? (sources.lines(model.symbol(id)!.file) ?? "loading") : null}
            onPick={pick}
          />
        )),
    [active, current, holders, model, order, pick, review, sources, traced, visible, boxes],
  );
  return (
    <div
      ref={canvasRef}
      data-level={level}
      aria-busy={settling || undefined}
      className={cn("code-map relative min-h-0 flex-1 cursor-grab touch-none overflow-hidden bg-rail select-none active:cursor-grabbing", review && "code-map-review")}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div ref={world} className="code-map-world absolute top-0 left-0 origin-top-left" style={{ width: root.w, height: root.h }}>
        <MapEdges model={model} boxes={boxes} level={level} trace={trace} review={review} />
        {nodes}
      </div>
      <div data-map-chrome className="material-popup absolute top-3 left-3 z-10 flex max-w-[calc(100%-1.5rem)] items-center gap-1 rounded-panel p-1 shadow-surface">
        <div className="min-w-0 overflow-x-auto [scrollbar-width:none]">
          <Tabs variant="segmented" value={level} onValueChange={(value) => chooseLevel(value as Level)} tabs={LEVELS.map(({ value, label }) => ({ value, label }))} listClassName="bg-transparent shadow-none max-sm:auto-cols-max" />
        </div>
        <span aria-hidden className="mx-0.5 h-4 w-px bg-hairline" />
        <Button size="sm" variant="ghost" shape="square" aria-label="Zoom out" icon={<MinusIcon />} onClick={() => ((touched.current = true), zoomBy(1 / 1.35))} />
        <Button size="sm" variant="ghost" shape="square" aria-label="Zoom in" icon={<PlusIcon />} onClick={() => ((touched.current = true), zoomBy(1.35))} />
        <Button size="sm" variant="ghost" shape="square" aria-label="Show the whole map" icon={<FrameCornersIcon />} onClick={() => fit(true)} />
      </div>
      <MapLabels controller={labels.current} onPick={pick} />
      {settling && <div aria-hidden className="code-map-settling shimmer pointer-events-none absolute inset-0 rounded-none bg-transparent" />}
      {overlay}
    </div>
  );
}

interface Label {
  readonly id: NodeId;
  readonly kind: "folder" | "file" | "diff";
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly added?: number;
  readonly removed?: number;
}

const CHARACTER = 7.3;
const MAX_LABELS = 240;

interface Candidate {
  readonly id: NodeId;
  readonly kind: Label["kind"];
  readonly box: Box;
  readonly text: string;
  readonly added?: number;
  readonly removed?: number;
}

/** Every label the outer levels may show, in the order they claim space: the largest changes, then folders, then the largest files. */
function labelCandidates(model: CodeModel, boxes: ReadonlyMap<NodeId, Box>, review: boolean): Candidate[] {
  const size = (id: NodeId) => boxes.get(id)!.w * boxes.get(id)!.h;
  const changed = review
    ? [...boxes.keys()]
        .filter((id) => id.startsWith("file:") && (model.diff(id).added || model.diff(id).removed))
        .sort((a, b) => model.diff(b).added + model.diff(b).removed - (model.diff(a).added + model.diff(a).removed))
        .map((id): Candidate => {
          const { added, removed } = model.diff(id);
          return { id, kind: "diff", box: boxes.get(id)!, text: `${added ? `+${added}` : ""}${added && removed ? " " : ""}${removed ? `−${removed}` : ""}`, added, removed };
        })
    : [];
  const named = [...boxes.keys()]
    .filter((id) => id.startsWith("dir:") || id.startsWith("file:"))
    .sort((a, b) => Number(b.startsWith("dir:")) - Number(a.startsWith("dir:")) || size(b) - size(a))
    .map((id): Candidate => ({ id, kind: id.startsWith("dir:") ? "folder" : "file", box: boxes.get(id)!, text: model.label(id) }));
  return [...changed, ...named];
}

const CELL = 96;

/**
 * Places the labels for the current view in screen space. A label that would cover one already placed is left out,
 * so the names that show are always readable. A grid of cells keeps the overlap check cheap.
 */
function placeLabels(candidates: readonly Candidate[], view: View, width: number, height: number): Label[] {
  const level = levelAt(view.scale);
  if (level !== "architecture" && level !== "package") return [];
  const grid = new Map<number, { x: number; y: number; w: number; h: number }[]>();
  const cells = (rect: { x: number; y: number; w: number; h: number }) => {
    const keys: number[] = [];
    for (let cx = Math.floor(rect.x / CELL); cx <= Math.floor((rect.x + rect.w) / CELL); cx++) for (let cy = Math.floor(rect.y / CELL); cy <= Math.floor((rect.y + rect.h) / CELL); cy++) keys.push(cx * 10007 + cy);
    return keys;
  };
  const free = (rect: { x: number; y: number; w: number; h: number }) =>
    cells(rect).every((key) => !(grid.get(key) ?? []).some((other) => rect.x < other.x + other.w && rect.x + rect.w > other.x && rect.y < other.y + other.h && rect.y + rect.h > other.y));
  const take = (rect: { x: number; y: number; w: number; h: number }) => {
    for (const key of cells(rect)) (grid.get(key) ?? grid.set(key, []).get(key)!).push(rect);
  };
  const placed: Label[] = [];
  for (const candidate of candidates) {
    if (placed.length >= MAX_LABELS) break;
    const x = candidate.box.x * view.scale + view.tx;
    const y = candidate.box.y * view.scale + view.ty;
    const w = candidate.box.w * view.scale;
    const h = candidate.box.h * view.scale;
    if (x + w < 0 || x > width || y + h < 0 || y > height) continue;
    if (candidate.kind === "diff") {
      const pillWidth = candidate.text.length * CHARACTER + 16;
      const pill = { x: Math.min(x + w - pillWidth + 6, width - pillWidth - 4), y: y - 10, w: pillWidth, h: 20 };
      if (!free(pill)) continue;
      take(pill);
      placed.push({ id: candidate.id, kind: "diff", x: pill.x, y: pill.y, text: candidate.text, added: candidate.added, removed: candidate.removed });
      continue;
    }
    if (w < 28) continue;
    const room = Math.floor((w - 14) / CHARACTER);
    if (room < 4) continue;
    const text = candidate.text.length <= room ? candidate.text : `${candidate.text.slice(0, room - 1)}…`;
    const label = { x: x + 6, y: y + (candidate.kind === "folder" ? 6 : 5), w: text.length * CHARACTER + 8, h: 18 };
    if (!free(label)) continue;
    take(label);
    placed.push({ id: candidate.id, kind: candidate.kind, x: label.x, y: label.y, text });
  }
  return placed;
}

interface LabelLayer {
  set?: (next: readonly Label[]) => void;
  hide?: () => void;
}

/** The screen-space labels. They hide while the map moves and are placed again when it rests. */
function MapLabels({ controller, onPick }: { controller: LabelLayer; onPick: (id: NodeId) => void }) {
  const [labels, setLabels] = useState<readonly Label[]>([]);
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    controller.set = (next) => {
      setLabels(next);
      if (layer.current) layer.current.style.opacity = "1";
    };
    controller.hide = () => {
      if (layer.current) layer.current.style.opacity = "0";
    };
    return () => {
      controller.set = undefined;
      controller.hide = undefined;
    };
  }, [controller]);
  return (
    <div ref={layer} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-150">
      {labels.map((label) =>
        label.kind === "diff" ? (
          <span key={`d:${label.id}`} className="absolute flex h-5 items-center gap-1.5 rounded-chip bg-raised px-1.5 font-mono text-xs whitespace-nowrap shadow-control" style={{ left: label.x, top: label.y }}>
            {label.added ? <span className="text-success">+{label.added}</span> : null}
            {label.removed ? <span className="text-danger">−{label.removed}</span> : null}
          </span>
        ) : (
          <button
            key={label.id}
            type="button"
            tabIndex={-1}
            title={label.kind === "folder" ? `Zoom into ${label.text}` : `Open ${label.text}`}
            className={cn("pointer-events-auto absolute cursor-pointer rounded-chip px-1 font-mono text-xs leading-[18px] whitespace-nowrap hover:bg-hover hover:text-ink", label.kind === "folder" ? "text-muted" : "bg-[color-mix(in_oklab,var(--ground)_75%,transparent)] text-ink")}
            style={{ left: label.x, top: label.y }}
            onClick={(event) => {
              event.stopPropagation();
              onPick(label.id);
            }}
          >
            {label.text}
          </button>
        ),
      )}
    </div>
  );
}

interface MapNodeProps {
  readonly id: NodeId;
  readonly model: CodeModel;
  readonly box: Box;
  readonly kind: NodeKind;
  readonly status: DiffStatus;
  readonly trace: number | undefined;
  readonly holds: boolean;
  readonly active: boolean;
  readonly current: boolean;
  readonly lines: readonly string[] | "loading" | null;
  readonly onPick: (id: NodeId) => void;
}

const MapNode = memo(function MapNode({ id, model, box, kind, status, trace, holds, active, current, lines, onPick }: MapNodeProps) {
  const symbol = model.symbol(id);
  const leaf = !!symbol && !model.kids(id).length;
  const role = kind === "folder" ? "folder" : kind === "file" ? "file" : leaf ? "code" : "class";
  const diff = model.diff(id);
  const added = symbol && model.change(symbol.file) ? new Set(model.change(symbol.file)!.added) : null;
  const meta = kind === "file" ? `${model.kids(id).length} ${model.kids(id).length === 1 ? "symbol" : "symbols"} · ${model.fileLines(id.slice(5))} lines` : null;
  return (
    <div
      data-node={id}
      data-role={role}
      data-status={status}
      data-traced={trace !== undefined || undefined}
      data-holds={holds || undefined}
      data-active={active || undefined}
      data-current={current || undefined}
      className="code-map-node absolute"
      style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
      onClick={(event) => {
        event.stopPropagation();
        onPick(id);
      }}
    >
      <div className="code-map-head">
        {role !== "folder" && <span className="code-map-kind">{kind}</span>}
        <span className="code-map-name">{model.label(id)}</span>
      </div>
      {meta && <div className="code-map-meta">{meta}</div>}
      {leaf && lines === "loading" && (
        <div className="absolute inset-x-3 flex flex-col gap-1.5" style={{ top: CODE_TOP }}>
          {Array.from({ length: Math.min(6, codeLineCount(model, id)) }, (_, index) => (
            <Shimmer key={index} className={cn("h-2.5", PLACEHOLDER_WIDTHS[index % PLACEHOLDER_WIDTHS.length])} />
          ))}
        </div>
      )}
      {leaf && Array.isArray(lines) && (
        <pre className="code-map-code" style={{ top: CODE_TOP, lineHeight: `${LINE_HEIGHT}px` }}>
          {lines.slice(symbol.start - 1, symbol.start - 1 + codeLineCount(model, id)).map((text, index) => (
            <div key={index} data-added={added?.has(symbol.start + index) || undefined}>
              {text || " "}
            </div>
          ))}
        </pre>
      )}
      {(diff.added > 0 || diff.removed > 0) && (
        <span className="code-map-diff" aria-label={`${diff.added} lines added, ${diff.removed} removed`}>
          {diff.added > 0 && <span className="text-success">+{diff.added}</span>}
          {diff.removed > 0 && <span className="text-danger">−{diff.removed}</span>}
        </span>
      )}
      {trace !== undefined && <span className="code-map-station">{trace + 1}</span>}
    </div>
  );
});

/** Lines between blocks. Zoomed out they join folders and files; zoomed in only the traced path shows, so the code stays readable. */
function MapEdges({ model, boxes, level, trace, review }: { model: CodeModel; boxes: ReadonlyMap<NodeId, Box>; level: Level; trace: readonly string[]; review: boolean }) {
  const paths = useMemo(() => {
    const onTrace = new Set(trace);
    const zoomedIn = level === "module" || level === "code";
    const holder = (chain: readonly NodeId[]) => (level === "architecture" ? (chain[1] ?? chain[0]) : (chain.find((id) => id.startsWith("file:")) ?? chain[chain.length - 1]));
    const joined = new Map<string, { a: NodeId; b: NodeId; hot: boolean; quiet: boolean }>();
    for (const edge of model.graph.edges) {
      const hot = onTrace.has(edge.from) && onTrace.has(edge.to);
      if (zoomedIn && !hot) continue;
      const a = hot ? edge.from : holder(model.chain(edge.from));
      const b = hot ? edge.to : holder(model.chain(edge.to));
      if (a === b || !boxes.has(a) || !boxes.has(b) || model.chain(a).includes(b) || model.chain(b).includes(a)) continue;
      const key = `${a}\u0000${b}`;
      const quiet = review && model.status(edge.from) === "none" && model.status(edge.to) === "none";
      const known = joined.get(key);
      if (known) joined.set(key, { ...known, hot: known.hot || hot, quiet: known.quiet && quiet });
      else joined.set(key, { a, b, hot, quiet });
    }
    return [...joined.values()].map(({ a, b, hot, quiet }) => {
      const A = boxes.get(a)!;
      const B = boxes.get(b)!;
      const forward = A.x + A.w <= B.x;
      const x1 = forward ? A.x + A.w : A.x;
      const x2 = forward ? B.x : B.x + B.w;
      const y1 = A.y + Math.min(A.h / 2, 40);
      const y2 = B.y + Math.min(B.h / 2, 40);
      const bend = Math.max(40, Math.abs(x2 - x1) * 0.45) * (forward ? 1 : -1);
      return { key: `${a}>${b}`, d: `M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`, hot, quiet };
    });
  }, [boxes, level, model, review, trace]);
  const root = boxes.get("root")!;
  return (
    <svg aria-hidden className="pointer-events-none absolute top-0 left-0 overflow-visible" width={root.w} height={root.h}>
      {paths.map((path) => (
        <path key={path.key} d={path.d} fill="none" vectorEffect="non-scaling-stroke" strokeLinecap="round" stroke={path.hot ? "var(--porcelain)" : "var(--line)"} strokeWidth={path.hot ? 3 : 1.25} opacity={path.quiet ? 0.35 : 1} />
      ))}
    </svg>
  );
}
