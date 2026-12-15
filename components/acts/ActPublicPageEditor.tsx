"use client";

import { useEffect, useRef, useState } from "react";
import { createActPublicPageAction, getActPublicPageAction, saveActPublicPageProfileAction, setActPublicPageVisibilityAction } from "@/lib/api/actPublicPagesAction";
import { INVALID_PUBLIC_PAGE_SLUG, publicPageSlugLooksValid, type ActPublicPageRow } from "@/lib/utils/actPublicPages";

type Notice = { error?: boolean; text: string } | null;
type Operation = "create" | "profile" | "visibility";
const buttonClass = "min-h-11 rounded border px-3 py-2 text-base font-medium whitespace-nowrap disabled:opacity-60";

function Message({ notice }: { notice: Notice }) {
  return notice ? <p role={notice.error ? "alert" : "status"} className={notice.error ? "text-red-700" : "text-gray-700"}>{notice.text}</p> : null;
}

export default function ActPublicPageEditor({ actId }: { actId: string }) {
  return <Editor key={actId} actId={actId} />;
}

function Editor({ actId }: { actId: string }) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<Notice>(null);
  const [reload, setReload] = useState(0);
  const [row, setRow] = useState<ActPublicPageRow | null>(null);
  const [slugDraft, setSlugDraft] = useState("");
  const [headline, setHeadline] = useState("");
  const [body, setBody] = useState("");
  const [pending, setPending] = useState<Operation | null>(null);
  const busy = useRef(false);
  const [notices, setNotices] = useState<Partial<Record<Operation, Notice>>>({});
  const [copyNotice, setCopyNotice] = useState<Notice>(null);
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? (typeof window !== "undefined" ? window.location.origin : "");
  const publicUrl = row ? `${baseUrl}/bands/${row.slug}` : "";

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const result = await getActPublicPageAction(actId);
        if (!active) return;
        if (!result.ok) {
          setLoadError({ error: true, text: result.error });
          return;
        }
        setRow(result.page);
        setHeadline(result.page?.headline ?? "");
        setBody(result.page?.body ?? "");
        setLoadError(null);
      } catch {
        if (active) setLoadError({ error: true, text: "公開ページ情報を取得できませんでした。再読込してください。" });
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [actId, reload]);

  async function save(operation: Operation) {
    if (busy.current) return;
    const slug = slugDraft.trim().toLowerCase();
    if (operation === "create" && !publicPageSlugLooksValid(slug)) {
      setNotices(prev => ({ ...prev, create: { error: true, text: INVALID_PUBLIC_PAGE_SLUG } }));
      return;
    }
    busy.current = true;
    setPending(operation);
    setNotices(prev => ({ ...prev, create: null, [operation]: null }));
    try {
      const result = operation === "create"
        ? await createActPublicPageAction({ actId, slug })
        : operation === "profile"
          ? await saveActPublicPageProfileAction({ actId, headline, body })
          : await setActPublicPageVisibilityAction({ actId, isPublic: !row?.is_public });
      if (!result.ok) {
        setNotices(prev => ({ ...prev, [operation]: { error: true, text: result.error } }));
        return;
      }
      // 公開切替や保存の応答で、入力中のプロフィールを上書きしない。
      setRow(result.page);
      const text = operation === "create" ? "公開ページを作成しました。まだ非公開です。"
        : operation === "profile" ? "プロフィールを保存しました。"
          : result.page.is_public ? "公開しました。" : "非公開に戻しました。";
      setNotices(prev => ({ ...prev, [operation]: { text } }));
    } catch {
      setNotices(prev => ({ ...prev, [operation]: { error: true, text: "通信に失敗しました。もう一度お試しください。" } }));
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopyNotice({ text: "コピーしました。" });
    } catch {
      setCopyNotice({ error: true, text: "コピーできませんでした。URLを長押ししてコピーしてください。" });
    }
  }

  function reloadPage() {
    setLoading(true);
    setNotices({});
    setCopyNotice(null);
    setReload(value => value + 1);
  }

  if (loading) return <p className="text-gray-700">公開ページ情報を読み込み中…</p>;
  if (loadError) return <div className="space-y-2 text-gray-700"><Message notice={loadError} /><button type="button" className={buttonClass} onClick={reloadPage}>再読込</button></div>;

  return (
    <div className="min-w-0 space-y-4 text-gray-700">
      <p className="text-sm text-gray-700">プロフィールと今後のライブ予定を、URLで共有できます。（未確定のライブは公開されません）</p>
      <Message notice={notices.create ?? null} />
      {!row ? (
        <div className="space-y-2 text-gray-700">
          <p className="text-sm text-gray-700">URLの末尾を決めて、公開ページを作成します。</p>
          <label className="block text-gray-700">URLの末尾
            <input value={slugDraft} onChange={e => setSlugDraft(e.target.value)} placeholder="例: the_holidays" className="mt-1 w-full rounded border px-3 py-2 text-base font-normal text-gray-900" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          </label>
          <p className="break-all text-sm text-gray-700">英小文字/数字/_、3〜30文字。URLは {baseUrl}/bands/&lt;slug&gt;</p>
          <button type="button" onClick={() => void save("create")} disabled={!!pending} className={`${buttonClass} bg-blue-600 text-white`}>{pending === "create" ? "作成中…" : "公開ページを作る"}</button>
        </div>
      ) : (
        <>
          <div className="space-y-2 text-gray-700">
            <span className={`inline-block whitespace-nowrap rounded px-2 py-1 font-medium ${row.is_public ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-700"}`}>{row.is_public ? "公開中" : "非公開"}</span>
            <p className="text-gray-700">{row.is_public ? "URLを知っている人は誰でも見られます。" : "このページはまだ誰にも見えません。URLを開いても表示されません。"}</p>
            <button type="button" onClick={() => void save("visibility")} disabled={!!pending} className={`${buttonClass} ${row.is_public ? "bg-white text-gray-700" : "bg-blue-600 text-white"}`}>
              {pending === "visibility" ? (row.is_public ? "非公開に戻しています…" : "公開中にしています…") : row.is_public ? "非公開に戻す" : "公開する"}
            </button>
            <Message notice={notices.visibility ?? null} />
          </div>
          <div className="space-y-2 rounded border bg-gray-50 p-3 text-gray-700">
            <p className="text-sm text-gray-700">公開URL</p>
            <p className="break-all font-mono text-base text-gray-800">{publicUrl}</p>
            <div className="flex flex-wrap gap-2 text-gray-700">
              <button type="button" onClick={() => void copyUrl()} className={`${buttonClass} bg-white text-gray-700`}>コピー</button>
              {row.is_public && <a href={publicUrl} target="_blank" rel="noreferrer" className={`${buttonClass} inline-flex items-center bg-white text-gray-700`}>開く</a>}
            </div>
            {!row.is_public && <p className="text-sm text-gray-700">公開すると、このURLで見られるようになります。</p>}
            <p className="break-all text-sm text-gray-700">URLの末尾: {row.slug}（変更不可）</p>
            <Message notice={copyNotice} />
          </div>
          <label className="block text-gray-700">見出し（任意）
            <input value={headline} onChange={e => setHeadline(e.target.value)} className="mt-1 w-full rounded border px-3 py-2 text-base font-normal text-gray-900" placeholder="例：茨城を拠点に活動するロックバンド" />
          </label>
          <label className="block text-gray-700">本文（任意）
            <textarea value={body} onChange={e => setBody(e.target.value)} className="mt-1 min-h-[140px] w-full rounded border px-3 py-2 text-base font-normal text-gray-900" placeholder="バンド紹介、サウンドの特徴、連絡先など" />
          </label>
          <div className="flex flex-wrap gap-2 text-gray-700">
            <button type="button" onClick={() => void save("profile")} disabled={!!pending} className={`${buttonClass} bg-blue-600 text-white`}>{pending === "profile" ? "保存中…" : "プロフィールを保存"}</button>
            <button type="button" onClick={reloadPage} disabled={!!pending} className={`${buttonClass} bg-white text-gray-700`}>入力を元に戻す</button>
          </div>
          <Message notice={notices.profile ?? null} />
        </>
      )}
    </div>
  );
}
