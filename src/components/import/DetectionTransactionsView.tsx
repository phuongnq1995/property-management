import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../services/api';
import { DetectionTransaction, Category, PickCategoryRequest } from '../../types';
import { useToast } from '../../context/ToastContext';
import { Badge } from '../common/Badge';
import { Modal } from '../common/Modal';
import {
  Search,
  Filter,
  Check,
  X,
  ChevronDown,
  ChevronUp,
  Download,
  Tag,
  Zap,
  Eye,
  MoreHorizontal,
} from 'lucide-react';

import { formatCurrency } from '../../utils/formatCurrency';

interface DetectionTransactionsViewProps {
  batchId: number;
  categories: Category[];
  onClose?: () => void;
  onRecordsUpdated?: () => void;
}

const STATUS_CONFIG = {
  AUTO: { label: 'Auto Tagged', color: 'emerald', icon: <Zap className="w-3 h-3" /> },
  TENTATIVE: { label: 'Tentative', color: 'amber', icon: <Tag className="w-3 h-3" /> },
  NEEDS_CONFIRMATION: { label: 'Needs Confirmation', color: 'amber', icon: <Tag className="w-3 h-3" /> },
  PENDING_CONFIRMATION: { label: 'Pending Confirmation', color: 'amber', icon: <Tag className="w-3 h-3" /> },
  CONFIRMED: { label: 'Confirmed', color: 'emerald', icon: <Check className="w-3 h-3" /> },
  REJECTED: { label: 'Rejected', color: 'rose', icon: <X className="w-3 h-3" /> },
  UNMATCHED: { label: 'Unmatched', color: 'rose', icon: <X className="w-3 h-3" /> },
  PENDING: { label: 'Pending', color: 'slate', icon: <Tag className="w-3 h-3" /> },
};

export const DetectionTransactionsView: React.FC<DetectionTransactionsViewProps> = ({
  batchId,
  categories,
  onClose,
  onRecordsUpdated,
}) => {
  const { success, error } = useToast();
  const [transactions, setTransactions] = useState<DetectionTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const pageSize = 25;

  const loadTransactions = useCallback(async () => {
    setIsLoading(true);
    try {
      const status = filterStatus !== 'ALL' ? filterStatus : undefined;
      const data = await api.imports.getDetectionTransactions(batchId, status);
      setTransactions(data);
      setTotalPages(Math.ceil(data.length / pageSize));
    } catch (err: any) {
      error('Failed to load transactions', err?.message);
    } finally {
      setIsLoading(false);
    }
  }, [batchId, filterStatus]);

  useEffect(() => {
    loadTransactions();
    setSelectedIds([]);
    setPage(0);
  }, [loadTransactions]);

  // Keep filterStatus in sync with API expected values
  const apiFilterStatus = filterStatus === 'NEEDS_REVIEW' ? 'NEEDS_CONFIRMATION' : filterStatus;

  const filteredTransactions = transactions.filter(t => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        t.description?.toLowerCase().includes(q) ||
        t.suggestedCategory?.toLowerCase().includes(q) ||
        t.category?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const paginatedTransactions = filteredTransactions.slice(page * pageSize, (page + 1) * pageSize);

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(paginatedTransactions.map(t => t.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelect = (id: number, checked: boolean) => {
    setSelectedIds(prev => checked ? [...prev, id] : prev.filter(i => i !== id));
  };

  const handlePickCategory = async () => {
    if (!selectedCategory || selectedIds.length === 0) return;

    try {
      const data: PickCategoryRequest = {
        transactionIds: selectedIds,
        category: selectedCategory,
      };
      await api.imports.pickCategoryForRecords(data);
      success('Records Updated', `Applied "${selectedCategory}" to ${selectedIds.length} transactions`);
      setShowCategoryPicker(false);
      setSelectedIds([]);
      setSelectedCategory('');
      loadTransactions();
      onRecordsUpdated?.();
    } catch (err: any) {
      error('Failed to update records', err?.message);
    }
  };

  const handleSingleRecategorize = async (recordId: number, category: string) => {
    try {
      const data: PickCategoryRequest = {
        transactionIds: [recordId],
        category,
      };
      await api.imports.pickCategoryForRecords(data);
      success('Record Updated', `Changed category to "${category}"`);
      loadTransactions();
      onRecordsUpdated?.();
    } catch (err: any) {
      error('Failed to update record', err?.message);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('vi-VN', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const getStatusBadge = (status: DetectionTransaction['detectionStatus']) => {
    const config = STATUS_CONFIG[status];
    if (!config) {
      return <Badge variant="slate" size="xs">{status}</Badge>;
    }
    return (
      <Badge variant={config.color as any} size="xs">
        <span className="inline-flex items-center gap-1">
          {config.icon}
          {config.label}
        </span>
      </Badge>
    );
  };

  const handleExport = () => {
    const csv = [
      ['Date', 'Description', 'Amount', 'Currency', 'Suggested Category', 'Current Category', 'Status'].join(','),
      ...filteredTransactions.map(t => [
        formatDate(t.transactionDate),
        `"${t.description?.replace(/"/g, '""')}"`,
        t.amount,
        t.currency,
        t.suggestedCategory || '',
        t.category || '',
        t.detectionStatus,
      ].join(',')),
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `detection-transactions-batch-${batchId}-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
  };

  if (isLoading) {
    return (
      <div className="bg-white p-8 rounded-3xl border border-slate-200/90 shadow-sm text-center">
        <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
        <p className="text-xs font-bold text-slate-500">Loading transactions...</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-purple-50 text-purple-600">
            <Eye className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">Detection Transactions</h3>
            <p className="text-xs text-slate-500">
              {filteredTransactions.length} of {transactions.length} transactions
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleExport}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 rounded-xl border border-slate-200 transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>Export</span>
          </button>
          {onClose && (
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Toolbar */}
      <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search description, category..."
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setPage(0); }}
            className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-500">Filter:</span>
          <select
            value={filterStatus}
            onChange={(e) => { setFilterStatus(e.target.value); setPage(0); loadTransactions(); }}
            className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="AUTO">Auto</option>
            <option value="TENTATIVE">Tentative</option>
            <option value="NEEDS_CONFIRMATION">Needs Confirmation</option>
            <option value="PENDING_CONFIRMATION">Pending Confirmation</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="REJECTED">Rejected</option>
            <option value="UNMATCHED">Unmatched</option>
            <option value="PENDING">Pending</option>
          </select>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2 ml-auto">
            <span className="text-xs font-bold text-slate-600">
              {selectedIds.length} selected
            </span>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-1.5 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            >
              <option value="">Select category...</option>
              {categories.map(c => (
                <option key={c.id} value={c.name}>{c.name} ({c.type})</option>
              ))}
              <option value="Uncategorized">Uncategorized</option>
            </select>
            <button
              onClick={() => setShowCategoryPicker(true)}
              disabled={!selectedCategory}
              className="px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors disabled:opacity-50"
            >
              Apply
            </button>
            <button
              onClick={() => setSelectedIds([])}
              className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider sticky top-0 z-10">
            <tr>
              <th className="px-4 py-3 w-10">
                <input
                  type="checkbox"
                  checked={selectedIds.length === paginatedTransactions.length && paginatedTransactions.length > 0}
                  onChange={(e) => handleSelectAll(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
              </th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Suggested</th>
              <th className="px-4 py-3">Current</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Confidence</th>
              <th className="px-4 py-3">Rule</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginatedTransactions.map((txn) => (
              <tr key={txn.id} className="hover:bg-slate-50/80 transition-colors">
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(txn.id)}
                    onChange={(e) => handleSelect(txn.id, e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </td>
                <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                  {formatDate(txn.transactionDate)}
                </td>
                <td className="px-4 py-3">
                  <div className="font-mono text-slate-900 truncate max-w-xs" title={txn.description}>
                    {txn.description}
                  </div>
                </td>
                <td className="px-4 py-3 text-right font-bold tabular-nums">
                  <span className={txn.amount >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                    {formatCurrency(txn.amount)}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <Badge variant="purple" size="xs">{txn.suggestedCategory || '—'}</Badge>
                </td>
                <td className="px-4 py-3">
                  {txn.category ? (
                    <Badge variant="blue" size="xs">
                      {txn.category}
                      {txn.manualCategory && <span className="ml-1">✎</span>}
                    </Badge>
                  ) : (
                    <span className="text-slate-400 text-[10px] italic">—</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {getStatusBadge(txn.detectionStatus)}
                </td>
                <td className="px-4 py-3 text-slate-600 tabular-nums">
                  {txn.detectionConfidence ? `${Math.round(txn.detectionConfidence * 100)}%` : '—'}
                </td>
                <td className="px-4 py-3 text-slate-500 font-mono text-[10px] truncate max-w-[100px]" title={txn.matchedRule}>
                  {txn.matchedRule || '—'}
                </td>
                <td className="px-4 py-3 text-right">
                  <select
                    value={txn.category || ''}
                    onChange={(e) => handleSingleRecategorize(txn.id, e.target.value)}
                    className="text-xs px-2 py-1 rounded border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="">— Set Category —</option>
                    {categories.map(c => (
                      <option key={c.id} value={c.name}>{c.name} ({c.type})</option>
                    ))}
                    <option value="Uncategorized">Uncategorized</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {paginatedTransactions.length === 0 && (
          <div className="p-8 text-center">
            <p className="text-sm font-bold text-slate-700">No transactions found</p>
            <p className="text-xs text-slate-400 mt-1">Try adjusting your filters or search</p>
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="p-4 border-t border-slate-200 flex items-center justify-between">
          <p className="text-xs text-slate-500">
            Page {page + 1} of {totalPages} — {filteredTransactions.length} total
          </p>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPage(p => Math.max(0, p - 1))}
              disabled={page === 0}
              className="p-1.5 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg disabled:opacity-30"
            >
              <ChevronDown className="w-4 h-4 rotate-180" />
            </button>
            <button
              onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
              disabled={page >= totalPages - 1}
              className="p-1.5 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg disabled:opacity-30"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Category Picker Modal */}
      <Modal
        isOpen={showCategoryPicker}
        onClose={() => setShowCategoryPicker(false)}
        title="Apply Category to Selected"
        subtitle={`Update ${selectedIds.length} selected transactions`}
        maxWidth="md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Select Category *
            </label>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-white"
            >
              <option value="">Choose a category...</option>
              {categories.map(c => (
                <option key={c.id} value={c.name}>{c.name} ({c.type})</option>
              ))}
              <option value="Uncategorized">Uncategorized</option>
            </select>
          </div>
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowCategoryPicker(false)}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handlePickCategory}
              disabled={!selectedCategory}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 shadow-sm disabled:opacity-50"
            >
              Apply to {selectedIds.length} Records
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};