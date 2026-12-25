import type {
  CellValue,
  DatabaseProperty,
  DatabaseRecord,
  DatabaseView,
} from "./database-model";

export function recordLabel(
  record: DatabaseRecord,
  properties: DatabaseProperty[],
  index = 0,
) {
  const textProperty =
    properties.find((property) => property.type === "text") ?? properties[0];
  const value = textProperty ? record.values[textProperty.id] : "";
  const label = textProperty
    ? cellDisplayValue(value, textProperty).trim()
    : "";
  return label || `항목 ${index + 1}`;
}

export function dateAt(value: CellValue | undefined) {
  return dateRangeAt(value).from;
}

export function dateRangeAt(value: CellValue | undefined) {
  if (typeof value !== "string" || !value)
    return { from: undefined, to: undefined };
  const [fromValue, toValue] = value.split("..");
  const from = new Date(`${fromValue}T00:00:00`);
  const to = toValue ? new Date(`${toValue}T00:00:00`) : undefined;
  return {
    from: Number.isNaN(from.getTime()) ? undefined : from,
    to: to && !Number.isNaN(to.getTime()) ? to : undefined,
  };
}

export function beginningOfWeek(date: Date) {
  const next = new Date(date);
  next.setDate(next.getDate() - next.getDay());
  next.setHours(0, 0, 0, 0);
  return next;
}

export function dayDistance(from: Date, to: Date) {
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

export function cellDisplayValue(
  value: CellValue | undefined,
  property: DatabaseProperty,
) {
  if (typeof value === "boolean")
    return value ? "체크됨 완료 예" : "체크 안 됨 미완료 아니오";
  if (!value) return "";
  if (property.type === "select" || property.type === "status")
    return (
      property.options.find((option) => option.id === value)?.name ?? value
    );
  if (property.type === "multi_select") {
    const selectedIds = value.split(",").filter(Boolean);
    return selectedIds
      .map(
        (id) => property.options.find((option) => option.id === id)?.name ?? id,
      )
      .join(" ");
  }
  return value.replace("..", " ");
}

export function timelineContentLabel(
  record: DatabaseRecord,
  property: DatabaseProperty | undefined,
  fallback: string,
) {
  if (!property) return fallback;
  const value = record.values[property.id];
  if (typeof value === "boolean") return value ? "체크됨" : "체크 안 됨";
  if (!value) return fallback;
  if (property.type === "select" || property.type === "status")
    return (
      property.options.find((option) => option.id === value)?.name ?? value
    );
  if (property.type === "multi_select")
    return (
      value
        .split(",")
        .filter(Boolean)
        .map(
          (id) =>
            property.options.find((option) => option.id === id)?.name ?? id,
        )
        .join(", ") || fallback
    );
  if (property.type === "date") return value.replace("..", " → ");
  return value;
}

export function recordsForView(
  records: DatabaseRecord[],
  properties: DatabaseProperty[],
  view: DatabaseView,
  query: string,
) {
  const normalizedQuery = query.trim().toLocaleLowerCase("ko-KR");
  let next = records.filter(
    (record) =>
      !normalizedQuery ||
      properties.some((property) =>
        cellDisplayValue(record.values[property.id], property)
          .toLocaleLowerCase("ko-KR")
          .includes(normalizedQuery),
      ),
  );
  if (view.filter) {
    const filter = view.filter;
    const property = properties.find((item) => item.id === filter.propertyId);
    if (property) {
      const expected = filter.value.toLocaleLowerCase("ko-KR");
      next = next.filter((record) => {
        const rawValue = record.values[property.id];
        const actual = cellDisplayValue(rawValue, property).toLocaleLowerCase(
          "ko-KR",
        );
        if (filter.operator === "empty")
          return (
            rawValue === undefined || rawValue === "" || rawValue === false
          );
        if (filter.operator === "not_empty")
          return (
            rawValue !== undefined && rawValue !== "" && rawValue !== false
          );
        if (filter.value === "") return true;
        if (property.type === "checkbox") {
          const matches = String(rawValue === true) === filter.value;
          return filter.operator === "not_equals" ? !matches : matches;
        }
        if (["status", "select", "multi_select"].includes(property.type)) {
          const ids =
            property.type === "multi_select"
              ? String(rawValue ?? "").split(",")
              : [rawValue];
          const option = property.options.find(
            (item) => item.id === filter.value,
          );
          const matches =
            ids.includes(filter.value) ||
            Boolean(option && ids.includes(option.name));
          if (option || matches)
            return filter.operator === "not_equals" ? !matches : matches;
        }
        if (filter.operator === "equals") return actual === expected;
        if (filter.operator === "not_equals") return actual !== expected;
        return actual.includes(expected);
      });
    }
  }
  if (view.sort) {
    const property = properties.find(
      (item) => item.id === view.sort?.propertyId,
    );
    if (property) {
      const direction = view.sort.direction === "desc" ? -1 : 1;
      next = [...next].sort((left, right) => {
        const leftValue = left.values[property.id];
        const rightValue = right.values[property.id];
        if (property.type === "number")
          return (
            ((Number(leftValue) || 0) - (Number(rightValue) || 0)) * direction
          );
        if (property.type === "checkbox")
          return (
            (Number(leftValue === true) - Number(rightValue === true)) *
            direction
          );
        if (property.type === "date")
          return (
            ((dateAt(leftValue)?.getTime() ?? 0) -
              (dateAt(rightValue)?.getTime() ?? 0)) *
            direction
          );
        return (
          cellDisplayValue(leftValue, property).localeCompare(
            cellDisplayValue(rightValue, property),
            "ko-KR",
            { numeric: true },
          ) * direction
        );
      });
    }
  }
  return next;
}
