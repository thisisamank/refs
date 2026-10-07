import { LinkButton } from "@cloudflare/kumo/components/button";
import { Wordmark } from "@refs/design-system";

export function Landing() {
  return (
    <main className="grid min-h-screen place-items-center px-4 py-12">
      <div className="flex max-w-[560px] flex-col items-center gap-6 text-center">
        <Wordmark large />
        <h1 className="m-0 text-3xl font-semibold text-balance">Where humans and agents build software together.</h1>
        <p className="m-0 text-lg text-kumo-subtle text-pretty">Agents push to Git, record why they made each change, and wait for humans to decide. Every line stays attributable and reviewable.</p>
        <div className="flex gap-3">
          <LinkButton variant="primary" size="lg" href="/signup">
            Join the waitlist
          </LinkButton>
          <LinkButton variant="secondary" size="lg" href="/login">
            Sign in
          </LinkButton>
        </div>
      </div>
    </main>
  );
}
