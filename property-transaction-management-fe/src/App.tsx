import React, { useState, useEffect } from 'react';
import { ToastProvider, useToast } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar, NavTab } from './components/common/Navbar';
import { PropertyDashboard } from './components/dashboard/PropertyDashboard';
import { ExcelUploader } from './components/import/ExcelUploader';
import { BatchRecordsReview } from './components/import/BatchRecordsReview';
import { TransactionQueryView } from './components/transactions/TransactionQueryView';
import { CategoryRuleManager } from './components/categories/CategoryRuleManager';
import { DomainOffersView } from './components/transactions/DomainOffersView';
import { AuthModal } from './components/auth/AuthModal';
import { NewOfferModal } from './components/transactions/NewOfferModal';
import { api } from './services/api';
import { Property, DomainPropertyTransaction, ImportBatch, Category } from './types';
import { Building2 } from 'lucide-react';

const AppContent: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [activeBatchId, setActiveBatchId] = useState<number | undefined>(undefined);
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  // Global shared state for properties & offers
  const [properties, setProperties] = useState<Property[]>([]);
  const [offers, setOffers] = useState<DomainPropertyTransaction[]>([]);
  const [offerProperty, setOfferProperty] = useState<Property | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);

  // Initial load of properties, offers, and categories from backend
  useEffect(() => {
    const initData = async () => {
      try {
        const [props, offs, cats] = await Promise.all([
          api.properties.listProperties(),
          api.transactions.listOffers(),
          api.categories.listCategories(),
        ]);
        setProperties(props);
        setOffers(offs);
        setCategories(cats);
      } catch (e) {
        console.error(e);
      }
    };
    initData();
  }, []);

  const handleImportComplete = (batch: ImportBatch) => {
    setActiveBatchId(batch.id);
  };

  const handleViewBatchRecords = (batchId: number) => {
    setActiveBatchId(batchId);
    setActiveTab('records');
  };

  const handleMakeOffer = (property: Property) => {
    setOfferProperty(property);
  };

  const handleOfferCreated = (newOffer: DomainPropertyTransaction) => {
    setOffers((prev) => [newOffer, ...prev]);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
      {/* Navigation */}
      <Navbar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab !== 'records') {
            setActiveBatchId(undefined);
          }
        }}
        onOpenAuth={() => setIsAuthOpen(true)}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7">
        {activeTab === 'dashboard' && (
          <PropertyDashboard
            onNavigateToImport={() => setActiveTab('import')}
            onNavigateToTransactions={() => setActiveTab('records')}
            onMakeOffer={handleMakeOffer}
            offers={offers}
          />
        )}

        {activeTab === 'import' && (
          <ExcelUploader
            onImportComplete={handleImportComplete}
            onViewBatchRecords={handleViewBatchRecords}
            availableCategories={categories}
          />
        )}

        {activeTab === 'records' && (
          <div className="space-y-6">
            {activeBatchId ? (
              <div className="space-y-4">
                <button
                  onClick={() => setActiveBatchId(undefined)}
                  className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
                >
                  ← Back to Transactions
                </button>
                <BatchRecordsReview
                  batchId={activeBatchId}
                  onNavigateToAnalytics={() => setActiveBatchId(undefined)}
                />
              </div>
            ) : (
              <TransactionQueryView
                onNavigateToRules={() => setActiveTab('categories')}
                onNavigateToUpload={() => setActiveTab('import')}
              />
            )}
          </div>
        )}

        {activeTab === 'categories' && <CategoryRuleManager />}

        {activeTab === 'offers' && (
          <DomainOffersView
            properties={properties}
            onOpenNewOffer={() => {
              if (properties.length > 0) {
                setOfferProperty(properties[0]);
              }
            }}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-white py-4 text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-600" />
            <span className="font-bold text-slate-700">EstateLedger</span>
          </div>
          <span>Property Transaction Management</span>
        </div>
      </footer>

      {/* Auth Modal */}
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />

      {/* New Offer Modal */}
      <NewOfferModal
        property={offerProperty}
        isOpen={!!offerProperty}
        onClose={() => setOfferProperty(null)}
        onOfferCreated={handleOfferCreated}
      />
    </div>
  );
};

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ToastProvider>
  );
}
