"use client";

import { useEffect, useRef, useState } from "react";

export const performanceActStorageKey = (userId: string) => `soundwalk:last-performance-act:${userId}`;

export function usePerformanceAct(userId: string | null, acts: { id: string }[], queryActId?: string | null) {
  const validQuery = acts.some(a => a.id === queryActId) ? queryActId! : "";
  const [actId, setValue] = useState(validQuery || (acts.length === 1 ? acts[0].id : ""));
  const manuallySelected = useRef(false);
  useEffect(() => {
    if (manuallySelected.current) return;
    let previous = "";
    try { previous = userId ? localStorage.getItem(performanceActStorageKey(userId)) ?? "" : ""; }
    catch { /* ストレージ無効でも登録を続けられるようにする。 */ }
    const next = validQuery || (acts.some(a => a.id === previous) ? previous : "") || (acts.length === 1 ? acts[0].id : "");
    // 外部ストレージはマウント後に読み、SSRの初期描画を一致させる。
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setValue(next);
  }, [userId, acts, validQuery]);
  function setActId(value: string) { manuallySelected.current = true; setValue(value); }
  function rememberAct() {
    try { if (userId) localStorage.setItem(performanceActStorageKey(userId), actId); }
    catch { /* 保存成功をストレージの制限で失敗扱いにしない。 */ }
  }
  return { actId, setActId, rememberAct };
}
