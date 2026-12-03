type OutgoingEmail = {
  id: string;
  to: string;
  subject: string;
  html: string;
  text: string;
};

type SendResult =
  | { status: "accepted"; providerId: string }
  | { status: "rate_limited"; retryAfterSeconds: number }
  | { status: "failed" | "uncertain" };

export type SendReminder = (email: OutgoingEmail) => Promise<SendResult>;

export function resendSender(
  config: { apiKey: string; from: string },
  request: (url: string, init: RequestInit) => Promise<Response> = fetch,
): SendReminder {
  return async ({ id, to, subject, html, text }) => {
    try {
      const response = await request("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          authorization: `Bearer ${config.apiKey}`,
          "content-type": "application/json",
          "idempotency-key": `makeon-reminder/${id}`,
        },
        body: JSON.stringify({
          from: config.from,
          to: [to],
          subject,
          html,
          text,
        }),
        signal: AbortSignal.timeout(3500),
        redirect: "error",
      });
      if (response.ok) {
        const result: { id?: unknown } = await response.json();
        return typeof result.id === "string" && result.id
          ? { status: "accepted", providerId: result.id }
          : { status: "uncertain" };
      }
      await response.body?.cancel();
      if (response.status === 429) {
        const seconds = Number(response.headers.get("retry-after"));
        return {
          status: "rate_limited",
          retryAfterSeconds: Number.isFinite(seconds)
            ? Math.max(60, seconds)
            : 60,
        };
      }
      // A timeout, server error or idempotency conflict may follow acceptance.
      if (response.status >= 500 || [408, 409].includes(response.status))
        return { status: "uncertain" };
      return { status: "failed" };
    } catch {
      return { status: "uncertain" };
    }
  };
}
