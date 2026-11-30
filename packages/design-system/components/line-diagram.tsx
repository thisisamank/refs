import { useEffect, useRef, useState } from "react";
import { Link } from "../provider";
import { cn } from "../ui/cn";

export interface LineStation {
  readonly key: string;
  readonly href: string;
  readonly title: string;
  readonly decisions: number;
  /** A person steered one of this station's decisions: a human act on the line. */
  readonly steered: boolean;
}

export interface LineBranch {
  /** The station the branch leaves from, or -1 when it leaves from the base. */
  readonly at: number;
  readonly label: string;
  readonly href: string;
}

export interface LineDiagramProps {
  readonly stations: readonly LineStation[];
  readonly branches?: readonly LineBranch[];
  readonly base: string;
  readonly head: string;
  readonly status: "open" | "closed" | "merged";
  /** Something on this line waits for you, such as a tool approval. The only amber mark in the diagram. */
  readonly needsYou?: boolean;
  readonly current?: number;
  readonly className?: string;
}

const MIN_SPACING = 30;
const MAX_SPACING = 120;
const PAD = 28;
const LANE = 38;
const shortLabel = (label: string) => (label.length > 20 ? `${label.slice(0, 19)}…` : label);
const BRANCH_INKS = ["var(--ochre)", "var(--sage)"];

/**
 * A pull request drawn as a transit line: each commit is a station, the merge into the base is the interchange,
 * and every branch taken from a step leaves at 45°. Agent work is a hollow ring; a person's act is a filled blue dot.
 */
export function LineDiagram({ stations, branches = [], base, head, status, needsYou = false, current, className }: LineDiagramProps) {
  const frame = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(0);
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setAvailable(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const SPACING = Math.max(MIN_SPACING, Math.min(MAX_SPACING, (available - PAD - 12 - 110) / (stations.length + 1) || MIN_SPACING));
  useEffect(() => {
    const element = frame.current;
    const station = element?.querySelector<SVGElement>('[aria-current="step"]');
    if (!element || !station || element.scrollWidth <= element.clientWidth) return;
    const box = station.getBoundingClientRect();
    const left = element.getBoundingClientRect().left;
    element.scrollTo({ left: element.scrollLeft + box.left - left - element.clientWidth / 2, behavior: "smooth" });
  }, [current, SPACING]);
  const lanes = branches.length;
  const mainY = 42 + lanes * LANE;
  const x = (index: number) => PAD + 12 + (index + 1) * SPACING;
  const end = x(stations.length);
  const branchEnds = branches.map((branch, lane) => (branch.at < 0 ? PAD + 12 : x(branch.at)) + (lane + 1) * LANE + SPACING * 1.5 + 10 + shortLabel(branch.label).length * 7);
  const width = Math.max(end + 96, ...branchEnds.map((at) => at + 12));
  const height = mainY + 40;
  const interchangeFill = status === "merged" ? "var(--success)" : "var(--panel)";
  const interchangeRing = status === "closed" ? "var(--faint)" : "var(--porcelain)";
  return (
    <div ref={frame} className={cn("scroll-fade overflow-x-auto overflow-y-hidden rounded-panel bg-panel shadow-card", className)}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${head} has ${stations.length} ${stations.length === 1 ? "step" : "steps"} into ${base}`} className="block font-sans">
        {branches.map((branch, lane) => {
          const from = branch.at < 0 ? PAD + 12 : x(branch.at);
          const y = mainY - (lane + 1) * LANE;
          const rise = mainY - y;
          const runTo = from + rise + SPACING * 1.5;
          const ink = BRANCH_INKS[lane % BRANCH_INKS.length];
          return (
            <Link key={branch.href} href={branch.href} aria-label={`Branch: ${branch.label}`} className="group/branch outline-none">
              <path d={`M${from} ${mainY} L${from + rise} ${y} H${runTo}`} fill="none" stroke={ink} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" pathLength={1} className="line-draw" style={{ ["--line-length" as string]: 1, animationDelay: "250ms" }} />
              <line x1={runTo} y1={y - 6} x2={runTo} y2={y + 6} stroke={ink} strokeWidth={3} strokeLinecap="round" />
              <text x={runTo + 10} y={y + 4} fontSize={12} fill="var(--muted)" className="group-hover/branch:fill-[var(--ink)] group-focus-visible/branch:fill-[var(--ink)]">
                {shortLabel(branch.label)}
              </text>
            </Link>
          );
        })}

        <path d={`M${PAD} ${mainY} H${end}`} fill="none" stroke="var(--porcelain)" strokeWidth={3} strokeLinecap="round" pathLength={1} className="line-draw" style={{ ["--line-length" as string]: 1 }} />
        <text x={PAD} y={mainY - 20} fontSize={11} fill="var(--faint)" className="font-mono">
          {head}
        </text>

        {stations.map((station, index) => {
          const cx = x(index);
          const selected = index === current;
          const last = index === stations.length - 1;
          return (
            <Link key={station.key} href={station.href} aria-label={`Step ${index + 1}: ${station.title}`} aria-current={selected ? "step" : undefined} className="group/station outline-none">
              <title>{`Step ${index + 1}: ${station.title}`}</title>
              <circle cx={cx} cy={mainY} r={16} fill="transparent" />
              {selected && <circle cx={cx} cy={mainY} r={11} fill="none" stroke="var(--porcelain)" strokeWidth={1.5} strokeOpacity={0.55} />}
              {needsYou && last && <circle cx={cx} cy={mainY} r={11} fill="none" stroke="var(--needs)" strokeWidth={2} />}
              <circle
                cx={cx}
                cy={mainY}
                r={6}
                fill="var(--panel)"
                stroke="var(--porcelain)"
                strokeWidth={selected ? 3.5 : 2}
                className="station-in transition-[stroke-width] duration-150 group-hover/station:[stroke-width:3] group-focus-visible/station:[stroke-width:3]"
                style={{ animationDelay: `${Math.min(index * 30, 360)}ms` }}
              />
              {station.steered && <circle cx={cx} cy={mainY - 17} r={3.5} fill="var(--accent-hover)" />}
              <text x={cx} y={mainY + 26} textAnchor="middle" fontSize={11} fill={selected ? "var(--ink)" : "var(--faint)"} fontWeight={selected ? 600 : 400} className="tabular-nums group-hover/station:fill-[var(--ink)]">
                {index + 1}
              </text>
            </Link>
          );
        })}

        <g aria-label={status === "merged" ? `Merged into ${base}` : `Into ${base}`}>
          {status === "merged" && <circle cx={end} cy={mainY} r={9} fill="none" stroke="var(--success)" strokeWidth={2} className="merge-ping" />}
          <circle cx={end} cy={mainY} r={9} fill={interchangeFill} stroke={interchangeRing} strokeWidth={2.5} />
          <text x={end + 16} y={mainY + 4} fontSize={12} fill="var(--muted)" className="font-mono">
            {base}
          </text>
        </g>
      </svg>
    </div>
  );
}
