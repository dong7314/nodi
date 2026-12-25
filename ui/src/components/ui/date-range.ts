export function rangeLabel(from?: Date, to?: Date) {
  if (!from) return "날짜 없음";
  const label = (date: Date) => `${date.getMonth() + 1}월 ${date.getDate()}일`;
  if (!to || to <= from) return label(from);
  const until =
    from.getFullYear() !== to.getFullYear()
      ? `${to.getFullYear()}년 ${label(to)}`
      : from.getMonth() === to.getMonth()
        ? `${to.getDate()}일`
        : label(to);
  return `${label(from)} – ${until}`;
}

// Keep both endpoints visible at the default column width, including across years.
export function compactRangeLabel(from: Date, to?: Date) {
  if (
    !to ||
    (from.getFullYear() === to.getFullYear() &&
      from.getMonth() === to.getMonth())
  )
    return `${from.getFullYear()}년 ${rangeLabel(from, to)}`;
  const short = (date: Date) => `${date.getMonth() + 1}.${date.getDate()}`;
  return from.getFullYear() === to.getFullYear()
    ? `${from.getFullYear()}년 ${short(from)} – ${short(to)}`
    : `${from.getFullYear()}.${short(from)} – ${to.getFullYear()}.${short(to)}`;
}
