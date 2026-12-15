"use client";

import { useState, useCallback } from "react";
import { countXLength } from "@/lib/utils/xLength";
import { isMobileDevice } from "@/lib/utils/device";

type Props = {
  text: string;
  /** セクション見出し（省略時: "SNS告知文"） */
  title?: string;
  /** true にすると外側の section ラッパーを省略する */
  bare?: boolean;
};

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      ta.style.top = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

export function SharePostPreview({ text, title = "SNS告知文", bare = false }: Props) {
  const [copied, setCopied] = useState(false);
  // nullなら自動生成に追随する。空文字への編集も保持するため区別する。
  const [draft, setDraft] = useState<string | null>(null);
  const currentText = draft ?? text;
  const xLength = countXLength(currentText);

  const handleCopy = useCallback(async () => {
    const ok = await copyToClipboard(currentText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [currentText]);

  const xUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(currentText)}`;
  // テキストを渡せるのはスマホのLINEアプリ向けURLだけ（PCのLINEは非対応）。
  const lineUrl = `https://line.me/R/share?text=${encodeURIComponent(currentText)}`;
  const [lineNotice, setLineNotice] = useState("");

  const handleLineClick = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (isMobileDevice(navigator.userAgent, navigator.maxTouchPoints ?? 0)) return;
    // PCでは本文を渡す手段がないので、コピーして貼り付けてもらう。
    e.preventDefault();
    const ok = await copyToClipboard(currentText);
    setLineNotice(ok
      ? "PCのLINEには本文を直接渡せないため、告知文をコピーしました。LINEに貼り付けてください"
      : "コピーできませんでした。告知文を選択してコピーしてください");
  };

  const content = (
    <>
      {!bare && <h2 className="text-sm font-semibold">{title}</h2>}

      <div className="rounded-lg border bg-gray-50 px-3 py-2">
        <textarea
          aria-label="告知文"
          value={currentText}
          onChange={(e) => { setDraft(e.target.value); setCopied(false); setLineNotice(""); }}
          rows={Math.max(4, currentText.split("\n").length)}
          className="w-full resize-y text-sm text-gray-800 font-sans leading-relaxed"
        />
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <p className="text-gray-500">編集内容は保存されません</p>
        <p className={xLength > 280 ? "text-red-600" : "text-gray-500"}>X換算 {xLength} / 280</p>
        {draft !== null && <button type="button" className="underline" onClick={() => { setDraft(null); setCopied(false); }}>自動生成に戻す</button>}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void handleCopy()}
          className={`inline-flex items-center rounded px-3 py-1.5 text-xs font-medium text-white transition-colors ${
            copied ? "bg-emerald-600" : "bg-slate-900 hover:bg-slate-700"
          }`}
        >
          {copied ? "コピーしました" : "告知文をコピー"}
        </button>

        <a
          href={xUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center rounded border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          X で共有
        </a>

        <a
          href={lineUrl}
          onClick={(e) => void handleLineClick(e)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center rounded border border-green-400 bg-white px-3 py-1.5 text-xs font-medium text-green-700 hover:bg-green-50"
        >
          LINE で共有
        </a>
      </div>
      {lineNotice && <p role="status" className="text-xs text-gray-600">{lineNotice}</p>}
    </>
  );

  if (bare) {
    return <div className="space-y-3">{content}</div>;
  }

  return (
    <section className="rounded-xl border bg-white px-4 py-3 shadow-sm space-y-3">
      {content}
    </section>
  );
}
