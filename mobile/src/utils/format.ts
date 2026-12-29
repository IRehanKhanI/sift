import type {
  CategoryCountRow,
  DateRangePreset,
  IngestedItemWithMeta,
  ReportGrandTotal
} from "../types";

export function getDateRangeBounds(preset: DateRangePreset): {
  start_date?: string;
  end_date?: string;
} {
  if (preset === "all") {
    return {};
  }

  const start = new Date();
  start.setHours(0, 0, 0, 0);

  if (preset === "week") {
    const day = start.getDay();
    const diffToMonday = day === 0 ? 6 : day - 1;
    start.setDate(start.getDate() - diffToMonday);
  }

  return {
    start_date: start.toISOString()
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

export function formatSlipDateLabel(slipDate: string | null): string {
  if (!slipDate) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(slipDate.trim());
  if (!match) return slipDate;
  const date = new Date(
    Number.parseInt(match[1], 10),
    Number.parseInt(match[2], 10) - 1,
    Number.parseInt(match[3], 10)
  );
  if (Number.isNaN(date.getTime())) return slipDate;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function formatCost(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return Number.isInteger(safe) ? safe.toLocaleString() : safe.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export function formatItemTypeLabel(type: IngestedItemWithMeta["item_type"]): string {
  if (type === "image_with_caption") return "Image + Caption";
  if (type === "image") return "Slip Image";
  return "Text";
}

export function buildTextSummary(params: {
  preset: DateRangePreset;
  contactLabel: string;
  slipDateLabel?: string | null;
  needsReviewOnly?: boolean;
  counts: CategoryCountRow[];
  grandTotal: ReportGrandTotal;
  inAllCount: number;
  todayCount: number;
}): string {
  const header = [
    `Sift Report — ${getDatePresetLabel(params.preset)}`,
    `Contact: ${params.contactLabel}`,
    ...(params.slipDateLabel ? [`Slip date: ${params.slipDateLabel}`] : []),
    ...(params.needsReviewOnly ? ["Filter: Needs Review only"] : []),
    `Today entries: ${params.todayCount}`,
    `Present in all categories: ${params.inAllCount}`,
    ""
  ];

  const rows = params.counts.map(
    (row) =>
      `${row.category_name}: ${row.entry_count} entries | Cost ${formatCost(row.total_cost)}${
        row.needs_review_count > 0 ? ` (${row.needs_review_count} review)` : ""
      }`
  );

  const footer = [
    "",
    `Grand Total: ${params.grandTotal.entry_count} entries | Cost ${formatCost(params.grandTotal.total_cost)}`
  ];

  return [...header, ...rows, ...footer].join("\n");
}
