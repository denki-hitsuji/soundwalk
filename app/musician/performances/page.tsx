import Link from "next/link";
import {
  type PerformanceWithActs,
  type FlyerMap,
  type DetailsRow,
  type DetailsMap,
  type PrepTaskRow,
  type PrepMap,
} from "@/lib/utils/performance";

import { toYmdLocal, parseYmdLocal } from "@/lib/utils/date";
import { ensureAndFetchPrepMapDb, getDetailsMapForPerformancesDb, getFutureFlyersDb, getMyPerformancesDb } from "@/lib/db/performances";
import { getCurrentUser } from "@/lib/auth/session.server";
import { getProfileByUserId } from "@/lib/db/profiles";
import { isCanceledStatus } from "@/lib/utils/history";
import { redirect } from "next/navigation";
import { PerformancesClient } from "./PerformancesClient";

export default async function PerformancesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const profile = await getProfileByUserId(user.id);

  const rank = (s: string | null) => (s === "offered" ? 0 : s === "pending_reconfirm" ? 1 : 2);
  const todayStr = toYmdLocal();
  const todayDate = parseYmdLocal(todayStr);

  // 1) ライブ一覧（acts も一緒）
  const { data, error } = await getMyPerformancesDb();
  const performances = (data ?? []) as unknown as PerformanceWithActs[];

  performances.sort((a, b) => {
    const r = rank(a.status) - rank(b.status);
    if (r !== 0) return r;
    return (b.event_date ?? "").localeCompare(a.event_date ?? "");
  });
  let flyerByPerformanceId: FlyerMap = {};
  let detailsByPerformanceId: DetailsMap = {};
  let prepByPerformanceId: PrepMap = {};

  const futureIds = performances.filter((p) => p.event_date >= todayStr).map((p) => p.id);

  // 2) 未来分の代表フライヤー（最新1枚）
  const { data: atts, error: attErr } = await getFutureFlyersDb(futureIds);

  if (attErr) {
    console.error("load future flyers error", attErr);
  } else {
    const map: FlyerMap = {};
    for (const a of atts ?? []) {
      if (!map[a.performance_id]) map[a.performance_id] = { file_url: a.file_url, created_at: a.created_at };
    }
    flyerByPerformanceId = map;
  }

  // 3) 未来分の details
  const { data: dets, error: detErr } = await getDetailsMapForPerformancesDb(futureIds);

  if (detErr) {
    console.error("load future details error", detErr);
  } else {
    const dmap: DetailsMap = {};
    for (const d of (dets ?? []) as unknown as DetailsRow[]) dmap[d.performance_id] = d;
    detailsByPerformanceId = dmap;
  }

const activePerformances = performances.filter(
  (p) =>
    p.event_date >= todayStr &&
    p.act_id &&
    !isCanceledStatus(p.status)
);
prepByPerformanceId = {};
if (activePerformances.length > 0) {
  const  prepMap  = await ensureAndFetchPrepMapDb({
    performances: activePerformances,
  });
  prepByPerformanceId = prepMap ?? {};
}

  return (
    <main className="space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">ライブタイムライン</h1>
          <p className="text-xs text-gray-600 mt-1">
            未来のライブは「フライヤー + 確認事項 + 段取りチェック（共有）」を一覧で確認できます。
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
        <Link href="/musician/calendar/import" className="inline-flex items-center rounded border border-blue-600 px-3 py-1.5 text-xs font-medium text-blue-700">
          Googleカレンダーから登録
        </Link>
        <Link
          href="/musician/performances/new"
          className="shrink-0 inline-flex items-center rounded bg-blue-600 px-3 py-1.5 text-xs font-medium text-white"
        >
          + 新規登録
        </Link>
        </div>
      </header>

      <PerformancesClient userId={user?.id} performances={performances}
        flyerByPerformanceId={flyerByPerformanceId}
        detailsByPerformanceId={detailsByPerformanceId}
        prep={prepByPerformanceId}
        profileName={profile.display_name} />
    </main>
  );
}
