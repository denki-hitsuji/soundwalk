// components/performances/NextPerformanceSection.server.tsx
import { todayJst } from "@/lib/utils/reservations";

import { NextPerformanceSectionClient } from "./NextPerformanceSectionClient";
import { ensureAndFetchPrepMapDb, getFlyerMapForPerformancesDb, getMyActsServerDb, getNextPerformanceServerDb } from "@/lib/db/performances";
import { getDetailsForPerformance } from "@/lib/api/performances";

export async function NextPerformanceSectionServer() {
  const todayStr = todayJst();

  const { userId, actIds } = await getMyActsServerDb();
  const next = await getNextPerformanceServerDb(todayStr, actIds);

  if (!next) {
    // 表示しない方針ならnullでOK
    return null;
  }

  const ids = [next.id];

  // ※あなたの既存関数に合わせて server 版を用意してここで呼ぶ
  const [flyers, dets, preps] = await Promise.all([
    getFlyerMapForPerformancesDb(ids),
    getDetailsForPerformance({ performanceId: next.id }),
    ensureAndFetchPrepMapDb({ performances: [{ id: next.id, event_date: next.event_date, act_id: next.act_id }] }),
  ]);
  // console.log(`flyers.values: ${JSON.stringify(Object.values(flyers).shift())}`);

  return (
    <NextPerformanceSectionClient
      todayStr={todayStr}
      initialUserId={userId}
      initialPerformance={next}
      initialFlyer={Object.values(flyers).shift()}
      initialDetails={dets}
      initialPrepMap={preps}
    />
  );
}
