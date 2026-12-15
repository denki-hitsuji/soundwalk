"use client";

import { useRef, useState } from "react";
import { addPrepTemplateAction, deletePrepTemplateAction, importDefaultPrepTemplatesAction, reorderPrepTemplatesAction, updatePrepTemplateAction } from "@/lib/api/prepTasksAction";
import { offsetLabel, type PrepTemplate, validateTemplateInput } from "@/lib/utils/prepTasks";
import { buildActColorMap, getActColor } from "@/lib/utils/actColors";

export function ChecklistClient({ initialTemplates, acts }: { initialTemplates: PrepTemplate[]; acts: { id: string; name: string }[] }) {
  const [templates, setTemplates] = useState(initialTemplates);
  const [editing, setEditing] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [days, setDays] = useState(14);
  const [direction, setDirection] = useState("before");
  const [actId, setActId] = useState("");
  const [upcoming, setUpcoming] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef<string | null>(null);
  const defaultIds = useRef<string[] | null>(null);
  const colors = buildActColorMap(acts);
  function reset() { setEditing(null); setLabel(""); setDays(14); setDirection("before"); setActId(""); requestId.current = null; }
  async function run(action: () => Promise<PrepTemplate[]>) {
    setBusy(true); setError("");
    try { setTemplates(await action()); return true; }
    catch (e) { setError(e instanceof Error ? e.message : "保存に失敗しました。もう一度お試しください。"); return false; }
    finally { setBusy(false); }
  }
  function timing(offset: number) { setDays(Math.abs(offset)); setDirection(offset === 0 ? "today" : offset < 0 ? "before" : "after"); }
  return <main className="space-y-4">
    <h1 className="text-xl font-bold">準備チェックリストのひな型</h1>
    <p className="text-sm text-gray-600">ライブを登録すると、このひな型からチェックリストが作られます</p>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {!templates.length && <div className="rounded border p-4 space-y-2">
      <p>いまは標準の 3 項目（告知 2週前・1週前・前日）が使われます</p>
      <button disabled={busy} className="text-blue-700 underline" onClick={() => {
        defaultIds.current ??= Array.from({ length: 3 }, () => crypto.randomUUID());
        void run(() => importDefaultPrepTemplatesAction(defaultIds.current!));
      }}>標準の項目を取り込んで編集する</button>
    </div>}
    <ul className="space-y-2">{templates.map((t, i) => <li key={t.id} className="rounded border bg-white p-3 flex flex-wrap items-center gap-3">
      <span className="font-medium">{t.label}</span><span>{offsetLabel(t.offset_days)}</span>
      <span className="text-sm">{t.act_id ? <><span aria-hidden="true" className={`inline-block w-2 h-2 rounded-full mr-1 ${getActColor(colors, t.act_id).dot}`} />{acts.find(a => a.id === t.act_id)?.name ?? "名義（参照不可）"}</> : "すべての名義"}</span>
      <button disabled={busy || i === 0} aria-label={`${t.label}を上へ`} onClick={() => void run(() => reorderPrepTemplatesAction(templates[i - 1].id, t.id))}>↑</button>
      <button disabled={busy || i === templates.length - 1} aria-label={`${t.label}を下へ`} onClick={() => void run(() => reorderPrepTemplatesAction(t.id, templates[i + 1].id))}>↓</button>
      <button disabled={busy} onClick={() => { setEditing(t.id); setLabel(t.label); timing(t.offset_days); setActId(t.act_id ?? ""); }}>編集</button>
      <button disabled={busy} onClick={() => {
        if (window.confirm("ひな型を削除しますか？登録済みのライブのチェックリストは変わりません")) void run(() => deletePrepTemplateAction(t.id)).then(ok => { if (ok && editing === t.id) reset(); });
      }}>削除</button>
    </li>)}</ul>
    <form className="rounded border bg-white p-4 space-y-3" onSubmit={async e => {
      e.preventDefault();
      const ok = await run(async () => {
        const input = validateTemplateInput({ label, offset_days: direction === "today" ? 0 : days * (direction === "before" ? -1 : 1), act_id: actId || null });
        if (editing) return updatePrepTemplateAction(editing, input);
        requestId.current ??= crypto.randomUUID();
        return addPrepTemplateAction(input, upcoming, requestId.current);
      });
      if (ok) reset();
    }}>
      <h2 className="font-semibold">{editing ? "ひな型を編集" : "ひな型を追加"}</h2>
      <label className="block">ラベル<input className="block border rounded p-2 w-full" value={label} onChange={e => setLabel(e.target.value)} maxLength={60} required /></label>
      <div className="flex flex-wrap gap-2">
        <label>日数<input className="block border rounded p-2 w-24" type="number" min={0} max={direction === "before" ? 365 : 30} step={1} disabled={direction === "today"} value={days} onChange={e => setDays(Number(e.target.value))} required /></label>
        <label>タイミング<select className="block border rounded p-2" value={direction} onChange={e => setDirection(e.target.value)}><option value="before">日前</option><option value="today">当日</option><option value="after">日後</option></select></label>
      </div>
      <div className="flex flex-wrap gap-2">{[-30, -14, -7, -3, -1, 0].map(d => <button type="button" className="text-sm rounded border px-2 py-1" key={d} onClick={() => timing(d)}>{d === -30 ? "1か月前" : offsetLabel(d)}</button>)}</div>
      <label className="block">対象<select className="block border rounded p-2" value={actId} onChange={e => setActId(e.target.value)}><option value="">すべての名義</option>{acts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}{actId && !acts.some(a => a.id === actId) && <option value={actId}>名義（参照不可）</option>}</select></label>
      {!editing && <label className="block"><input type="checkbox" checked={upcoming} onChange={e => setUpcoming(e.target.checked)} /> 登録済みの今後のライブにも追加する</label>}
      <button disabled={busy} className="rounded bg-blue-700 text-white px-4 py-2">{editing ? "保存" : "追加"}</button>
      {editing && <button type="button" disabled={busy} className="ml-3" onClick={reset}>キャンセル</button>}
    </form>
  </main>;
}
