import React, { useState, useEffect } from 'react';
import { BankTransactionRecord, Category } from '../../types';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Badge } from '../common/Badge';
import {
  Tag,
  CheckCheck,
  Sparkles,
  ArrowRight,
  Filter,
} from 'lucide-react';

interface BatchRecordsReviewProps {
  batchId?: number;
  onNavigateToAnalytics?: () => void;
}

export const BatchRecordsReview: React.FC<BatchRecordsReviewProps> = ({
  batchId,
  onNavigateToAnalytics,
}) => {
  const { success, error, info } = useToast();
  const [records, setRecords] = useState<BankTransactionRecord[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedRecordIds, setSelectedRecordIds] = useState<number[]>([]);
  const [bulkCategory, setBulkCategory] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);

  // Filter
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [tagStatusFilter, setTagStatusFilter] = useState<'ALL' | 'AUTO' | 'MANUAL' | 'UNCATEGORIZED'>('ALL');

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [recList, catList] = await Promise.all([
        batchId ? api.imports.getBatchRecords(batchId) : api.transactions.queryTransactions().then(r => r.records),
        api.categories.listCategories(),
      ]);
      setRecords(recList);
      setCategories(catList);
      if (catList.length > 0 && !bulkCategory) {
        setBulkCategory(catList[0].name);
      }
    } catch (err: any) {
      error('Failed to load batch records', err?.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [batchId]);

  // Handle single re-categorize
  const handleSingleRecategorize = async (recordId: number, newCategory: string) => {
    try {
      const updated = await api.imports.recategorizeRecord(
        recordId,
        newCategory,
        'Manual classification review'
      );
      setRecords(prev => prev.map(r => r.id === recordId ? updated : r));
      success('Category Updated', `Transaction marked as "${newCategory}". System learned this preference.`);
    } catch (err: any) {
      error('Update Failed', err?.message);
    }
  };

  // Handle bulk re-categorize
  const handleBulkRecategorize = async () => {
    if (selectedRecordIds.length === 0 || !bulkCategory) return;
    try {
      await api.imports.recategorizeBulk(selectedRecordIds, bulkCategory);
      setRecords(prev =>
        prev.map(r =>
          selectedRecordIds.includes(r.id)
            ? { ...r, category: bulkCategory, manualCategory: true }
            : r
        )
      );
      success(
        'Bulk Classification Complete',
        `Updated ${selectedRecordIds.length} transactions to "${bulkCategory}"`
      );
      setSelectedRecordIds([]);
    } catch (err: any) {
      error('Bulk Update Failed', err?.message);
    }
  };

  // Select all / deselect all
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedRecordIds(filteredRecords.map(r => r.id));
    } else {
      setSelectedRecordIds([]);
    }
  };

  const handleToggleSelect = (id: number) => {
    setSelectedRecordIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const filteredRecords = records.filter(r => {
    if (categoryFilter !== 'ALL' && r.category !== categoryFilter) return false;
    if (tagStatusFilter === 'AUTO' && !r.autoTagged) return false;
    if (tagStatusFilter === 'MANUAL' && !r.manualCategory) return false;
    if (tagStatusFilter === 'UNCATEGORIZED' && r.category !== 'Uncategorized') return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <Tag className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Transaction Classification Review {batchId ? `(Batch #${batchId})` : ''}
            </h2>
          </div>
          <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
            Review auto-tagged transactions. Any manual re-categorization is audited and improves the machine-learning
            and regex auto-classification engine for subsequent statement uploads.
          </p>
        </div>

        {onNavigateToAnalytics && (
          <button
            onClick={onNavigateToAnalytics}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-slate-800 transition-colors shadow self-start md:self-auto"
          >
            <span>View Financial Summary</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Bulk Action Bar (when records are selected) */}
      {selectedRecordIds.length > 0 && (
        <div className="bg-emerald-950 text-white p-4 rounded-2xl shadow-lg border border-emerald-800 flex flex-wrap items-center justify-between gap-3 animate-slide-up">
          <div className="flex items-center gap-2">
            <CheckCheck className="w-5 h-5 text-emerald-400" />
            <span className="text-sm font-bold">{selectedRecordIds.length} transactions selected</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-emerald-200">Re-categorize as:</span>
            <select
              value={bulkCategory}
              onChange={(e) => setBulkCategory(e.target.value)}
              className="text-xs font-bold px-3 py-2 rounded-xl bg-white text-slate-900 border-none focus:ring-2 focus:ring-emerald-400"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name} ({c.type})
                </option>
              ))}
            </select>
            <button
              onClick={handleBulkRecategorize}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs shadow-md transition-colors"
            >
              Apply to Selected
            </button>
            <button
              onClick={() => setSelectedRecordIds([])}
              className="text-xs text-emerald-300 hover:text-white underline ml-1"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
            <Filter className="w-4 h-4" />
            <span>Filter by Category:</span>
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="text-xs font-semibold px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:ring-2 focus:ring-emerald-500/20"
          >
            <option value="ALL">All Categories ({records.length})</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2 text-xs font-bold text-slate-500 ml-2">
            <span>Status:</span>
          </div>
          <select
            value={tagStatusFilter}
            onChange={(e: any) => setTagStatusFilter(e.target.value)}
            className="text-xs font-semibold px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:ring-2 focus:ring-emerald-500/20"
          >
            <option value="ALL">All Records</option>
            <option value="AUTO">Auto-Tagged</option>
            <option value="MANUAL">Manually Reviewed</option>
            <option value="UNCATEGORIZED">Uncategorized</option>
          </select>
        </div>

        <div className="text-xs font-medium text-slate-400">
          Showing {filteredRecords.length} of {records.length} records
        </div>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="py-16 text-center">
          <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
          <p className="text-xs font-bold text-slate-500">Loading records...</p>
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-dashed border-slate-200">
          <p className="text-sm font-bold text-slate-700">No records match the current filter.</p>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="p-4 w-10">
                    <input
                      type="checkbox"
                      checked={
                        selectedRecordIds.length > 0 &&
                        selectedRecordIds.length === filteredRecords.length
                      }
                      onChange={handleSelectAll}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                    />
                  </th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Assigned Category</th>
                  <th className="px-4 py-3">Classification Method</th>
                  <th className="px-4 py-3 text-right">Inline Re-tag</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.map((r) => {
                  const isSelected = selectedRecordIds.includes(r.id);
                  return (
                    <tr
                      key={r.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isSelected ? 'bg-emerald-50/40' : ''
                      }`}
                    >
                      <td className="p-4">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelect(r.id)}
                          className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                        />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-medium text-slate-700">
                        {r.transactionDate}
                      </td>
                      <td className="px-4 py-3 max-w-sm">
                        <div className="font-bold text-slate-800 line-clamp-1">{r.description}</div>
                        {r.reference && (
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                            Ref: {r.reference}
                          </div>
                        )}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-bold whitespace-nowrap ${
                          r.amount > 0 ? 'text-emerald-600 font-extrabold' : 'text-slate-900'
                        }`}
                      >
                        {r.amount > 0 ? '+' : ''}
                        {r.amount.toLocaleString()} {r.currency || 'USD'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            r.category === 'Uncategorized'
                              ? 'rose'
                              : r.category?.includes('Income') || r.category?.includes('Payroll')
                              ? 'emerald'
                              : 'blue'
                          }
                        >
                          {r.category || 'Uncategorized'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        {r.manualCategory ? (
                          <div className="flex items-center gap-1 text-[11px] font-semibold text-purple-700">
                            <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
                            <span>Manual Review</span>
                          </div>
                        ) : r.autoTagged ? (
                          <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Rule: {r.matchedRule || 'Pattern Match'}</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                            <span>Unmatched</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <select
                          value={r.category || ''}
                          onChange={(e) => handleSingleRecategorize(r.id, e.target.value)}
                          className="text-xs font-semibold px-2 py-1 rounded-lg border border-slate-200 bg-white hover:border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        >
                          {categories.map((c) => (
                            <option key={c.id} value={c.name}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
