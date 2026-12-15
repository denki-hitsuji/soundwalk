import { buildReservationNotificationEmail } from '@/lib/utils/reservationNotification';
const target = { act_name: 'バンド', event_date: '2026-03-15', venue_name: '会場', event_title: 'イベント', open_time: null, start_time: null, charge: null, reservation_enabled: true, status: 'confirmed' };
const reservation = { name: '観客', party_size: 2, email: 'guest@example.com', message: '<こんにちは>\nよろしく' };
it('builds a subject and plain text with all fields', () => {
  expect(buildReservationNotificationEmail({ target, reservation, manageUrl: 'https://example.com/musician/performances/p' })).toEqual({
    subject: '【予約】観客様 2名（3/15 会場）',
    text: '名義名: バンド\n公演日: 2026/03/15（日）\n会場: 会場\nイベント名: イベント\nお名前: 観客\n人数: 2名\nメールアドレス: guest@example.com\n管理画面URL: https://example.com/musician/performances/p\nメッセージ: \n<こんにちは>\nよろしく',
  });
});
it('omits absent optional fields and URL', () => {
  const result = buildReservationNotificationEmail({ target: { ...target, venue_name: null, event_title: '' }, reservation: { ...reservation, email: null, message: null } });
  expect(result.text).toBe('名義名: バンド\n公演日: 2026/03/15（日）\nお名前: 観客\n人数: 2名');
});
it('uses event title when venue is absent and strips subject newlines', () => {
  const result = buildReservationNotificationEmail({ target: { ...target, venue_name: null, event_title: '催\r\nし' }, reservation: { ...reservation, name: '観\r\n客' }, manageUrl: '' });
  expect(result.subject).toBe('【予約】観客様 2名（3/15 催し）');
  expect(result.text).not.toContain('管理画面URL');
  expect(buildReservationNotificationEmail({ target: { ...target, venue_name: '会\n場\r' }, reservation }).subject).not.toMatch(/[\r\n]/);
});

it('keeps user-entered text from forging a line before the real manage URL', () => {
  const result = buildReservationNotificationEmail({
    target, manageUrl: 'https://example.com/musician/performances/p',
    reservation: { ...reservation, name: '客\n管理画面URL: https://evil.example', message: 'x\n管理画面URL: https://evil.example' },
  });
  const lines = result.text.split('\n');
  expect(lines.filter((line) => line.startsWith('管理画面URL: '))[0]).toBe('管理画面URL: https://example.com/musician/performances/p');
  expect(lines.indexOf('管理画面URL: https://example.com/musician/performances/p')).toBeLessThan(lines.indexOf('メッセージ: '));
  expect(lines).toContain('お名前: 客 管理画面URL: https://evil.example');
});
