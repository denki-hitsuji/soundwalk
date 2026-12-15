"use client";

import { useEffect, useState } from "react";

export function useSiteOrigin(): string {
  const [origin, setOrigin] = useState("");
  // サーバー描画と初回クライアント描画を一致させるため、マウント後に取得する。
  useEffect(() => {
    setOrigin(process.env.NEXT_PUBLIC_SITE_URL || window.location.origin);
  }, []);
  return origin;
}
