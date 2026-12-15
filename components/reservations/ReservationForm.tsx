"use client";

import { useRef, useState } from 'react';
import { createReservationAction } from '@/lib/api/reservationsAction';
import { RESERVATION_LIMITS, validateReservationInput, type ReservationFieldErrors } from '@/lib/utils/reservations';

export function ReservationForm({ slug, performanceId, performanceLabel }: { slug: string; performanceId: string; performanceLabel: string }) {
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<ReservationFieldErrors>({});
  const [receipt, setReceipt] = useState<{ name: string; partySize: number } | null>(null);
  if (receipt) return <section className="space-y-3" role="status">
    <h2 className="text-xl font-bold">ご予約を受け付けました</h2>
    <p>{performanceLabel}</p><p>{receipt.name} 様 / {receipt.partySize}名</p>
    <p>当日、受付でお名前をお伝えください</p>
  </section>;
  return <form noValidate className="space-y-4" onSubmit={async (event) => {
    event.preventDefault();
    if (submitting.current) return;
    const form = new FormData(event.currentTarget);
    const input = { name: String(form.get('name') ?? ''), party_size: Number(form.get('partySize')), email: String(form.get('email') ?? ''), message: String(form.get('message') ?? '') };
    const checked = validateReservationInput(input);
    setError(''); setFieldErrors({});
    if (!checked.ok) { setFieldErrors(checked.fieldErrors); return; }
    submitting.current = true; setPending(true);
    try {
      const result = await createReservationAction({ slug, performanceId, name: checked.data.name, partySize: checked.data.party_size, email: checked.data.email ?? '', message: checked.data.message ?? '', website: String(form.get('website') ?? '') });
      if (result.ok) setReceipt({ name: checked.data.name, partySize: checked.data.party_size });
      else { setError(result.error); setFieldErrors(result.fieldErrors ?? {}); }
    } catch { setError('通信に失敗しました。時間をおいてお試しください'); }
    finally { submitting.current = false; setPending(false); }
  }}>
    <label className="block">お名前（必須）<input name="name" required maxLength={RESERVATION_LIMITS.name} autoComplete="name" className="mt-1 block w-full rounded border p-2" aria-invalid={!!fieldErrors.name} /></label>
    {fieldErrors.name && <p role="alert">{fieldErrors.name}</p>}
    <label className="block">人数（必須）<select name="partySize" defaultValue="1" className="mt-1 block rounded border p-2">
      {Array.from({ length: RESERVATION_LIMITS.partySize }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}名</option>)}
    </select></label>
    {fieldErrors.party_size && <p role="alert">{fieldErrors.party_size}</p>}
    <label className="block">メールアドレス（任意）<input name="email" type="email" maxLength={RESERVATION_LIMITS.email} autoComplete="email" className="mt-1 block w-full rounded border p-2" aria-invalid={!!fieldErrors.email} /></label>
    {fieldErrors.email && <p role="alert">{fieldErrors.email}</p>}
    <label className="block">メッセージ（任意）<textarea name="message" maxLength={RESERVATION_LIMITS.message} className="mt-1 block w-full rounded border p-2" aria-invalid={!!fieldErrors.message} /></label>
    {fieldErrors.message && <p role="alert">{fieldErrors.message}</p>}
    <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <button type="submit" disabled={pending} className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50">{pending ? '送信中…' : '予約する'}</button>
  </form>;
}
