import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    return specifier === "cloudflare:workers"
      ? { url: "data:text/javascript,export class DurableObject {} export class WorkerEntrypoint {}", shortCircuit: true }
      : nextResolve(specifier, context);
  },
});
