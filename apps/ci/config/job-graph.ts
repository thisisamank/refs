import type { ConfigProblem, Job } from "./pipeline.ts";

/** The `needs` edges between jobs. Built only through `JobGraph.check`, so every instance has known needs and no cycle. */
export class JobGraph {
  readonly #needs: ReadonlyMap<string, readonly string[]>;
  readonly #dependents: ReadonlyMap<string, readonly string[]>;

  private constructor(needs: ReadonlyMap<string, readonly string[]>) {
    this.#needs = needs;
    const dependents = new Map<string, string[]>([...needs.keys()].map((name) => [name, []]));
    for (const [name, required] of needs) for (const need of required) dependents.get(need)!.push(name);
    this.#dependents = dependents;
  }

  static check(jobs: ReadonlyMap<string, Pick<Job, "needs">>): { readonly graph: JobGraph } | { readonly problems: readonly ConfigProblem[] } {
    const problems: ConfigProblem[] = [];
    for (const [name, job] of jobs) {
      job.needs.forEach((need, index) => {
        if (need === name) problems.push({ path: `jobs.${name}.needs[${index}]`, message: "A job cannot need itself." });
        else if (!jobs.has(need)) problems.push({ path: `jobs.${name}.needs[${index}]`, message: `No job is named "${need}".` });
      });
    }
    if (problems.length) return { problems };
    const needs = new Map([...jobs].map(([name, job]) => [name, [...new Set(job.needs)]]));
    const cycle = findCycle(needs);
    if (cycle) return { problems: [{ path: `jobs.${cycle[0]}.needs`, message: `These jobs need each other in a cycle: ${cycle.join(" → ")}.` }] };
    return { graph: new JobGraph(needs) };
  }

  get names(): readonly string[] {
    return [...this.#needs.keys()];
  }

  needsOf(name: string): readonly string[] {
    return this.#needs.get(name) ?? [];
  }

  dependentsOf(name: string): readonly string[] {
    return this.#dependents.get(name) ?? [];
  }
}

function findCycle(needs: ReadonlyMap<string, readonly string[]>): string[] | null {
  const state = new Map<string, "visiting" | "done">();
  const path: string[] = [];
  const visit = (name: string): string[] | null => {
    if (state.get(name) === "done") return null;
    if (state.get(name) === "visiting") return [...path.slice(path.indexOf(name)), name];
    state.set(name, "visiting");
    path.push(name);
    for (const need of needs.get(name)!) {
      const cycle = visit(need);
      if (cycle) return cycle;
    }
    path.pop();
    state.set(name, "done");
    return null;
  };
  for (const name of needs.keys()) {
    const cycle = visit(name);
    if (cycle) return cycle;
  }
  return null;
}
