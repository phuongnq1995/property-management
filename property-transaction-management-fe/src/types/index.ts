export type PropertyType = 'HOUSE' | 'APARTMENT' | 'CONDO' | 'LAND' | 'COMMERCIAL';

export type PropertyStatus = 'AVAILABLE' | 'UNDER_CONTRACT' | 'SOLD' | 'DELISTED';

export type UserRole = 'BUYER' | 'SELLER' | 'AGENT' | 'ADMIN';

export interface User {
  id: number;
  email: string;
  fullName: string;
  role: UserRole;
  active: boolean;
  language: string;
  currency: string;
}

export interface LoginRequest {
  email: string;
  password?: string;
}

export interface LoginResponse {
  token?: string;
  accessToken?: string;
  jwt?: string;
  tokenType?: string;
  user?: User;
  id?: number;
  email?: string;
  fullName?: string;
  role?: UserRole;
  active?: boolean;
  language?: string;
  currency?: string;
}

export interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
}

export interface Property {
  id: number;
  title: string;
  description?: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  type: PropertyType;
  price: number;
  bedrooms?: number;
  bathrooms?: number;
  squareFootage?: number;
  status: PropertyStatus;
  ownerId?: number;
  purchaseDate?: string;
  primaryResidence?: boolean;
  notes?: string;
  imageUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PropertyRequest {
  title: string;
  description?: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  type: PropertyType;
  price: number;
  bedrooms?: number;
  bathrooms?: number;
  squareFootage?: number;
  purchaseDate?: string;
  primaryResidence?: boolean;
  notes?: string;
}

export interface JobRunStatusResponse {
  jobId: string;
  importBatchId?: number;
  fileName: string;
  status: string;
  processedRows: number;
  startedAt?: string;
  completedAt?: string;
  errorMessage?: string;
}

export interface ImportBatch {
  id: number;
  fileName: string;
  bankName: string;
  importedAt: string;
  totalRecords: number;
  autoTaggedRecords: number;
  manualTaggedRecords: number;
  uncategorizedRecords: number;
  status: string;
  notes?: string;
}

export interface BankTransactionImportRequest {
  fileName: string;
  bankName: string;
  statementStartDate: string;
  statementEndDate: string;
  notes?: string;
}

export interface BankTransactionRecord {
  id: number;
  importBatchId?: number;
  transactionDate: string;
  valueDate?: string;
  description: string;
  reference?: string;
  amount: number;
  currency: string;
  runningBalance?: number;
  category?: string;
  manualCategory?: boolean;
  autoTagged?: boolean;
  matchedRule?: string;
  confidence?: number;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Category {
  id: number;
  name: string;
  description?: string;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  systemDefined?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CategoryRule {
  id: number;
  pattern: string;
  regex: boolean;
  caseInsensitive: boolean;
  category: string;
  priority: number;
  enabled: boolean;
  hitCount?: number;
  overrideCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export type DomainTransactionStatus =
  | 'PENDING'
  | 'OFFER_ACCEPTED'
  | 'UNDER_INSPECTION'
  | 'FINANCING'
  | 'CLOSING'
  | 'COMPLETED'
  | 'CANCELLED';

export interface DomainPropertyTransaction {
  id: number;
  propertyId: number;
  buyerId?: number;
  sellerId?: number;
  offerPrice: number;
  status: DomainTransactionStatus;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
  completedAt?: string;
}

export interface CategoryBreakdown {
  category: string;
  count: number;
  totalAmount: number;
  totalCredit: number;
  totalDebit: number;
}

export interface MonthlyBreakdown {
  month: string;
  count: number;
  netAmount: number;
  totalCredit: number;
  totalDebit: number;
}

export interface TransactionSummaryResponse {
  records: BankTransactionRecord[];
  totalCount: number;
  totalPages: number;
  currentPage: number;
  netAmount: number;
  totalCredit: number;
  totalDebit: number;
  byCategory: CategoryBreakdown[];
  byMonth: MonthlyBreakdown[];
}

export interface TransactionFilterParams {
  category?: string;
  startDate?: string;
  endDate?: string;
  amountDirection?: 'CREDIT' | 'DEBIT' | 'ALL';
  minAmount?: number;
  maxAmount?: number;
  keyword?: string;
  currency?: string;
  importBatchId?: number;
  page?: number;
  size?: number;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}

// Detection types
export * from './detection';
