"use client";

import { useId, useRef, useState } from "react";
import { reassignPerformanceActAction } from "@/lib/api/performancesAction";
import type { ActRow } from "@/lib/utils/acts";

type Props = {
  performanceId: string;
  profileId: string | null;
  currentProfileId: string | null;
  eventId: string | null;
  actId: string | null;
  actName: string;
  acts: ActRow[];
  hasSetlistSongs: boolean;
  hasLinkedRehearsals: boolean;
  reservationEnabled: boolean;
  onSuccess: (act: ActRow) => void;
};

export function ReassignPerformanceAct(props: Props) {
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const groupId = useId();
  if (props.eventId || !props.currentProfileId || props.currentProfileId !== props.profileId
    || (props.actId && props.acts.length < 2)) return null;

  const target = props.acts.find(a => a.id === selected && a.id !== props.actId);
  const options = props.actId && !props.acts.some(a => a.id === props.actId)
    ? [{ id: props.actId, name: props.actName }, ...props.acts]
    : props.acts;
  const change = async () => {
    if (!target || submitting.current) return;
    // React の再描画より前の連続タップでも二重送信しない。
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await reassignPerformanceActAction({ performanceId: props.performanceId, actId: target.id });
      if (!result.ok) { setError(result.error); return; }
      props.onSuccess(result.act);
      setEditing(false);
    } catch {
      setError("出演名義の変更に失敗しました。再読み込みしてお試しください。");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const buttonClass = "min-h-11 rounded border border-gray-300 bg-white px-4 py-2 text-base text-gray-900 disabled:bg-gray-100 disabled:text-gray-400";
  return <div className="mt-2 min-w-0 w-full">
    {editing ? <div className="rounded-lg border border-gray-300 bg-white p-4 text-gray-900">
      <h3 id={groupId} className="text-base font-semibold">出演名義を選ぶ</h3>
      <div role="radiogroup" aria-labelledby={groupId} className="mt-3 space-y-2">
        {options.map(act => {
          const current = act.id === props.actId;
          const checked = act.id === selected;
          return <label key={act.id} className={`flex min-h-11 items-center gap-3 rounded-lg border-2 px-3 py-2 text-base ${
            current ? "cursor-not-allowed border-gray-200 bg-gray-100 text-gray-500"
              : checked ? "border-blue-700 bg-blue-50 text-blue-900"
                : "border-gray-300 bg-white"
          } ${busy ? "cursor-wait" : ""}`}>
            <input type="radio" name={groupId} value={act.id} checked={checked}
              disabled={busy || current} className="h-5 w-5 shrink-0 accent-blue-700"
              onChange={() => { setSelected(act.id); setError(""); }} />
            <span className="min-w-0 flex-1 break-words">{act.name}</span>
            {current && <span className="shrink-0 text-sm">現在</span>}
            {checked && <span aria-hidden="true" className="font-bold">✓</span>}
          </label>;
        })}
      </div>
      {target && <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-3 text-gray-900">
        <p className="break-words text-base font-medium">出演名義を『{props.actName}』から『{target.name}』に変更します。</p>
        <div className="mt-2 space-y-2 text-sm text-gray-700">
          {props.hasSetlistSongs && <p>セットリストは元の名義の曲のまま残ります。</p>}
          {props.hasLinkedRehearsals && <p>リハーサルの紐づけは元のまま残ります。</p>}
          {props.reservationEnabled && <p>予約フォームのURLが変わります。告知済みのURLは使えなくなります。</p>}
        </div>
        <button type="button" className="mt-4 min-h-11 w-full rounded bg-blue-700 px-4 py-2 text-base font-semibold text-white disabled:bg-gray-400"
          disabled={busy} onClick={() => void change()}>
          {busy ? "変更中…" : "この名義に変更する"}
        </button>
        {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
      </div>}
      <button type="button" className={`${buttonClass} mt-6`} disabled={busy}
        onClick={() => { setEditing(false); setSelected(""); setError(""); }}>キャンセル</button>
    </div> : <button type="button" className={buttonClass}
      onClick={() => { setSelected(""); setEditing(true); setError(""); }}>名義を変更</button>}
  </div>;
}
