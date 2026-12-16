export function moveActInSection(
  acts: readonly { id: string }[],
  sectionIds: readonly string[],
  actId: string,
  direction: "up" | "down",
): string[] {
  const ids = acts.map(a => a.id);
  const section = ids.filter(id => sectionIds.includes(id));
  const index = section.indexOf(actId);
  const target = index + (direction === "up" ? -1 : 1);
  if (index < 0 || target < 0 || target >= section.length) return ids;
  const from = ids.indexOf(actId);
  const to = ids.indexOf(section[target]);
  [ids[from], ids[to]] = [ids[to], ids[from]];
  return ids;
}

export function orderActJourneys<T extends { actId: string | null }>(
  journeys: readonly T[], acts: readonly { id: string }[],
): T[] {
  const positions = new Map(acts.map((act, index) => [act.id, index]));
  // 脱退・削除などで現在の名義一覧に無い過去の記録も残し、末尾で従来順を保つ。
  return [...journeys].sort((a, b) =>
    (positions.get(a.actId ?? "") ?? acts.length) - (positions.get(b.actId ?? "") ?? acts.length));
}
