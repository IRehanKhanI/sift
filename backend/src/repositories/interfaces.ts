import type {
  AllowedContact,
  Category,
  CategoryCountRow,
  CategoryItemsFilter,
  CreateCategoryInput,
  CreateContactInput,
  CreateIngestedItemInput,
  CreateSlipEntryInput,
  ImageCacheEntry,
  InAllCategoriesFilter,
  IngestedItem,
  IngestedItemWithMeta,
  ItemStatus,
  ReportFilter,
  ReportGrandTotal,
  SlipEntryRecord,
  SlipEntryWithItemMeta,
  SlipParseResult,
  UpdateCategoryInput,
  UpdateContactInput,
  UpdateSlipEntryInput,
  UpsertWhatsAppContactInput,
  WhatsAppContact,
  WhatsAppContactWithAllowed
} from "../types/models";

export interface ContactsRepository {
  list(): AllowedContact[];
  listActive(): AllowedContact[];
  findById(id: number): AllowedContact | null;
  findActiveByPhone(phone: string): AllowedContact | null;
  findActiveBySenderName(senderName: string): AllowedContact | null;
  create(input: CreateContactInput): AllowedContact;
  update(id: number, input: UpdateContactInput): AllowedContact | null;
  delete(id: number): boolean;
}

export interface CategoriesRepository {
  list(): Category[];
  listActive(): Category[];
  findById(id: number): Category | null;
  findByName(name: string): Category | null;
  create(input: CreateCategoryInput): Category;
  update(id: number, input: UpdateCategoryInput): Category | null;
  delete(id: number): boolean;
}

export interface ImageCacheRepository {
  findByHash(sha256Hash: string): ImageCacheEntry | null;
  upsert(
    sha256Hash: string,
    assignedCategories: string[],
    parsedPayload: SlipParseResult
  ): ImageCacheEntry;
}

export interface IngestedItemsRepository {
  create(input: CreateIngestedItemInput): IngestedItem;
  findById(id: number): IngestedItem | null;
  findByWhatsappMessageId(messageId: string): IngestedItem | null;
  updateStatus(id: number, status: ItemStatus, processedAt: string | null): void;
  attachCategories(itemId: number, categoryIds: number[]): void;
  insertSlipEntries(entries: CreateSlipEntryInput[]): SlipEntryRecord[];
  findSlipEntryById(entryId: number): SlipEntryRecord | null;
  updateSlipEntry(entryId: number, input: UpdateSlipEntryInput): SlipEntryRecord | null;
  resolveSlipEntriesByItem(itemId: number, slipRef?: string | null): number;
  getSlipEntriesForItem(itemId: number): SlipEntryRecord[];
  getCategoryNamesForItem(itemId: number): string[];
  countTotal(): number;
  countSince(isoTimestamp: string): number;
  listEntriesByCategoryId(categoryId: number, filter: CategoryItemsFilter): SlipEntryWithItemMeta[];
}

export interface ReportsRepository {
  getCategoryCounts(filter: ReportFilter): {
    counts: CategoryCountRow[];
    grand_total: ReportGrandTotal;
  };
  getItemsInAllCategories(filter: InAllCategoriesFilter): IngestedItemWithMeta[];
  getActiveCategoryCount(): number;
  listAllItems(filter: ReportFilter): IngestedItemWithMeta[];
  listSlipDates(): string[];
  searchItems(query: string, filter: ReportFilter): IngestedItemWithMeta[];
}

export interface WhatsAppContactsRepository {
  upsertMany(contacts: UpsertWhatsAppContactInput[]): void;
  list(search?: string): WhatsAppContactWithAllowed[];
  findByPhone(phoneNumber: string): WhatsAppContact | null;
}

export interface AppRepositories {
  contacts: ContactsRepository;
  whatsappContacts: WhatsAppContactsRepository;
  categories: CategoriesRepository;
  imageCache: ImageCacheRepository;
  items: IngestedItemsRepository;
  reports: ReportsRepository;
  close(): void;
}
