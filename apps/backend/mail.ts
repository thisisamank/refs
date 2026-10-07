export interface Mail {
  readonly to: string;
  readonly subject: string;
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly link: { readonly label: string; readonly href: string };
  readonly note?: string;
  readonly reason: string;
}

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";

function escape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function html(mail: Mail): string {
  const href = escape(mail.link.href);
  const home = escape(new URL(mail.link.href).origin);
  const paragraphs = mail.paragraphs.map((paragraph) => `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:#3f3f46;">${escape(paragraph)}</p>`).join("");
  const note = mail.note ? `<p style="margin:24px 0 0;font-size:13px;line-height:20px;color:#71717a;">${escape(mail.note)}</p>` : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escape(mail.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escape(mail.paragraphs[0] ?? mail.heading)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f4f5;">
<tr><td align="center" style="padding:40px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td style="padding:0 4px 20px;font-family:${MONO};font-size:20px;font-weight:700;letter-spacing:-0.5px;color:#18181b;">refs<span style="color:#f6821f;">://</span></td></tr>
<tr><td style="background-color:#ffffff;border:1px solid #e4e4e7;border-radius:12px;padding:40px 40px 36px;font-family:${FONT};">
<h1 style="margin:0 0 20px;font-size:22px;line-height:30px;font-weight:600;color:#18181b;">${escape(mail.heading)}</h1>
${paragraphs}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 0;">
<tr><td style="border-radius:8px;background-color:#2563eb;"><a href="${href}" style="display:inline-block;padding:12px 24px;font-family:${FONT};font-size:15px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:8px;">${escape(mail.link.label)}</a></td></tr>
</table>
${note}
<p style="margin:28px 0 0;padding-top:20px;border-top:1px solid #f4f4f5;font-size:12px;line-height:18px;color:#a1a1aa;">If the button does not work, paste this link into your browser:<br><a href="${href}" style="color:#2563eb;word-break:break-all;">${href}</a></p>
</td></tr>
<tr><td style="padding:20px 4px 0;font-family:${FONT};font-size:12px;line-height:18px;color:#a1a1aa;">${escape(mail.reason)}<br><a href="${home}" style="color:#71717a;text-decoration:none;">refs</a> &middot; You architect. Agents build.</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

function text(mail: Mail): string {
  return [mail.heading, ...mail.paragraphs, `${mail.link.label}: ${mail.link.href}`, ...(mail.note ? [mail.note] : []), "--", mail.reason].join("\n\n");
}

export function compose(from: string, mail: Mail): EmailMessageBuilder {
  return { from: { email: from, name: "refs" }, to: mail.to, subject: mail.subject, text: text(mail), html: html(mail) };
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
    heading: "You're on the waitlist",
    paragraphs: [`Thanks for signing up for refs. We saved the username ${handle} for you.`, "We'll email you again as soon as your account is approved."],
    link: { label: "Learn about refs", href: origin },
    reason: "You received this email because you signed up for refs.",
  };
}

export function newSignup(origin: string, to: string, person: { name: string; email: string; handle: string }): Mail {
  return {
    to,
    subject: `${person.name} joined the refs waitlist`,
    heading: "New waitlist signup",
    paragraphs: [`${person.name} (${person.email}) joined the waitlist and wants the username ${person.handle}.`],
    link: { label: "Review the waitlist", href: `${origin}/admin/waitlist` },
    reason: "You received this email because you are a refs administrator.",
  };
}

export function approved(origin: string, to: string, handle: string): Mail {
  return {
    to,
    subject: "Your refs account is ready",
    heading: "Your account is ready",
    paragraphs: ["You're off the waitlist. Welcome to refs.", `Your repositories live at ${origin}/${handle}.`],
    link: { label: "Sign in to refs", href: `${origin}/login` },
    reason: "You received this email because you signed up for refs.",
  };
}

export function invited(to: string, org: string, inviter: string, link: string): Mail {
  return {
    to,
    subject: `${inviter} invited you to ${org} on refs`,
    heading: `Join ${org} on refs`,
    paragraphs: [`${inviter} invited you to join the ${org} organization on refs.`],
    link: { label: `Join ${org}`, href: link },
    note: "This invitation works once and expires in 7 days.",
    reason: `You received this email because ${inviter} invited ${to}. If you did not expect it, you can ignore it.`,
  };
}
