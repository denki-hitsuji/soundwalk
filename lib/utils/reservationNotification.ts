import type { PublicReservationTarget } from '@/lib/db/reservations';
import type { ReservationInput } from '@/lib/utils/reservations';
import { parseYmdLocal } from '@/lib/utils/date';
import { fmtDateWithDay } from '@/lib/utils/format';

export function buildReservationNotificationEmail({ target, reservation, manageUrl }: {
  target: PublicReservationTarget; reservation: ReservationInput; manageUrl?: string | null;
}): { subject: string; text: string } {
  const date = parseYmdLocal(target.event_date);
  const subject = `【予約】${reservation.name}様 ${reservation.party_size}名（${date.getMonth() + 1}/${date.getDate()} ${target.venue_name || target.event_title}）`.replace(/[\r\n]/g, '');
  // 観客の自由入力で「管理画面URL: …」などの偽の行を作れないよう、1行項目は改行を潰し、
  // 複数行になり得るメッセージは必ず末尾（管理画面URLより後）に置く。
  const oneLine = (value: string | null | undefined) => value?.replace(/[\r\n]+/g, ' ');
  const lines: [string, string | number | null | undefined][] = [
    ['名義名', oneLine(target.act_name)], ['公演日', fmtDateWithDay(target.event_date)],
    ['会場', oneLine(target.venue_name)], ['イベント名', oneLine(target.event_title)],
    ['お名前', oneLine(reservation.name)], ['人数', `${reservation.party_size}名`],
    ['メールアドレス', oneLine(reservation.email)],
    ['管理画面URL', manageUrl],
    ['メッセージ', reservation.message ? `\n${reservation.message}` : null],
  ];
  return { subject, text: lines.filter(([, value]) => value != null && value !== '').map(([label, value]) => `${label}: ${value}`).join('\n') };
}
