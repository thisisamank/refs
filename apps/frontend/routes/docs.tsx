import { ArrowLeftIcon, ArrowRightIcon } from "@refs/design-system/icons";
import { data, Link } from "react-router";
import type { Route } from "./+types/docs";
import { SiteHeader } from "../components/landing";
import { refs } from "../lib/session";
import { DOC_SECTIONS, docPage, type DocLink, type DocSection } from "../lib/docs.server";

export const meta: Route.MetaFunction = ({ loaderData }) =>
  loaderData ? [{ title: `${loaderData.page.title} · refs docs` }, { name: "description", content: loaderData.page.summary }] : [{ title: "Docs · refs" }];

export function loader({ params, context }: Route.LoaderArgs) {
  const found = docPage(params.page ?? "overview");
  if (!found) throw data(null, { status: 404 });
  return { ...found, sections: DOC_SECTIONS, signedIn: Boolean(refs(context).viewer.person) };
}

function PageList({ sections, current }: { sections: readonly DocSection[]; current: string }) {
  return (
    <div className="flex flex-col gap-6">
      {sections.map((section) => (
        <div key={section.title} className="flex flex-col gap-1">
          <span className="caption px-3 pb-1 text-faint">{section.title}</span>
          {section.pages.map((page) => (
            <Link
              key={page.slug}
              to={page.slug === "overview" ? "/docs" : `/docs/${page.slug}`}
              aria-current={page.slug === current ? "page" : undefined}
              className={`rounded-control px-3 py-1.5 text-compact ${page.slug === current ? "bg-hover font-medium text-ink" : "text-muted hover:bg-hover hover:text-ink"}`}
            >
              {page.title}
            </Link>
          ))}
        </div>
      ))}
    </div>
  );
}

function Neighbour({ link, direction }: { link: DocLink; direction: "previous" | "next" }) {
  const next = direction === "next";
  return (
    <Link
      to={link.slug === "overview" ? "/docs" : `/docs/${link.slug}`}
      className={`flex min-w-0 flex-1 flex-col gap-1 rounded-panel bg-raised px-4 py-3 shadow-card hover:bg-hover ${next ? "items-end text-right" : ""}`}
    >
      <span className="flex items-center gap-1.5 text-xs text-muted">
        {!next && <ArrowLeftIcon size={12} />}
        {next ? "Next" : "Previous"}
        {next && <ArrowRightIcon size={12} />}
      </span>
      <span className="text-compact font-medium">{link.title}</span>
    </Link>
  );
}

export default function Docs({ loaderData }: Route.ComponentProps) {
  const { page, previous, next, sections, signedIn } = loaderData;
  return (
    <div className="min-h-svh bg-ground">
      <SiteHeader wide signedIn={signedIn} />
      <div className="mx-auto grid max-w-[1280px] gap-8 px-4 py-8 md:px-8 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-12 xl:grid-cols-[200px_minmax(0,1fr)_180px]">
        <nav aria-label="Docs" className="max-lg:hidden">
          <div className="sticky top-[76px]">
            <PageList sections={sections} current={page.slug} />
          </div>
        </nav>
        <details className="rounded-panel bg-raised shadow-card lg:hidden">
          <summary className="cursor-pointer px-4 py-3 text-compact font-medium">Docs pages</summary>
          <div className="px-1 pb-3">
            <PageList sections={sections} current={page.slug} />
          </div>
        </details>
        <main className="min-w-0">
          <h1 className="m-0 text-title font-semibold tracking-[-0.02em]">{page.title}</h1>
          <article className="markdown docs-article mt-6" dangerouslySetInnerHTML={{ __html: page.html }} />
          {(previous || next) && (
            <nav aria-label="Previous and next page" className="mt-12 flex max-w-[74ch] flex-wrap gap-3">
              {previous && <Neighbour link={previous} direction="previous" />}
              {next && <Neighbour link={next} direction="next" />}
            </nav>
          )}
        </main>
        {page.headings.length > 1 && (
          <nav aria-label="On this page" className="max-xl:hidden">
            <div className="sticky top-[76px] flex flex-col gap-1">
              <span className="caption pb-1 text-faint">On this page</span>
              {page.headings.map((heading) => (
                <a key={heading.id} href={`#${heading.id}`} className="py-1 text-xs text-muted hover:text-ink">
                  {heading.text}
                </a>
              ))}
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
