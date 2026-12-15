"use client";

import { useActFilter } from "@/lib/hooks/useActFilter";
import { ActFilterBar } from "@/components/acts/ActFilterBar";
import { buildActColorMap } from "@/lib/utils/actColors";
import { useState, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { PerformanceWithActs } from "@/lib/db/performances";
import { ActRow } from "@/lib/utils/acts";
import { RehearsalRow } from "@/lib/utils/rehearsals";
import { MonthView } from "@/components/calendar/MonthView";
import { PerformancePopup } from "@/components/calendar/PerformancePopup";
import { InlinePerformanceForm } from "@/components/calendar/InlinePerformanceForm";

type CalendarClientProps = {
  performances: PerformanceWithActs[];
  rehearsals: RehearsalRow[];
  myActs: ActRow[];
  userId: string;
  initialMonth: string; // "YYYY-MM"
};

export default function CalendarClient({
  performances,
  rehearsals,
  myActs,
  userId,
  initialMonth,
}: CalendarClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { actId, setActId } = useActFilter(userId, myActs);
  const colors = useMemo(() => buildActColorMap(myActs), [myActs]);
  const [currentMonth, setCurrentMonth] = useState<Date>(
    () => new Date(`${initialMonth}-01`)
  );
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  // パフォーマンスを日付でグルーピング
  const performancesByDate = useMemo(() => {
    const map: Record<string, PerformanceWithActs[]> = {};
    for (const perf of performances) {
      if (actId && perf.act_id !== actId) continue;
      if (!map[perf.event_date]) {
        map[perf.event_date] = [];
      }
      map[perf.event_date].push(perf);
    }
    return map;
  }, [performances, actId]);

  // リハーサルを日付でカウント
  const rehearsalCountByDate = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of rehearsals) {
      if (actId && r.act_id !== actId) continue;
      map[r.rehearsal_date] = (map[r.rehearsal_date] ?? 0) + 1;
    }
    return map;
  }, [rehearsals, actId]);

  // 月切り替え: URLを更新してサーバーから対象月のデータを再取得する
  const changeMonth = (delta: number) => {
    const newDate = new Date(
      currentMonth.getFullYear(),
      currentMonth.getMonth() + delta,
      1
    );
    setCurrentMonth(newDate);
    setSelectedDate(null);
    setShowAddForm(false);
    const monthParam = `${newDate.getFullYear()}-${String(newDate.getMonth() + 1).padStart(2, "0")}`;
    const params = new URLSearchParams(searchParams.toString());
    params.set("month", monthParam);
    if (actId) params.set("actId", actId);
    else params.delete("actId");
    router.push(`?${params}`);
  };

  // 日付クリック時の処理
  const handleDateClick = (date: string) => {
    setSelectedDate(date);
    // 予定がない日はフォームを表示、ある日はポップアップを表示
    const hasPerformances = performancesByDate[date]?.length > 0;
    setShowAddForm(!hasPerformances);
  };

  // フォームから追加ボタンをクリック
  const handleShowAddForm = () => {
    setShowAddForm(true);
  };

  // 保存完了時
  const handleSaved = () => {
    setShowAddForm(false);
    setSelectedDate(null);
    router.refresh();
  };

  // キャンセル時
  const handleCancel = () => {
    setShowAddForm(false);
    if (!performancesByDate[selectedDate || ""]?.length) {
      setSelectedDate(null);
    }
  };

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();

  return (
    <div className="max-w-4xl mx-auto">
      <Link href="/musician/calendar/import" className="inline-block mb-4 rounded bg-blue-600 px-4 py-2 text-sm text-white">
        Googleカレンダーからライブを登録
      </Link>
      {/* ヘッダー: 前月/次月ボタン */}
      <header className="flex items-center justify-between mb-4">
        <button
          onClick={() => changeMonth(-1)}
          className="px-4 py-2 rounded-lg hover:bg-gray-100 transition-colors text-sm font-medium text-gray-700"
        >
          ← 前月
        </button>
        <h2 className="text-xl font-bold text-gray-900">
          {year}年 {month + 1}月
        </h2>
        <button
          onClick={() => changeMonth(1)}
          className="px-4 py-2 rounded-lg hover:bg-gray-100 transition-colors text-sm font-medium text-gray-700"
        >
          次月 →
        </button>
      </header>

      <ActFilterBar acts={myActs} selectedActId={actId} onChange={setActId} colors={colors} />
      {/* カレンダーグリッド */}
      <MonthView
        colors={colors}
        year={year}
        month={month}
        performancesByDate={performancesByDate}
        rehearsalCountByDate={rehearsalCountByDate}
        selectedDate={selectedDate}
        onDateClick={handleDateClick}
      />

      {/* 選択日のパフォーマンス一覧（予定がある日で、フォーム非表示時） */}
      {selectedDate &&
        performancesByDate[selectedDate]?.length > 0 &&
        !showAddForm && (
          <PerformancePopup
            date={selectedDate}
            performances={performancesByDate[selectedDate]}
            onClose={() => setSelectedDate(null)}
            onAddClick={handleShowAddForm}
          />
        )}

      {/* インライン予定追加フォーム */}
      {selectedDate && showAddForm && (
        <InlinePerformanceForm
          key={`${selectedDate}:${actId ?? "all"}`}
          queryActId={actId}
          date={selectedDate}
          myActs={myActs}
          userId={userId}
          onSaved={handleSaved}
          onCancel={handleCancel}
        />
      )}
    </div>
  );
}
