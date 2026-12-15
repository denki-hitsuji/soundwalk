"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import type { PrepTaskRow } from "@/lib/utils/performance";
import { dueStatus, sortTasks, taskLabel } from "@/lib/utils/prepTasks";

type Props = {
  tasks: PrepTaskRow[]; today: string; eventDate: string;
  onToggle: (id: string, done: boolean) => Promise<PrepTaskRow>;
  onAdd: (label: string, dueDate: string) => Promise<PrepTaskRow>;
  onDelete: (id: string) => Promise<void>;
};
export function PrepChecklist({ tasks, today, eventDate, onToggle, onAdd, onDelete }: Props) {
  // 親の再取得も反映しつつ、未確定のチェックだけを重ねる。
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(new Set<string>());
  const [label, setLabel] = useState("");
  const [due, setDue] = useState(today);
  const rows = sortTasks(tasks.map(t => ({ ...t, is_done: overrides[t.id] ?? t.is_done })));
  if (eventDate < today && !rows.length) return null;
  async function toggle(task: PrepTaskRow) {
    if (pending.current.has(task.id)) return;
    pending.current.add(task.id); setError("");
    setOverrides(prev => ({ ...prev, [task.id]: !task.is_done }));
    try { await onToggle(task.id, !task.is_done); }
    catch { setError("チェックの更新に失敗しました。もう一度お試しください。"); }
    finally {
      pending.current.delete(task.id);
      setOverrides(prev => { const next = { ...prev }; delete next[task.id]; return next; });
    }
  }
  return <section className="rounded-xl border bg-white p-4 space-y-3">
    <div className="flex justify-between gap-2"><h2 className="font-semibold">準備チェックリスト</h2><span>{rows.filter(t => t.is_done).length}/{rows.length} 完了</span></div>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <ul className="space-y-2">{rows.map(task => {
      const status = dueStatus(task.due_date, today, task.is_done);
      const [month, day] = task.due_date.slice(5).split("-").map(Number);
      return <li key={task.id} className="flex items-center gap-2">
        <label className="flex flex-1 items-center gap-2">
          <input type="checkbox" checked={task.is_done} disabled={task.id in overrides} onChange={() => void toggle(task)} />
          <span className={task.is_done ? "line-through text-gray-500" : ""}>{taskLabel(task)}</span>
          <span className={`text-xs ${status.tone === "overdue" ? "text-red-700" : status.tone === "soon" ? "text-amber-800 font-bold" : "text-gray-500"}`}>{month}/{day} {status.text}</span>
        </label>
        <button type="button" disabled={busy || task.id in overrides} aria-label={`${taskLabel(task)}を削除`} className="text-xs text-gray-500 underline" onClick={async () => {
          if (!window.confirm("この項目を削除しますか？")) return;
          setBusy(true); setError("");
          try { await onDelete(task.id); } catch { setError("項目の削除に失敗しました。"); } finally { setBusy(false); }
        }}>削除</button>
      </li>;
    })}</ul>
    {adding ? <form className="flex flex-wrap gap-2" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setError("");
      try { await onAdd(label, due); setLabel(""); setAdding(false); } catch { setError("項目の追加に失敗しました。入力を確認してください。"); } finally { setBusy(false); }
    }}>
      <label>ラベル<input className="block rounded border p-2" value={label} onChange={e => setLabel(e.target.value)} required maxLength={60} /></label>
      <label>期日<input className="block rounded border p-2" type="date" value={due} onChange={e => setDue(e.target.value)} required /></label>
      <button disabled={busy} className="rounded border px-3">追加</button>
      <button type="button" disabled={busy} onClick={() => setAdding(false)}>キャンセル</button>
    </form> : <button type="button" onClick={() => setAdding(true)} className="text-blue-700 underline">項目を追加</button>}
    <div><Link className="text-sm text-blue-700 underline" href="/musician/checklist">ひな型を編集</Link></div>
  </section>;
}
