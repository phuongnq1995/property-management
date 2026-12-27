import React from 'react';
import { CategoryBreakdown, MonthlyBreakdown } from '../../types';
import formatCurrency from '../../utils/formatCurrency';

interface FinancialSummaryChartsProps {
  netAmount: number;
  totalCredit: number;
  totalDebit: number;
  byCategory: CategoryBreakdown[];
  byMonth: MonthlyBreakdown[];
}

export const FinancialSummaryCharts: React.FC<FinancialSummaryChartsProps> = ({
  netAmount,
  totalCredit,
  totalDebit,
  byCategory,
  byMonth,
}) => {
  // Compute maximum monthly values for responsive SVG bar scaling
  const maxMonthlyVal = Math.max(
    ...byMonth.map((m) => Math.max(m.totalCredit, m.totalDebit)),
    1000
  );

  const totalExpenseBreakdown = byCategory.reduce((acc, c) => acc + c.totalDebit, 0) || 1;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Monthly Cash Flow Comparison (Credit vs Debit) */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-slate-900 text-base">Monthly Cash Flow Trend</h3>
              <p className="text-xs text-slate-400">Money In (Credit) vs Money Out (Debit)</p>
            </div>
            <div className="flex items-center gap-3 text-xs font-bold">
              <span className="flex items-center gap-1.5 text-emerald-600">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                Credit
              </span>
              <span className="flex items-center gap-1.5 text-rose-500">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" />
                Debit
              </span>
            </div>
          </div>

          {byMonth.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No monthly breakdown data available
            </div>
          ) : (
            <div className="space-y-4 pt-2">
              {byMonth.map((m) => {
                const creditPct = Math.min(100, Math.round((m.totalCredit / maxMonthlyVal) * 100));
                const debitPct = Math.min(100, Math.round((m.totalDebit / maxMonthlyVal) * 100));
                return (
                  <div key={m.month} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold text-slate-700">
                      <span>{m.month}</span>
                      <span
                        className={m.netAmount >= 0 ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}
                      >
                        Net: {formatCurrency(m.netAmount)}
                      </span>
                    </div>

                    {/* Stacked / Parallel Bars */}
                    <div className="space-y-1">
                      {/* Credit Bar */}
                      <div className="flex items-center gap-2">
                        <div className="w-12 text-[10px] text-slate-400 text-right">In</div>
                        <div className="flex-1 h-3 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                            style={{ width: `${Math.max(creditPct, 3)}%` }}
                          />
                        </div>
                        <div className="w-20 text-[11px] font-bold text-emerald-700 text-right">
                          {formatCurrency(m.totalCredit)}
                        </div>
                      </div>

                      {/* Debit Bar */}
                      <div className="flex items-center gap-2">
                        <div className="w-12 text-[10px] text-slate-400 text-right">Out</div>
                        <div className="flex-1 h-3 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-rose-400 rounded-full transition-all duration-500"
                            style={{ width: `${Math.max(debitPct, 3)}%` }}
                          />
                        </div>
                        <div className="w-20 text-[11px] font-bold text-rose-600 text-right">
                          {formatCurrency(m.totalDebit)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-slate-100 mt-4 flex items-center justify-between text-xs">
          <span className="text-slate-500 font-medium">Net Aggregated Total:</span>
          <span className={`font-extrabold text-sm ${netAmount >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
            {formatCurrency(netAmount)}
          </span>
        </div>
      </div>

      {/* Category Breakdown & Allocation */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-slate-900 text-base">Expense & Category Distribution</h3>
              <p className="text-xs text-slate-400">Breakdown aggregated via GET /transactions/query</p>
            </div>
            <span className="text-xs font-bold px-2.5 py-1 bg-slate-100 rounded-full text-slate-600">
              {byCategory.length} Categories
            </span>
          </div>

          {byCategory.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">No category breakdown available</div>
          ) : (
            <div className="space-y-3 pt-1">
              {byCategory.slice(0, 7).map((c, idx) => {
                const totalCategoryDebit = c.totalDebit || Math.abs(c.totalAmount);
                const pct = Math.min(100, Math.round((totalCategoryDebit / totalExpenseBreakdown) * 100));

                const colorThemes = [
                  'bg-emerald-500',
                  'bg-blue-500',
                  'bg-purple-500',
                  'bg-amber-500',
                  'bg-indigo-500',
                  'bg-rose-500',
                  'bg-teal-500',
                ];
                const barColor = colorThemes[idx % colorThemes.length];

                return (
                  <div key={c.category} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-bold text-slate-800">{c.category}</span>
                      <span className="text-slate-500 font-medium">
                        {formatCurrency(c.totalAmount)} ({c.count} txs)
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${barColor} rounded-full transition-all duration-500`}
                        style={{ width: `${Math.max(pct, 4)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-slate-100 mt-4 flex items-center justify-between text-xs text-slate-500">
          <span>Auto-tagged against rule priorities</span>
          <span className="font-bold text-slate-700">Total Debit: {formatCurrency(totalDebit)}</span>
        </div>
      </div>
    </div>
  );
};
