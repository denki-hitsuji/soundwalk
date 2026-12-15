"use server";

import { revalidatePath } from "next/cache";
import { createActPublicPageDb, getActPublicPageDb, setActPublicPageVisibilityDb, updateActPublicPageProfileDb } from "@/lib/db/bandPublicPages";
import { INVALID_PUBLIC_PAGE_SLUG, publicPageSlugLooksValid } from "@/lib/utils/actPublicPages";

function failure(error: unknown, message: string) {
  console.error(message, error);
  return { ok: false as const, error: message };
}

export async function getActPublicPageAction(actId: string) {
  try {
    return { ok: true as const, page: await getActPublicPageDb(actId) };
  } catch (error) {
    return failure(error, "公開ページ情報を取得できませんでした。再読込してください。");
  }
}

export async function createActPublicPageAction({ actId, slug }: { actId: string; slug: string }) {
  if (!publicPageSlugLooksValid(slug)) return { ok: false as const, error: INVALID_PUBLIC_PAGE_SLUG };
  try {
    return { ok: true as const, page: await createActPublicPageDb({ actId, slug }) };
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      return { ok: false as const, error: "このURLの末尾は既に使われています。" };
    }
    return failure(error, "公開ページを作成できませんでした。もう一度お試しください。");
  }
}

export async function saveActPublicPageProfileAction({ actId, headline, body }: { actId: string; headline: string; body: string }) {
  if (typeof headline !== "string" || typeof body !== "string") return { ok: false as const, error: "見出しと本文を確認してください。" };
  try {
    const page = await updateActPublicPageProfileDb({ actId, headline: headline.trim() || null, body: body.trim() ? body : null });
    revalidatePath(`/bands/${page.slug}`);
    return { ok: true as const, page };
  } catch (error) {
    return failure(error, "プロフィールを保存できませんでした。もう一度お試しください。");
  }
}

export async function setActPublicPageVisibilityAction({ actId, isPublic }: { actId: string; isPublic: boolean }) {
  if (typeof isPublic !== "boolean") return { ok: false as const, error: "公開状態の指定が正しくありません。" };
  try {
    const page = await setActPublicPageVisibilityDb({ actId, isPublic });
    revalidatePath(`/bands/${page.slug}`);
    return { ok: true as const, page };
  } catch (error) {
    return failure(error, "公開状態を変更できませんでした。もう一度お試しください。");
  }
}
