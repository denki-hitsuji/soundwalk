"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export const actFilterStorageKey = (userId: string) => `soundwalk:act-filter:${userId}`;

export function useActFilter(userId: string | null, acts: { id: string }[]) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  const ids = JSON.stringify(acts.map(a => a.id).sort());
  const [actId, setValue] = useState<string | null>(null);
  const [isReady, setReady] = useState(false);
  const synced = useRef("");

  useEffect(() => {
    const key = JSON.stringify([userId, pathname, query, ids]);
    if (synced.current === key) return;
    synced.current = key;
    const validIds: string[] = JSON.parse(ids);
    const params = new URLSearchParams(query);
    let candidate = params.get("actId");
    try {
      if (!params.has("actId") && userId) candidate = localStorage.getItem(actFilterStorageKey(userId));
    } catch { /* ストレージを禁止したブラウザでもURLで絞り込める。 */ }
    const next = candidate && validIds.includes(candidate) ? candidate : null;
    // SSRと初回描画を一致させ、保存値の読み込みはマウント後に限定する。
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setValue(next);
    setReady(true);
    try {
      if (userId) {
        if (next) localStorage.setItem(actFilterStorageKey(userId), next);
        else localStorage.removeItem(actFilterStorageKey(userId));
      }
    } catch { /* 保存できなくても選択は維持する。 */ }
    if (next) params.set("actId", next);
    else params.delete("actId");
    // 保存値もURLに揃えることで、リハーサルの既存サーバー取得にも反映する。
    if (params.toString() !== query) {
      router.replace(`${pathname}${params.size ? `?${params}` : ""}`, { scroll: false });
    }
  }, [userId, pathname, query, ids, router]);

  function setActId(value: string | null) {
    const next = acts.some(a => a.id === value) ? value : null;
    setValue(next);
    try {
      if (userId) {
        if (next) localStorage.setItem(actFilterStorageKey(userId), next);
        else localStorage.removeItem(actFilterStorageKey(userId));
      }
    } catch { /* URLと画面の更新はストレージの可否に依存させない。 */ }
    const params = new URLSearchParams(query);
    if (next) params.set("actId", next);
    else params.delete("actId");
    router.replace(`${pathname}${params.size ? `?${params}` : ""}`, { scroll: false });
  }

  return { actId, setActId, isReady };
}
