import { getEnv } from "../config/env.js";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export async function sendEmail(msg: EmailMessage): Promise<{ delivered: boolean; provider: string }> {
  const env = getEnv();

  if (env.EMAIL_PROVIDER === "resend" && env.RESEND_API_KEY) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: msg.to,
        subject: msg.subject,
        html: msg.html,
        text: msg.text
      })
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Resend email delivery failed (${res.status}): ${body}`);
    }
    return { delivered: true, provider: "resend" };
  }

  // Console fallback when EMAIL_PROVIDER=console (useful for local dev or initial free-tier launch before Resend is wired)
  console.info("[EMAIL:CONSOLE_PREVIEW]", {
    to: msg.to,
    subject: msg.subject,
    env: env.NODE_ENV,
    textPreview: msg.text.slice(0, 240)
  });
  return { delivered: false, provider: "console" };
}
