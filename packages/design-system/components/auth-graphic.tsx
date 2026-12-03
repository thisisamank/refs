import { CodeGlobe } from "./code-globe";

/**
 * The product at work, beside the sign-in form: the globe of code with agents and people working on it.
 * It is a picture, so assistive technology reads only its words.
 */
export function AuthGraphic() {
  return (
    <div className="relative isolate flex h-full min-h-[560px] flex-col overflow-hidden rounded-sheet bg-rail shadow-card">
      <div aria-hidden className="absolute inset-0 -z-10">
        <CodeGlobe horizon={0.42} scale={1.05} className="rise-in block size-full [mask-image:linear-gradient(to_bottom,transparent,#000_34%,#000_88%,transparent)] [--delay:200ms] [--rise:0px] [--rise-duration:1200ms]" />
      </div>
      <div className="flex max-w-[30rem] flex-col gap-3 px-10 pt-14 xl:px-16 xl:pt-16">
        <p className="rise-in m-0 text-[clamp(2rem,3.2vw,2.75rem)] leading-[1.02] font-semibold tracking-[-0.04em] text-ink [--rise:10px]">
          Stop reading diffs.
          <br />
          <span className="text-muted">Start reading decisions.</span>
        </p>
        <p className="rise-in m-0 max-w-[36ch] text-callout leading-snug text-muted [--delay:110ms] [--rise:8px]">
          Agents do the work and record the few choices that are yours to make. You review those, not every line.
        </p>
      </div>
    </div>
  );
}
