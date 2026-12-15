"use client";

import { ActColorMap, getActColor } from "@/lib/utils/actColors";

type Props = {
  acts: { id: string; name: string }[];
  selectedActId: string | null;
  onChange: (actId: string | null) => void;
  colors: ActColorMap;
};

export function ActFilterBar({ acts, selectedActId, onChange, colors }: Props) {
  if (acts.length <= 1) return null;
  return (
    <div role="group" aria-label="名義で絞り込み" className="flex flex-nowrap gap-2 overflow-x-auto py-2 mb-3">
      {[{ id: null, name: "すべて" }, ...acts].map(act => {
        const selected = act.id === selectedActId;
        const color = getActColor(colors, act.id);
        return (
          <button key={act.id ?? "all"} type="button" aria-pressed={selected}
            onClick={() => onChange(act.id)}
            className={`shrink-0 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${color.text} ${selected ? `${color.chip} font-bold ring-1 ring-current` : "bg-white border-gray-300"}`}>
            {act.id && <span aria-hidden="true" className={`h-2 w-2 rounded-full ${color.dot}`} />}
            {act.name}
          </button>
        );
      })}
    </div>
  );
}
