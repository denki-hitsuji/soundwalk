"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toYmdLocal } from "@/lib/utils/date";
import { createPerformanceWithDetailsAction } from "@/lib/api/performancesAction";
import { usePerformanceAct } from "@/lib/hooks/usePerformanceAct";
import { validatePerformanceForm, type PerformanceFormErrors } from "@/lib/utils/performanceForm";
import { ActRow } from "@/lib/utils/acts";
import { hasMissingRequired } from "@/lib/forms/required";
import { RequiredLabel } from "@/components/forms/RequiredLabel";
import { sanitizeNextPath } from "@/lib/auth/redirect";

/** -------------------------
 * 必須項目定義（ここが唯一の真実）
 * ------------------------ */
const fields = {
  event_date: { label: "日付", required: true },
  act_id: { label: "出演名義", required: true },
  venue_name: { label: "会場", required: false },
  memo: { label: "メモ", required: false },
} as const;

type FieldKey = keyof typeof fields;

type Props = {
  userId: string | null;
  myActs: ActRow[];
};

export default function NewPerformanceClient({ userId, myActs }: Props) {
  const router = useRouter();
  const sp = useSearchParams();
  const returnTo = sanitizeNextPath(sp.get("returnTo"), "/musician/performances");

  // 初期値（クイックバー対応）
  const [eventDate, setEventDate] = useState(sp.get("date") ?? toYmdLocal());
  const { actId, setActId, rememberAct } = usePerformanceAct(userId, myActs, sp.get("actId"));
  const [extra, setExtra] = useState({
    title: sp.get("title") ?? "", open_time: sp.get("open") ?? "", start_time: sp.get("start") ?? "",
    load_in_time: "", set_start_time: "", set_minutes: "", customer_charge_yen: "",
  });
  const [oneDrink, setOneDrink] = useState(false);
  const [errors, setErrors] = useState<PerformanceFormErrors>({});
  const [saveError, setSaveError] = useState("");
  const [venueName, setVenueName] = useState(sp.get("venue") ?? "");
  const [memo, setMemo] = useState(sp.get("memo") ?? "");
  const [saving, setSaving] = useState(false);

  const noActs = myActs.length === 0;

  const formValues = useMemo(
    () => ({
      event_date: eventDate,
      act_id: actId,
      venue_name: venueName,
      memo,
    }),
    [eventDate, actId, venueName, memo]
  );

  const requiredKeys = useMemo(
    () =>
      (Object.keys(fields) as FieldKey[]).filter(
        (k) => fields[k].required
      ),
    []
  );

  const missingRequired = hasMissingRequired(formValues, requiredKeys);

  const handleSave = async () => {
    if (saving || missingRequired) return;
    setSaveError("");
    const result = validatePerformanceForm({ ...extra, one_drink_required: oneDrink ? true : null });
    setErrors(result.errors);
    if (!result.valid) return;
    if (!userId) {
      setSaveError("ログイン情報を取得できませんでした。");
      return;
    }
    setSaving(true);
    try {
      const id = await createPerformanceWithDetailsAction({
        profile_id: userId, act_id: actId, event_date: eventDate,
        venue_name: venueName || null, memo: memo || null, ...result.data,
      });
      rememberAct();
      router.push(sp.get("returnTo") ? returnTo : `/musician/performances/${id}`);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "保存に失敗しました。入力内容を確認して再試行してください。");
      setSaving(false);
    }
  };

  const extraField = (key: keyof typeof extra, label: string, type = "text", placeholder?: string) => (
    <div>
      <label htmlFor={key} className="text-sm font-medium">{label}</label>
      <input id={key} type={type} inputMode={type === "number" ? "numeric" : undefined}
        className="mt-1 border rounded px-2 py-2 w-full" value={extra[key]}
        placeholder={placeholder} aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `${key}-error` : undefined}
        onChange={e => setExtra(p => ({ ...p, [key]: e.target.value }))} />
      {errors[key] && <p id={`${key}-error`} className="text-xs text-red-600">{errors[key]}</p>}
    </div>
  );

  return (
    <main className="p-4 space-y-4">
      <h1 className="text-xl font-bold">ライブを登録する</h1>

      <div className="space-y-3 max-w-md">
        {/* 日付 */}
        <label className="block">
          <span className="text-sm font-medium">
            <RequiredLabel
              label={fields.event_date.label}
              required={fields.event_date.required}
            />
          </span>
          <input
            type="date"
            className="mt-1 border rounded px-2 py-1 w-full"
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
          />
        </label>

        {/* 出演名義 */}
        <div>
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">
              <RequiredLabel
                label={fields.act_id.label}
                required={fields.act_id.required}
              />
            </span>
            <Link
              href="/musician/acts"
              className="text-[11px] text-blue-600 hover:underline"
            >
              出演名義を編集する
            </Link>
          </div>

          {noActs ? (
            <div className="mt-1 text-xs text-red-500 space-y-1">
              <p>まだ出演名義が登録されていません。</p>
              <p>
                まずは{" "}
                <Link href="/musician/acts" className="text-blue-600 underline">
                  出演名義
                </Link>{" "}
                を作成してください。
              </p>
            </div>
          ) : (
            <select
              aria-label="出演名義"
              className="mt-1 border rounded px-2 py-1 w-full"
              value={actId}
              onChange={(e) => setActId(e.target.value)}
            >
              <option value="">選択してください</option>
              {myActs.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                  {a.act_type ? `（${a.act_type}）` : ""}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* 会場 */}
        <label className="block">
          <span className="text-sm font-medium">
            <RequiredLabel label={fields.venue_name.label} />
          </span>
          <input
            type="text"
            className="mt-1 border rounded px-2 py-1 w-full"
            value={venueName}
            onChange={(e) => setVenueName(e.target.value)}
            placeholder="例: NINETY EAST / 水戸駅前ストリート"
          />
        </label>

        {extraField("title", "イベント名", "text", "ワンマンライブ、〇〇レコ発")}
        <div className="grid grid-cols-2 gap-3">
          {extraField("open_time", "開場", "time")}
          {extraField("start_time", "開演", "time")}
        </div>
        {extraField("customer_charge_yen", "料金（円）", "number")}
        <label className="flex gap-2 items-center text-sm">
          <input type="checkbox" checked={oneDrink} onChange={e => setOneDrink(e.target.checked)} />ワンドリンク別
        </label>
        <details open={errors.load_in_time || errors.set_start_time || errors.set_minutes ? true : undefined} className="border rounded p-3 space-y-3">
          <summary className="cursor-pointer text-sm">出演者向けの情報</summary>
          <div className="grid grid-cols-2 gap-3">
            {extraField("load_in_time", "入り時間", "time")}
            {extraField("set_start_time", "出演開始", "time")}
          </div>
          {extraField("set_minutes", "持ち時間（分）", "number")}
        </details>

        {/* メモ */}
        <label className="block">
          <span className="text-sm font-medium">
            <RequiredLabel label={fields.memo.label} />
          </span>
          <textarea
            className="mt-1 border rounded px-2 py-1 w-full h-24"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="共演者、連絡事項など"
          />
        </label>

        {missingRequired && (
          <div className="text-xs text-red-600">
            ※ 必須項目を入力してください
          </div>
        )}

        {saveError && <p role="alert" className="text-sm text-red-600">{saveError}</p>}
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || noActs || missingRequired}
          className="mt-2 bg-blue-600 text-white px-4 py-2 rounded text-sm disabled:opacity-50"
        >
          {saving ? "保存中…" : "登録する"}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => router.push(returnTo)}
          className="ml-3 px-4 py-2 border rounded text-sm disabled:opacity-50"
        >
          キャンセル
        </button>
      </div>
    </main>
  );
}
