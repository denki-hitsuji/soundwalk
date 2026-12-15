/** X の weighted length の簡易版。厳密な投稿可否ではなく文字数の目安。 */
export function countXLength(text: string): number {
  const urls = text.match(/https?:\/\/\S+/g) ?? [];
  const rest = text.replace(/https?:\/\/\S+/g, "");
  let length = urls.length * 23;
  for (const char of rest) {
    const point = char.codePointAt(0)!;
    length += point <= 0x10ff ||
      (point >= 0x2000 && point <= 0x200d) ||
      (point >= 0x2010 && point <= 0x201f) ||
      (point >= 0x2032 && point <= 0x2037) ? 1 : 2;
  }
  return length;
}
