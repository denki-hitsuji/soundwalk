"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Script from "next/script";
import { requestCalendarToken } from "@/lib/auth/calendar.client";
import { getCalendarRegistrationsAction, scanCalendarAction } from "@/lib/api/calendarImportAction";
import { calendarImportPath, calendarRegistrationPath, validateCalendarRange, type CalendarLiveEvent, type CalendarRange, type CalendarRegistration } from "@/lib/utils/calendarImport";
import { isCanceledStatus } from "@/lib/utils/history";

type Scan = { range: CalendarRange; events: CalendarLiveEvent[]; calendarName: string };

export function CalendarImportClient({ userId, initialRange }: { userId: string; initialRange: CalendarRange }) {
  const [range, setRange] = useState(initialRange);
  const [scan, setScan] = useState<Scan | null>(null);
  const [registrations, setRegistrations] = useState<CalendarRegistration[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const credential = useRef<{ token: string; expiresAt: number } | null>(null);
  // 復帰時の取得が遅れて返っても、再走査した別期間の登録状況を上書きさせない。
  const registrationRequest = useRef(0);
  const cacheKey = `soundwalk:calendar-import:v1:${userId}`;

  useEffect(() => {
    let active = true;
    const request = ++registrationRequest.current;
    setRange({ startDate: initialRange.startDate, endDate: initialRange.endDate });
    setScan(null);
    setRegistrations(null);
    credential.current = null;
    // 一覧の復帰にはイベントだけを保持し、アクセストークンは保存しない。
    try {
      const cached: Scan | null = JSON.parse(sessionStorage.getItem(cacheKey) ?? "null");
      if (cached && cached.range.startDate === initialRange.startDate && cached.range.endDate === initialRange.endDate && Array.isArray(cached.events)) {
        setScan(cached);
        setRegistrations(null);
        getCalendarRegistrationsAction(cached.range).then(rows => {
          if (active && request === registrationRequest.current) setRegistrations(rows);
        }).catch(() => { if (active && request === registrationRequest.current) setError("登録状況を取得できませんでした。再取得してください。"); });
      }
    } catch { /* ストレージが使えない場合も新たに走査できる。 */ }
    return () => { active = false; };
  }, [cacheKey, initialRange.startDate, initialRange.endDate]);

  async function runScan(switchAccount = false) {
    setError("");
    try { validateCalendarRange(range); } catch (e) { setError((e as Error).message); return; }
    setBusy(true);
    const request = ++registrationRequest.current;
    try {
      if (switchAccount || !credential.current || credential.current.expiresAt <= Date.now()) {
        const nextCredential = await requestCalendarToken();
        credential.current = nextCredential;
        // 別アカウントに接続した後は、前アカウントの結果を表示しない。
        setScan(null);
        setRegistrations(null);
        try { sessionStorage.removeItem(cacheKey); } catch { /* 保存不可でも走査は続ける。 */ }
      }
      const result = await scanCalendarAction(range, credential.current.token);
      if (result.needsConnection) {
        credential.current = null;
        throw new Error(result.message);
      }
      if (!("events" in result)) throw new Error(result.error);
      const nextScan = { range: { ...range }, events: result.events, calendarName: result.calendarName };
      setScan(nextScan);
      setRegistrations(null);
      try { sessionStorage.setItem(cacheKey, JSON.stringify(nextScan)); } catch { /* 容量不足でも取得した一覧は表示する。 */ }
      // URLの書き換えは必ず登録状況の取得が終わってから行う。
      // Server Action の完了直後に replaceState し、続けて別の Server Action を呼ぶと、
      // Next.js (16.1.1) のルーター内部の待ち行列から後続の呼び出しが外れ、Promise が永久に返らない。
      let rows: CalendarRegistration[];
      try { rows = await getCalendarRegistrationsAction(range); }
      finally { window.history.replaceState(null, "", calendarImportPath(range)); }
      if (request === registrationRequest.current) setRegistrations(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : "取得に失敗しました。再試行してください。");
    } finally { setBusy(false); }
  }

  async function refreshRegistrations() {
    if (!scan) return;
    setBusy(true);
    setError("");
    setRegistrations(null);
    const request = ++registrationRequest.current;
    try {
      const rows = await getCalendarRegistrationsAction(scan.range);
      if (request === registrationRequest.current) setRegistrations(rows);
    }
    catch { setError("登録状況を取得できませんでした。再取得してください。"); }
    finally { setBusy(false); }
  }

  const configured = Boolean(process.env.NEXT_PUBLIC_GOOGLE_CALENDAR_CLIENT_ID);
  return <main className="max-w-5xl mx-auto space-y-4">
    <Script src="https://accounts.google.com/gsi/client" onReady={() => setReady(true)} onError={() => setError("Google接続を読み込めませんでした。ページを再読み込みしてください。")} />
    <h1 className="text-xl font-bold">Googleカレンダーからライブを登録</h1>
    <p className="text-sm text-gray-600">選択したGoogleアカウントのメインカレンダーから、予定名に「ライブ」を含む予定を探します。日付は日本時間・終日予定は開始日で照合します。</p>
    <p className="text-sm text-gray-600">Soundwalkとは別のGoogleアカウントを選べます。右側が空欄の予定名を押すと新規登録できます。同日登録は同じイベントであることを保証しません。</p>
    {!configured && <p role="alert" className="text-red-700">Googleカレンダー接続は未設定です。管理者にお問い合わせください。</p>}
    <form className="flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); void runScan(); }}>
      <label className="text-sm">開始日<input aria-label="開始日" type="date" required value={range.startDate} disabled={busy} onChange={e => setRange({ ...range, startDate: e.target.value })} className="block border rounded p-2" /></label>
      <label className="text-sm">終了日<input aria-label="終了日" type="date" required value={range.endDate} disabled={busy} onChange={e => setRange({ ...range, endDate: e.target.value })} className="block border rounded p-2" /></label>
      <button disabled={busy || !ready || !configured} className="bg-blue-600 text-white rounded px-4 py-2 disabled:opacity-50">{busy ? "取得中…" : "カレンダーを走査"}</button>
      <button type="button" disabled={busy || !ready || !configured} onClick={() => void runScan(true)} className="border rounded px-4 py-2 disabled:opacity-50">Googleアカウントを切り替える</button>
    </form>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {scan && <>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <p>{scan.calendarName}：{scan.range.startDate} 〜 {scan.range.endDate}／{scan.events.length}件</p>
        <button disabled={busy} onClick={() => void refreshRegistrations()} className="text-blue-700 underline">登録状況を再取得</button>
      </div>
      {registrations === null && <p role="status">登録状況は未取得です。取得完了後に新規登録できます。</p>}
      {scan.events.length === 0 ? <p>予定名に「ライブ」を含むイベントはありません。</p> : <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead><tr className="bg-gray-100"><th className="text-left p-3">Googleカレンダーの予定</th><th className="text-left p-3">同じ日のSoundwalk登録状況</th></tr></thead>
          <tbody>{scan.events.map(event => {
            const matches = registrations?.filter(p => p.event_date === event.date) ?? [];
            const canRegister = registrations !== null && matches.length === 0 && !busy;
            return <tr key={event.id} className="border-b align-top">
              <td className="p-3"><p className="text-gray-600">{event.date}</p>
                {canRegister ? <Link className="block py-2 text-blue-700 underline" href={calendarRegistrationPath(event, scan.range)}>{event.title}</Link> : <p className="py-2">{event.title}</p>}
                {event.location && <p>{event.location}</p>}
              </td>
              <td className="p-3">{registrations === null ? "確認中" : matches.map(p => <Link key={p.id} href={`/musician/performances/${p.id}`} className="block mb-2 text-blue-700 underline">
                {p.act_name ?? "出演名義未設定"}／{p.venue_name ?? "会場未設定"}（{isCanceledStatus(p.status) ? "キャンセル済み" : "登録済み"}）
              </Link>)}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>}
    </>}
    <Link href="/musician/calendar" className="inline-block text-sm text-blue-700 underline">カレンダーに戻る</Link>
  </main>;
}
