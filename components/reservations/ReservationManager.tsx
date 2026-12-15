"use client";

import { useEffect, useRef, useState } from 'react';
import type { ReservationRow, ReservationStatus } from '@/lib/utils/reservations';

export type ReservationManagerProps = {
  performanceId: string; slug: string | null; enabled: boolean; canEditEnabled: boolean;
  reservations: ReservationRow[];
  onSetEnabled: (enabled: boolean) => Promise<void>;
  onSetStatus: (id: string, status: ReservationStatus) => Promise<void>;
};
export function ReservationManager({ performanceId, slug, enabled, canEditEnabled, reservations, onSetEnabled, onSetStatus }: ReservationManagerProps) {
  const [origin, setOrigin] = useState('');
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const [feedback, setFeedback] = useState('');
  useEffect(() => { setOrigin((process.env.NEXT_PUBLIC_SITE_URL || window.location.origin).replace(/\/$/, '')); }, []);
  const url = origin && slug ? `${origin}/bands/${encodeURIComponent(slug)}/reserve/${performanceId}` : '';
  const active = reservations.filter(r => r.status === 'active');
  const sorted = [...active, ...reservations.filter(r => r.status === 'canceled')];
  const run = async (operation: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true; setPending(true); setFeedback('');
    try { await operation(); }
    catch { setFeedback('操作に失敗しました。権限や接続を確認して再度お試しください'); }
    finally { busy.current = false; setPending(false); }
  };
  return <section className="space-y-4 rounded-xl border bg-white p-4 shadow-sm">
    <h2 className="font-bold">ご予約受付</h2>
    <label className="flex items-center gap-2"><input type="checkbox" checked={enabled} disabled={!slug || !canEditEnabled || pending} onChange={e => { void run(() => onSetEnabled(e.target.checked)); }} />予約受付 ON/OFF</label>
    {!slug && <p className="text-sm text-gray-600">予約フォームを使うには、この名義の公開ページを有効にしてください</p>}
    {slug && !canEditEnabled && <p className="text-sm text-gray-600">受付設定は公演の登録者のみ変更できます</p>}
    {enabled && url && <div className="space-y-2"><a className="block break-all text-sm text-blue-700 underline" href={url}>{url}</a>
      <button type="button" disabled={pending} className="rounded border px-3 py-1" onClick={() => { void run(async () => { await navigator.clipboard.writeText(url); setFeedback('URLをコピーしました'); }); }}>URLをコピー</button>
    </div>}
    {feedback && <p role="status">{feedback}</p>}
    <h3 className="font-semibold">合計 {active.length} 組 {active.reduce((sum, row) => sum + row.party_size, 0)} 名</h3>
    {sorted.length === 0 ? <p className="text-sm text-gray-500">まだ予約はありません</p> : <ul className="space-y-3">
      {sorted.map(row => <li key={row.id} className="rounded border p-3">
        <div className={row.status === 'canceled' ? 'space-y-1 text-gray-500 line-through' : 'space-y-1'}>
          <p className="font-semibold">{row.name} / {row.party_size}名</p>
          {row.email && <p className="break-all text-sm">{row.email}</p>}
          {row.message && <p className="whitespace-pre-wrap break-words text-sm">{row.message}</p>}
          <p className="text-xs">受付日時: {new Date(row.created_at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}</p>
        </div>
        {row.status === 'canceled' && <p className="text-xs">取り消し済み</p>}
        <button type="button" disabled={pending} className="mt-2 rounded border px-3 py-1 text-sm" onClick={() => { void run(() => onSetStatus(row.id, row.status === 'active' ? 'canceled' : 'active')); }}>{row.status === 'active' ? '取り消し' : '復元'}</button>
      </li>)}
    </ul>}
  </section>;
}
