import cli from "../../cli/refs.mjs?raw";

export function loader() {
  return new Response(cli, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } });
}
