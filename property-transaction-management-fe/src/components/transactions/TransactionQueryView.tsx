import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import {
  BankTransactionRecord,
  Category,
  TransactionFilterParams,
  TransactionSummaryResponse,
} from '../../types';
import { FinancialSummaryCharts } from './FinancialSummaryCharts';
import { StatsCard } from '../common/StatsCard';
import { Badge } from '../common/Badge';
import { useToast } from '../../context/ToastContext';
import {
  ArrowUpDown,
  Search,
  Filter,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Calendar,
  Download,
  Tag,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { formatCurrency } from '../../utils/formatCurrency';

interface TransactionQueryViewProps {
  onNavigateToRules?: () => void;
  onNavigateToUpload?: () => void;
}

export const TransactionQueryView: React.FC<TransactionQueryViewProps> = ({
  onNavigateToRules,
  onNavigateToUpload,
}) => {
  const { error } = useToast();
  const [summaryData, setSummaryData] = useState<TransactionSummaryResponse | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Query filters
  const [category, setCategory] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [amountDirection, setAmountDirection] = useState<'CREDIT' | 'DEBIT' | 'ALL'>('ALL');
  const [keyword, setKeyword] = useState<string>('');
  const [minAmount, setMinAmount] = useState<string>('');
  const [maxAmount, setMaxAmount] = useState<string>('');
  const [page, setPage] = useState<number>(0);
  const [size, setSize] = useState<number>(20);
  const [sortBy, setSortBy] = useState<string>('transactionDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const fetchTransactions = async () => {
    setIsLoading(true);
    try {
      const params: TransactionFilterParams = {
        category: category || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        amountDirection: amountDirection !== 'ALL' ? amountDirection : undefined,
        keyword: keyword || undefined,
        minAmount: minAmount ? parseFloat(minAmount) : undefined,
        maxAmount: maxAmount ? parseFloat(maxAmount) : undefined,
        page,
        size,
        sortBy,
        sortDir,
      };

      const [res, cats] = await Promise.all([
        api.transactions.queryTransactions(params),
        categories.length === 0 ? api.categories.listCategories() : Promise.resolve(categories),
      ]);

      setSummaryData(res);
      if (categories.length === 0) {
        setCategories(cats);
      }
    } catch (err: any) {
      error('Failed to load transaction query', err?.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTransactions();
  }, [category, startDate, endDate, amountDirection, page, size, sortBy, sortDir]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(0);
    fetchTransactions();
  };

  const handleResetFilters = () => {
    setCategory('');
    setStartDate('');
    setEndDate('');
    setAmountDirection('ALL');
    setKeyword('');
    setMinAmount('');
    setMaxAmount('');
    setPage(0);
  };

  return (
    <div className="space-y-5">
      {/* View Header */}
      <div className="flex items-center justify-between pb-1">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Transactions</h1>
          <p className="text-xs text-slate-500 mt-0.5">Filter and review imported bank transaction records</p>
        </div>

        <div className="flex items-center gap-2">
          {onNavigateToUpload && (
            <button
              onClick={onNavigateToUpload}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 transition-colors shadow-2xs"
            >
              Upload Excel
            </button>
          )}
          {onNavigateToRules && (
            <button
              onClick={onNavigateToRules}
              className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors shadow-2xs"
            >
              Rules
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      {summaryData && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatsCard
            title="Net Cash Flow"
            value={formatCurrency(summaryData.netAmount)}
            subtitle="Credits minus Debits for filtered period"
            icon={DollarSign}
            color={summaryData.netAmount >= 0 ? 'emerald' : 'amber'}
            trend={{
              value: `${summaryData.totalCount} transactions`,
              isPositive: summaryData.netAmount >= 0,
            }}
          />
          <StatsCard
            title="Total Credits (Income)"
            value={formatCurrency(summaryData.totalCredit)}
            subtitle="Rent, salary, payroll & deposits"
            icon={TrendingUp}
            color="emerald"
          />
          <StatsCard
            title="Total Debits (Expenses)"
            value={formatCurrency(summaryData.totalDebit)}
            subtitle="Mortgages, repairs, taxes & utilities"
            icon={TrendingDown}
            color="blue"
          />
        </div>
      )}

      {/* Visual Charts */}
      {summaryData && (
        <FinancialSummaryCharts
          netAmount={summaryData.netAmount}
          totalCredit={summaryData.totalCredit}
          totalDebit={summaryData.totalDebit}
          byCategory={summaryData.byCategory}
          byMonth={summaryData.byMonth}
        />
      )}

      {/* Filter Bar */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-sm space-y-4">
        <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* Keyword */}
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Search Keyword
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Description, reference, merchant..."
                className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Category */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Amount Direction */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Direction
            </label>
            <select
              value={amountDirection}
              onChange={(e: any) => setAmountDirection(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            >
              <option value="ALL">All (In & Out)</option>
              <option value="CREDIT">Credits Only (Money In)</option>
              <option value="DEBIT">Debits Only (Money Out)</option>
            </select>
          </div>

          {/* Search Button & Reset */}
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="flex-1 py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-colors"
            >
              Apply Filter
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              className="py-2 px-3 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold"
            >
              Reset
            </button>
          </div>
        </form>

        {/* Date Ranges */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <span className="font-bold text-slate-500">Date Range:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-500">Sort:</span>
            <button
              type="button"
              onClick={() => {
                setSortBy('transactionDate');
                setSortDir(sortDir === 'desc' ? 'asc' : 'desc');
              }}
              className="px-2.5 py-1 rounded-lg border border-slate-200 font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100"
            >
              Date ({sortDir})
            </button>
            <button
              type="button"
              onClick={() => {
                setSortBy('amount');
                setSortDir(sortDir === 'desc' ? 'asc' : 'desc');
              }}
              className="px-2.5 py-1 rounded-lg border border-slate-200 font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100"
            >
              Amount ({sortDir})
            </button>
          </div>
        </div>
      </div>

      {/* Transactions Table */}
      {isLoading ? (
        <div className="py-16 text-center">
          <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
          <p className="text-xs font-bold text-slate-500">Querying transactions...</p>
        </div>
      ) : !summaryData || summaryData.records.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-dashed border-slate-300">
          <p className="text-sm font-bold text-slate-700">No transactions match your query criteria.</p>
          <p className="text-xs text-slate-400 mt-1">Try widening the date range or clearing the keyword filter.</p>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Description</th>
                  <th className="px-5 py-3">Reference</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3 text-right">Running Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summaryData.records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-5 py-3.5 whitespace-nowrap font-medium text-slate-700">
                      {r.transactionDate}
                    </td>
                    <td className="px-5 py-3.5 max-w-sm">
                      <div className="font-bold text-slate-800 line-clamp-1">{r.description}</div>
                      {r.matchedRule && (
                        <div className="text-[10px] text-emerald-600 font-medium mt-0.5">
                          Matched: {r.matchedRule}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                      {r.reference || '-'}
                    </td>
                    <td
                      className={`px-5 py-3.5 text-right font-bold whitespace-nowrap ${
                        r.amount > 0 ? 'text-emerald-600 font-black' : 'text-slate-900'
                      }`}
                    >
                      {r.amount > 0 ? '+' : ''}
                      {formatCurrency(r.amount)}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge
                        variant={
                          r.category === 'Uncategorized'
                            ? 'rose'
                            : r.amount > 0
                            ? 'emerald'
                            : 'blue'
                        }
                      >
                        {r.category || 'Uncategorized'}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-right font-medium text-slate-600 whitespace-nowrap">
                      {r.runningBalance !== undefined ? formatCurrency(r.runningBalance) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>
              Showing page {summaryData.currentPage + 1} of {summaryData.totalPages} ({summaryData.totalCount} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={summaryData.currentPage === 0}
                onClick={() => setPage((prev) => Math.max(0, prev - 1))}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={summaryData.currentPage >= summaryData.totalPages - 1}
                onClick={() => setPage((prev) => prev + 1)}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
