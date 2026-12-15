export type PerformanceFormInput = {
  title?: string | null;
  open_time?: string | null;
  start_time?: string | null;
  load_in_time?: string | null;
  set_start_time?: string | null;
  set_end_time?: string | null;
  set_minutes?: string | number | null;
  customer_charge_yen?: string | number | null;
  one_drink_required?: boolean | null;
};
export type PerformanceFormErrors = Partial<Record<keyof PerformanceFormInput, string>>;

// 既存の確認事項と同じく、翌朝6時までの逆転は日跨ぎとして扱う。
function follows(previous: string, next: string) {
  return previous <= next || next <= "06:00";
}

export function validatePerformanceForm(input: PerformanceFormInput) {
  const errors: PerformanceFormErrors = {};
  const title = input.title?.trim() || null;
  if (title && Array.from(title).length > 100) errors.title = "イベント名は100文字以内にしてください";
  function time(key: "open_time" | "start_time" | "load_in_time" | "set_start_time" | "set_end_time") {
    const value = input[key] || null;
    if (value && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) errors[key] = "時刻はHH:MM形式で入力してください";
    return value;
  }
  function integer(key: "set_minutes" | "customer_charge_yen", min: number, max: number, label: string) {
    const raw = input[key];
    if (raw == null || raw === "") return null;
    const value = Number(raw);
    if ((typeof raw === "string" && !/^\d+$/.test(raw)) || !Number.isInteger(value) || value < min || value > max) {
      errors[key] = `${label}は${min}〜${max.toLocaleString("ja-JP")}の整数で入力してください`;
    }
    return value;
  }
  const data = {
    title, open_time: time("open_time"), start_time: time("start_time"),
    load_in_time: time("load_in_time"), set_start_time: time("set_start_time"), set_end_time: time("set_end_time"),
    set_minutes: integer("set_minutes", 1, 600, "持ち時間"),
    customer_charge_yen: integer("customer_charge_yen", 0, 1000000, "料金"),
    one_drink_required: input.one_drink_required ?? null,
  };
  if (data.open_time && data.start_time && !errors.open_time && !errors.start_time && !follows(data.open_time, data.start_time)) {
    errors.start_time = "開演時間は、開場時間以降にしてください";
  }
  if (data.load_in_time && data.open_time && !errors.load_in_time && !errors.open_time && !follows(data.load_in_time, data.open_time)) {
    errors.load_in_time = "入り時間は開場時間より前にしてください";
  }
  return { data, errors, valid: Object.keys(errors).length === 0 };
}

export function parsePerformanceForm(input: PerformanceFormInput) {
  const result = validatePerformanceForm(input);
  if (!result.valid) throw new Error(Object.values(result.errors).join("\n"));
  return result.data;
}
