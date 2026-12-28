import type {
  AllowedContact,
  Category,
  CategoryCountRow,
  CategoryItemsFilter,
  CreateCategoryInput,
  CreateContactInput,
  CreateIngestedItemInput,
  ImageCacheEntry,
  InAllCategoriesFilter,
  IngestedItem,
  IngestedItemWithMeta,
  ItemStatus,
  ReportFilter,
  UpdateCategoryInput,
  UpdateContactInput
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
  upsert(sha256Hash: string, assignedCategories: string[]): ImageCacheEntry;
}

export interface IngestedItemsRepository {
  create(input: CreateIngestedItemInput): IngestedItem;
  findById(id: number): IngestedItem | null;
  findByWhatsappMessageId(messageId: string): IngestedItem | null;
  updateStatus(id: number, status: ItemStatus, processedAt: string | null): void;
  attachCategories(itemId: number, categoryIds: number[]): void;
  getCategoryNamesForItem(itemId: number): string[];
  countTotal(): number;
  countSince(isoTimestamp: string): number;
  listByCategoryId(categoryId: number, filter: CategoryItemsFilter): IngestedItemWithMeta[];
}

export interface ReportsRepository {
  getCategoryCounts(filter: ReportFilter): CategoryCountRow[];
  getItemsInAllCategories(filter: InAllCategoriesFilter): IngestedItemWithMeta[];
  getActiveCategoryCount(): number;
  listAllItems(filter: ReportFilter): IngestedItemWithMeta[];
  searchItems(query: string, filter: ReportFilter): IngestedItemWithMeta[];
}

export interface AppRepositories {
  contacts: ContactsRepository;
  categories: CategoriesRepository;
  imageCache: ImageCacheRepository;
  items: IngestedItemsRepository;
  reports: ReportsRepository;
  close(): void;
}
