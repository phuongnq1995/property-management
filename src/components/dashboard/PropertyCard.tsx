import React from 'react';
import { Property } from '../../types';
import { Badge } from '../common/Badge';
import formatCurrency from '../../utils/formatCurrency';
import { MapPin, BedDouble, Bath, Maximize2, ShieldCheck, ChevronRight } from 'lucide-react';

interface PropertyCardProps {
  property: Property;
  onViewDetails: (property: Property) => void;
  onMakeOffer?: (property: Property) => void;
}

export const PropertyCard: React.FC<PropertyCardProps> = ({
  property,
  onViewDetails,
  onMakeOffer,
}) => {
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

  const getTypeVariant = (type: Property['type']) => {
    switch (type) {
      case 'HOUSE':
        return 'blue';
      case 'CONDO':
        return 'purple';
      case 'APARTMENT':
        return 'indigo';
      case 'COMMERCIAL':
        return 'amber';
      case 'LAND':
        return 'emerald';
      default:
        return 'slate';
    }
  };

  return (
    <div
      onClick={() => onViewDetails(property)}
      className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-sm hover:shadow-md hover:border-slate-300 transition-all duration-200 flex flex-col group cursor-pointer"
    >
      {/* Property Image */}
      <div className="relative h-48 w-full overflow-hidden bg-slate-100">
        <img
          src={
            property.imageUrl ||
            'https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=800&q=80'
          }
          alt={property.title}
          className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 via-transparent to-transparent pointer-events-none" />

        {/* Badges on image */}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <Badge variant={getTypeVariant(property.type)} size="sm">
            {property.type}
          </Badge>
          <Badge variant={getStatusVariant(property.status)} size="sm">
            {property.status.replace('_', ' ')}
          </Badge>
        </div>

        {property.primaryResidence && (
          <div className="absolute top-3 right-3 bg-emerald-600/90 text-white text-[11px] font-semibold px-2 py-0.5 rounded-full shadow-sm flex items-center gap-1 backdrop-blur-xs">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Primary</span>
          </div>
        )}

        <div className="absolute bottom-3 left-3 text-white">
          <div className="text-xl font-extrabold tracking-tight drop-shadow-sm">
            {formatCurrency(property.price)}
          </div>
        </div>
      </div>

      {/* Property Details */}
      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          <h3 className="font-bold text-slate-900 text-sm line-clamp-1 group-hover:text-emerald-700 transition-colors">
            {property.title}
          </h3>

          <div className="flex items-center gap-1 text-xs text-slate-500 mt-1 mb-3">
            <MapPin className="w-3.5 h-3.5 flex-shrink-0 text-slate-400" />
            <span className="truncate">
              {property.address}, {property.city}, {property.state}
            </span>
          </div>

          {/* Quick Specs */}
          <div className="flex items-center gap-3 py-2 px-3 bg-slate-50 rounded-xl text-xs text-slate-600 border border-slate-100 mb-3">
            <div className="flex items-center gap-1">
              <BedDouble className="w-3.5 h-3.5 text-slate-400" />
              <span>
                <strong>{property.bedrooms ?? '-'}</strong> bed
              </span>
            </div>
            <span>•</span>
            <div className="flex items-center gap-1">
              <Bath className="w-3.5 h-3.5 text-slate-400" />
              <span>
                <strong>{property.bathrooms ?? '-'}</strong> bath
              </span>
            </div>
            <span>•</span>
            <div className="flex items-center gap-1">
              <Maximize2 className="w-3.5 h-3.5 text-slate-400" />
              <span>
                <strong>{property.squareFootage ? property.squareFootage.toLocaleString() : '-'}</strong> sqft
              </span>
            </div>
          </div>
        </div>

        {/* Action Row */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
          <span className="text-slate-500 font-medium group-hover:text-emerald-700 flex items-center gap-0.5 transition-colors">
            View details
            <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
          </span>

          {onMakeOffer && property.status === 'AVAILABLE' && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onMakeOffer(property);
              }}
              className="py-1 px-2.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white font-semibold transition-colors"
            >
              Make Offer
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
