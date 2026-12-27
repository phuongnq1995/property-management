import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { ConfirmationBatch, Category, ConfirmBatchRequest } from '../../types';
import { useToast } from '../../context/ToastContext';
import { Badge } from '../common/Badge';
import { Modal } from '../common/Modal';
import { formatCurrency } from '../../utils/formatCurrency';
import {
  CheckCircle2,
  XCircle,
  Edit2,
  DollarSign,
  List,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
} from 'lucide-react';

interface ConfirmationBatchesReviewProps {
  batchId: number;
  categories: Category[];
  onClose?: () => void;
  onBatchConfirmed?: () => void;
}

export const ConfirmationBatchesReview: React.FC<ConfirmationBatchesReviewProps> = ({
  batchId,
  categories,
  onClose,
  onBatchConfirmed,
}) => {
  const { success, error } = useToast();
  const [batches, setBatches] = useState<ConfirmationBatch[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedBatchId, setExpandedBatchId] = useState<number | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [editingBatchId, setEditingBatchId] = useState<number | null>(null);
  const [showCategoryPicker, setShowCategoryPicker] = useState<number | null>(null);

  const loadBatches = async () => {
    setIsLoading(true);
    try {
      const data = await api.imports.getConfirmationBatches(batchId);
      setBatches(data);
    } catch (err: any) {
      error('Failed to load confirmation batches', err?.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadBatches();
  }, [batchId]);

  const handleConfirm = async (batch: ConfirmationBatch, overrideCategory?: string) => {
    try {
      const data: ConfirmBatchRequest = {
        category: overrideCategory || batch.proposedCategory,
        recordIds: batch.transactions?.map(t => t.id) || [],
      };
      const confirmed = await api.imports.confirmBatch(batch.id, data);
      setBatches(prev => prev.map(b => b.id === batch.id ? confirmed : b));
      success('Batch Confirmed', `Applied category "${confirmed.proposedCategory}" to ${confirmed.recordCount} transactions`);
      onBatchConfirmed?.();
    } catch (err: any) {
      error('Failed to confirm batch', err?.message);
    }
  };

  const handleReject = async (batch: ConfirmationBatch) => {
    try {
      const rejected = await api.imports.rejectBatch(batch.id);
      setBatches(prev => prev.map(b => b.id === batch.id ? rejected : b));
      success('Batch Rejected', 'Batch sent back for manual review');
      onBatchConfirmed?.();
    } catch (err: any) {
      error('Failed to reject batch', err?.message);
    }
  };

  const handleEditCategory = (batchId: number) => {
    setEditingBatchId(batchId);
    const batch = batches.find(b => b.id === batchId);
    if (batch) {
      setSelectedCategory(batch.proposedCategory);
      setShowCategoryPicker(batchId);
    }
  };

  const handleSaveCategory = async (batchId: number) => {
    const batch = batches.find(b => b.id === batchId);
    if (batch && selectedCategory && selectedCategory !== batch.proposedCategory) {
      try {
        const data: ConfirmBatchRequest = {
          category: selectedCategory,
          recordIds: batch.transactions?.map(t => t.id) || [],
        };
        const updated = await api.imports.confirmBatch(batchId, data);
        setBatches(prev => prev.map(b => b.id === batchId ? updated : b));
        success('Category Updated', `Changed to "${selectedCategory}" for ${updated.recordCount} transactions`);
        setEditingBatchId(null);
        setShowCategoryPicker(null);
        onBatchConfirmed?.();
      } catch (err: any) {
        error('Failed to update category', err?.message);
      }
    }
    setEditingBatchId(null);
    setShowCategoryPicker(null);
  };

  const toggleExpand = (id: number) => {
    setExpandedBatchId(prev => prev === id ? null : id);
  };

  const getStatusVariant = (status: ConfirmationBatch['status']) => {
    switch (status) {
      case 'CONFIRMED': return 'emerald';
      case 'REJECTED': return 'rose';
      default: return 'amber';
    }
  };

  const getStatusIcon = (status: ConfirmationBatch['status']) => {
    switch (status) {
      case 'CONFIRMED': return <CheckCircle2 className="w-3 h-3" />;
      case 'REJECTED': return <XCircle className="w-3 h-3" />;
      default: return <List className="w-3 h-3" />;
    }
  };

  if (isLoading) {
    return (
      <div className="bg-white p-8 rounded-3xl border border-slate-200/90 shadow-sm text-center">
        <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
        <p className="text-xs font-bold text-slate-500">Loading confirmation batches...</p>
      </div>
    );
  }

  if (batches.length === 0) {
    return (
      <div className="bg-white p-8 rounded-3xl border border-dashed border-slate-200 text-center">
        <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
        <p className="text-sm font-bold text-slate-700">No confirmation batches needed</p>
        <p className="text-xs text-slate-400 mt-1">
          All transactions were auto-categorized successfully!
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
            <List className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">Confirmation Batches</h3>
            <p className="text-xs text-slate-500">
              {batches.filter(b => b.status === 'PENDING').length} pending of {batches.length} batches
            </p>
          </div>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Batches List */}
      <div className="divide-y divide-slate-100">
        {batches.map((batch) => (
          <div key={batch.id} className="bg-white">
            {/* Batch Summary Row */}
            <div
              className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer transition-colors ${
                expandedBatchId === batch.id ? 'bg-amber-50/50' : 'hover:bg-slate-50/50'
              }`}
              onClick={() => toggleExpand(batch.id)}
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div
                  className={`p-2 rounded-lg flex-shrink-0 ${
                    batch.status === 'CONFIRMED' ? 'bg-emerald-100 text-emerald-600' :
                    batch.status === 'REJECTED' ? 'bg-rose-100 text-rose-600' :
                    'bg-amber-100 text-amber-600'
                  }`}
                >
                  {getStatusIcon(batch.status)}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-900 truncate">
                      Batch #{batch.id} — {batch.recordCount} transactions
                    </span>
                    <Badge variant={getStatusVariant(batch.status)} size="xs">
                      {batch.status}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-xs text-slate-500 flex-wrap">
                    <span className="flex items-center gap-1">
                      <DollarSign className="w-3 h-3" />
                      {formatCurrency(batch.totalAmount)}
                    </span>
                    <span className="flex items-center gap-1">
                      <List className="w-3 h-3" />
                      {batch.recordCount} records
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {editingBatchId === batch.id ? (
                  <>
                    <select
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      className="text-xs px-2 py-1 rounded border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    >
                      {categories.map(c => (
                        <option key={c.id} value={c.name}>{c.name} ({c.type})</option>
                      ))}
                      <option value="Uncategorized">Uncategorized</option>
                    </select>
                    <button
                      onClick={() => handleSaveCategory(batch.id)}
                      className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg"
                      title="Save"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => { setEditingBatchId(null); setShowCategoryPicker(null); }}
                      className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg"
                      title="Cancel"
                    >
                      <XCircle className="w-4 h-4" />
                    </button>
                  </>
                ) : batch.status === 'PENDING' ? (
                  <>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleEditCategory(batch.id); }}
                      className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                      title="Change Category"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleReject(batch); }}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                      title="Reject"
                    >
                      <XCircle className="w-4 h-4" />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleConfirm(batch); }}
                      className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg"
                      title="Confirm"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${expandedBatchId === batch.id ? 'rotate-180' : ''}`}
                  />
                )}
              </div>
            </div>

            {/* Expanded Details */}
            {expandedBatchId === batch.id && (
              <div className="px-4 pb-4 bg-slate-50/50 border-t border-slate-100 animate-in slide-down fade-in duration-200">
                <div className="pt-3 space-y-3">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    <div className="bg-white p-3 rounded-xl">
                      <p className="font-bold text-slate-500">Proposed Category</p>
                      <p className="font-bold text-slate-900">{batch.proposedCategory}</p>
                    </div>
                    <div className="bg-white p-3 rounded-xl">
                      <p className="font-bold text-slate-500">Total Amount</p>
                      <p className="font-bold text-slate-900">{formatCurrency(batch.totalAmount)}</p>
                    </div>
                    <div className="bg-white p-3 rounded-xl">
                      <p className="font-bold text-slate-500">Record Count</p>
                      <p className="font-bold text-slate-900">{batch.recordCount}</p>
                    </div>
                    <div className="bg-white p-3 rounded-xl">
                      <p className="font-bold text-slate-500">Created</p>
                      <p className="font-bold text-slate-900">
                        {new Date(batch.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <p className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-2">
                      Sample Descriptions
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {batch.sampleDescriptions.map((desc, i) => (
                        <span
                          key={i}
                          className="px-2.5 py-1 text-xs bg-slate-100 text-slate-700 rounded-lg border border-slate-200 font-mono truncate max-w-[200px]"
                          title={desc}
                        >
                          {desc}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Quick Actions for Expanded View */}
                  {batch.status === 'PENDING' && (
                    <div className="flex items-center gap-3 pt-2 border-t border-slate-200">
                      <span className="text-xs font-bold text-slate-500">Quick Action:</span>
                      <button
                        onClick={(e) => { e.stopPropagation(); handleEditCategory(batch.id); }}
                        className="px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors"
                      >
                        Change Category
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); handleConfirm(batch); }}
                        className="px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition-colors"
                      >
                        Confirm as {batch.proposedCategory}
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); handleReject(batch); }}
                        className="px-3 py-1.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition-colors"
                      >
                        Reject Batch
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Summary Footer */}
      <div className="p-4 border-t border-slate-200 bg-slate-50/50">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="font-bold text-slate-600">Summary:</span>
          <Badge variant="emerald" size="xs">
            {batches.filter(b => b.status === 'CONFIRMED').length} Confirmed
          </Badge>
          <Badge variant="rose" size="xs">
            {batches.filter(b => b.status === 'REJECTED').length} Rejected
          </Badge>
          <Badge variant="amber" size="xs">
            {batches.filter(b => b.status === 'PENDING').length} Pending
          </Badge>
        </div>
      </div>
    </div>
  );
};