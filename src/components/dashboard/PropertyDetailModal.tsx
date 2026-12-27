import React from 'react';
import { Modal } from '../common/Modal';
import { Property, DomainPropertyTransaction } from '../../types';
import { Badge } from '../common/Badge';
import formatCurrency from '../../utils/formatCurrency';
import { MapPin } from 'lucide-react';

interface PropertyDetailModalProps {
  property: Property | null;
  isOpen: boolean;
  onClose: () => void;
  offers?: DomainPropertyTransaction[];
  onOpenMakeOffer?: (property: Property) => void;
}

export const PropertyDetailModal: React.FC<PropertyDetailModalProps> = ({
  property,
  isOpen,
  onClose,
  offers = [],
  onOpenMakeOffer,
}) => {
  if (!property) return null;

  const propertyOffers = offers.filter((o) => o.propertyId === property.id);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={property.title}
      subtitle={`${property.address}, ${property.city}, ${property.state} ${property.zipCode}`}
      maxWidth="2xl"
    >
      <div className="space-y-6">
        {/* Header Photo + Key Stats */}
        <div className="relative h-56 rounded-2xl overflow-hidden bg-slate-100">
          <img
            src={
              property.imageUrl ||
              'https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=1000&q=80'
            }
            alt={property.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/70 via-transparent to-transparent pointer-events-none" />
          <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between text-white">
            <div>
              <p className="text-2xl font-black">{formatCurrency(property.price)}</p>
              <div className="flex items-center gap-1.5 text-xs text-white/90 mt-1">
                <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {property.address}, {property.city}, {property.state} {property.zipCode}
                </span>
              </div>
            </div>
            <div className="flex gap-2">
              <Badge variant="emerald">{property.type}</Badge>
              <Badge variant="blue">{property.status}</Badge>
            </div>
          </div>
        </div>

        {/* Specs Overview */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-center">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Bedrooms
            </span>
            <span className="text-lg font-bold text-slate-800">{property.bedrooms ?? '-'}</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-center">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Bathrooms
            </span>
            <span className="text-lg font-bold text-slate-800">{property.bathrooms ?? '-'}</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-center">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Square Feet
            </span>
            <span className="text-lg font-bold text-slate-800">
              {property.squareFootage ? property.squareFootage.toLocaleString() : '-'}
            </span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-center">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Primary Residence
            </span>
            <span className="text-lg font-bold text-slate-800">
              {property.primaryResidence ? 'Yes' : 'No'}
            </span>
          </div>
        </div>

        {/* Description & Notes */}
        <div className="space-y-3">
          {property.description && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                Description
              </h4>
              <p className="text-sm text-slate-700 leading-relaxed bg-slate-50/60 p-3.5 rounded-xl border border-slate-100">
                {property.description}
              </p>
            </div>
          )}

          {property.notes && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                Internal Property Notes
              </h4>
              <p className="text-xs text-slate-600 bg-amber-50/60 p-3 rounded-xl border border-amber-100 text-amber-900 leading-relaxed">
                {property.notes}
              </p>
            </div>
          )}
        </div>

        {/* Property Transactions (Domain Offers) */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Active Offers & Domain Transactions ({propertyOffers.length})
            </h4>
            {onOpenMakeOffer && property.status === 'AVAILABLE' && (
              <button
                onClick={() => {
                  onClose();
                  onOpenMakeOffer(property);
                }}
                className="text-xs font-bold text-emerald-600 hover:text-emerald-700"
              >
                + New Offer
              </button>
            )}
          </div>

          {propertyOffers.length === 0 ? (
            <p className="text-xs text-slate-400 italic bg-slate-50 p-4 rounded-xl border border-dashed border-slate-200 text-center">
              No transactions or offers initiated for this property yet.
            </p>
          ) : (
            <div className="space-y-2">
              {propertyOffers.map((offer) => (
                <div
                  key={offer.id}
                  className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-800">
                      Offer: {formatCurrency(offer.offerPrice)}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{offer.notes || 'No notes'}</div>
                  </div>
                  <div className="text-right">
                    <Badge variant={offer.status === 'COMPLETED' ? 'emerald' : 'amber'}>
                      {offer.status}
                    </Badge>
                    <div className="text-[10px] text-slate-400 mt-1">
                      {offer.createdAt ? new Date(offer.createdAt).toLocaleDateString() : 'Recent'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
          <div className="text-[11px] text-slate-400">
            Acquired: {property.purchaseDate || 'Not specified'}
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-slate-800 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
};
