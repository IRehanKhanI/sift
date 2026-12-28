import type {
  AllowedContact,
  Category,
  CategoryCountRow,
  DateRangePreset,
  IngestedItemWithMeta
} from "../types";

const NOTE_INVOICE = require("../../assets/mock/note_invoice.jpg") as number;
const NOTE_SHIPMENT = require("../../assets/mock/note_shipment.jpg") as number;
const NOTE_URGENT = require("../../assets/mock/note_urgent.jpg") as number;
const NOTE_ORDER_LIST = require("../../assets/mock/note_order_list.jpg") as number;
const NOTE_PAYMENT_SLIP = require("../../assets/mock/note_payment_slip.jpg") as number;
const NOTE_DOC_CHECKLIST = require("../../assets/mock/note_doc_checklist.jpg") as number;

function hoursAgoIso(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

export const DEMO_CONTACTS: AllowedContact[] = [
  {
    id: 101,
    display_name: "Supplier Desk",
    whatsapp_match_name: "Supplier Desk",
    phone_number: "919820112233",
    is_active: true,
    created_at: daysAgoIso(12)
  },
  {
    id: 102,
    display_name: "Dispatch Team",
    whatsapp_match_name: "Dispatch Team",
    phone_number: "919811445566",
    is_active: true,
    created_at: daysAgoIso(9)
  },
  {
    id: 103,
    display_name: "Accounts Office",
    whatsapp_match_name: "Accounts Office",
    phone_number: "919876543210",
    is_active: true,
    created_at: daysAgoIso(5)
  }
];

export const DEMO_CATEGORIES: Category[] = [
  {
    id: 201,
    name: "Receipts & Invoices",
    description: "Handwritten payment slips, bills, UPI references, and tax invoices.",
    is_active: true,
    created_at: daysAgoIso(14)
  },
  {
    id: 202,
    name: "Orders & Shipments",
    description: "Dispatch checklists, box counts, courier names, and tracking numbers.",
    is_active: true,
    created_at: daysAgoIso(14)
  },
  {
    id: 203,
    name: "Documents & IDs",
    description: "Signed forms, ID copies, printed paperwork, and confirmations.",
    is_active: true,
    created_at: daysAgoIso(14)
  },
  {
    id: 204,
    name: "Urgent Action",
    description: "Messages or notes needing approval or same-day follow-up.",
    is_active: true,
    created_at: daysAgoIso(14)
  }
];

export const DEMO_ITEMS: IngestedItemWithMeta[] = [
  {
    id: 301,
    contact_id: 101,
    whatsapp_message_id: "demo-msg-1",
    sender_phone: "919820112233",
    correlation_group_id: "demo-grp-1",
    item_type: "image_with_caption",
    text_content: "Order #402 paid Rs. 4,250 via UPI Ref 6182904412. Signed receipt + ID copy ready for urgent dispatch.",
    image_path: null,
    image_hash: "demo-hash-invoice",
    received_at: hoursAgoIso(1),
    processed_at: hoursAgoIso(1),
    status: "done",
    contact_display_name: "Supplier Desk",
    contact_whatsapp_name: "Supplier Desk",
    image_url: null,
    local_image: NOTE_INVOICE,
    categories: [
      "Documents & IDs",
      "Orders & Shipments",
      "Receipts & Invoices",
      "Urgent Action"
    ]
  },
  {
    id: 302,
    contact_id: 102,
    whatsapp_message_id: "demo-msg-2",
    sender_phone: "919811445566",
    correlation_group_id: "demo-grp-2",
    item_type: "image_with_caption",
    text_content: "Batch #402-B packed: 12 boxes handed to BlueDart. Tracking BD-884120.",
    image_path: null,
    image_hash: "demo-hash-shipment",
    received_at: hoursAgoIso(2),
    processed_at: hoursAgoIso(2),
    status: "done",
    contact_display_name: "Dispatch Team",
    contact_whatsapp_name: "Dispatch Team",
    image_url: null,
    local_image: NOTE_SHIPMENT,
    categories: ["Orders & Shipments"]
  },
  {
    id: 303,
    contact_id: 103,
    whatsapp_message_id: "demo-msg-3",
    sender_phone: "919876543210",
    correlation_group_id: "demo-grp-3",
    item_type: "image",
    text_content: "URGENT: Need approval on signed Invoice #402 + ID copy before 5:00 PM.",
    image_path: null,
    image_hash: "demo-hash-urgent",
    received_at: hoursAgoIso(3),
    processed_at: hoursAgoIso(3),
    status: "done",
    contact_display_name: "Accounts Office",
    contact_whatsapp_name: "Accounts Office",
    image_url: null,
    local_image: NOTE_URGENT,
    categories: [
      "Documents & IDs",
      "Orders & Shipments",
      "Receipts & Invoices",
      "Urgent Action"
    ]
  },
  {
    id: 304,
    contact_id: 101,
    whatsapp_message_id: "demo-msg-4",
    sender_phone: "919820112233",
    correlation_group_id: "demo-grp-4",
    item_type: "image_with_caption",
    text_content: "ORDER LIST #518: 25 notebooks, 60 ball pens, 15 A4 files. Rate approved, send quote.",
    image_path: null,
    image_hash: "demo-hash-order-list",
    received_at: hoursAgoIso(4),
    processed_at: hoursAgoIso(4),
    status: "done",
    contact_display_name: "Supplier Desk",
    contact_whatsapp_name: "Supplier Desk",
    image_url: null,
    local_image: NOTE_ORDER_LIST,
    categories: ["Orders & Shipments"]
  },
  {
    id: 305,
    contact_id: 103,
    whatsapp_message_id: "demo-msg-5",
    sender_phone: "919876543210",
    correlation_group_id: "demo-grp-5",
    item_type: "image_with_caption",
    text_content: "PAYMENT SLIP to Metro Hardware: Rs. 1,850 via Bank Transfer (Ref IMPS-44219). Cleared 24 Dec 2026.",
    image_path: null,
    image_hash: "demo-hash-payment-slip",
    received_at: daysAgoIso(1),
    processed_at: daysAgoIso(1),
    status: "done",
    contact_display_name: "Accounts Office",
    contact_whatsapp_name: "Accounts Office",
    image_url: null,
    local_image: NOTE_PAYMENT_SLIP,
    categories: ["Receipts & Invoices"]
  },
  {
    id: 306,
    contact_id: 102,
    whatsapp_message_id: "demo-msg-6",
    sender_phone: "919811445566",
    correlation_group_id: "demo-grp-6",
    item_type: "image",
    text_content: "DOC CHECKLIST: PAN Copy (OK), GST Cert (OK), Signed Form (Pending), Address Proof (OK). File before Friday.",
    image_path: null,
    image_hash: "demo-hash-doc-checklist",
    received_at: daysAgoIso(2),
    processed_at: daysAgoIso(2),
    status: "done",
    contact_display_name: "Dispatch Team",
    contact_whatsapp_name: "Dispatch Team",
    image_url: null,
    local_image: NOTE_DOC_CHECKLIST,
    categories: ["Documents & IDs", "Urgent Action"]
  },
  {
    id: 307,
    contact_id: 101,
    whatsapp_message_id: "demo-msg-7",
    sender_phone: "919820112233",
    correlation_group_id: "demo-grp-1",
    item_type: "text",
    text_content: "Sending handwritten payment slip next for order #402. Please confirm once received.",
    image_path: null,
    image_hash: null,
    received_at: hoursAgoIso(1.1),
    processed_at: hoursAgoIso(1.1),
    status: "done",
    contact_display_name: "Supplier Desk",
    contact_whatsapp_name: "Supplier Desk",
    image_url: null,
    categories: ["Receipts & Invoices", "Orders & Shipments"]
  },
  {
    id: 308,
    contact_id: 103,
    whatsapp_message_id: "demo-msg-8",
    sender_phone: "919876543210",
    correlation_group_id: "demo-grp-7",
    item_type: "text",
    text_content: "Vendor GST certificate verified and filed under April-Dec ledger.",
    image_path: null,
    image_hash: null,
    received_at: daysAgoIso(2),
    processed_at: daysAgoIso(2),
    status: "done",
    contact_display_name: "Accounts Office",
    contact_whatsapp_name: "Accounts Office",
    image_url: null,
    categories: ["Documents & IDs"]
  }
];

function filterByPreset(items: IngestedItemWithMeta[], preset: DateRangePreset): IngestedItemWithMeta[] {
  if (preset === "all") {
    return items;
  }
  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (preset === "week") {
    const day = start.getDay();
    const diff = day === 0 ? 6 : day - 1;
    start.setDate(start.getDate() - diff);
  }
  const cutoffMs = start.getTime();
  return items.filter((item) => Date.parse(item.received_at) >= cutoffMs);
}

export function getDemoReportData(preset: DateRangePreset, contactId: number | null): {
  counts: CategoryCountRow[];
  inAllItems: IngestedItemWithMeta[];
  allItems: IngestedItemWithMeta[];
  todayCount: number;
  totalCount: number;
} {
  const todayItems = filterByPreset(DEMO_ITEMS, "today");
  const rangeItems = filterByPreset(DEMO_ITEMS, preset);
  const contactFiltered =
    contactId === null ? rangeItems : rangeItems.filter((item) => item.contact_id === contactId);

  const counts: CategoryCountRow[] = DEMO_CATEGORIES.map((category) => ({
    category_id: category.id,
    category_name: category.name,
    category_description: category.description,
    count: contactFiltered.filter((item) => item.categories.includes(category.name)).length
  }));

  const inAllItems = rangeItems.filter((item) => item.categories.length === DEMO_CATEGORIES.length);

  return {
    counts,
    inAllItems,
    allItems: contactFiltered,
    todayCount: todayItems.length,
    totalCount: DEMO_ITEMS.length
  };
}

export function searchDemoItems(
  query: string,
  preset: DateRangePreset,
  contactId: number | null
): IngestedItemWithMeta[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return [];
  }
  const rangeItems = filterByPreset(DEMO_ITEMS, preset);
  const contactFiltered =
    contactId === null ? rangeItems : rangeItems.filter((item) => item.contact_id === contactId);

  return contactFiltered.filter((item) => {
    if (item.text_content?.toLowerCase().includes(trimmed)) return true;
    if (item.contact_display_name.toLowerCase().includes(trimmed)) return true;
    if (item.sender_phone?.toLowerCase().includes(trimmed)) return true;
    if (item.categories.some((cat) => cat.toLowerCase().includes(trimmed))) return true;
    return false;
  });
}

export function getDemoCategoryItems(
  categoryId: number,
  preset: DateRangePreset,
  contactId: number | null
): IngestedItemWithMeta[] {
  const category = DEMO_CATEGORIES.find((cat) => cat.id === categoryId);
  if (!category) {
    return [];
  }
  const rangeItems = filterByPreset(DEMO_ITEMS, preset);
  return rangeItems.filter(
    (item) =>
      item.categories.includes(category.name) &&
      (contactId === null || item.contact_id === contactId)
  );
}
