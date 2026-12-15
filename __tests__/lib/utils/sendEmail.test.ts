/** @jest-environment node */
jest.mock('server-only', () => ({}));
import { sendEmail } from '@/lib/utils/sendEmail';

const input = { to: 'owner@example.com', subject: '予約', text: '<観客の入力>', replyTo: 'guest@example.com' };
const originalEnv = process.env;
const originalFetch = global.fetch;
beforeEach(() => {
  process.env = { ...originalEnv, RESEND_API_KEY: 'secret-key', RESERVATION_NOTIFY_FROM: 'Soundwalk <notify@example.com>' };
  global.fetch = jest.fn().mockResolvedValue({ ok: true });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { process.env = originalEnv; global.fetch = originalFetch; jest.restoreAllMocks(); });
it.each(['RESEND_API_KEY', 'RESERVATION_NOTIFY_FROM'])('skips when %s is missing', async key => {
  delete process.env[key];
  expect(await sendEmail(input)).toMatchObject({ ok: false });
  expect(fetch).not.toHaveBeenCalled();
  expect(console.warn).toHaveBeenCalledTimes(1);
});
it('posts text with reply_to and a five second timeout', async () => {
  const timeout = jest.spyOn(AbortSignal, 'timeout');
  expect(await sendEmail(input)).toEqual({ ok: true });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: 'Bearer secret-key', 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.RESERVATION_NOTIFY_FROM, to: input.to, subject: input.subject, text: input.text, reply_to: input.replyTo }),
    signal: expect.any(AbortSignal),
  });
  expect(timeout).toHaveBeenCalledWith(5000);
});
it('omits reply_to when absent', async () => {
  await sendEmail({ to: input.to, subject: input.subject, text: input.text });
  expect(JSON.parse((fetch as jest.Mock).mock.calls[0][1].body)).not.toHaveProperty('reply_to');
});
it('returns a safe HTTP error without reading the response body', async () => {
  const body = jest.fn().mockResolvedValue('secret-key');
  (fetch as jest.Mock).mockResolvedValue({ ok: false, status: 403, text: body });
  expect(await sendEmail(input)).toEqual({ ok: false, reason: 'Email HTTP error (403)' });
  expect(body).not.toHaveBeenCalled();
});
it.each(['Error', 'TimeoutError'])('contains %s exceptions without leaking credentials', async name => {
  const error = new Error('secret-key guest@example.com'); error.name = name;
  (fetch as jest.Mock).mockRejectedValue(error);
  const result = await sendEmail(input);
  expect(result).toEqual({ ok: false, reason: 'Email network error or timeout' });
  expect(JSON.stringify(result)).not.toContain('secret-key');
});

it.each([2, 50, 51])('posts %s recipients in one request, capped at 50', async count => {
  const to = Array.from({ length: count }, (_, i) => `member${i}@example.com`);
  const original = [...to];
  expect(await sendEmail({ ...input, to })).toEqual({ ok: true });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(JSON.parse((fetch as jest.Mock).mock.calls[0][1].body).to).toEqual(to.slice(0, 50));
  expect(to).toEqual(original);
});
