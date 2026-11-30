import { Empty, LinkButton } from "@refs/design-system";
import { LayerCard } from "@refs/design-system";
import { ClockCounterClockwiseIcon, FileDashedIcon } from "@refs/design-system/icons";
import { useEffect, useState } from "react";
import { data } from "react-router";
import type { Route } from "./+types/repo-blob";
import { repoLink, splatSegments, type File } from "@refs/backend/contract";
import { BranchPicker, PathBreadcrumbs } from "@refs/design-system";
import type { CodeToken } from "../components/highlight";
import { found, refs, fullName } from "../lib/session";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `${params["*"]} · ${fullName(params)} · refs` }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const segments = splatSegments(params["*"]);
  if (!segments) throw data(null, { status: 404 });
  const repo = await found(refs(context).repo(fullName(params)));
  const [file, refList] = await found(Promise.all([repo.file(segments), repo.refs()]));
  return { repo: repo.summary.name, refs: refList, file };
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** The highlighter is large and works in the browser only, so the server build leaves it out. */
const loadHighlighter = import.meta.env.SSR ? null : () => import("../components/highlight");

/**
 * The colours of a file's lines, or null while they load and when the file stays plain. The server sends plain
 * text, so the code is readable at once; the colours arrive after and change no layout.
 */
function useHighlight(name: string, lines: readonly string[] | null): CodeToken[][] | null {
  const [tokens, setTokens] = useState<CodeToken[][] | null>(null);
  useEffect(() => {
    setTokens(null);
    if (!lines || !loadHighlighter) return;
    let current = true;
    loadHighlighter()
      .then((module) => module.highlightLines(name, lines))
      .then((result) => current && setTokens(result))
      .catch((error: unknown) => console.error("highlighting failed", error));
    return () => {
      current = false;
    };
  }, [name, lines]);
  return tokens;
}

function CodeLine({ text, tokens }: { text: string; tokens: readonly CodeToken[] | undefined }) {
  if (!tokens) return text;
  return tokens.map((token, index) =>
    token.light || token.dark ? (
      <span key={index} style={{ ["--token-light" as string]: token.light, ["--token-dark" as string]: token.dark }}>
        {token.text}
      </span>
    ) : (
      token.text
    ),
  );
}

function FileBodyView({ file }: { file: File }) {
  const tokens = useHighlight(file.name, file.body.kind === "text" ? file.body.lines : null);
  const body = file.body;
  if (body.kind === "image") {
    return (
      <div className="checkerboard flex justify-center p-8">
        <img src={body.rawUrl} alt={file.name} className="max-w-full" />
      </div>
    );
  }
  if (body.kind === "markdown") return <article className="markdown px-6 py-5 sm:px-8 sm:py-6" dangerouslySetInnerHTML={{ __html: body.html }} />;
  if (body.kind === "text") {
    return (
      <div className="overflow-x-auto">
        <table className="code-view">
          <tbody>
            {body.lines.map((line, i) => (
              <tr key={i} id={`L${i + 1}`}>
                <td className="line-number">
                  <a href={`#L${i + 1}`}>{i + 1}</a>
                </td>
                <td className="line">
                  <CodeLine text={line} tokens={tokens?.[i]} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <div className="p-6">
      <Empty
        size="sm"
        icon={<FileDashedIcon size={32} />}
        title={body.kind === "binary" ? "Binary file not shown" : "File too large to display"}
        contents={
          <LinkButton variant="secondary" href={body.rawUrl}>
            View raw
          </LinkButton>
        }
      />
    </div>
  );
}

export default function RepoBlob({ loaderData }: Route.ComponentProps) {
  const { repo, refs: refList, file } = loaderData;
  const { ref, path } = file.location;
  const rawUrl = repoLink(repo, "raw", ref, path);
  const lines = file.body.kind === "text" ? `${file.body.lines.length} lines · ` : "";
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <BranchPicker repo={repo} refs={refList} current={ref} />
          <PathBreadcrumbs repo={repo} current={ref} path={path} />
        </div>
        <LinkButton variant="secondary" href={repoLink(repo, "commits", ref)} icon={<ClockCounterClockwiseIcon />}>
          History
        </LinkButton>
      </div>
      <LayerCard>
        <LayerCard.Secondary className="justify-between py-2 font-normal">
          <span className="text-compact tabular-nums">
            {lines}
            {formatSize(file.size)}
          </span>
          <LinkButton variant="secondary" size="sm" href={rawUrl}>
            Raw
          </LinkButton>
        </LayerCard.Secondary>
        <LayerCard.Primary className="gap-0 p-0">
          <FileBodyView file={file} />
        </LayerCard.Primary>
      </LayerCard>
    </div>
  );
}
