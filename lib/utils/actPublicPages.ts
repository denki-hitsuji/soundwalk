export type ActPublicPageRow = {
  act_id: string;
  slug: string;
  is_public: boolean;
  headline: string | null;
  body: string | null;
  updated_at?: string;
};

export const INVALID_PUBLIC_PAGE_SLUG = "URLの末尾は英小文字/数字/_のみ、3〜30文字、先頭は英数字で指定してください。";

export function publicPageSlugLooksValid(slug: unknown): slug is string {
  return typeof slug === "string" && /^[a-z0-9][a-z0-9_]{2,29}$/.test(slug);
}
