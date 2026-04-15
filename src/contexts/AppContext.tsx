import React, { createContext, useContext, useEffect, useState } from 'react';
import { Settings, Product, ConsolidatedProduct, PurchaseOrder, PurchaseOrderItem } from '../types';
import { useAuth } from './AuthContext';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import localforage from 'localforage';

interface AppContextType {
  settings: Settings | null;
  updateSettings: (newSettings: Partial<Settings>) => Promise<void>;
  currentProducts: Product[];
  setCurrentProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  consolidatedProducts: ConsolidatedProduct[];
  setConsolidatedProducts: React.Dispatch<React.SetStateAction<ConsolidatedProduct[]>>;
  updateConsolidatedProductQuantity: (id: string, quantity: number) => void;
  cartItems: PurchaseOrderItem[];
  setCartItems: React.Dispatch<React.SetStateAction<PurchaseOrderItem[]>>;
  addToCart: (items: PurchaseOrderItem[]) => void;
  removeFromCart: (index: number) => void;
  clearCart: () => void;
  isDataLoaded: boolean;
}

const defaultSettings: Settings = {
  forecastMonths: 3,
  safetyMargin: 10,
  daysInMonth: 30.4,
  exchangeRate: 5.0,
  thresholdCritical: 4,
  thresholdAttention: 5,
  thresholdNormal: 7,
  updatedAt: new Date().toISOString(),
  specialGroups: [],
};

const AppContext = createContext<AppContextType | undefined>(undefined);

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [currentProducts, setCurrentProducts] = useState<Product[]>([]);
  const [consolidatedProducts, setConsolidatedProducts] = useState<ConsolidatedProduct[]>([]);
  const [cartItems, setCartItems] = useState<PurchaseOrderItem[]>([]);
  const [isDataLoaded, setIsDataLoaded] = useState(false);

  // Load data from localforage on mount
  useEffect(() => {
    const loadLocalData = async () => {
      try {
        const storedProducts = await localforage.getItem<Product[]>('currentProducts');
        const storedConsolidated = await localforage.getItem<ConsolidatedProduct[]>('consolidatedProducts');
        const storedCart = await localforage.getItem<PurchaseOrderItem[]>('cartItems');

        if (storedProducts) setCurrentProducts(storedProducts);
        if (storedConsolidated) setConsolidatedProducts(storedConsolidated);
        if (storedCart) setCartItems(storedCart);
      } catch (error) {
        console.error('Error loading data from localforage:', error);
      } finally {
        setIsDataLoaded(true);
      }
    };

    loadLocalData();
  }, []);

  // Save data to localforage when it changes
  useEffect(() => {
    if (isDataLoaded) {
      localforage.setItem('currentProducts', currentProducts).catch(console.error);
    }
  }, [currentProducts, isDataLoaded]);

  useEffect(() => {
    if (isDataLoaded) {
      localforage.setItem('consolidatedProducts', consolidatedProducts).catch(console.error);
    }
  }, [consolidatedProducts, isDataLoaded]);

  useEffect(() => {
    if (isDataLoaded) {
      localforage.setItem('cartItems', cartItems).catch(console.error);
    }
  }, [cartItems, isDataLoaded]);

  const addToCart = (items: PurchaseOrderItem[]) => {
    setCartItems(prev => [...prev, ...items]);
  };

  const removeFromCart = (index: number) => {
    setCartItems(prev => prev.filter((_, i) => i !== index));
  };

  const clearCart = () => {
    setCartItems([]);
  };

  useEffect(() => {
    if (!user) {
      setSettings(null);
      return;
    }

    const settingsRef = doc(db, 'settings', user.uid);
    
    const unsubscribe = onSnapshot(settingsRef, (docSnap) => {
      if (docSnap.exists()) {
        setSettings(docSnap.data() as Settings);
      } else {
        // Create default settings
        setDoc(settingsRef, defaultSettings).catch(err => {
          handleFirestoreError(err, OperationType.CREATE, `settings/${user.uid}`);
        });
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `settings/${user.uid}`);
    });

    return () => unsubscribe();
  }, [user]);

  const updateSettings = async (newSettings: Partial<Settings>) => {
    if (!user || !settings) return;
    const updated = { ...settings, ...newSettings, updatedAt: new Date().toISOString() };
    try {
      await setDoc(doc(db, 'settings', user.uid), updated);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `settings/${user.uid}`);
    }
  };

  // Logic to recalculate derived fields when quantity changes
  const updateConsolidatedProductQuantity = (id: string, quantity: number) => {
    if (!settings) return;
    
    setConsolidatedProducts(prev => prev.map(p => {
      if (p.id !== id) return p;
      
      const giroEstoqueFuturo = p.consumoMedioMensal > 0 
        ? (p.estoque + p.emTransito + quantity) / p.consumoMedioMensal 
        : Infinity;
        
      let statusEstoqueFuturo: 'Crítico' | 'Atenção' | 'Normal' | 'Excesso' = 'Excesso';
      if (giroEstoqueFuturo < settings.thresholdCritical) statusEstoqueFuturo = 'Crítico';
      else if (giroEstoqueFuturo < settings.thresholdAttention) statusEstoqueFuturo = 'Atenção';
      else if (giroEstoqueFuturo < settings.thresholdNormal) statusEstoqueFuturo = 'Normal';

      return {
        ...p,
        quantidadeSugeridaCompra: quantity,
        giroEstoqueFuturo,
        statusEstoqueFuturo
      };
    }));
  };

  return (
    <AppContext.Provider value={{
      settings,
      updateSettings,
      currentProducts,
      setCurrentProducts,
      consolidatedProducts,
      setConsolidatedProducts,
      updateConsolidatedProductQuantity,
      cartItems,
      setCartItems,
      addToCart,
      removeFromCart,
      clearCart,
      isDataLoaded
    }}>
      {children}
    </AppContext.Provider>
  );
};
