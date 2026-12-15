import { notFound } from 'next/navigation';
import { getPublicReservationTargetDb } from '@/lib/db/reservations';
import { isReservationOpen, todayJst } from '@/lib/utils/reservations';
import { fmtDateWithDay, fmtTime, fmtCharge } from '@/lib/utils/format';
import { ReservationForm } from '@/components/reservations/ReservationForm';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string; performanceId: string }> };
export async function generateMetadata({ params }: Props) {
  const { slug, performanceId } = await params;
  const target = await getPublicReservationTargetDb(slug, performanceId);
  return { title: target ? `${target.act_name} ${fmtDateWithDay(target.event_date)} ご予約` : 'ご予約' };
}
export default async function ReservationPage({ params }: Props) {
  const { slug, performanceId } = await params;
  const target = await getPublicReservationTargetDb(slug, performanceId);
  if (!target) notFound();
  const label = `${target.act_name} ${fmtDateWithDay(target.event_date)} @ ${target.venue_name || '（未設定）'}`;
  return <main className="mx-auto w-full max-w-2xl space-y-6 px-4 py-8">
    <header className="space-y-2 rounded-xl border bg-white p-5 shadow-sm">
      <h1 className="text-2xl font-bold">{target.act_name} ご予約</h1>
      <p>{fmtDateWithDay(target.event_date)} @ {target.venue_name || '（未設定）'}</p>
      {target.event_title && <p>{target.event_title}</p>}
      <div className="flex flex-wrap gap-4 text-sm text-gray-600">
        {target.open_time && <span>OPEN {fmtTime(target.open_time)}</span>}
        {target.start_time && <span>START {fmtTime(target.start_time)}</span>}
        {target.charge != null && <span>CHARGE {fmtCharge(target.charge)}</span>}
      </div>
    </header>
    <section className="rounded-xl border bg-white p-5 shadow-sm">
      {isReservationOpen(target, todayJst())
        ? <ReservationForm slug={slug} performanceId={performanceId} performanceLabel={label} />
        : <p>この公演の予約受付は終了しました</p>}
    </section>
  </main>;
}
