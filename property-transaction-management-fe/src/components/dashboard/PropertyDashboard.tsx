import React, { useState, useEffect } from 'react';
import { Property, PropertyRequest, DomainPropertyTransaction, PropertyType } from '../../types';
import { api } from '../../services/api';
import { PropertyCard } from './PropertyCard';
import { PropertyFormModal } from './PropertyFormModal';
import { PropertyDetailModal } from './PropertyDetailModal';
import { Badge } from '../common/Badge';
import { useToast } from '../../context/ToastContext';
import formatCurrency from '../../utils/formatCurrency';
import {
  Building2,
  Plus,
  Search,
  UploadCloud,
  DollarSign,
  Layers,
  LayoutGrid,
  List,
  X,
} from 'lucide-react';

interface PropertyDashboardProps {
  onNavigateToImport: () => void;
  onNavigateToTransactions: () => void;
  onMakeOffer: (property: Property) => void;
  offers: DomainPropertyTransaction[];
}

export const PropertyDashboard: React.FC<PropertyDashboardProps> = ({
  onNavigateToImport,
  onNavigateToTransactions,
  onMakeOffer,
  offers,
}) => {
  const { success, error } = useToast();
  const [properties, setProperties] = useState<Property[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // View mode: Grid vs List
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const loadProperties = async () => {
    setIsLoading(true);
    try {
      const list = await api.properties.listProperties();
      setProperties(list);
    } catch (err: any) {
      error('Failed to load properties', err?.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadProperties();
  }, []);

  const handleCreateProperty = async (data: PropertyRequest) => {
    setIsSubmitting(true);
    try {
      const created = await api.properties.createProperty(data);
      setProperties((prev) => [created, ...prev]);
      success('Property Added', `"${created.title}" successfully added to portfolio`);
    } catch (err: any) {
      error('Could not create property', err?.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filtered properties
  const filteredProperties = properties.filter((p) => {
    const matchesSearch =
      searchQuery === '' ||
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.address.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.city.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesType = typeFilter === 'ALL' || p.type === typeFilter;
    const matchesStatus = statusFilter === 'ALL' || p.status === statusFilter;

    return matchesSearch && matchesType && matchesStatus;
  });

  // Portfolio calculations
  const totalValue = properties.reduce((sum, p) => sum + (p.price || 0), 0);
  const availableCount = properties.filter((p) => p.status === 'AVAILABLE').length;
  const underContractCount = properties.filter((p) => p.status === 'UNDER_CONTRACT').length;

  // Type counts for quick filter pills
  const typeCounts: Record<string, number> = {
    ALL: properties.length,
    HOUSE: properties.filter((p) => p.type === 'HOUSE').length,
    CONDO: properties.filter((p) => p.type === 'CONDO').length,
    APARTMENT: properties.filter((p) => p.type === 'APARTMENT').length,
    COMMERCIAL: properties.filter((p) => p.type === 'COMMERCIAL').length,
    LAND: properties.filter((p) => p.type === 'LAND').length,
  };

  const getStatusVariant = (status: Property['status']) => {
    switch (status) {
      case 'AVAILABLE':
        return 'emerald';
      case 'UNDER_CONTRACT':
        return 'amber';
      case 'SOLD':
        return 'slate';
      case 'DELISTED':
        return 'rose';
      default:
        return 'slate';
    }
  };

  // Deal stage pipeline breakdown from domain offers
  const dealStages = [
    { id: 'PENDING', label: 'Pending' },
    { id: 'OFFER_ACCEPTED', label: 'Offer Accepted' },
    { id: 'UNDER_INSPECTION', label: 'Under Inspection' },
    { id: 'FINANCING', label: 'Financing' },
    { id: 'CLOSING', label: 'Closing' },
    { id: 'COMPLETED', label: 'Completed' },
    { id: 'CANCELLED', label: 'Cancelled' },
  ] as const;

  const dealStageCounts: Record<string, number> = Object.fromEntries(
    dealStages.map((s) => [s.id, offers.filter((o) => o.status === s.id).length])
  );

  const totalDeals = offers.length;
  const activeDeals = offers.filter(
    (o) => o.status !== 'COMPLETED' && o.status !== 'CANCELLED'
  ).length;

  // Local SVG placeholder (no external dependency)
  const PLACEHOLDER_SVG = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200' viewBox='0 0 200 200'%3E%3Crect width='200' height='200' fill='%23f1f5f9'/%3E%3Cpath d='M80 80h40v40H80z' fill='%2394a3b8'/%3E%3Ccircle cx='100' cy='55' r='8' fill='%2394a3b8'/%3E%3C/svg%3E`;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Properties</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Overview of your real estate holdings, valuations, and transactions
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onNavigateToImport}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 transition-colors shadow-2xs"
          >
            <UploadCloud className="w-4 h-4 text-slate-500" />
            <span>Upload Excel</span>
          </button>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-sm shadow-emerald-600/20"
          >
            <Plus className="w-4 h-4" />
            <span>Add Property</span>
          </button>
        </div>
      </div>

      {/* Clean Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
              Portfolio Value
            </span>
            <div className="text-xl font-bold text-slate-900 tracking-tight mt-0.5">
              {formatCurrency(totalValue)}
            </div>
            <span className="text-[11px] text-slate-400 mt-0.5 block">
              {properties.length} total properties registered
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center flex-shrink-0">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
              Properties Status
            </span>
            <div className="text-xl font-bold text-slate-900 tracking-tight mt-0.5">
              {availableCount} Available
            </div>
            <span className="text-[11px] text-slate-400 mt-0.5 block">
              {underContractCount} under contract • {properties.length - availableCount - underContractCount} closed
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
              Active Offers & Deals
            </span>
            <div className="text-xl font-bold text-slate-900 tracking-tight mt-0.5">
              {offers.length} Deals
            </div>
            <span className="text-[11px] text-slate-400 mt-0.5 block">
              Domain transactions in progress
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center flex-shrink-0">
            <Layers className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Deal Stage Breakdown */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div className="flex items-center justify-between mb-3">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            Deal Stages
          </span>
          <span className="text-[11px] text-slate-400">
            {totalDeals} deals tracked • {activeDeals} active
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {dealStages.map((stage) => {
            const count = dealStageCounts[stage.id] || 0;
            const isActive =
              stage.id !== 'COMPLETED' && stage.id !== 'CANCELLED';
            return (
              <button
                key={stage.id}
                title={`${stage.label}: ${count}`}
                className={`flex flex-col items-center gap-1 px-2 py-2 rounded-xl border transition-all ${
                  count > 0
                    ? isActive
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 shadow-sm shadow-emerald-600/20'
                      : 'border-slate-200 bg-slate-50 text-slate-500'
                    : 'border-slate-100 bg-white text-slate-300'
                }`}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">
                  {stage.label}
                </span>
                <span className="text-xs font-bold">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Simplified Search & Filter Controls */}
      <div className="bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-3">
        {/* Top search & selectors row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          {/* Search box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title, city, or address..."
              className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Right controls: Status select & View Mode */}
          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs font-semibold px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            >
              <option value="ALL">All Statuses</option>
              <option value="AVAILABLE">Available</option>
              <option value="UNDER_CONTRACT">Under Contract</option>
              <option value="SOLD">Sold</option>
              <option value="DELISTED">Delisted</option>
            </select>

            {/* Layout Toggle */}
            <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200/60">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg text-xs transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-white text-slate-800 shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Grid view"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-lg text-xs transition-colors ${
                  viewMode === 'list'
                    ? 'bg-white text-slate-800 shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="List / Table view"
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Quick Type Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs">
          {[
            { id: 'ALL', label: 'All' },
            { id: 'HOUSE', label: 'House' },
            { id: 'CONDO', label: 'Condo' },
            { id: 'APARTMENT', label: 'Apartment' },
            { id: 'COMMERCIAL', label: 'Commercial' },
            { id: 'LAND', label: 'Land' },
          ].map((type) => {
            const count = typeCounts[type.id] || 0;
            const isSelected = typeFilter === type.id;
            return (
              <button
                key={type.id}
                onClick={() => setTypeFilter(type.id)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                  isSelected
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {type.label}
                {count > 0 && (
                  <span className={`ml-1.5 text-[10px] ${isSelected ? 'text-slate-300' : 'text-slate-400'}`}>
                    ({count})
                  </span>
                )}
              </button>
            );
          })}

          {(searchQuery || typeFilter !== 'ALL' || statusFilter !== 'ALL') && (
            <button
              onClick={() => {
                setSearchQuery('');
                setTypeFilter('ALL');
                setStatusFilter('ALL');
              }}
              className="text-[11px] text-emerald-600 font-semibold hover:underline ml-2 whitespace-nowrap"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Properties Display: Grid or Table */}
      {isLoading ? (
        <div className="py-20 text-center">
          <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
          <p className="text-xs font-semibold text-slate-500">Loading properties...</p>
        </div>
      ) : filteredProperties.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center border border-dashed border-slate-200">
          <Building2 className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <h3 className="text-sm font-bold text-slate-800">No properties found</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
            {searchQuery || typeFilter !== 'ALL' || statusFilter !== 'ALL'
              ? 'Try adjusting your search criteria or resetting the active filters.'
              : 'Add your first property to start monitoring valuations and tracking real estate deals.'}
          </p>
          {(searchQuery || typeFilter !== 'ALL' || statusFilter !== 'ALL') ? (
            <button
              onClick={() => {
                setSearchQuery('');
                setTypeFilter('ALL');
                setStatusFilter('ALL');
              }}
              className="mt-3 text-xs font-bold text-emerald-600 hover:underline"
            >
              Clear all filters
            </button>
          ) : (
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="mt-4 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 shadow-sm"
            >
              + Add First Property
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        /* Grid View */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredProperties.map((property) => (
            <PropertyCard
              key={property.id}
              property={property}
              onViewDetails={(p) => setSelectedProperty(p)}
              onMakeOffer={onMakeOffer}
            />
          ))}
        </div>
      ) : (
        /* List / Dense Table View */
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase">
                <tr>
                  <th className="px-4 py-3">Property</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3">Specs</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProperties.map((property) => (
                  <tr
                    key={property.id}
                    onClick={() => setSelectedProperty(property)}
                    className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={
                            property.imageUrl || PLACEHOLDER_SVG
                          }
                          alt={property.title}
                          className="w-12 h-10 rounded-lg object-cover flex-shrink-0 bg-slate-100"
                        />
                        <div>
                          <div className="font-bold text-slate-800 line-clamp-1">{property.title}</div>
                          <div className="text-[11px] text-slate-400">
                            {property.address}, {property.city}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-600">
                      {property.type}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900 whitespace-nowrap">
                      {formatCurrency(property.price)}
                    </td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                      {property.bedrooms ?? '-'}b • {property.bathrooms ?? '-'}ba •{' '}
                      {property.squareFootage ? property.squareFootage.toLocaleString() : '-'} sqft
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={getStatusVariant(property.status)} size="sm">
                        {property.status.replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedProperty(property);
                        }}
                        className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Property Modal */}
      <PropertyFormModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSubmit={handleCreateProperty}
        isLoading={isSubmitting}
      />

      {/* Property Detail Modal */}
      <PropertyDetailModal
        property={selectedProperty}
        isOpen={!!selectedProperty}
        onClose={() => setSelectedProperty(null)}
        offers={offers}
        onOpenMakeOffer={onMakeOffer}
      />
    </div>
  );
};
