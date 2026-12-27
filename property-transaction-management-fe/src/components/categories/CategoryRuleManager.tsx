import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { Category, CategoryRule } from '../../types';
import { useToast } from '../../context/ToastContext';
import { Badge } from '../common/Badge';
import { Modal } from '../common/Modal';
import {
  Tag,
  Plus,
  Trash2,
  ToggleLeft,
  ToggleRight,
  Zap,
  Sliders,
} from 'lucide-react';

export const CategoryRuleManager: React.FC = () => {
  const { success, error } = useToast();
  const [activeSubTab, setActiveSubTab] = useState<'rules' | 'categories'>('rules');

  const [categories, setCategories] = useState<Category[]>([]);
  const [rules, setRules] = useState<CategoryRule[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // New Category Modal
  const [isNewCatModalOpen, setIsNewCatModalOpen] = useState(false);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catType, setCatType] = useState<Category['type']>('EXPENSE');

  // New Rule Modal
  const [isNewRuleModalOpen, setIsNewRuleModalOpen] = useState(false);
  const [rulePattern, setRulePattern] = useState('');
  const [ruleCategory, setRuleCategory] = useState('');
  const [ruleRegex, setRuleRegex] = useState(false);
  const [ruleCaseInsensitive, setRuleCaseInsensitive] = useState(true);
  const [rulePriority, setRulePriority] = useState(10);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [cats, rls] = await Promise.all([
        api.categories.listCategories(),
        api.categories.listRules(),
      ]);
      setCategories(cats);
      setRules(rls);
      if (cats.length > 0 && !ruleCategory) {
        setRuleCategory(cats[0].name);
      }
    } catch (err: any) {
      error('Failed to load categories & rules', err?.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Category handlers
  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.categories.createCategory({
        name: catName,
        description: catDesc,
        type: catType,
      });
      setCategories(prev => [...prev, created]);
      success('Category Created', `Added "${created.name}"`);
      setIsNewCatModalOpen(false);
      setCatName('');
      setCatDesc('');
    } catch (err: any) {
      error('Could not create category', err?.message);
    }
  };

  const handleDeleteCategory = async (id: number) => {
    try {
      await api.categories.deleteCategory(id);
      setCategories(prev => prev.filter(c => c.id !== id));
      success('Category Deleted', 'Category removed successfully');
    } catch (err: any) {
      error('Could not delete category', err?.message);
    }
  };

  // Rule handlers
  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.categories.createRule({
        pattern: rulePattern,
        category: ruleCategory,
        regex: ruleRegex,
        caseInsensitive: ruleCaseInsensitive,
        priority: rulePriority,
        enabled: true,
      });
      setRules(prev => [created, ...prev]);
      success('Rule Added', `Rule created for pattern: "${rulePattern}"`);
      setIsNewRuleModalOpen(false);
      setRulePattern('');
    } catch (err: any) {
      error('Could not create rule', err?.message);
    }
  };

  const handleToggleRule = async (rule: CategoryRule) => {
    try {
      const updated = await api.categories.toggleRule(rule.id, !rule.enabled);
      setRules(prev => prev.map(r => r.id === rule.id ? updated : r));
      success('Rule Updated', `Rule "${rule.pattern}" is now ${updated.enabled ? 'Enabled' : 'Disabled'}`);
    } catch (err: any) {
      error('Failed to toggle rule', err?.message);
    }
  };

  const handleDeleteRule = async (id: number) => {
    try {
      await api.categories.deleteRule(id);
      setRules(prev => prev.filter(r => r.id !== id));
      success('Rule Deleted', 'Auto-classification rule removed');
    } catch (err: any) {
      error('Could not delete rule', err?.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="p-2 rounded-xl bg-purple-50 text-purple-600">
              <Sliders className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">Categories & Classification Rules</h2>
          </div>
          <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
            Manage your taxonomy of income/expense categories and auto-tagging rules. When bank spreadsheets are
            uploaded, rows are classified against rule priority and patterns.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto">
          {activeSubTab === 'rules' ? (
            <button
              onClick={() => setIsNewRuleModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Create Rule</span>
            </button>
          ) : (
            <button
              onClick={() => setIsNewCatModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Add Category</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveSubTab('rules')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeSubTab === 'rules'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Zap className="w-4 h-4 text-amber-400" />
          <span>Auto-Categorization Rules ({rules.length})</span>
        </button>
        <button
          onClick={() => setActiveSubTab('categories')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeSubTab === 'categories'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Tag className="w-4 h-4 text-emerald-400" />
          <span>Categories Taxonomy ({categories.length})</span>
        </button>
      </div>

      {/* Rules Content */}
      {activeSubTab === 'rules' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">Pattern</th>
                  <th className="px-5 py-3">Assigned Category</th>
                  <th className="px-5 py-3">Mode</th>
                  <th className="px-5 py-3">Priority</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Hits</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rules.map((rule) => (
                  <tr key={rule.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-5 py-3.5">
                      <code className="text-xs font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                        {rule.pattern}
                      </code>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge variant="blue">{rule.category}</Badge>
                    </td>
                    <td className="px-5 py-3.5 text-slate-500">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold">{rule.regex ? 'Regex' : 'Substring'}</span>
                        {rule.caseInsensitive && (
                          <span className="text-[10px] text-slate-400 bg-slate-100 px-1 rounded">i</span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-bold text-slate-700">{rule.priority}</td>
                    <td className="px-5 py-3.5">
                      <button
                        onClick={() => handleToggleRule(rule)}
                        className={`flex items-center gap-1 text-xs font-bold ${
                          rule.enabled ? 'text-emerald-600' : 'text-slate-400'
                        }`}
                      >
                        {rule.enabled ? (
                          <>
                            <ToggleRight className="w-5 h-5 text-emerald-600" />
                            <span>Active</span>
                          </>
                        ) : (
                          <>
                            <ToggleLeft className="w-5 h-5 text-slate-400" />
                            <span>Disabled</span>
                          </>
                        )}
                      </button>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 font-medium">
                      {rule.hitCount || 0} hits
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        onClick={() => handleDeleteRule(rule.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Categories Content */}
      {activeSubTab === 'categories' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">Category Name</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Description</th>
                  <th className="px-5 py-3">Origin</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-5 py-3.5 font-bold text-slate-900">{cat.name}</td>
                    <td className="px-5 py-3.5">
                      <Badge
                        variant={
                          cat.type === 'INCOME'
                            ? 'emerald'
                            : cat.type === 'EXPENSE'
                            ? 'blue'
                            : 'purple'
                        }
                      >
                        {cat.type}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 max-w-sm truncate">
                      {cat.description || 'No description provided'}
                    </td>
                    <td className="px-5 py-3.5 text-slate-400 text-[11px]">
                      {cat.systemDefined ? 'System Default' : 'User Defined'}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {!cat.systemDefined && (
                        <button
                          onClick={() => handleDeleteCategory(cat.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: New Rule */}
      <Modal
        isOpen={isNewRuleModalOpen}
        onClose={() => setIsNewRuleModalOpen(false)}
        title="Create Auto-Categorization Rule"
        subtitle="Define automated rules to match description patterns"
        maxWidth="md"
      >
        <form onSubmit={handleCreateRule} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Pattern / Match String *
            </label>
            <input
              type="text"
              required
              value={rulePattern}
              onChange={(e) => setRulePattern(e.target.value)}
              placeholder="e.g. HOMEDEPOT or MORTGAGE"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Target Category *
            </label>
            <select
              required
              value={ruleCategory}
              onChange={(e) => setRuleCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-white"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name} ({c.type})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Priority
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={rulePriority}
                onChange={(e) => setRulePriority(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
            <div className="pt-6 space-y-2">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={ruleRegex}
                  onChange={(e) => setRuleRegex(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span>Regex Expression</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={ruleCaseInsensitive}
                  onChange={(e) => setRuleCaseInsensitive(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span>Case Insensitive</span>
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsNewRuleModalOpen(false)}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 shadow-sm"
            >
              Save Rule
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: New Category */}
      <Modal
        isOpen={isNewCatModalOpen}
        onClose={() => setIsNewCatModalOpen(false)}
        title="Add New Category"
        subtitle="Add a custom category for income or expenses"
        maxWidth="md"
      >
        <form onSubmit={handleCreateCategory} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Category Name *
            </label>
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="e.g. Landscaping & Lawn"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Category Type *
            </label>
            <select
              value={catType}
              onChange={(e: any) => setCatType(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-white"
            >
              <option value="EXPENSE">EXPENSE (Money Out)</option>
              <option value="INCOME">INCOME (Money In)</option>
              <option value="TRANSFER">TRANSFER (Account Movement)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="What this category is used for..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsNewCatModalOpen(false)}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 shadow-sm"
            >
              Create Category
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
