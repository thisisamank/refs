export interface Mail {
  readonly to: string;
  readonly subject: string;
  readonly paragraphs: readonly string[];
  readonly link: { readonly label: string; readonly href: string };
}

function escape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function compose(from: string, mail: Mail): EmailMessageBuilder {
  return {
    from: { email: from, name: "refs" },
    to: mail.to,
    subject: mail.subject,
    text: [...mail.paragraphs, `${mail.link.label}: ${mail.link.href}`].join("\n\n"),
    html: [...mail.paragraphs.map((paragraph) => `<p>${escape(paragraph)}</p>`), `<p><a href="${escape(mail.link.href)}">${escape(mail.link.label)}</a></p>`].join("\n"),
  };
}

/** Sends after the response, and never fails the request: a lost email only costs a notification. */
export function send(env: Env, ctx: ExecutionContext, mail: Mail): void {
  ctx.waitUntil(env.EMAIL.send(compose(env.EMAIL_FROM, mail)).then(
    () => undefined,
    (error: { code?: string; message?: string }) => console.error("email failed", mail.subject, error.code, error.message),
  ));
}

export function waitlisted(origin: string, to: string, handle: string): Mail {
  return {
    to,
    subject: "You're on the refs waitlist",
    paragraphs: [`Thanks for signing up for refs. We saved the username ${handle} for you.`, "We'll email you again when your account is approved."],
    link: { label: "About refs", href: origin },
  };
}

export function newSignup(origin: string, to: string, person: { name: string; email: string; handle: string }): Mail {
  return {
    to,
    subject: `${person.name} joined the refs waitlist`,
    paragraphs: [`${person.name} (${person.email}) wants the username ${person.handle}.`],
    link: { label: "Review the waitlist", href: `${origin}/admin/waitlist` },
  };
}

export function approved(origin: string, to: string, handle: string): Mail {
  return {
    to,
    subject: "Your refs account is ready",
    paragraphs: [`You're off the waitlist. Your repositories live at ${origin}/${handle}.`],
    link: { label: "Sign in", href: `${origin}/login` },
  };
}

export function invited(to: string, org: string, inviter: string, link: string): Mail {
  return {
    to,
    subject: `${inviter} invited you to ${org} on refs`,
    paragraphs: [`${inviter} invited you to join the ${org} organization on refs. The link works once and expires in 7 days.`],
    link: { label: `Join ${org}`, href: link },
  };
}
