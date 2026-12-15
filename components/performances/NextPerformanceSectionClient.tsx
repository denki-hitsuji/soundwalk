// components/performances/NextPerformanceSectionClient.tsx
"use client";

import { useMemo, useRef, useState } from "react";
import { DashboardPerformanceCard } from "@/components/performances/DashboardPerformanceCard";
import { type PrepMap } from "@/lib/utils/performance";
import { updatePrepTaskDone } from "@/lib/api/performancesAction";
import { parseYmdLocal } from "@/lib/utils/date";

export function NextPerformanceSectionClient(props: {
  todayStr: string;
  initialUserId: string | null;
  initialPerformance: any | null;
  initialFlyer: any | null;
  initialDetails: any | null;
  initialPrepMap: PrepMap;
}) {
  const todayDate = useMemo(() => parseYmdLocal(props.todayStr), [props.todayStr]);

  const [userId] = useState(props.initialUserId);
  const [p] = useState<any | null>(props.initialPerformance);
  const [flyer] = useState<any | null>(props.initialFlyer);
  const [details] = useState<any | null>(props.initialDetails);
  const [prepByPerformanceId, setPrepByPerformanceId] = useState<PrepMap>(props.initialPrepMap);

  const [prepError, setPrepError] = useState("");
  const pendingTasks = useRef(new Set<string>());
  const toggleDone = async (performanceId: string, taskKey: string) => {
    const row = prepByPerformanceId[performanceId]?.[taskKey];
    if (!row || pendingTasks.current.has(row.id)) return;
    pendingTasks.current.add(row.id);
    setPrepError("");
    const replace = (value: typeof row) => setPrepByPerformanceId(prev => ({ ...prev,
      [performanceId]: { ...prev[performanceId], [taskKey]: value },
    }));
    replace({ ...row, is_done: !row.is_done });
    try {
      const updated = await updatePrepTaskDone({ taskId: row.id, nextDone: !row.is_done, userId });
      replace(updated);
    } catch {
      replace(row);
      setPrepError("チェックの更新に失敗しました。もう一度お試しください。");
    } finally { pendingTasks.current.delete(row.id); }
  };

  if (!p) return null;
  const tasks = prepByPerformanceId[p.id] ?? {};

  const isToday = p.event_date === props.todayStr;

  return (
    <section className="space-y-2">
      {prepError && <p role="alert" className="text-red-700">{prepError}</p>}
      <div className="text-xs text-gray-500">{isToday ? "当日のライブ" : "次回のライブ"}</div>
      <DashboardPerformanceCard
        p={p}
        flyer={flyer}
        details={details}
        tasks={tasks}
        todayDate={todayDate}
        onToggleDone={toggleDone}
      />
    </section>
  );
}
