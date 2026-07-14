import React, { createContext, useContext, useEffect, useState } from 'react';
import { Settings, Product, ConsolidatedProduct, PurchaseOrder, PurchaseOrderItem } from '../types';
import { useAuth } from './AuthContext';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import localforage from 'localforage';
import { consolidateProducts } from '../utils/dataProcessing';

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
  recalculateSuggestions: () => void;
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
        const storedCart = await localforage.getItem<PurchaseOrderItem[]>('cartItems');
        if (storedCart) setCartItems(storedCart);
      } catch (error) {
        console.error('Error loading data from localforage:', error);
      } finally {
        setIsDataLoaded(true);
      }
    };

    loadLocalData();
  }, []);

  // Sync Products globally
  useEffect(() => {
    if (!user || !settings) return; // Need settings to consolidate

    let isMounted = true;
    const datasetRef = doc(db, 'datasets', 'latest');
    
    const unsubscribe = onSnapshot(datasetRef, async (docSnap) => {
      if (docSnap.exists() && isMounted) {
        const data = docSnap.data();
        const chunksCount = data.chunksCount || 0;
        
        let allProducts: Product[] = [];
        try {
          for (let i = 0; i < chunksCount; i++) {
            const chunkDoc = await getDoc(doc(db, 'datasetChunks', `latest_${i}`));
            if (chunkDoc.exists()) {
               allProducts = [...allProducts, ...JSON.parse(chunkDoc.data().data)];
            }
          }
          
          if (allProducts.length > 0 && isMounted) {
              setCurrentProducts(allProducts);
              setConsolidatedProducts(consolidateProducts(allProducts, settings));
          }
        } catch(err) {
          console.error("Error fetching dataset chunks", err);
        }
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [user, settings?.updatedAt]); // Re-run if settings changed to update consolidation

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

    const settingsRef = doc(db, 'settings', 'global');
    
    const unsubscribe = onSnapshot(settingsRef, (docSnap) => {
      if (docSnap.exists()) {
        setSettings(docSnap.data() as Settings);
      } else {
        // Create default settings
        setDoc(settingsRef, defaultSettings).catch(err => {
          handleFirestoreError(err, OperationType.CREATE, `settings/global`);
        });
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `settings/global`);
    });

    return () => unsubscribe();
  }, [user]);

  const updateSettings = async (newSettings: Partial<Settings>) => {
    if (!user || !settings) return;
    const updated = { ...settings, ...newSettings, updatedAt: new Date().toISOString() };
    try {
      await setDoc(doc(db, 'settings', 'global'), updated);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `settings/global`);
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

  const recalculateSuggestions = () => {
    if (!settings) return;

    setConsolidatedProducts(prev => prev.map(p => {
      let quantidadeSugeridaCompra = 0;
      
      if (p.consumoMedioMensal > 0) {
        const giroSemCompra = (p.estoque + p.emTransito) / p.consumoMedioMensal;
        
        if (giroSemCompra < settings.thresholdNormal) {
          // Meta: atingir o topo do status Normal (logo abaixo de Excesso)
          let targetGiro = Math.max(settings.forecastMonths, settings.thresholdNormal - 0.1);
          // O usuário quer "colocar o correspondente para ficar em Status Futuro Normal, nunca em Excesso"
          // O limite para não ser excesso é thresholdNormal.
          const topOfNormal = settings.thresholdNormal - 0.1;
          
          let sugestao = 0;
          
          // Primeiro calcula a sugestão baseada no parametro
          const sugestaoBase = p.consumoMedioMensal * settings.forecastMonths;
          
          // Verifica qual será o giro com a sugestão base
          const giroComBase = (p.estoque + p.emTransito + sugestaoBase) / p.consumoMedioMensal;
          
          if (giroComBase >= settings.thresholdNormal) {
            // Se passar de normal, limita para ficar normal
            sugestao = topOfNormal * p.consumoMedioMensal - (p.estoque + p.emTransito);
          } else if (giroComBase < settings.thresholdAttention) {
             // Se ficar crítico/atenção, ele diz "colocar o correspondente para ficar normal"
             // A base do normal é thresholdAttention
             sugestao = settings.thresholdAttention * p.consumoMedioMensal - (p.estoque + p.emTransito);
             
             // Mas se ainda quiser ir pro topo:
             // sugestao = topOfNormal * p.consumoMedioMensal - (p.estoque + p.emTransito);
             // Vamos adotar o topo do normal para garantir
             sugestao = topOfNormal * p.consumoMedioMensal - (p.estoque + p.emTransito);
          } else {
             // Fica dentro do normal, usamos a base
             sugestao = sugestaoBase;
          }
          
          quantidadeSugeridaCompra = Math.max(0, sugestao);
        }
      }

      const giroEstoqueFuturo = p.consumoMedioMensal > 0 
        ? (p.estoque + p.emTransito + quantidadeSugeridaCompra) / p.consumoMedioMensal 
        : Infinity;
        
      let statusEstoqueFuturo: 'Crítico' | 'Atenção' | 'Normal' | 'Excesso' = 'Excesso';
      if (giroEstoqueFuturo < settings.thresholdCritical) statusEstoqueFuturo = 'Crítico';
      else if (giroEstoqueFuturo < settings.thresholdAttention) statusEstoqueFuturo = 'Atenção';
      else if (giroEstoqueFuturo < settings.thresholdNormal) statusEstoqueFuturo = 'Normal';

      return {
        ...p,
        quantidadeSugeridaCompra,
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
      isDataLoaded,
      recalculateSuggestions
    }}>
      {children}
    </AppContext.Provider>
  );
};
