"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { signInWithGoogle } from "@/lib/auth/oauth.client";
import { sendEmailLoginCode, verifyEmailLoginCode } from "@/lib/auth/emailOtp.client";
import { sanitizeNextPath } from "@/lib/auth/redirect";
import { hardNavigate } from "@/lib/utils/hardNavigate";

type EmailStep = "email" | "code";

export default function LoginClient() {
  const searchParams = useSearchParams();
  const next = useMemo(
    () => sanitizeNextPath(searchParams.get("next")),
    [searchParams]
  );
  const oauthFailed = searchParams.get("error") === "oauth";
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [emailStep, setEmailStep] = useState<EmailStep>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);

  const submit = async () => {
    setSubmitting(true);
    setError(null);

    try {
      const { error } = await signInWithGoogle(next);
      if (error) throw error;
    } catch (e: unknown) {
      setError(e instanceof Error && e.message ? e.message : "ログインに失敗しました");
    } finally {
      setSubmitting(false);
    }
  };

  const sendCode = async (e?: FormEvent) => {
    e?.preventDefault();
    setEmailBusy(true);
    setEmailError(null);
    try {
      const result = await sendEmailLoginCode(email, next);
      if (result.ok) {
        setCode("");
        setEmailStep("code");
      } else {
        setEmailError(result.message);
      }
    } catch {
      setEmailError("コードを送れませんでした。時間をおいてもう一度お試しください");
    } finally {
      setEmailBusy(false);
    }
  };

  const verifyCode = async (e: FormEvent) => {
    e.preventDefault();
    setEmailBusy(true);
    setEmailError(null);
    try {
      const result = await verifyEmailLoginCode(email, code);
      if (result.ok) {
        hardNavigate(next);
        return;
      }
      setEmailError(result.message);
    } catch {
      setEmailError("ログインできませんでした。コードを確認してもう一度お試しください");
    }
    setEmailBusy(false);
  };

  const backToEmail = () => {
    setEmailStep("email");
    setCode("");
    setEmailError(null);
  };

  return (
    <main className="space-y-4">
      <h1 className="text-xl font-bold">ログイン・新規登録</h1>
      <p className="text-sm text-gray-600">
        GoogleアカウントかメールアドレスでSoundWalkを始められます。
      </p>
      {(oauthFailed || error) && (
        <p className="text-sm text-red-600">
          {error ?? "Googleログインに失敗しました。もう一度お試しください"}
        </p>
      )}
      <div className="space-y-3">
        <button
          type="button"
          onClick={submit}
          disabled={submitting}
          className="w-full rounded bg-blue-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {submitting ? "Googleに接続中…" : "Googleでログイン"}
        </button>
      </div>

      <div className="flex items-center gap-3 text-xs text-gray-500" aria-hidden="true">
        <span className="h-px flex-1 bg-gray-200" />
        または
        <span className="h-px flex-1 bg-gray-200" />
      </div>

      <section aria-labelledby="email-login-heading" className="space-y-3">
        <h2 id="email-login-heading" className="text-sm font-semibold">
          メールでログイン
        </h2>

        {emailStep === "email" ? (
          <form onSubmit={sendCode} className="space-y-3">
            <p className="text-xs text-gray-600">
              入力したアドレスに、ログイン用のコードをお送りします。パスワードは要りません。
            </p>
            <label className="block space-y-1 text-sm">
              <span>メールアドレス</span>
              <input
                type="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded border px-3 py-2"
              />
            </label>
            <button
              type="submit"
              disabled={emailBusy || !email.trim()}
              className="w-full rounded border border-gray-300 px-3 py-2 text-sm font-medium disabled:opacity-50"
            >
              {emailBusy ? "送信中…" : "コードを送る"}
            </button>
          </form>
        ) : (
          <form onSubmit={verifyCode} className="space-y-3">
            <p className="text-xs text-gray-600">
              {email.trim()} にコードを送りました。メールに書かれた数字を入力してください。
            </p>
            <label className="block space-y-1 text-sm">
              <span>ログインコード</span>
              <input
                type="text"
                name="code"
                autoComplete="one-time-code"
                inputMode="numeric"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full rounded border px-3 py-2 tracking-widest"
              />
            </label>
            <button
              type="submit"
              disabled={emailBusy || !code.trim()}
              className="w-full rounded bg-gray-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {emailBusy ? "確認中…" : "ログイン"}
            </button>
            <div className="flex justify-between text-xs">
              <button type="button" onClick={backToEmail} className="text-gray-600 underline">
                アドレスを変える
              </button>
              <button
                type="button"
                onClick={() => void sendCode()}
                disabled={emailBusy}
                className="text-gray-600 underline disabled:opacity-50"
              >
                コードを送り直す
              </button>
            </div>
          </form>
        )}

        {emailError && <p className="text-sm text-red-600">{emailError}</p>}
      </section>
    </main>
  );
}
