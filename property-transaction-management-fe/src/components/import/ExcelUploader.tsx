import React, { useState, useRef, useCallback } from 'react';
import * as XLSX from 'xlsx';
import { api } from '../../services/api';
import { ImportBatch, BankTransactionRecord, Category, DetectionJobStatus } from '../../types';
import { useToast } from '../../context/ToastContext';
import { DetectionJobPoller } from './DetectionJobPoller';
import { ConfirmationBatchesReview } from './ConfirmationBatchesReview';
import {
  UploadCloud,
  FileCheck,
  ArrowRight,
  Eye,
  RefreshCw,
  Zap,
  X,
  ChevronRight,
} from 'lucide-react';

type ImportStep = 'upload' | 'detect' | 'review-batches' | 'review-records';
type StatementCurrency = 'VND' | 'USD';

// Statements are often VND, so default to VND when no currency marker is found.
// The user can always correct the detected value in the upload form.
const detectCurrency = (rows: unknown[][]): StatementCurrency => {
  const text = rows.flat().map((cell) => String(cell ?? '')).join(' ');
  if (text.includes('₫') || /VND/i.test(text)) return 'VND';
  if (text.includes('$') || /USD/i.test(text)) return 'USD';
  return 'VND';
};

interface ExcelUploaderProps {
  onImportComplete: (batch: ImportBatch) => void;
  onViewBatchRecords: (batchId: number) => void;
  availableCategories?: Category[];
}

export const ExcelUploader: React.FC<ExcelUploaderProps> = ({
  onImportComplete,
  onViewBatchRecords,
  availableCategories = [],
}) => {
  const { success, error, warning, info } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsedPreviewRows, setParsedPreviewRows] = useState<Partial<BankTransactionRecord>[]>([]);
  const [totalRowsDetected, setTotalRowsDetected] = useState(0);

  // Form metadata
  const [bankName, setBankName] = useState('');
  const [statementStartDate, setStatementStartDate] = useState('');
  const [statementEndDate, setStatementEndDate] = useState('');
  const [currency, setCurrency] = useState<StatementCurrency>('VND');
  const [notes, setNotes] = useState('');
  const [showNotes, setShowNotes] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [lastUploadedBatch, setLastUploadedBatch] = useState<ImportBatch | null>(null);

  // Detection flow state
  const [currentStep, setCurrentStep] = useState<ImportStep>('upload');
  const [detectionJobId, setDetectionJobId] = useState<number | null>(null);
  const [confirmationBatchId, setConfirmationBatchId] = useState<number | null>(null);
  const [recordsReviewed, setRecordsReviewed] = useState(false);

  // Drag and drop handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processSelectedFile(e.target.files[0]);
    }
  };

  const processSelectedFile = async (file: File) => {
    const isSpreadsheet = file.name.endsWith('.xlsx') || file.name.endsWith('.xls') || file.name.endsWith('.csv');
    if (!isSpreadsheet) {
      warning('Invalid File', 'Please select a .xlsx, .xls, or .csv bank statement.');
      return;
    }

    setSelectedFile(file);

    // Auto-fill statement dates from the file name when it follows the
    // "Name_DDMMYYYY_DDMMYYYY.ext" convention (e.g. SaoKeTK_28082026_26102026.xlsx).
    const dateMatches = file.name.match(/\d{8}/g);
    const parseDdMmYyyy = (token: string): string | null => {
      const m = token.match(/^(\d{2})(\d{2})(\d{4})$/);
      if (!m) return null;
      const [, dd, mm, yyyy] = m;
      const day = Number(dd);
      const month = Number(mm);
      const year = Number(yyyy);
      if (day < 1 || day > 31 || month < 1 || month > 12) return null;
      return `${yyyy}-${mm}-${dd}`;
    };
    if (dateMatches && dateMatches.length >= 2) {
      const start = parseDdMmYyyy(dateMatches[0]);
      const end = parseDdMmYyyy(dateMatches[1]);
      if (start) setStatementStartDate(start);
      if (end) setStatementEndDate(end);
    }

    try {
      const arrayBuffer = await file.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array', cellDates: true });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      const jsonData: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

      if (!jsonData || jsonData.length === 0) {
        warning('Empty File', 'The selected spreadsheet contains no data.');
        return;
      }

      let headerRowIndex = 0;
      for (let i = 0; i < Math.min(jsonData.length, 15); i++) {
        const rowStr = jsonData[i].join(' ').toLowerCase();
        if (rowStr.includes('date') || rowStr.includes('amount') || rowStr.includes('ngày') || rowStr.includes('debit')) {
          headerRowIndex = i;
          break;
        }
      }

      const headers = jsonData[headerRowIndex]?.map(String) || [];
      const dataRows = jsonData.slice(headerRowIndex + 1).filter(r => r.some(cell => cell !== ''));
      setTotalRowsDetected(dataRows.length);

      // Detect currency from the file's text (₫ / "VND" -> VND; $ / "USD" -> USD; default VND).
      const detectedCurrency = detectCurrency(jsonData);
      setCurrency(detectedCurrency);

      const records: Partial<BankTransactionRecord>[] = [];
      const allDates: string[] = [];
      for (let r = 0; r < dataRows.length; r++) {
        const row = dataRows[r];
        const dateIdx = headers.findIndex(h => /date|ngày/i.test(h));
        const descIdx = headers.findIndex(h => /desc|detail|narrative|nội dung/i.test(h));
        const debitIdx = headers.findIndex(h => /debit/i.test(h));
        const creditIdx = headers.findIndex(h => /credit/i.test(h));
        const balIdx = headers.findIndex(h => /bal|số dư/i.test(h));

        const rawDate = row[dateIdx >= 0 ? dateIdx : 4];
        if (rawDate) {
          const transactionDate = formatDateString(rawDate);
          if (transactionDate) allDates.push(transactionDate);
        }
        if (r >= 10) continue; // preview shows only the first 10 rows

        const rawDebit = debitIdx >= 0 ? row[debitIdx] : undefined;
        const rawCredit = creditIdx >= 0 ? row[creditIdx] : undefined;
        const numDebit = rawDebit == null || rawDebit === '' ? 0 : (typeof rawDebit === 'number' ? rawDebit : parseFloat(String(rawDebit).replace(/,/g, '')) || 0);
        const numCredit = rawCredit == null || rawCredit === '' ? 0 : (typeof rawCredit === 'number' ? rawCredit : parseFloat(String(rawCredit).replace(/,/g, '')) || 0);
        const numAmt = numCredit > 0 ? numCredit : (numDebit > 0 ? -numDebit : 0);

        records.push({
          transactionDate: formatDateString(rawDate),
          description: String((descIdx >= 0 ? row[descIdx] : row[17]) || 'Transaction'),
          amount: numAmt,
          currency: detectedCurrency,
          runningBalance: balIdx >= 0 ? parseFloat(String(row[balIdx]).replace(/,/g, '')) || 0 : 0,
        });
      }

      setParsedPreviewRows(records);

      if (allDates.length > 0) {
        const sortedDates = allDates.slice().sort();
        setStatementStartDate(sortedDates[0]);
        setStatementEndDate(sortedDates[sortedDates.length - 1]);
      }
    } catch (err: any) {
      error('File Error', err?.message || 'Unable to parse spreadsheet');
    }
  };

  const formatDateString = (raw: any): string => {
    if (!raw) return new Date().toISOString().split('T')[0];
    if (raw instanceof Date) return raw.toISOString().split('T')[0];
    const str = String(raw).trim();
    const ddmmyyyy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
    if (ddmmyyyy) return `${ddmmyyyy[3]}-${ddmmyyyy[2].padStart(2, '0')}-${ddmmyyyy[1].padStart(2, '0')}`;
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.substring(0, 10);
    return str;
  };

  const handleUpload = async () => {
    if (!selectedFile) return;

    setIsUploading(true);
    try {
      const batch = await api.imports.importBankFile(selectedFile, {
        bankName: bankName || 'Bank',
        statementStartDate: statementStartDate || new Date().toISOString().split('T')[0],
        statementEndDate: statementEndDate || new Date().toISOString().split('T')[0],
        notes,
      });

      if (parsedPreviewRows.length > 0) {
        // Use the currency selected in the form for all records
        const recordsWithCurrency = parsedPreviewRows.map(r => ({ ...r, currency }));
        await api.imports.addParsedRecords(batch.id, recordsWithCurrency);
      }

      setLastUploadedBatch(batch);
      onImportComplete(batch);
      success('Upload Successful', `Imported ${batch.totalRecords || parsedPreviewRows.length} transactions`);

      // Always start detection after upload completes
      setCurrentStep('detect');
      info('Starting Detection', 'Analyzing transactions and assigning categories...');
    } catch (err: any) {
      error('Upload Failed', err?.message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDetectionComplete = useCallback(async (job: DetectionJobStatus) => {
    if (job.phase === 'DONE' && job.status === 'COMPLETED') {
      // Fetch pending confirmation batches
      try {
        const batches = await api.imports.getConfirmationBatches(lastUploadedBatch!.id);
        if (batches.length > 0) {
          setCurrentStep('review-batches');
          setConfirmationBatchId(batches[0].id);
          success('Detection Complete', `${batches.length} confirmation batches ready for review`);
        } else {
          // No confirmation batches, go straight to records review
          setCurrentStep('review-records');
          recordsReviewed && onViewBatchRecords(lastUploadedBatch!.id);
        }
      } catch (err: any) {
        error('Failed to fetch confirmation batches', err?.message);
        setCurrentStep('review-records');
        recordsReviewed && onViewBatchRecords(lastUploadedBatch!.id);
      }
    } else if (job.phase === 'DONE') {
      // Detection completed, go to records review
      setCurrentStep('review-records');
      recordsReviewed && onViewBatchRecords(lastUploadedBatch!.id);
    }
  }, [lastUploadedBatch]);

  const handleBatchReviewComplete = useCallback(() => {
    setCurrentStep('review-records');
    recordsReviewed && onViewBatchRecords(lastUploadedBatch!.id);
  }, [lastUploadedBatch, onViewBatchRecords]);

  const handleStartOver = useCallback(() => {
    setCurrentStep('upload');
    setSelectedFile(null);
    setParsedPreviewRows([]);
    setTotalRowsDetected(0);
    setBankName('');
    setStatementStartDate('');
    setStatementEndDate('');
    setNotes('');
    setLastUploadedBatch(null);
    setDetectionJobId(null);
    setConfirmationBatchId(null);
    setRecordsReviewed(false);
  }, []);

  const renderStepIndicator = () => {
    const steps: { key: ImportStep; label: string; icon: React.ReactNode }[] = [
      { key: 'upload', label: 'Upload', icon: <UploadCloud className="w-4 h-4" /> },
      { key: 'detect', label: 'Detect', icon: <Zap className="w-4 h-4" /> },
      { key: 'review-batches', label: 'Batches', icon: <FileCheck className="w-4 h-4" /> },
      { key: 'review-records', label: 'Review', icon: <Eye className="w-4 h-4" /> },
    ];

    return (
      <div className="flex items-center justify-between mb-6">
        {steps.map((step, idx) => {
          const isActive = step.key === currentStep;
          const isCompleted = steps.findIndex(s => s.key === currentStep) > idx;
          return (
            <React.Fragment key={step.key}>
              <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2">
                <div
                  className={`flex items-center justify-center w-8 h-8 rounded-full text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/25'
                      : isCompleted
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  {isCompleted ? <ChevronRight className="w-4 h-4" /> : step.icon}
                </div>
                <span className={`text-[10px] sm:text-xs font-bold ${
                  isActive ? 'text-emerald-700' : isCompleted ? 'text-slate-600' : 'text-slate-400'
                }`}>
                  {step.label}
                </span>
              </div>
              {idx < steps.length - 1 && (
                <div
                  className={`flex-1 h-0.5 mx-2 rounded transition-colors ${
                    isCompleted ? 'bg-emerald-500' : 'bg-slate-200'
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between pb-1">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Upload Statement</h1>
          <p className="text-xs text-slate-500 mt-0.5">Import bank transactions from Excel or CSV</p>
        </div>
        {currentStep !== 'upload' && (
          <button
            onClick={handleStartOver}
            aria-label="Start a new import"
            className="px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 rounded-xl transition-colors"
          >
            Start New Import
          </button>
        )}
      </div>

      {renderStepIndicator()}

      {/* Step 1: Upload */}
      {currentStep === 'upload' && (
        <div className="space-y-5">
          {/* Drag & Drop Zone */}
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            aria-label="Upload bank statement"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click(); }}
            className={`border-2 border-dashed rounded-2xl p-8 sm:p-12 text-center transition-all cursor-pointer ${
              dragActive
                ? 'border-emerald-500 bg-emerald-50/50'
                : selectedFile
                ? 'border-emerald-400 bg-emerald-50/20'
                : 'border-slate-300 bg-white hover:border-slate-400'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileInputChange}
              className="hidden"
            />

            <div className="flex flex-col items-center justify-center space-y-2">
              <div
                className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                  selectedFile ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-600'
                }`}
              >
                {selectedFile ? <FileCheck className="w-6 h-6" /> : <UploadCloud className="w-6 h-6" />}
              </div>

              <p className="text-sm font-bold text-slate-800">
                {selectedFile ? selectedFile.name : 'Choose Excel statement or drag & drop here'}
              </p>
              <p className="text-xs text-slate-400">
                {selectedFile
                  ? `${(selectedFile.size / 1024).toFixed(1)} KB • ${totalRowsDetected} rows detected`
                  : 'Supports .xlsx, .xls, and .csv files'}
              </p>
            </div>
          </div>

          {/* Parameters & Confirm */}
          {selectedFile && (
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Name</label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Bank name (e.g. Vietcombank)"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Currency</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as StatementCurrency)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  >
                    <option value="VND">VND (₫)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Start Date</label>
                  <input
                    type="date"
                    value={statementStartDate}
                    onChange={(e) => setStatementStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">End Date</label>
                  <input
                    type="date"
                    value={statementEndDate}
                    onChange={(e) => setStatementEndDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-semibold text-slate-700">Notes</label>
                  <button
                    type="button"
                    onClick={() => setShowNotes(!showNotes)}
                    className="text-emerald-600 text-xs font-bold hover:underline"
                  >
                    {showNotes ? 'Hide' : 'Add notes (optional)'}
                  </button>
                </div>
                {showNotes && (
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Enter notes..."
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                )}
              </div>
                <button
                  onClick={handleUpload}
                  disabled={isUploading}
                  aria-label="Upload statement"
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-all disabled:opacity-50"
                >
                  {isUploading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Uploading...</span>
                    </>
                  ) : (
                    <>
                      <span>Upload Statement</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
          )}

        </div>
      )}

      {/* Step 2: Detection */}
      {currentStep === 'detect' && lastUploadedBatch && (
        <DetectionJobPoller
          batch={lastUploadedBatch}
          onComplete={handleDetectionComplete}
          onClose={() => setCurrentStep('review-records')}
        />
      )}

      {/* Step 3: Review Batches */}
      {currentStep === 'review-batches' && confirmationBatchId && (
        <ConfirmationBatchesReview
          batchId={confirmationBatchId}
          categories={availableCategories}
          onClose={handleBatchReviewComplete}
          onBatchConfirmed={handleBatchReviewComplete}
        />
      )}

      {/* Step 4: Review Records */}
      {currentStep === 'review-records' && lastUploadedBatch && (
        <div className="bg-white p-4 rounded-2xl border border-emerald-200 shadow-2xs flex items-center justify-between">
          <div>
            <h4 className="text-xs font-bold text-slate-900">Detection Complete</h4>
            <p className="text-[11px] text-slate-500">
              Ready for manual review of all transactions
            </p>
          </div>
          <button
            onClick={() => {
              setRecordsReviewed(true);
              onViewBatchRecords(lastUploadedBatch.id);
            }}
            className="flex items-center gap-1 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Review Records</span>
          </button>
        </div>
      )}
    </div>
  );
};
