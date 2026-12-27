import { Property, BankTransactionRecord, Category, CategoryRule, ImportBatch, User, DomainPropertyTransaction } from '../types';

export const INITIAL_USER: User | null = {
  id: 1,
  email: 'user@example.com',
  fullName: 'Demo User',
  role: 'BUYER',
  active: true,
  language: 'vi',
  currency: 'VND',
};
export const INITIAL_PROPERTIES: Property[] = [];
export const INITIAL_CATEGORIES: Category[] = [];
export const INITIAL_RULES: CategoryRule[] = [];
export const INITIAL_BATCH: ImportBatch | null = null;
export const INITIAL_RECORDS: BankTransactionRecord[] = [];
export const INITIAL_DOMAIN_TRANSACTIONS: DomainPropertyTransaction[] = [];
