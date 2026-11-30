import { AgentAvatar, Avatar } from "./brand";

const STATIONS = [56, 128, 200, 272, 344];
const LINE_Y = 74;

/** The pull request line in miniature: five steps, one branch taken at 45°, and the merge at the end. */
function Line() {
  return (
    <svg viewBox="0 0 440 112" role="img" aria-label="A pull request drawn as a line of five steps with one branch" className="block w-full">
      <path d={`M128 ${LINE_Y} L166 36 H262`} fill="none" stroke="var(--ochre)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="line-draw" style={{ ["--line-length" as string]: 1, animationDelay: "350ms" }} />
      <line x1={262} y1={30} x2={262} y2={42} stroke="var(--ochre)" strokeWidth={3} strokeLinecap="round" />
      <path d={`M20 ${LINE_Y} H404`} fill="none" stroke="var(--porcelain)" strokeWidth={3} strokeLinecap="round" pathLength={1} className="line-draw" style={{ ["--line-length" as string]: 1 }} />
      {STATIONS.map((cx, index) => {
        const selected = index === 2;
        return (
          <g key={cx}>
            {selected && <circle cx={cx} cy={LINE_Y} r={11} fill="none" stroke="var(--porcelain)" strokeWidth={1.5} strokeOpacity={0.45} />}
            <circle cx={cx} cy={LINE_Y} r={6} fill="var(--panel)" stroke="var(--porcelain)" strokeWidth={selected ? 3.5 : 2} className="station-in" style={{ animationDelay: `${300 + index * 60}ms` }} />
            <text x={cx} y={LINE_Y + 26} textAnchor="middle" fontSize={11} fill={selected ? "var(--ink)" : "var(--faint)"} fontWeight={selected ? 600 : 400}>
              {index + 1}
            </text>
          </g>
        );
      })}
      <circle cx={128} cy={LINE_Y - 17} r={3.5} fill="var(--accent-hover)" />
      <circle cx={404} cy={LINE_Y} r={9} fill="var(--success)" stroke="var(--porcelain)" strokeWidth={2.5} />
    </svg>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="caption pt-px text-faint">{label}</dt>
      <dd className="m-0 min-w-0">{children}</dd>
    </>
  );
}

/**
 * The product at work, shown beside the sign-in form: a line of steps, one decision with its reasons, and a
 * person steering it. It is a picture, so it is hidden from assistive technology except for its caption.
 */
export function AuthGraphic() {
  return (
    <div className="relative flex h-full min-h-[560px] flex-col justify-center overflow-hidden rounded-sheet bg-rail px-10 py-12 shadow-card xl:px-16">
      <div aria-hidden className="mx-auto flex w-full max-w-[460px] flex-col gap-3 select-none">
        <div className="rise-in rounded-panel bg-panel px-4 pt-3.5 pb-1 shadow-card [--rise-duration:300ms] [--rise:0px]">
          <div className="flex items-center justify-between gap-3 text-compact">
            <span className="truncate font-medium text-ink">
              Retry failed webhooks <span className="font-normal text-faint tabular-nums">#42</span>
            </span>
            <span className="shrink-0 font-mono text-xs text-muted">tasks/42</span>
          </div>
          <Line />
        </div>

        <div className="rise-in rounded-panel bg-panel shadow-card [--delay:150ms] [--rise-duration:500ms] [--rise:8px]">
          <div className="flex items-start justify-between gap-4 px-4 py-3 shadow-[inset_0_-1px_0_var(--hairline)]">
            <p className="m-0 text-base leading-snug font-semibold text-ink">Keep one ordered queue per customer.</p>
            <span className="inline-flex h-7 shrink-0 items-center rounded-chip bg-control px-2.5 text-compact font-medium text-ink shadow-control">Steer</span>
          </div>
          <dl className="m-0 grid grid-cols-[5rem_minmax(0,1fr)] gap-x-4 gap-y-2 px-4 py-3 text-compact">
            <Row label="Why">Billing reads webhooks in order.</Row>
            <Row label="Assumes">
              <span className="text-caution">Customers send under 1,000 events a minute.</span>
            </Row>
            <Row label="Not taken">
              <span className="font-medium">One shared queue</span>
              <span className="text-muted"> — blocks every customer on one failure.</span>
            </Row>
          </dl>
        </div>

        <div className="rise-in ml-6 flex items-start gap-2.5 rounded-panel bg-panel px-4 py-3 text-compact shadow-card [--delay:240ms] [--rise-duration:500ms] [--rise:6px]">
          <Avatar name="Maya" className="mt-px" />
          <p className="m-0 min-w-0 leading-normal">
            <span className="font-medium text-ink">maya</span> <span className="text-muted">steered step 3</span>
            <span className="mt-0.5 block text-ink">Back off exponentially, up to an hour.</span>
          </p>
        </div>

        <div className="rise-in ml-6 flex items-center gap-2.5 rounded-panel bg-panel px-4 py-3 text-compact shadow-card [--delay:310ms] [--rise-duration:500ms] [--rise:6px]">
          <AgentAvatar name="Claude" />
          <span className="min-w-0 truncate text-muted">
            <span className="font-mono text-xs text-ink">agent/7c1e</span> pushed a new decision
          </span>
          <span className="ml-auto inline-flex h-[20px] shrink-0 items-center rounded-chip bg-success-tint px-[7px] text-xs font-medium text-success">Addressed</span>
        </div>
      </div>

      <div className="mx-auto mt-10 flex w-full max-w-[460px] flex-col gap-1.5">
        <p className="m-0 text-[1.4286rem] leading-tight font-semibold tracking-[-0.017em] text-ink">You architect. Agents build.</p>
        <p className="m-0 max-w-[40ch] text-base text-muted">Every commit carries its decision. Read the reasoning, steer any step, and merge with confidence.</p>
      </div>
    </div>
  );
}
