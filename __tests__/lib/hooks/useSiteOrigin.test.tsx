import { renderHook } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { useSiteOrigin } from "@/lib/hooks/useSiteOrigin";

const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL;
afterEach(() => {
  if (configuredOrigin === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = configuredOrigin;
});
it("returns empty during server rendering", () => {
  process.env.NEXT_PUBLIC_SITE_URL = "https://example.com";
  function Origin() { return <span>{useSiteOrigin()}</span>; }
  expect(renderToString(<Origin />)).toBe("<span></span>");
});
it("uses configured origin after mounting", () => {
  process.env.NEXT_PUBLIC_SITE_URL = "https://example.com/";
  expect(renderHook(() => useSiteOrigin()).result.current).toBe("https://example.com/");
});
it("falls back to browser origin", () => {
  process.env.NEXT_PUBLIC_SITE_URL = "";
  expect(renderHook(() => useSiteOrigin()).result.current).toBe(window.location.origin);
});
