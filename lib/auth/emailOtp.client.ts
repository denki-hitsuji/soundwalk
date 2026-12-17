"use client";

import { sanitizeNextPath } from "@/lib/auth/redirect";
import { supabase } from "@/lib/supabase/client";

type AuthErrorLike = { code?: string; status?: number; message?: string } | null | undefined;

export type EmailOtpResult = { ok: true } | { ok: false; message: string };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email);
}

// Supabase の OTP は既定6桁（設定で最大10桁）。全角数字や空白・ハイフン混じりの貼り付けも受ける。
export function normalizeOtp(raw: string): string {
  return raw
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/\D/g, "");
}

export function isValidOtp(token: string): boolean {
  return /^\d{6,10}$/.test(token);
}

// Supabase の英語メッセージや内部情報を画面に出さないよう、固定の日本語に置き換える。
export function emailOtpErrorMessage(error: AuthErrorLike, phase: "send" | "verify"): string {
  const code = error?.code ?? "";
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || error?.status === 429) {
    return "短い間に何度も送信されました。少し時間をおいてからもう一度お試しください";
  }
  if (code === "otp_expired" || code === "otp_disabled") {
    return "コードが正しくないか、有効期限が切れています。新しいコードを送り直してください";
  }
  if (code === "email_address_invalid" || code === "validation_failed") {
    return "メールアドレスを確認してください";
  }
  if (code === "signup_disabled" || code === "email_provider_disabled") {
    return "現在メールでのログインは受け付けていません。Googleでログインしてください";
  }
  return phase === "send"
    ? "コードを送れませんでした。時間をおいてもう一度お試しください"
    : "ログインできませんでした。コードを確認してもう一度お試しください";
}

export async function sendEmailLoginCode(rawEmail: string, next: string): Promise<EmailOtpResult> {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) return { ok: false, message: "メールアドレスを確認してください" };

  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      // メール内のリンクから入った場合も、Googleと同じコールバックで next へ戻す。
      emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(sanitizeNextPath(next))}`,
    },
  });
  return error ? { ok: false, message: emailOtpErrorMessage(error, "send") } : { ok: true };
}

export async function verifyEmailLoginCode(rawEmail: string, rawToken: string): Promise<EmailOtpResult> {
  const email = normalizeEmail(rawEmail);
  const token = normalizeOtp(rawToken);
  if (!isValidOtp(token)) return { ok: false, message: "メールに届いた数字のコードを入力してください" };

  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  return error ? { ok: false, message: emailOtpErrorMessage(error, "verify") } : { ok: true };
}
