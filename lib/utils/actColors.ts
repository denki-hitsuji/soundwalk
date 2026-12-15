export type ActColor = { dot: string; chip: string; text: string };
export type ActColorMap = Map<string, ActColor>;

const palette: ActColor[] = [
  { dot: "bg-blue-700", chip: "bg-blue-50 border-blue-700", text: "text-blue-900" },
  { dot: "bg-emerald-700", chip: "bg-emerald-50 border-emerald-700", text: "text-emerald-900" },
  { dot: "bg-purple-700", chip: "bg-purple-50 border-purple-700", text: "text-purple-900" },
  { dot: "bg-rose-700", chip: "bg-rose-50 border-rose-700", text: "text-rose-900" },
  { dot: "bg-amber-700", chip: "bg-amber-50 border-amber-700", text: "text-amber-900" },
  { dot: "bg-cyan-700", chip: "bg-cyan-50 border-cyan-700", text: "text-cyan-900" },
  { dot: "bg-orange-700", chip: "bg-orange-50 border-orange-700", text: "text-orange-900" },
  { dot: "bg-indigo-700", chip: "bg-indigo-50 border-indigo-700", text: "text-indigo-900" },
];
const neutral: ActColor = { dot: "bg-gray-500", chip: "bg-gray-50 border-gray-500", text: "text-gray-800" };

export function buildActColorMap(acts: { id: string; created_at?: string | null }[]): ActColorMap {
  const sorted = [...acts].sort((a, b) =>
    (a.created_at || a.id).localeCompare(b.created_at || b.id) || a.id.localeCompare(b.id));
  return new Map(sorted.map((act, index) => [act.id, palette[index % palette.length]]));
}

export function getActColor(colors: ActColorMap, actId?: string | null): ActColor {
  return (actId && colors.get(actId)) || neutral;
}
