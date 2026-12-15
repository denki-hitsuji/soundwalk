"use client";

import { useState } from "react";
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
  const [selected, setSelected] = useState(props.actId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (props.eventId || !props.currentProfileId || props.currentProfileId !== props.profileId
    || (props.actId && props.acts.length < 2)) return null;

  const change = async () => {
    const target = props.acts.find(a => a.id === selected);
    if (!target) return;
    const lines = [`出演名義を『${props.actName}』から『${target.name}』に変更します。`];
    if (props.hasSetlistSongs) lines.push("セットリストは元の名義の曲のまま残ります。");
    if (props.hasLinkedRehearsals) lines.push("リハーサルの紐づけは元のまま残ります。");
    if (props.reservationEnabled) lines.push("予約フォームのURLが変わります。告知済みのURLは使えなくなります。");
    if (!window.confirm(lines.join("\n"))) return;
    setBusy(true);
    setError("");
    try {
      const result = await reassignPerformanceActAction({ performanceId: props.performanceId, actId: selected });
      if (!result.ok) { setError(result.error); return; }
      props.onSuccess(result.act);
      setEditing(false);
    } catch {
      setError("出演名義の変更に失敗しました。再読み込みしてお試しください。");
    } finally {
      setBusy(false);
    }
  };
  const buttonClass = "rounded border px-2 py-1 text-xs disabled:opacity-50";
  return <div className="mt-2">
    {editing ? <div className="flex flex-wrap items-center gap-2">
      <select aria-label="出演名義" className="rounded border px-2 py-1 text-sm" value={selected}
        disabled={busy} onChange={e => setSelected(e.target.value)}>
        {!props.actId && <option value="">名義を選択</option>}
        {props.actId && !props.acts.some(a => a.id === props.actId) && <option value={props.actId}>{props.actName}</option>}
        {props.acts.map(act => <option key={act.id} value={act.id}>{act.name}</option>)}
      </select>
      <button type="button" className={buttonClass} disabled={busy || !selected || selected === props.actId} onClick={() => void change()}>
        {busy ? "変更中…" : "変更する"}
      </button>
      <button type="button" className={buttonClass} disabled={busy} onClick={() => { setEditing(false); setError(""); }}>キャンセル</button>
    </div> : <button type="button" className={buttonClass} onClick={() => { setSelected(props.actId ?? ""); setEditing(true); setError(""); }}>名義を変更</button>}
    {error && <p role="alert" className="mt-1 text-xs text-red-600">{error}</p>}
  </div>;
}
