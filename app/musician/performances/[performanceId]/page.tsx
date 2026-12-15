import { ensureAndFetchPrepMapDb } from "@/lib/db/performances";
import { todayJst } from "@/lib/utils/reservations";
import { getReservationSettingsDb, getReservationsForPerformanceDb } from "@/lib/db/reservations";
// app/musician/performances/[performanceId]/page.tsx
import { getCurrentUser } from "@/lib/auth/session.server";
import PerformanceDetailClient from "./PerformanceDetailClient";
import { getMyOwnerVenues } from "@/lib/api/venues";
import type { AttachmentRow } from "@/lib/utils/acts";
import { toPerformanceRowPlain } from "@/lib/utils/performance";
import { getEventActs, getEventById } from "@/lib/api/events";
import { getMyActs, getActById, getAllActs } from "@/lib/api/acts";
import { getDetailsForPerformance, getMyPerformanceById, getPerformanceAttachments, getPerformanceMessages } from "@/lib/api/performances";
import { getSetlistByPerformanceId, getSetlistItems } from "@/lib/api/setlistsAction";
import { getSongsByActIdsDb } from "@/lib/db/songs";
import { getEventAttachmentsDb } from "@/lib/db/eventAttachments";
import { getRehearsalsForPerformance } from "@/lib/api/rehearsals";

export default async function PerformanceDetailPage({ params }: {
  params: Promise<{ performanceId: string }>
}) {
  const p = await params;
  const performanceId = p.performanceId;

  // current user
  const user = await getCurrentUser();
  const currentProfileId = user?.id ?? null;

  // venues（個人登録編集で使う）
  const venues = await getMyOwnerVenues();
  // console.log(`venues: ${JSON.stringify(venues)}`);

  // performance
  // console.log(performanceId); 
  // 名義未設定の公演も表示し、予約に公開ページが必要なことを案内する。
  const perf = await getMyPerformanceById({ performanceId });
  // console.log(JSON.stringify(perf));

  if (!perf) {
    return (
      <main className="p-4">
        <p className="text-sm text-red-600">ライブ情報が見つかりませんでした。</p>
      </main>
    );
  }

  // event（ある場合のみ）
  // console.log("getting event");
  const event = perf.event_id? await getEventById(perf?.event_id) : null;
  // console.log(event);
  // act（ある場合のみ）
  const act = perf.act_id ? await getActById(perf.act_id) : null;
  // console.log(act);

  // details（無ければnull）
  const details = await getDetailsForPerformance({ performanceId: performanceId });
  // attachments
  const attachments = await getPerformanceAttachments({ performanceId: performanceId });
  // console.log(attachments);
  // messages
  const messages = await getPerformanceMessages({ performanceId: performanceId });
  // console.log(messages);

  // setlist
  const setlist = await getSetlistByPerformanceId(performanceId);
  const setlistItems = setlist ? await getSetlistItems(setlist.id) : [];
  const actSongs = perf.act_id ? await getSongsByActIdsDb([perf.act_id]) : [];

  // イベントフライヤー（event_idがあれば取得）
  const eventAttachments = perf.event_id
    ? await getEventAttachmentsDb({ eventId: perf.event_id })
    : [];

  // イベント出演者名一覧（企画告知文用）
  let eventActNames: string[] = [];
  if (perf.event_id) {
    const eventActs = await getEventActs({ eventId: perf.event_id });
    const allActs = await getAllActs();
    eventActNames = eventActs
      .map((ea) => allActs.find((a) => a.id === ea.act_id)?.name)
      .filter((n): n is string => !!n);
  }

  // リハーサル（act_idがある場合のみ）
  const rehearsals =
    perf.act_id
      ? await getRehearsalsForPerformance(performanceId, perf.act_id, perf.event_date)
      : [];

  const [reservationSettings, reservations] = await Promise.all([
    getReservationSettingsDb(performanceId), getReservationsForPerformanceDb(performanceId),
  ]);

  const prep = await ensureAndFetchPrepMapDb({ performances: [perf] });

  return (
    <PerformanceDetailClient
      myActs={user ? await getMyActs() : []}
      prepTasks={Object.values(prep[performanceId] ?? {})}
      prepToday={todayJst()}
      reservationSettings={reservationSettings}
      reservations={reservations}
      performanceId={performanceId}
      currentProfileId={currentProfileId}
      performance={toPerformanceRowPlain(perf)}
      act={act}
      event={await event}
      venues={venues}
      details={details ?? null}
      attachments={(attachments ?? []).map(row => ({ ...row, performance_id: performanceId })) as AttachmentRow[]}
      messages={messages ?? []}
      open_time={perf.open_time ?? null}
      start_time={perf.start_time ?? null}
      setlist={setlist}
      setlistItems={setlistItems}
      actSongs={actSongs}
      eventAttachments={eventAttachments}
      eventActNames={eventActNames}
      rehearsals={rehearsals}
    />
  );
}
