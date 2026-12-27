import React, { useState, useEffect } from 'react';
import { DomainPropertyTransaction, Property } from '../../types';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Badge } from '../common/Badge';
import {
  Layers,
  Building2,
} from 'lucide-react';

import { formatCurrency } from '../../utils/formatCurrency';

interface DomainOffersViewProps {
  properties: Property[];
  onOpenNewOffer?: () => void;
}

export const DomainOffersView: React.FC<DomainOffersViewProps> = ({
  properties,
  onOpenNewOffer,
}) => {
  const { success, error } = useToast();
  const [offers, setOffers] = useState<DomainPropertyTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadOffers = async () => {
    setIsLoading(true);
    try {
      const list = await api.transactions.listOffers();
      setOffers(list);
    } catch (err: any) {
      error('Failed to load offers', err?.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadOffers();
  }, []);

  const handleUpdateStatus = async (
    offerId: number,
    newStatus: DomainPropertyTransaction['status']
  ) => {
    try {
      const updated = await api.transactions.updateOfferStatus(offerId, newStatus);
      setOffers((prev) => prev.map((o) => (o.id === offerId ? updated : o)));
      success(
        'Deal Status Updated',
        `Offer #${offerId} transitioned to ${newStatus.replace('_', ' ')}`
      );
    } catch (err: any) {
      error('Failed to update deal status', err?.message);
    }
  };

  const getStatusVariant = (status: DomainPropertyTransaction['status']) => {
    switch (status) {
      case 'COMPLETED':
        return 'emerald';
      case 'OFFER_ACCEPTED':
      case 'UNDER_INSPECTION':
      case 'FINANCING':
      case 'CLOSING':
        return 'blue';
      case 'PENDING':
        return 'amber';
      case 'CANCELLED':
        return 'rose';
      default:
        return 'slate';
    }
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
              <Layers className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Property Deals & Transactions (Domain)
            </h2>
          </div>
          <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
            Track real estate purchase offers, contracts, and lifecycle statuses across your properties.
          </p>
        </div>
      </div>

      {/* Offers Cards List */}
      {isLoading ? (
        <div className="py-16 text-center">
          <div className="w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
          <p className="text-xs font-bold text-slate-500">Loading offers & deals...</p>
        </div>
      ) : offers.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-dashed border-slate-200">
          <p className="text-sm font-bold text-slate-700">No active domain transactions found.</p>
          <p className="text-xs text-slate-400 mt-1">
            Go to the Properties dashboard and click "Make Offer" on any available property.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {offers.map((offer) => {
            const property = properties.find((p) => p.id === offer.propertyId);
            return (
              <div
                key={offer.id}
                className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:shadow-md transition-shadow"
              >
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-600 flex-shrink-0">
                    <Building2 className="w-6 h-6 text-slate-700" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-slate-900 text-base">
                        Deal #{offer.id}
                      </span>
                      <Badge variant={getStatusVariant(offer.status)} size="sm">
                        {offer.status.replace('_', ' ')}
                      </Badge>
                    </div>
                    <div className="text-sm font-bold text-emerald-700 mt-0.5">
                      {formatCurrency(offer.offerPrice)}
                    </div>
                    <div className="text-xs text-slate-600 mt-1">
                      <strong>Property:</strong> {property ? property.title : `Property #${offer.propertyId}`}
                      {property && ` (${property.address}, ${property.city})`}
                    </div>
                    {offer.notes && (
                      <p className="text-xs text-slate-500 mt-1 bg-slate-50 p-2 rounded-xl border border-slate-100">
                        {offer.notes}
                      </p>
                    )}
                  </div>
                </div>

                {/* Status Transition Select */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Update Status:
                  </span>
                  <select
                    value={offer.status}
                    onChange={(e: any) => handleUpdateStatus(offer.id, e.target.value)}
                    className="text-xs font-bold px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  >
                    <option value="PENDING">PENDING</option>
                    <option value="OFFER_ACCEPTED">OFFER ACCEPTED</option>
                    <option value="UNDER_INSPECTION">UNDER INSPECTION</option>
                    <option value="FINANCING">FINANCING</option>
                    <option value="CLOSING">CLOSING</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="CANCELLED">CANCELLED</option>
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
