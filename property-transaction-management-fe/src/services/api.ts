import axios from 'axios';
import {
  User,
  LoginRequest,
  LoginResponse,
  Property,
  PropertyRequest,
  ImportBatch,
  JobRunStatusResponse,
  BankTransactionRecord,
  Category,
  CategoryRule,
  TransactionFilterParams,
  TransactionSummaryResponse,
  DomainPropertyTransaction,
  CategoryBreakdown,
  MonthlyBreakdown,
  DetectionJobStatus,
  ConfirmationBatch,
  DetectionTransaction,
  PickCategoryRequest,
  ConfirmBatchRequest,
} from '../types';
import {
  INITIAL_USER,
  INITIAL_PROPERTIES,
  INITIAL_CATEGORIES,
  INITIAL_RULES,
  INITIAL_BATCH,
  INITIAL_RECORDS,
  INITIAL_DOMAIN_TRANSACTIONS,
} from './mockData';

// Storage keys for local persistence fallback
const STORAGE_KEYS = {
  USER: 'ptm_user',
  TOKEN: 'ptm_jwt_token',
  PROPERTIES: 'ptm_properties',
  CATEGORIES: 'ptm_categories',
  RULES: 'ptm_rules',
  BATCHES: 'ptm_batches',
  RECORDS: 'ptm_records',
  OFFERS: 'ptm_domain_transactions',
  DETECTION_JOBS: 'ptm_detection_jobs',
  CONFIRMATION_BATCHES: 'ptm_confirmation_batches',
};

// Helper for local storage persistence
function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(key);
    if (!item) return fallback;
    // Purge any legacy hardcoded mock items
    if (
      item.includes('john.doe@example.com') ||
      item.includes('Lakeside Family Home') ||
      item.includes('mock_jwt_initial_token_demo')
    ) {
      localStorage.removeItem(key);
      return fallback;
    }
    return JSON.parse(item);
  } catch {
    return fallback;
  }
}

function saveToStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error('Storage save failed:', e);
  }
}

// In-memory / localStorage state - Starts clean with no hardcoded mock data
let mockUser: User | null = loadFromStorage(STORAGE_KEYS.USER, null);
let mockToken: string | null = loadFromStorage(STORAGE_KEYS.TOKEN, null);
let mockProperties: Property[] = loadFromStorage(STORAGE_KEYS.PROPERTIES, []);
let mockCategories: Category[] = loadFromStorage(STORAGE_KEYS.CATEGORIES, []);
let mockRules: CategoryRule[] = loadFromStorage(STORAGE_KEYS.RULES, []);
let mockBatches: ImportBatch[] = loadFromStorage(STORAGE_KEYS.BATCHES, []);
let mockRecords: BankTransactionRecord[] = loadFromStorage(STORAGE_KEYS.RECORDS, []);
let mockOffers: DomainPropertyTransaction[] = loadFromStorage(STORAGE_KEYS.OFFERS, []);
let mockDetectionJobs: DetectionJobStatus[] = loadFromStorage(STORAGE_KEYS.DETECTION_JOBS, []);
let mockConfirmationBatches: ConfirmationBatch[] = loadFromStorage(STORAGE_KEYS.CONFIRMATION_BATCHES, []);

// Backend API Base URL: Directly points to http://localhost:8080/api/v1 (or env variable)
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api/v1';
// Auth Login URL: Specifically http://localhost:8080/api/auth/login (not /v1)
const AUTH_LOGIN_URL = import.meta.env.VITE_AUTH_LOGIN_URL || 'http://localhost:8080/api/auth/login';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  // Bank statement uploads can take longer than a few seconds, especially with
  // large Excel files or a cold backend. Keep polling endpoints snappy via their
  // own per-request timeouts; give uploads/detection a generous window.
  timeout: 60000,
});

// Request Interceptor: Inject JWT Bearer Token and X-User-Id header dynamically
apiClient.interceptors.request.use((config) => {
  const currentUserId = mockUser?.id || 1;
  config.headers['X-User-Id'] = String(currentUserId);

  if (mockToken) {
    config.headers['Authorization'] = `Bearer ${mockToken}`;
  }

  return config;
});

// Response Interceptor: Handle 401 Unauthorized / Token Expiration
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      console.warn('API returned 401 Unauthorized: JWT token may be expired or invalid.');
    }
    return Promise.reject(error);
  }
);

// Category classification helper based on active rules
export function autoTagRecord(description: string, rules: CategoryRule[] = mockRules): { category: string; matchedRule?: string; confidence: number } {
  const sortedRules = [...rules].filter(r => r.enabled).sort((a, b) => b.priority - a.priority);
  for (const rule of sortedRules) {
    let matched = false;
    try {
      if (rule.regex) {
        const regex = new RegExp(rule.pattern, rule.caseInsensitive ? 'i' : '');
        matched = regex.test(description);
      } else {
        const descToTest = rule.caseInsensitive ? description.toLowerCase() : description;
        const patToTest = rule.caseInsensitive ? rule.pattern.toLowerCase() : rule.pattern;
        matched = descToTest.includes(patToTest);
      }
    } catch {
      matched = false;
    }

    if (matched) {
      return {
        category: rule.category,
        matchedRule: rule.pattern,
        confidence: 0.95,
      };
    }
  }

  return {
    category: 'Uncategorized',
    confidence: 0.3,
  };
}

export const api = {
  // Auth & Users
  auth: {
    /**
     * Authenticate user with email and password via POST http://localhost:8080/api/auth/login.
     * Extracts and stores the JWT token for all subsequent requests.
     */
    async login(data: LoginRequest): Promise<{ user: User; token: string }> {
      try {
        const res = await apiClient.post<LoginResponse>(AUTH_LOGIN_URL, data, { baseURL: '' });
        const token =
          res.data.token ||
          res.data.accessToken ||
          res.data.jwt ||
          (typeof res.data === 'string' ? res.data : `jwt_${Date.now()}`);

        let loggedUser: User;
        if (res.data.user) {
          loggedUser = res.data.user;
        } else if (res.data.id && res.data.email) {
          loggedUser = {
            id: res.data.id,
            email: res.data.email,
            fullName: res.data.fullName || data.email.split('@')[0],
            language: res.data.language || 'vi',
            currency: res.data.currency || 'VND',
            role: res.data.role || 'BUYER',
            active: res.data.active ?? true,
          };
        } else {
          loggedUser = {
            id: mockUser?.id || 1,
            email: data.email,
            fullName: data.email.split('@')[0].replace('.', ' ').replace(/\b\w/g, c => c.toUpperCase()),
            language: 'vi',
            currency: 'VND',
            role: 'BUYER',
            active: true,
          };
        }

        mockToken = token;
        saveToStorage(STORAGE_KEYS.TOKEN, token);
        mockUser = loggedUser;
        saveToStorage(STORAGE_KEYS.USER, loggedUser);

        return { user: loggedUser, token };
      } catch (err) {
        console.warn('Backend POST /auth/login error or unreachable, using local mock auth session:', err);
        const fallbackToken = `mock_jwt_${btoa(data.email)}_${Date.now()}`;
        const fallbackUser: User = {
          id: mockUser?.id || 1,
          email: data.email,
          fullName: data.email.split('@')[0].replace('.', ' ').replace(/\b\w/g, c => c.toUpperCase()),
          language: 'vi',
          currency: 'VND',
          role: 'BUYER',
          active: true,
        };

        mockToken = fallbackToken;
        saveToStorage(STORAGE_KEYS.TOKEN, fallbackToken);
        mockUser = fallbackUser;
        saveToStorage(STORAGE_KEYS.USER, fallbackUser);

        return { user: fallbackUser, token: fallbackToken };
      }
    },

    async createUser(data: { email: string; fullName: string; password?: string; language?: string; currency?: string }): Promise<User> {
      try {
        const res = await apiClient.post<User>('/users', data);
        mockUser = res.data;
        saveToStorage(STORAGE_KEYS.USER, mockUser);
        return res.data;
      } catch (err) {
        console.warn('Backend unavailable, using client registration mock', err);
        const newUser: User = {
          id: Date.now(),
          email: data.email,
          fullName: data.fullName,
          language: data.language || 'vi',
          currency: data.currency || 'VND',
          role: 'BUYER',
          active: true,
        };
        mockUser = newUser;
        saveToStorage(STORAGE_KEYS.USER, newUser);
        return newUser;
      }
    },

    async getUser(id: number): Promise<User> {
      try {
        const res = await apiClient.get<User>(`/users/${id}`);
        return res.data;
      } catch (err) {
        if (mockUser && mockUser.id === id) return mockUser;
        return {
          id,
          email: 'user@example.com',
          fullName: 'Demo User',
          language: 'vi',
          currency: 'VND',
          role: 'BUYER',
          active: true,
        };
      }
    },

    getCurrentUser(): User | null {
      return mockUser;
    },

    setCurrentUser(user: User | null): void {
      mockUser = user;
      if (user) {
        saveToStorage(STORAGE_KEYS.USER, user);
      } else {
        localStorage.removeItem(STORAGE_KEYS.USER);
      }
    },

    getToken(): string | null {
      return mockToken;
    },

    setToken(token: string | null): void {
      mockToken = token;
      if (token) {
        saveToStorage(STORAGE_KEYS.TOKEN, token);
      } else {
        localStorage.removeItem(STORAGE_KEYS.TOKEN);
      }
    },

    logout(): void {
      mockToken = null;
      mockUser = null;
      localStorage.removeItem(STORAGE_KEYS.TOKEN);
      localStorage.removeItem(STORAGE_KEYS.USER);
    },
  },

  // Properties
  properties: {
    async listProperties(): Promise<Property[]> {
      try {
        const res = await apiClient.get<Property[]>('/properties');
        if (Array.isArray(res.data) && res.data.length > 0) {
          mockProperties = res.data;
          saveToStorage(STORAGE_KEYS.PROPERTIES, mockProperties);
          return res.data;
        }
      } catch {
        // expected when endpoint is not implemented on server
      }
      return [...mockProperties];
    },

    async getProperty(id: number): Promise<Property> {
      try {
        const res = await apiClient.get<Property>(`/properties/${id}`);
        return res.data;
      } catch {
        const found = mockProperties.find(p => p.id === id);
        if (found) return found;
        throw new Error(`Property with id ${id} not found`);
      }
    },

    async createProperty(data: PropertyRequest): Promise<Property> {
      try {
        const res = await apiClient.post<Property>('/properties', data);
        mockProperties.unshift(res.data);
        saveToStorage(STORAGE_KEYS.PROPERTIES, mockProperties);
        return res.data;
      } catch (err) {
        console.warn('Backend createProperty failed, saving locally:', err);
        const newProperty: Property = {
          ...data,
          id: Date.now(),
          status: 'AVAILABLE',
          ownerId: mockUser?.id || 1,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        mockProperties.unshift(newProperty);
        saveToStorage(STORAGE_KEYS.PROPERTIES, mockProperties);
        return newProperty;
      }
    },
  },

  // Bank Excel Import
  imports: {
    async importBankFile(file: File, requestMeta: { bankName: string; statementStartDate: string; statementEndDate: string; notes?: string }): Promise<ImportBatch> {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('fileName', file.name);
      formData.append('bankName', requestMeta.bankName);
      formData.append('statementStartDate', requestMeta.statementStartDate);
      formData.append('statementEndDate', requestMeta.statementEndDate);
      formData.append('notes', requestMeta.notes || '');

      try {
        const res = await apiClient.post<JobRunStatusResponse>('/imports', formData, {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        });
        const job = res.data;
        const batchId = job.importBatchId;
        if (batchId == null) {
          throw new Error('Import response did not include importBatchId');
        }
        // Fetch the created batch summary (job-based flow returns 202 + job status).
        let batch: ImportBatch;
        try {
          batch = await api.imports.getBatch(batchId);
        } catch {
          batch = {
            id: batchId,
            fileName: file.name,
            bankName: requestMeta.bankName,
            importedAt: new Date().toISOString(),
            totalRecords: 0,
            autoTaggedRecords: 0,
            manualTaggedRecords: 0,
            uncategorizedRecords: 0,
            status: 'PROCESSING',
            notes: requestMeta.notes,
          };
        }
        mockBatches.unshift(batch);
        saveToStorage(STORAGE_KEYS.BATCHES, mockBatches);
        return batch;
      } catch (err) {
        console.warn('Backend /imports failed, using mock processing:', err);
        const newBatchId = Date.now();
        const newBatch: ImportBatch = {
          id: newBatchId,
          fileName: file.name,
          bankName: requestMeta.bankName,
          importedAt: new Date().toISOString(),
          totalRecords: 0,
          autoTaggedRecords: 0,
          manualTaggedRecords: 0,
          uncategorizedRecords: 0,
          status: 'COMPLETED',
          notes: requestMeta.notes,
        };
        mockBatches.unshift(newBatch);
        saveToStorage(STORAGE_KEYS.BATCHES, mockBatches);
        return newBatch;
      }
    },

    async getBatch(batchId: number): Promise<ImportBatch> {
      try {
        const res = await apiClient.get<ImportBatch>(`/imports/${batchId}`);
        return res.data;
      } catch {
        const batch = mockBatches.find(b => b.id === batchId);
        if (batch) return batch;
        throw new Error('Batch not found');
      }
    },

    async getBatchRecords(batchId: number): Promise<BankTransactionRecord[]> {
      try {
        const res = await apiClient.get<BankTransactionRecord[]>(`/imports/${batchId}/records`);
        return res.data;
      } catch {
        return mockRecords.filter(r => r.importBatchId === batchId || !r.importBatchId);
      }
    },

    async addParsedRecords(batchId: number, parsed: Partial<BankTransactionRecord>[]): Promise<BankTransactionRecord[]> {
      const generatedRecords: BankTransactionRecord[] = parsed.map((item, index) => {
        const tag = autoTagRecord(item.description || '');
        return {
          id: Date.now() + index,
          importBatchId: batchId,
          transactionDate: item.transactionDate || new Date().toISOString().split('T')[0],
          valueDate: item.valueDate || item.transactionDate,
          description: item.description || 'Transaction',
          reference: item.reference || `REF-${Math.floor(1000 + Math.random() * 9000)}`,
          amount: Number(item.amount) || 0,
          currency: item.currency || 'USD',
          runningBalance: Number(item.runningBalance) || 0,
          category: tag.category,
          manualCategory: false,
          autoTagged: tag.category !== 'Uncategorized',
          matchedRule: tag.matchedRule,
          confidence: tag.confidence,
          notes: item.notes || '',
          createdAt: new Date().toISOString(),
        };
      });

      mockRecords = [...generatedRecords, ...mockRecords];
      saveToStorage(STORAGE_KEYS.RECORDS, mockRecords);

      // update batch stats
      const batch = mockBatches.find(b => b.id === batchId);
      if (batch) {
        batch.totalRecords = generatedRecords.length;
        batch.autoTaggedRecords = generatedRecords.filter(r => r.autoTagged).length;
        batch.uncategorizedRecords = generatedRecords.filter(r => !r.autoTagged).length;
        saveToStorage(STORAGE_KEYS.BATCHES, mockBatches);
      }

      return generatedRecords;
    },

    async recategorizeRecord(recordId: number, category: string, reason?: string): Promise<BankTransactionRecord> {
      try {
        const res = await apiClient.patch<BankTransactionRecord>(
          `/imports/records/${recordId}/category`,
          null,
          {
            params: { category, reason },
          }
        );
        // update local state
        mockRecords = mockRecords.map(r => r.id === recordId ? res.data : r);
        saveToStorage(STORAGE_KEYS.RECORDS, mockRecords);
        return res.data;
      } catch {
        mockRecords = mockRecords.map(r => {
          if (r.id === recordId) {
            return {
              ...r,
              category,
              manualCategory: true,
              notes: reason || r.notes,
              updatedAt: new Date().toISOString(),
            };
          }
          return r;
        });
        saveToStorage(STORAGE_KEYS.RECORDS, mockRecords);
        const updated = mockRecords.find(r => r.id === recordId)!;
        return updated;
      }
    },

    async recategorizeBulk(recordIds: number[], category: string): Promise<void> {
      try {
        await apiClient.patch('/imports/records/category', { recordIds, category });
      } catch {
        // mock fallback
      }
      mockRecords = mockRecords.map(r => {
        if (recordIds.includes(r.id)) {
          return {
            ...r,
            category,
            manualCategory: true,
            updatedAt: new Date().toISOString(),
          };
        }
        return r;
      });
      saveToStorage(STORAGE_KEYS.RECORDS, mockRecords);
    },

    // Category Detection
    async startDetection(batchId: number): Promise<DetectionJobStatus> {
      try {
        const res = await apiClient.post(`/detection/${batchId}/run`);
        // Backend returns a bare jobId number (202 Accepted), not a full job object.
        // Fetch the real job status so callers get proper DetectionJobStatus fields.
        let job: DetectionJobStatus;
        if (typeof res.data === 'number') {
          const fetched = await api.imports.getDetectionJob(batchId);
          job = fetched ?? {
            id: res.data,
            status: 'PENDING',
            importBatchId: batchId,
            phase: 'PRIOR_LEARNING',
            progress: 0,
            totalRecords: 0,
            processedRecords: 0,
            autoTaggedRecords: 0,
            uncategorizedRecords: 0,
            startedAt: new Date().toISOString(),
          };
        } else {
          job = res.data as DetectionJobStatus;
        }
        mockDetectionJobs = mockDetectionJobs.filter(j => j.importBatchId !== batchId);
        mockDetectionJobs.unshift(job);
        saveToStorage(STORAGE_KEYS.DETECTION_JOBS, mockDetectionJobs);
        return job;
      } catch (err) {
        console.warn('Backend detection start failed, simulating locally:', err);
        // Simulate detection job locally
        const batch = mockBatches.find(b => b.id === batchId);
        const records = mockRecords.filter(r => r.importBatchId === batchId);

        // Apply auto-tagging using rules
        let autoTagged = 0;
        const updatedRecords = records.map(r => {
          if (!r.category || r.category === 'Uncategorized') {
            const tag = autoTagRecord(r.description || '');
            if (tag.category !== 'Uncategorized') {
              autoTagged++;
              return { ...r, category: tag.category, autoTagged: true, matchedRule: tag.matchedRule, confidence: tag.confidence };
            }
          }
          return r;
        });

        mockRecords = mockRecords.map(r => {
          const updated = updatedRecords.find(u => u.id === r.id);
          return updated || r;
        });
        saveToStorage(STORAGE_KEYS.RECORDS, mockRecords);

        // Update batch stats
        if (batch) {
          batch.autoTaggedRecords = autoTagged;
          batch.uncategorizedRecords = records.length - autoTagged;
          saveToStorage(STORAGE_KEYS.BATCHES, mockBatches);
        }

        // Create a completed detection job
        const job: DetectionJobStatus = {
          id: Date.now(),
          status: 'COMPLETED',
          importBatchId: batchId,
          phase: 'DONE',
          progress: 100,
          totalRecords: records.length,
          processedRecords: records.length,
          autoTaggedRecords: autoTagged,
          uncategorizedRecords: records.length - autoTagged,
          startedAt: new Date().toISOString(),
          completedAt: new Date().toISOString(),
        };

        mockDetectionJobs.unshift(job);
        saveToStorage(STORAGE_KEYS.DETECTION_JOBS, mockDetectionJobs);

        // Create confirmation batches for uncategorized records grouped by similar descriptions
        const uncategorized = updatedRecords.filter(r => r.category === 'Uncategorized' || !r.category);
        const groups = new Map<string, DetectionTransaction[]>();

        for (const record of uncategorized) {
          // Group by first 20 chars of description
          const key = record.description?.substring(0, 20) || 'Unknown';
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key)!.push({
            id: record.id,
            importBatchId: batchId,
            transactionDate: record.transactionDate,
            description: record.description,
            amount: record.amount,
            currency: record.currency,
            suggestedCategory: 'Uncategorized',
            detectionStatus: 'NEEDS_CONFIRMATION',
            detectionConfidence: 0.5,
          });
        }

        const confirmationBatches: ConfirmationBatch[] = [];
        let batchNum = 1;
        for (const [key, records] of groups) {
          if (records.length >= 2) { // Only create batch if 2+ similar transactions
            const totalAmount = records.reduce((sum, r) => sum + r.amount, 0);
            const cb: ConfirmationBatch = {
              id: Date.now() + batchNum++,
              importBatchId: batchId,
              proposedCategory: 'Uncategorized',
              recordCount: records.length,
              totalAmount,
              sampleDescriptions: records.slice(0, 3).map(r => r.description),
              status: 'PENDING',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              transactions: records,
            };
            confirmationBatches.push(cb);
          }
        }

        mockConfirmationBatches = [...confirmationBatches, ...mockConfirmationBatches];
        saveToStorage(STORAGE_KEYS.CONFIRMATION_BATCHES, mockConfirmationBatches);

        return job;
      }
    },

    async getDetectionJob(batchId: number): Promise<DetectionJobStatus | null> {
      try {
        const res = await apiClient.get<DetectionJobStatus>(`/detection/${batchId}/job`, { timeout: 5000 });
        if (res.data === undefined) return null; // 204 No Content - no job started yet
        return res.data;
      } catch (err) {
        const errorErr = err as unknown as { response?: { status: number } };
        if (errorErr.response?.status === 204) {
          return null; // No job started yet
        }
        const job = mockDetectionJobs.find(j => j.importBatchId === batchId);
        if (job) return job;

        // Return a default DONE job if none exists
        return {
          id: Date.now(),
          status: 'COMPLETED',
          importBatchId: batchId,
          phase: 'DONE',
          progress: 100,
          totalRecords: 0,
          processedRecords: 0,
          autoTaggedRecords: 0,
          uncategorizedRecords: 0,
          startedAt: new Date().toISOString(),
          completedAt: new Date().toISOString(),
        };
      }
    },

    async getConfirmationBatches(batchId: number): Promise<ConfirmationBatch[]> {
      try {
        const res = await apiClient.get<{ pending: ConfirmationBatch[] }>(`/detection/${batchId}/batches`);
        const batches = res.data.pending || [];
        mockConfirmationBatches = [...batches, ...mockConfirmationBatches.filter(b => b.importBatchId !== batchId)];
        saveToStorage(STORAGE_KEYS.CONFIRMATION_BATCHES, mockConfirmationBatches);
        return batches;
      } catch {
        return mockConfirmationBatches.filter(b => b.importBatchId === batchId);
      }
    },

    async getDetectionTransactions(batchId: number, status?: string): Promise<DetectionTransaction[]> {
      try {
        const params: any = {};
        if (status) params.status = status;
        const res = await apiClient.get<DetectionTransaction[]>(`/detection/${batchId}/transactions`, { params });
        return res.data;
      } catch {
        const records = mockRecords.filter(r => r.importBatchId === batchId);
        return records.map(r => ({
          id: r.id,
          importBatchId: batchId,
          transactionDate: r.transactionDate,
          description: r.description,
          amount: r.amount,
          currency: r.currency,
          suggestedCategory: r.category || 'Uncategorized',
          detectionStatus: r.manualCategory ? 'CONFIRMED' : (r.autoTagged ? 'AUTO' : 'NEEDS_CONFIRMATION'),
          detectionConfidence: r.confidence,
          confirmedAt: r.manualCategory ? r.updatedAt : undefined,
          matchedRule: r.matchedRule,
          category: r.category,
          manualCategory: r.manualCategory,
          notes: r.notes,
        }));
      }
    },

    async pickCategoryForRecords(data: PickCategoryRequest): Promise<void> {
      try {
        await apiClient.patch('/detection/transactions/category', data);
      } catch {
        // mock fallback
      }
      mockRecords = mockRecords.map(r => {
        if (data.transactionIds.includes(r.id)) {
          return {
            ...r,
            category: data.category,
            manualCategory: true,
            updatedAt: new Date().toISOString(),
          };
        }
        return r;
      });
      saveToStorage(STORAGE_KEYS.RECORDS, mockRecords);

      // Update confirmation batches
      mockConfirmationBatches = mockConfirmationBatches.map(b => {
        if (b.importBatchId === mockRecords.find(r => data.transactionIds.includes(r.id))?.importBatchId) {
          return { ...b, updatedAt: new Date().toISOString() };
        }
        return b;
      });
      saveToStorage(STORAGE_KEYS.CONFIRMATION_BATCHES, mockConfirmationBatches);
    },

    async confirmBatch(batchId: number, data: ConfirmBatchRequest): Promise<ConfirmationBatch> {
      try {
        const res = await apiClient.patch<ConfirmationBatch>(`/detection/batches/${batchId}/confirm`, data);
        mockConfirmationBatches = mockConfirmationBatches.map(b => b.id === batchId ? res.data : b);
        saveToStorage(STORAGE_KEYS.CONFIRMATION_BATCHES, mockConfirmationBatches);

        // If confirmed, update records with the suggested category
        const confirmedCategory = data.category || res.data.proposedCategory;
        if (confirmedCategory !== 'Uncategorized') {
          mockRecords = mockRecords.map(r => {
            if (data.recordIds ? data.recordIds.includes(r.id) : (r.importBatchId === res.data.importBatchId && (!r.category || r.category === 'Uncategorized'))) {
              return { ...r, category: confirmedCategory, manualCategory: true, updatedAt: new Date().toISOString() };
            }
            return r;
          });
          saveToStorage(STORAGE_KEYS.RECORDS, mockRecords);
        }
        return res.data;
      } catch {
        const updated = mockConfirmationBatches.map(b => {
          if (b.id === batchId) {
            const confirmedCategory = data.category || b.proposedCategory;
            const updatedBatch = { ...b, status: 'CONFIRMED' as const, updatedAt: new Date().toISOString() };
            if (data.category) updatedBatch.proposedCategory = data.category;
            return updatedBatch;
          }
          return b;
        });
        mockConfirmationBatches = updated;
        saveToStorage(STORAGE_KEYS.CONFIRMATION_BATCHES, mockConfirmationBatches);

        // If confirmed, update records
        const targetBatch = mockConfirmationBatches.find(b => b.id === batchId);
        if (targetBatch && targetBatch.proposedCategory !== 'Uncategorized') {
          mockRecords = mockRecords.map(r => {
            if (data.recordIds ? data.recordIds.includes(r.id) : (r.importBatchId === targetBatch.importBatchId && (!r.category || r.category === 'Uncategorized'))) {
              return { ...r, category: targetBatch.proposedCategory, manualCategory: true, updatedAt: new Date().toISOString() };
            }
            return r;
          });
          saveToStorage(STORAGE_KEYS.RECORDS, mockRecords);
        }
        return mockConfirmationBatches.find(b => b.id === batchId)!;
      }
    },

    async rejectBatch(batchId: number): Promise<ConfirmationBatch> {
      try {
        const res = await apiClient.patch<ConfirmationBatch>(`/detection/batches/${batchId}/reject`);
        mockConfirmationBatches = mockConfirmationBatches.map(b => b.id === batchId ? res.data : b);
        saveToStorage(STORAGE_KEYS.CONFIRMATION_BATCHES, mockConfirmationBatches);
        return res.data;
      } catch {
        const updated = mockConfirmationBatches.map(b => {
          if (b.id === batchId) {
            return { ...b, status: 'REJECTED' as const, updatedAt: new Date().toISOString() };
          }
          return b;
        });
        mockConfirmationBatches = updated;
        saveToStorage(STORAGE_KEYS.CONFIRMATION_BATCHES, mockConfirmationBatches);
        return mockConfirmationBatches.find(b => b.id === batchId)!;
      }
    },
  },

  // Categories & Rules
  categories: {
    async listCategories(type?: string): Promise<Category[]> {
      try {
        const res = await apiClient.get<Category[]>('/categories', { params: { type } });
        mockCategories = res.data;
        saveToStorage(STORAGE_KEYS.CATEGORIES, mockCategories);
        return res.data;
      } catch {
        if (type) {
          return mockCategories.filter(c => c.type === type);
        }
        return [...mockCategories];
      }
    },

    async createCategory(cat: Omit<Category, 'id'>): Promise<Category> {
      try {
        const res = await apiClient.post<Category>('/categories', cat);
        mockCategories.push(res.data);
        saveToStorage(STORAGE_KEYS.CATEGORIES, mockCategories);
        return res.data;
      } catch {
        const newCat: Category = {
          ...cat,
          id: Date.now(),
          systemDefined: false,
          createdAt: new Date().toISOString(),
        };
        mockCategories.push(newCat);
        saveToStorage(STORAGE_KEYS.CATEGORIES, mockCategories);
        return newCat;
      }
    },

    async updateCategory(id: number, cat: Partial<Category>): Promise<Category> {
      try {
        const res = await apiClient.put<Category>(`/categories/${id}`, cat);
        mockCategories = mockCategories.map(c => c.id === id ? res.data : c);
        saveToStorage(STORAGE_KEYS.CATEGORIES, mockCategories);
        return res.data;
      } catch {
        mockCategories = mockCategories.map(c => c.id === id ? { ...c, ...cat, updatedAt: new Date().toISOString() } : c);
        saveToStorage(STORAGE_KEYS.CATEGORIES, mockCategories);
        return mockCategories.find(c => c.id === id)!;
      }
    },

    async deleteCategory(id: number): Promise<void> {
      try {
        await apiClient.delete(`/categories/${id}`);
      } catch {
        // fallback
      }
      mockCategories = mockCategories.filter(c => c.id !== id);
      saveToStorage(STORAGE_KEYS.CATEGORIES, mockCategories);
    },

    async listRules(): Promise<CategoryRule[]> {
      try {
        const res = await apiClient.get<CategoryRule[]>('/categories/rules');
        mockRules = res.data;
        saveToStorage(STORAGE_KEYS.RULES, mockRules);
        return res.data;
      } catch {
        return [...mockRules];
      }
    },

    async createRule(rule: Omit<CategoryRule, 'id'>): Promise<CategoryRule> {
      try {
        const res = await apiClient.post<CategoryRule>(`/categories/rules`, rule);
        mockRules.push(res.data);
        saveToStorage(STORAGE_KEYS.RULES, mockRules);
        return res.data;
      } catch {
        const newRule: CategoryRule = {
          ...rule,
          id: Date.now(),
          hitCount: 0,
          overrideCount: 0,
          createdAt: new Date().toISOString(),
        };
        mockRules.push(newRule);
        saveToStorage(STORAGE_KEYS.RULES, mockRules);
        return newRule;
      }
    },

    async toggleRule(ruleId: number, enabled: boolean): Promise<CategoryRule> {
      try {
        const res = await apiClient.patch<CategoryRule>(`/categories/rules/${ruleId}/toggle`, null, {
          params: { enabled },
        });
        mockRules = mockRules.map(r => r.id === ruleId ? res.data : r);
        saveToStorage(STORAGE_KEYS.RULES, mockRules);
        return res.data;
      } catch {
        mockRules = mockRules.map(r => r.id === ruleId ? { ...r, enabled, updatedAt: new Date().toISOString() } : r);
        saveToStorage(STORAGE_KEYS.RULES, mockRules);
        return mockRules.find(r => r.id === ruleId)!;
      }
    },

    async deleteRule(ruleId: number): Promise<void> {
      try {
        await apiClient.delete(`/categories/rules/${ruleId}`);
      } catch {
        // fallback
      }
      mockRules = mockRules.filter(r => r.id !== ruleId);
      saveToStorage(STORAGE_KEYS.RULES, mockRules);
    },
  },

  // Transactions query & analysis
  transactions: {
    async queryTransactions(params: TransactionFilterParams = {}): Promise<TransactionSummaryResponse> {
      try {
        const res = await apiClient.get<TransactionSummaryResponse>('/transactions/query', { params });
        return res.data;
      } catch (err) {
        console.warn('Backend /transactions/query not available, computing locally:', err);
        return computeSummaryLocally(mockRecords, params);
      }
    },

    async querySummary(params: { category?: string; startDate?: string; endDate?: string } = {}): Promise<TransactionSummaryResponse> {
      try {
        const res = await apiClient.get<TransactionSummaryResponse>('/transactions/query/summary', { params });
        return res.data;
      } catch {
        return computeSummaryLocally(mockRecords, params);
      }
    },

    async createPropertyOffer(data: { propertyId: number; offerPrice: number; notes?: string }): Promise<DomainPropertyTransaction> {
      try {
        const res = await apiClient.post<DomainPropertyTransaction>('/transactions', data);
        mockOffers.unshift(res.data);
        saveToStorage(STORAGE_KEYS.OFFERS, mockOffers);
        return res.data;
      } catch {
        const newOffer: DomainPropertyTransaction = {
          id: Date.now(),
          propertyId: data.propertyId,
          buyerId: mockUser?.id || 1,
          offerPrice: data.offerPrice,
          status: 'PENDING',
          notes: data.notes,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        mockOffers.unshift(newOffer);
        saveToStorage(STORAGE_KEYS.OFFERS, mockOffers);
        return newOffer;
      }
    },

    async listOffers(): Promise<DomainPropertyTransaction[]> {
      return [...mockOffers];
    },

    async updateOfferStatus(id: number, status: DomainPropertyTransaction['status']): Promise<DomainPropertyTransaction> {
      try {
        const res = await apiClient.patch<DomainPropertyTransaction>(`/transactions/${id}/status`, null, {
          params: { status },
        });
        mockOffers = mockOffers.map(o => o.id === id ? res.data : o);
        saveToStorage(STORAGE_KEYS.OFFERS, mockOffers);
        return res.data;
      } catch {
        mockOffers = mockOffers.map(o => o.id === id ? { ...o, status, updatedAt: new Date().toISOString() } : o);
        saveToStorage(STORAGE_KEYS.OFFERS, mockOffers);
        return mockOffers.find(o => o.id === id)!;
      }
    },
  },
};

// Aggregation engine for transaction breakdown when offline / server missing
function computeSummaryLocally(allRecords: BankTransactionRecord[], params: TransactionFilterParams): TransactionSummaryResponse {
  let filtered = [...allRecords];

  if (params.category) {
    filtered = filtered.filter(r => r.category?.toLowerCase() === params.category?.toLowerCase());
  }
  if (params.startDate) {
    filtered = filtered.filter(r => r.transactionDate >= params.startDate!);
  }
  if (params.endDate) {
    filtered = filtered.filter(r => r.transactionDate <= params.endDate!);
  }
  if (params.amountDirection === 'CREDIT') {
    filtered = filtered.filter(r => r.amount > 0);
  } else if (params.amountDirection === 'DEBIT') {
    filtered = filtered.filter(r => r.amount < 0);
  }
  if (params.minAmount !== undefined && !isNaN(params.minAmount)) {
    filtered = filtered.filter(r => Math.abs(r.amount) >= params.minAmount!);
  }
  if (params.maxAmount !== undefined && !isNaN(params.maxAmount)) {
    filtered = filtered.filter(r => Math.abs(r.amount) <= params.maxAmount!);
  }
  if (params.keyword) {
    const kw = params.keyword.toLowerCase();
    filtered = filtered.filter(r =>
      r.description?.toLowerCase().includes(kw) ||
      r.reference?.toLowerCase().includes(kw) ||
      r.category?.toLowerCase().includes(kw)
    );
  }
  if (params.importBatchId) {
    filtered = filtered.filter(r => r.importBatchId === params.importBatchId);
  }

  // Sorting
  filtered.sort((a, b) => {
    const dir = params.sortDir === 'asc' ? 1 : -1;
    if (params.sortBy === 'amount') {
      return (a.amount - b.amount) * dir;
    }
    return (a.transactionDate.localeCompare(b.transactionDate)) * dir;
  });

  // Totals
  let totalCredit = 0;
  let totalDebit = 0;
  let netAmount = 0;

  const categoryMap = new Map<string, { count: number; totalAmount: number; totalCredit: number; totalDebit: number }>();
  const monthMap = new Map<string, { count: number; netAmount: number; totalCredit: number; totalDebit: number }>();

  for (const r of filtered) {
    const amt = r.amount;
    netAmount += amt;
    if (amt > 0) {
      totalCredit += amt;
    } else {
      totalDebit += Math.abs(amt);
    }

    // Category breakdown
    const cat = r.category || 'Uncategorized';
    const cEntry = categoryMap.get(cat) || { count: 0, totalAmount: 0, totalCredit: 0, totalDebit: 0 };
    cEntry.count += 1;
    cEntry.totalAmount += amt;
    if (amt > 0) cEntry.totalCredit += amt;
    else cEntry.totalDebit += Math.abs(amt);
    categoryMap.set(cat, cEntry);

    // Monthly breakdown
    const month = r.transactionDate ? r.transactionDate.substring(0, 7) : 'Unknown';
    const mEntry = monthMap.get(month) || { count: 0, netAmount: 0, totalCredit: 0, totalDebit: 0 };
    mEntry.count += 1;
    mEntry.netAmount += amt;
    if (amt > 0) mEntry.totalCredit += amt;
    else mEntry.totalDebit += Math.abs(amt);
    monthMap.set(month, mEntry);
  }

  const byCategory: CategoryBreakdown[] = Array.from(categoryMap.entries()).map(([category, val]) => ({
    category,
    count: val.count,
    totalAmount: Math.round(val.totalAmount * 100) / 100,
    totalCredit: Math.round(val.totalCredit * 100) / 100,
    totalDebit: Math.round(val.totalDebit * 100) / 100,
  }));

  const byMonth: MonthlyBreakdown[] = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, val]) => ({
      month,
      count: val.count,
      netAmount: Math.round(val.netAmount * 100) / 100,
      totalCredit: Math.round(val.totalCredit * 100) / 100,
      totalDebit: Math.round(val.totalDebit * 100) / 100,
    }));

  const page = params.page || 0;
  const size = params.size || 50;
  const totalCount = filtered.length;
  const totalPages = Math.ceil(totalCount / size) || 1;
  const paginatedRecords = filtered.slice(page * size, (page + 1) * size);

  return {
    records: paginatedRecords,
    totalCount,
    totalPages,
    currentPage: page,
    netAmount: Math.round(netAmount * 100) / 100,
    totalCredit: Math.round(totalCredit * 100) / 100,
    totalDebit: Math.round(totalDebit * 100) / 100,
    byCategory,
    byMonth,
  };
}
