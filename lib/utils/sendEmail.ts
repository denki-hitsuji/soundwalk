import "server-only";

type EmailInput = { to: string | string[]; subject: string; text: string; replyTo?: string };

export async function sendEmail({ to, subject, text, replyTo }: EmailInput): Promise<{ ok: true } | { ok: false; reason: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESERVATION_NOTIFY_FROM;
  if (!apiKey?.trim() || !from?.trim()) {
    console.warn('Email skipped: RESEND_API_KEY or RESERVATION_NOTIFY_FROM is not configured');
    return { ok: false, reason: 'Email configuration missing' };
  }
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      // Resendの宛先上限超過で全員への送信が失敗することを避ける。
      body: JSON.stringify({ from, to: Array.isArray(to) ? to.slice(0, 50) : to, subject, text, ...(replyTo ? { reply_to: replyTo } : {}) }),
      signal: AbortSignal.timeout(5000),
    });
    // APIの本文や例外にはキー・入力が含まれ得るため、診断情報は固定文とステータスに限定する。
    return response.ok ? { ok: true } : { ok: false, reason: `Email HTTP error (${response.status})` };
  } catch {
    return { ok: false, reason: 'Email network error or timeout' };
  }
}
