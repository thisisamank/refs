const GAP = 34;
const PAD = 16;
const MID = 16;

/** The trace drawn as the refs line: one hollow station per card, a halo on the card in view. */
export function TraceLine({ names, active, onSelect }: { names: readonly string[]; active: number; onSelect: (index: number) => void }) {
  if (!names.length) return null;
  const width = PAD * 2 + (names.length - 1) * GAP;
  return (
    <div className="scroll-fade max-w-[22rem] shrink overflow-x-auto [scrollbar-width:none]">
      <svg width={width} height={MID * 2} viewBox={`0 0 ${width} ${MID * 2}`} role="group" aria-label={`Trace with ${names.length} ${names.length === 1 ? "step" : "steps"}`} className="block">
        <path d={`M${PAD - 8} ${MID} H${width - PAD + 8}`} stroke="var(--porcelain)" strokeWidth={3} strokeLinecap="round" fill="none" />
        {names.map((name, index) => {
          const x = PAD + index * GAP;
          const current = index === active;
          return (
            <g key={index} role="button" tabIndex={0} aria-label={`Step ${index + 1}: ${name}`} aria-current={current ? "step" : undefined} className="cursor-pointer outline-none" onClick={() => onSelect(index)} onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && onSelect(index)}>
              <title>{name}</title>
              <circle cx={x} cy={MID} r={14} fill="transparent" />
              {current && <circle cx={x} cy={MID} r={12} fill="none" stroke="var(--porcelain)" strokeWidth={1.5} strokeOpacity={0.55} />}
              <circle cx={x} cy={MID} r={8} fill="var(--panel)" stroke="var(--porcelain)" strokeWidth={current ? 3 : 2} />
              <text x={x} y={MID + 3.5} textAnchor="middle" fontSize={10} fontWeight={600} fill={current ? "var(--ink)" : "var(--muted)"} className="tabular-nums">
                {index + 1}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
