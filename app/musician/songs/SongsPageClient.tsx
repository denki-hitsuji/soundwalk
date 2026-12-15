// app/musician/songs/SongsPageClient.tsx
"use client";

import { useActFilter } from "@/lib/hooks/useActFilter";
import { ActFilterBar } from "@/components/acts/ActFilterBar";
import { buildActColorMap, getActColor } from "@/lib/utils/actColors";
import { SONG_STATUSES, songStatusLabel, filterSongs, sortSongs, type SongStatus, type SongSort } from "@/lib/utils/songs";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ACTS_UPDATED_EVENT } from "@/lib/db/actEvents";
import { ActRow, typeLabel } from "@/lib/utils/acts";
import { getSongsByActIds, SongRow } from "@/lib/api/songs";
import { addSong } from "@/lib/api/songsAction";

type Props = {
  userId: string | null;
  acts: ActRow[];
  memberActIds: Set<string>;
}

export default function SongsPageClient({userId, acts, memberActIds } : Props) {
  const { actId, setActId } = useActFilter(userId, acts);
  const colors = useMemo(() => buildActColorMap(acts), [acts]);
  const visibleActs = acts.filter(a => !actId || a.id === actId);
  const [loading, setLoading] = useState(true);
  const [songs, setSongs] =  useState<SongRow[]>([]);

  const [q, setQ] = useState("");
  const [openActIds, setOpenActIds] = useState<Set<string>>(new Set()); // 折り畳み状態

  const [view, setView] = useState<{ status: 'all' | SongStatus; sort: SongSort; mode: 'grouped' | 'flat' }>({ status: 'all', sort: 'title', mode: 'grouped' });
  useEffect(() => {
    const defaults = { status: 'all', sort: 'title', mode: 'grouped' } as const;
    let next: typeof view = defaults;
    try {
      const saved = JSON.parse(localStorage.getItem(`soundwalk:songs-view:${userId}`) ?? 'null');
      if (saved && ['all', ...SONG_STATUSES].includes(saved.status) &&
          ['title', 'newest', 'oldest'].includes(saved.sort) && ['grouped', 'flat'].includes(saved.mode)) next = saved;
    } catch { /* 壊れた保存値やストレージ禁止でも既定表示を使う。 */ }
    setView(next);
  }, [userId]);
  const changeView = (patch: Partial<typeof view>) => {
    const next = { ...view, ...patch };
    setView(next);
    try {
      if (userId) localStorage.setItem(`soundwalk:songs-view:${userId}`, JSON.stringify(next));
    } catch { /* 保存できなくても画面操作は継続する。 */ }
  };
  const scopedSongs = songs.filter(s => visibleActs.some(a => a.id === s.act_id));
  const filteredSongs = sortSongs(filterSongs(scopedSongs, { q, status: view.status }), view.sort);
  const songsByActId: Record<string, SongRow[]> = {};
  for (const song of songs) (songsByActId[song.act_id] ??= []).push(song);
  const filteredSongsByActId: Record<string, SongRow[]> = {};
  for (const song of filteredSongs) (filteredSongsByActId[song.act_id] ??= []).push(song);
  const filtering = !!q.trim() || view.status !== 'all';
  const renderSong = (s: SongRow, showAct = false) => (
    <li key={s.id}>
      <Link href={`/musician/songs/${s.id}`} className="block rounded px-2 py-2 hover:bg-gray-50">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">{s.title}</span>
          {s.song_key && <span className="rounded bg-gray-100 px-2 text-xs text-gray-700">Key: {s.song_key}</span>}
          {s.status !== 'ready' && <span className="rounded bg-gray-100 px-2 text-xs text-gray-700">{songStatusLabel(s.status)}</span>}
        </div>
        {showAct && <div className="flex items-center gap-1 text-xs text-gray-600">
          <span aria-hidden="true" className={`h-2 w-2 rounded-full ${getActColor(colors, s.act_id).dot}`} />
          {acts.find(a => a.id === s.act_id)?.name}
        </div>}
        {s.memo && <div className="mt-1 text-[11px] text-gray-600 line-clamp-2 whitespace-pre-wrap">{s.memo}</div>}
      </Link>
    </li>
  );

  const loadAll = async () => {
    setLoading(true);

    // acts（RLSで owner+member が見える前提）
    const actIds = acts.map((a) => a.id);

    // act_songs（songsテーブルは無い前提）
    const songsData = await getSongsByActIds(actIds); 

    if (!songsData) {
      console.error("load act_songs error");
      setSongs([]);
      setOpenActIds(new Set());
      setLoading(false);
      return;
    }

    const rows = (songsData ?? []) as SongRow[];
    setSongs(rows);

    // 折り畳み初期：曲がある名義は開く（名義が多くても“空名義”を畳める）
    const nextOpen = new Set<string>();
    for (const a of acts) {
      const has = rows.some((s) => s.act_id === a.id);
      if (has) nextOpen.add(a.id);
    }
    setOpenActIds(nextOpen);

    setLoading(false);
  };

  useEffect(() => {
    void loadAll();
  }, []);

  // acts の改名に追随
  useEffect(() => {
    const onUpdate = () => void loadAll();
    window.addEventListener(ACTS_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(ACTS_UPDATED_EVENT, onUpdate);
  }, []);

  const canEdit = (act: ActRow) => {
    if (!userId) return false;
    if (act.owner_profile_id === userId) return true;
    if (memberActIds.has(act.id)) return true;
    return false;
  };

  const toggleAct = (actId: string) => {
    setOpenActIds((prev) => {
      const next = new Set(prev);
      if (next.has(actId)) next.delete(actId);
      else next.add(actId);
      return next;
    });
  };

  const expandAll = () => setOpenActIds(new Set(acts.map((a) => a.id)));
  const collapseAll = () => setOpenActIds(new Set());

  const addSongLocally = async (actId: string, title: string) => {
    const t = title.trim();
    if (!t) throw new Error("曲名を入力してください");

    const data = await addSong(actId, title);

    setSongs((prev) => [data, ...prev]);

    // 追加した名義は自動で開く
    setOpenActIds((prev) => new Set(prev).add(actId));
  };

  if (loading) {
    return <main className="text-sm text-gray-500">読み込み中…</main>;
  }

  if (!userId) {
    return (
      <main className="space-y-2">
        <h1 className="text-xl font-bold">曲目</h1>
        <div className="rounded-lg border bg-white p-4 text-sm text-gray-600">
          ログインすると、名義ごとの曲リストを管理できます。
        </div>
        <Link href="/login" className="text-sm text-blue-700 hover:underline">
          ログインへ
        </Link>
      </main>
    );
  }

  if (acts.length === 0) {
    return (
      <main className="space-y-2">
        <h1 className="text-xl font-bold">曲目</h1>
        <div className="rounded-lg border bg-white p-4 text-sm text-gray-600">
          まずは名義（アクト）を作成してください。
          <Link href="/musician/acts" className="ml-2 text-blue-700 hover:underline">
            名義を作る
          </Link>
        </div>
      </main>
    );
  }

  const hasAny = !filtering || filteredSongs.length > 0;

  return (
    <main className="space-y-4 max-w-4xl">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">曲目</h1>
          <p className="text-xs text-gray-600 mt-1">
            一覧は探す場所。キー・状態・メモは曲詳細で編集できます。
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="rounded border px-3 py-1.5 text-xs font-medium hover:bg-gray-50"
          >
            再読み込み
          </button>
          <Link href="/musician" className="text-xs text-blue-600 underline underline-offset-2">
            ダッシュボードへ
          </Link>
        </div>
      </header>

      <ActFilterBar acts={acts} selectedActId={actId} onChange={setActId} colors={colors} />
      <div role="group" aria-label="状態で絞り込み" className="flex gap-2 overflow-x-auto py-2">
        {(['all', ...SONG_STATUSES] as const).map(status => (
          <button key={status} type="button" aria-pressed={view.status === status} onClick={() => changeView({ status })}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-sm text-gray-800 ${view.status === status ? 'bg-gray-100 border-gray-600 font-bold ring-1 ring-current' : 'bg-white border-gray-300'}`}>
            {status === 'all' ? 'すべて' : songStatusLabel(status)} ({scopedSongs.filter(s => status === 'all' || s.status === status).length})
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        <select aria-label="並べ替え" value={view.sort} onChange={e => changeView({ sort: e.target.value as SongSort })} className="rounded border px-3 py-2 text-sm">
          <option value="title">曲名順</option><option value="newest">新しい順</option><option value="oldest">古い順</option>
        </select>
        <div role="group" aria-label="表示" className="flex gap-2">
          {(['grouped', 'flat'] as const).map(mode => <button key={mode} type="button" aria-pressed={view.mode === mode}
            onClick={() => changeView({ mode })} className={`rounded border px-3 py-2 text-sm ${view.mode === mode ? 'bg-gray-100 font-bold' : 'bg-white'}`}>
            {mode === 'grouped' ? '名義ごと' : 'まとめて'}
          </button>)}
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="曲名・メモで検索"
          className="w-full sm:flex-1 rounded border px-3 py-2 text-sm"
        />

        {view.mode === "grouped" && <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={expandAll}
            className="rounded border px-3 py-2 text-xs hover:bg-gray-50"
          >
            全部ひらく
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="rounded border px-3 py-2 text-xs hover:bg-gray-50"
          >
            全部たたむ
          </button>
        </div>}
      </div>

      {view.mode === "flat" && <p className="text-sm text-gray-600">全 {filteredSongs.length} 曲</p>}
      {!hasAny ? (
        <div className="rounded border bg-white p-4 text-sm text-gray-600">
          該当する曲がありません。
        </div>
      ) : view.mode === "flat" ? (
        <ul className="rounded-xl border bg-white p-4 space-y-1">{filteredSongs.map(s => renderSong(s, true))}</ul>
      ) : (
        <div className="space-y-3">
          {visibleActs.map((act) => {
            const list = filteredSongsByActId[act.id] ?? [];
            const total = (songsByActId[act.id] ?? []).length;
            const editable = canEdit(act);
            const open = actId === act.id || openActIds.has(act.id);

            // 検索時：ヒット0の名義は非表示（スクロール量削減）
            const searching = filtering;
            if (searching && list.length === 0) return null;

            return (
              <section key={act.id} className="rounded-xl border bg-white shadow-sm">
                <button
                  type="button"
                  onClick={() => toggleAct(act.id)}
                  className="w-full px-4 py-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 text-left">
                    <div className="text-sm font-semibold truncate">{act.name}</div>
                    <div className="text-[11px] text-gray-500">
                      {typeLabel(act.act_type)} / {searching ? `${list.length}件ヒット（全${total}曲）` : `${total}曲`}
                    </div>
                  </div>
                  <span className="text-xs text-gray-500">{open ? "▲" : "▼"}</span>
                </button>

                {open && (
                  <div className="px-4 pb-4 space-y-3">
                    {total === 0 ? (
                      <div className="text-sm text-gray-600">まだ曲が登録されていません。</div>
                    ) : (
                      <ul className="space-y-1">
                        {list.map(s => renderSong(s))}
                      </ul>
                    )}

                    <div className="pt-3 border-t">
                      {editable ? (
                        <InlineAdd onAdd={(title) => addSongLocally(act.id, title)} />
                      ) : (
                        <div className="text-[11px] text-gray-500">
                          この名義は閲覧のみです（編集権限なし）
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}

function InlineAdd({ onAdd }: { onAdd: (title: string) => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    const t = title.trim();
    if (!t) {
      setErr("曲名を入力してください");
      return;
    }
    setErr(null);
    setAdding(true);
    try {
      await onAdd(t);
      setTitle("");
    } catch (e: any) {
      setErr(e?.message ?? "追加に失敗しました");
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="曲名を追加"
          className="flex-1 rounded border px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={() => void submit()}
          disabled={adding}
          className={[
            "shrink-0 rounded bg-emerald-600 px-3 py-2 text-sm font-medium text-white",
            adding ? "opacity-60" : "hover:bg-emerald-700",
          ].join(" ")}
        >
          {adding ? "追加中…" : "追加"}
        </button>
      </div>
      {err && <div className="text-[11px] text-red-600">{err}</div>}
    </div>
  );
}
