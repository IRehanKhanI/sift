import type { CategoryCountRow, DateRangePreset, IngestedItemWithMeta } from "../types";

export function getDateRangeBounds(preset: DateRangePreset): {
  start_date?: string;
  end_date?: string;
} {
  if (preset === "all") {
    return {};
  }

  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  if (preset === "week") {
    const day = start.getDay();
    const diffToMonday = day === 0 ? 6 : day - 1;
    start.setDate(start.getDate() - diffToMonday);
  }

  return {
    start_date: start.toISOString(),
    end_date: now.toISOString()
  };
}

export function getDatePresetLabel(preset: DateRangePreset): string {
  if (preset === "today") return "Today";
  if (preset === "week") return "This Week";
  return "All Time";
}

export function formatShortTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function formatItemTypeLabel(type: IngestedItemWithMeta["item_type"]): string {
  if (type === "image_with_caption") return "Image + Caption";
  if (type === "image") return "Image";
  return "Text";
}

export function buildTextSummary(params: {
  preset: DateRangePreset;
  contactLabel: string;
  counts: CategoryCountRow[];
  inAllCount: number;
  todayCount: number;
}): string {
  const header = [
    `Sift Report — ${getDatePresetLabel(params.preset)}`,
    `Contact: ${params.contactLabel}`,
    `Today processed: ${params.todayCount}`,
    `Present in all categories: ${params.inAllCount}`,
    ""
  ];

  const rows = params.counts.map((row) => `${row.category_name}: ${row.count}`);
  return [...header, ...rows].join("\n");
}
