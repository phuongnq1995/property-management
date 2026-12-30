export interface DetectionJobStatus {
  id: number;
  importBatchId: number;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';
  phase: 'QUEUED' | 'PRIOR_LEARNING' | 'RULE_MATCH' | 'CLUSTERING' | 'AUTO_CREATE' | 'DONE' | 'ERROR';
  progress: number;
  totalRecords: number;
  processedRecords: number;
  autoTaggedRecords: number;
  uncategorizedRecords: number;
  startedAt: string;
  completedAt?: string;
  error?: string;
}

export interface DetectionJobResponse {
  id: number;
  importBatchId: number;
  phase: 'QUEUED' | 'PRIOR_LEARNING' | 'RULE_MATCH' | 'CLUSTERING' | 'AUTO_CREATE' | 'DONE' | 'ERROR';
  progress: number;
  totalRecords: number;
  processedRecords: number;
  autoTaggedRecords: number;
  uncategorizedRecords: number;
  startedAt: string;
  completedAt?: string;
  error?: string;
}

export interface ConfirmationBatch {
  id: number;
  importBatchId: number;
  proposedCategory: string;
  recordCount: number;
  totalAmount: number;
  sampleDescriptions: string[];
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED';
  createdAt: string;
  updatedAt: string;
  transactions?: DetectionTransaction[];
}

export interface DetectionTransaction {
  id: number;
  importBatchId: number;
  transactionDate: string;
  description: string;
  amount: number;
  currency: string;
  suggestedCategory: string;
  detectionStatus: 'PENDING' | 'AUTO' | 'TENTATIVE' | 'NEEDS_CONFIRMATION' | 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'REJECTED' | 'UNMATCHED';
  detectionConfidence?: number;
  confirmedAt?: string;
  matchedRule?: string;
  category?: string;
  manualCategory?: boolean;
  notes?: string;
}

export interface PickCategoryRequest {
  transactionIds: number[];
  category: string;
}

export interface ConfirmBatchRequest {
  category?: string;
  recordIds?: number[];
}