import React, { useState } from 'react';
import { Modal } from '../common/Modal';
import { Property, DomainPropertyTransaction } from '../../types';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { DollarSign } from 'lucide-react';

interface NewOfferModalProps {
  property: Property | null;
  isOpen: boolean;
  onClose: () => void;
  onOfferCreated: (offer: DomainPropertyTransaction) => void;
}

export const NewOfferModal: React.FC<NewOfferModalProps> = ({
  property,
  isOpen,
  onClose,
  onOfferCreated,
}) => {
  const { success, error } = useToast();
  const [offerPrice, setOfferPrice] = useState<number | ''>(property?.price || '');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!property) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerPrice) return;
    setIsSubmitting(true);
    try {
      const offer = await api.transactions.createPropertyOffer({
        propertyId: property.id,
        offerPrice: Number(offerPrice),
        notes,
      });
      success('Offer Created', `Submitted offer of $${Number(offerPrice).toLocaleString()} for ${property.title}`);
      onOfferCreated(offer);
      onClose();
    } catch (err: any) {
      error('Failed to create offer', err?.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Submit Offer"
      subtitle={property.title}
      maxWidth="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Offer Price ($) *
          </label>
          <div className="relative">
            <DollarSign className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="number"
              required
              min={1}
              value={offerPrice}
              onChange={(e) => setOfferPrice(e.target.value === '' ? '' : Number(e.target.value))}
              placeholder="Enter offer amount"
              className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-bold"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Notes / Terms
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Financing, contingencies, closing date..."
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 rounded-xl"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-4 py-1.5 rounded-xl bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 shadow-sm transition-all disabled:opacity-50"
          >
            {isSubmitting ? 'Submitting...' : 'Submit Offer'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
