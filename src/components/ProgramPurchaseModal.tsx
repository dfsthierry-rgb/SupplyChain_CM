import React, { useState, useMemo } from 'react';
import { useApp } from '../contexts/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { doc, setDoc } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid';
import { PurchaseOrder, PurchaseOrderItem } from '../types';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { motion } from 'motion/react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface ProgramPurchaseModalProps {
  onClose: () => void;
  selectedIds?: Set<string>;
}

export const ProgramPurchaseModal: React.FC<ProgramPurchaseModalProps> = ({ onClose, selectedIds }) => {
  const { consolidatedProducts, settings, currentProducts, addToCart } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filter products that have a suggested quantity > 0 and are selected (if any are selected)
  const itemsToBuy = useMemo(() => {
    let items = consolidatedProducts.filter(p => p.quantidadeSugeridaCompra > 0);
    if (selectedIds && selectedIds.size > 0) {
      items = items.filter(p => selectedIds.has(p.id));
    }
    return items;
  }, [consolidatedProducts, selectedIds]);

  // State to hold the target purchase quantity for each consolidated product
  const [targetQuantities, setTargetQuantities] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    itemsToBuy.forEach(p => {
      // Calculation: Consumo Mês x numero de meses que está em parâmetros de compras
      const calculatedSuggestion = Math.round(p.consumoMedioMensal * (settings?.forecastMonths || 1));
      initial[p.id] = calculatedSuggestion;
    });
    return initial;
  });

  // State to hold the distribution of quantities to specific codes
  // Map<ConsolidatedProductId, Array<{ code: string, quantity: number }>>
  const [distributions, setDistributions] = useState<Record<string, { code: string, quantity: number }[]>>(() => {
    const initial: Record<string, { code: string, quantity: number }[]> = {};
    itemsToBuy.forEach(p => {
      // Create a row for each original product
      // Assign the total suggested quantity to the first one, and 0 to the rest
      if (p.originalProducts.length > 0) {
        const calculatedSuggestion = Math.round(p.consumoMedioMensal * (settings?.forecastMonths || 1));
        initial[p.id] = p.originalProducts.map((op, index) => ({
          code: op.codigo,
          quantity: index === 0 ? calculatedSuggestion : 0
        }));
      } else {
        initial[p.id] = [];
      }
    });
    return initial;
  });

  const [customCodes, setCustomCodes] = useState<Record<string, string>>({});

  const handleTargetQuantityChange = (consolidatedId: string, newTarget: number) => {
    setTargetQuantities(prev => ({ ...prev, [consolidatedId]: newTarget }));
    
    // Also update the first distribution row to match the new target to save clicks
    setDistributions(prev => {
      const current = [...(prev[consolidatedId] || [])];
      if (current.length === 1) {
        current[0] = { ...current[0], quantity: newTarget };
      }
      return { ...prev, [consolidatedId]: current };
    });
  };

  const handleQuantityChange = (consolidatedId: string, index: number, newQuantity: number) => {
    setDistributions(prev => {
      const current = [...(prev[consolidatedId] || [])];
      current[index] = { ...current[index], quantity: newQuantity };
      return { ...prev, [consolidatedId]: current };
    });
  };

  const handleCodeChange = (consolidatedId: string, index: number, newCode: string) => {
    setDistributions(prev => {
      const current = [...(prev[consolidatedId] || [])];
      current[index] = { ...current[index], code: newCode };
      return { ...prev, [consolidatedId]: current };
    });
  };

  const addDistributionRow = (consolidatedId: string) => {
    setDistributions(prev => {
      const current = [...(prev[consolidatedId] || [])];
      const product = itemsToBuy.find(p => p.id === consolidatedId);
      const defaultCode = product?.originalProducts[0]?.codigo || '';
      return { ...prev, [consolidatedId]: [...current, { code: defaultCode, quantity: 0 }] };
    });
  };

  const addCustomCodeRow = (consolidatedId: string) => {
    const code = customCodes[consolidatedId];
    if (!code || code.trim() === '') return;
    
    setDistributions(prev => {
      const current = [...(prev[consolidatedId] || [])];
      return { ...prev, [consolidatedId]: [...current, { code: code.trim(), quantity: 0 }] };
    });
    setCustomCodes(prev => ({ ...prev, [consolidatedId]: '' }));
  };

  const removeDistributionRow = (consolidatedId: string, index: number) => {
    setDistributions(prev => {
      const current = [...(prev[consolidatedId] || [])];
      current.splice(index, 1);
      return { ...prev, [consolidatedId]: current };
    });
  };

  const validateDistributions = () => {
    for (const product of itemsToBuy) {
      const dists = distributions[product.id] || [];
      const totalDistributed = dists.reduce((sum, d) => sum + d.quantity, 0);
      const target = targetQuantities[product.id] || 0;
      
      if (totalDistributed !== target) {
        return `A quantidade distribuída para "${product.item}" (${totalDistributed}) não bate com o valor de compra (${target}).`;
      }
      
      if (dists.some(d => !d.code)) {
        return `Todos os itens de "${product.item}" devem ter um código SILÓGICA selecionado.`;
      }
    }
    return null;
  };

  const handleProgram = async () => {
    if (!user || !settings) return;
    
    const validationError = validateDistributions();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const items: PurchaseOrderItem[] = [];

      itemsToBuy.forEach(product => {
        const dists = distributions[product.id] || [];
        dists.forEach(dist => {
          if (dist.quantity > 0) {
            const itemTotalUsd = dist.quantity * product.usdM2;
            
            items.push({
              itemDescription: product.item,
              type: product.tipo,
              code: dist.code,
              malha: product.malha,
              fio: product.fio,
              largura: product.largura,
              material: product.material,
              quantity: dist.quantity,
              unitPriceUsd: product.usdM2,
              totalUsd: itemTotalUsd,
              totalBrl: itemTotalUsd * settings.exchangeRate,
              currentTurnover: product.giroEstoqueMensalAtual,
              currentStatus: product.statusEstoqueAtual,
              futureTurnover: product.giroEstoqueFuturo,
              futureStatus: product.statusEstoqueFuturo
            });
          }
        });
      });

      addToCart(items);
      onClose();
      
    } catch (err: any) {
      console.error(err);
      setError('Erro ao adicionar ao carrinho.');
    } finally {
      setLoading(false);
    }
  };

  if (itemsToBuy.length === 0) {
    return (
      <div className="fixed inset-0 z-[100] overflow-y-auto bg-slate-900/40 dark:bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-md w-full p-8 text-center border border-slate-100 dark:border-slate-700"
        >
          <div className="mx-auto flex items-center justify-center h-16 w-16 rounded-full bg-amber-50 dark:bg-amber-900/30 mb-6">
            <AlertCircle className="h-8 w-8 text-amber-600 dark:text-amber-400" />
          </div>
          <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2 tracking-tight">Nenhum item para comprar</h3>
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-8">
            Não há itens com quantidade sugerida maior que zero. Ajuste as quantidades na tabela antes de programar.
          </p>
          <button
            onClick={onClose}
            className="w-full inline-flex justify-center rounded-xl border border-transparent shadow-sm px-4 py-3 bg-slate-900 dark:bg-slate-700 text-base font-medium text-white hover:bg-slate-800 dark:hover:bg-slate-600 focus:outline-none transition-colors"
          >
            Voltar
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-slate-900/40 dark:bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col border border-slate-100 dark:border-slate-700"
      >
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center bg-white dark:bg-slate-800 rounded-t-2xl">
          <h3 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">Programar Compras</h3>
          <button onClick={onClose} className="text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 p-2 hover:bg-slate-50 dark:hover:bg-slate-700/50 rounded-xl transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-6 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-xl p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
              <p className="text-sm font-bold text-red-800 dark:text-red-200">{error}</p>
            </div>
          )}

          <div className="space-y-6">
            {itemsToBuy.map(product => {
              const targetQuantity = targetQuantities[product.id] || 0;
              const suggestedQuantity = Math.round(product.consumoMedioMensal * (settings?.forecastMonths || 1));
              const dists = distributions[product.id] || [];
              const currentTotal = dists.reduce((sum, d) => sum + d.quantity, 0);
              const isBalanced = currentTotal === targetQuantity;

              return (
                <div key={product.id} className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-800 shadow-sm">
                  <div className="bg-slate-50 dark:bg-slate-800/50 px-5 py-4 border-b border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div className="flex-1">
                      <h4 className="font-bold text-slate-900 dark:text-white">{product.item}</h4>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">M:{product.malha} F:{product.fio} L:{product.largura} | {product.material}</p>
                      <p className="text-xs font-medium text-blue-600 dark:text-blue-400 mt-1">Sugestão do Sistema: {suggestedQuantity} m² (Consumo Médio Mensal: {Math.round(product.consumoMedioMensal)} x {settings?.forecastMonths || 1} meses)</p>
                    </div>
                    <div className="flex items-center gap-4 bg-white dark:bg-slate-900 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm w-full sm:w-auto">
                      <div className="flex-1 sm:flex-none">
                        <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1 uppercase tracking-wider">Valor de Compra (m²)</label>
                        <input
                          type="number"
                          value={targetQuantity}
                          onChange={(e) => handleTargetQuantityChange(product.id, parseInt(e.target.value) || 0)}
                          className="w-full sm:w-32 text-right border border-slate-300 dark:border-slate-600 rounded-lg px-3 py-1.5 text-lg font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-900 focus:border-blue-500 outline-none transition-all bg-slate-50 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 focus:bg-white dark:focus:bg-slate-700"
                        />
                      </div>
                      <div className="text-right pl-4 border-l border-slate-100 dark:border-slate-700">
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1 uppercase tracking-wider">Distribuído</span>
                        <span className={cn("font-bold text-lg", isBalanced ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>
                          {currentTotal}
                        </span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="p-5 space-y-4">
                    {dists.map((dist, index) => (
                      <div key={index} className="flex items-center gap-4 bg-slate-50/50 dark:bg-slate-900/50 p-3 rounded-xl border border-slate-100 dark:border-slate-700">
                        <div className="flex-1">
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">Código SILÓGICA</label>
                          <select
                            value={dist.code}
                            onChange={(e) => handleCodeChange(product.id, index, e.target.value)}
                            className="block w-full border border-slate-300 dark:border-slate-600 rounded-xl shadow-sm py-2.5 px-3 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-900 focus:border-blue-500 sm:text-sm font-medium text-slate-900 dark:text-white transition-all bg-white dark:bg-slate-900"
                          >
                            <option value="">Selecione um código...</option>
                            {product.originalProducts.map(op => (
                              <option key={op.id} value={op.codigo}>{op.codigo} - {op.item} ({op.tipo})</option>
                            ))}
                            {/* Option for custom code if it's not in originalProducts */}
                            {!product.originalProducts.some(op => op.codigo === dist.code) && dist.code !== '' && (
                              <option value={dist.code}>
                                {dist.code} - {currentProducts.find(p => p.codigo === dist.code)?.item || 'Adicionado manualmente'}
                              </option>
                            )}
                          </select>
                        </div>
                        <div className="w-32">
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">Quantidade (m²)</label>
                          <input
                            type="number"
                            value={dist.quantity}
                            onChange={(e) => handleQuantityChange(product.id, index, parseInt(e.target.value) || 0)}
                            className="block w-full border border-slate-300 dark:border-slate-600 rounded-xl shadow-sm py-2.5 px-3 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-900 focus:border-blue-500 sm:text-sm text-right font-medium text-slate-900 dark:text-white transition-all bg-white dark:bg-slate-900"
                          />
                        </div>
                        <div className="pt-6">
                          <button
                            onClick={() => removeDistributionRow(product.id, index)}
                            disabled={dists.length === 1}
                            className="text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 p-2 rounded-lg transition-colors disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400"
                            title="Remover divisão"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                    ))}
                    
                    <div className="flex flex-col sm:flex-row gap-3 pt-2">
                      <button
                        onClick={() => addDistributionRow(product.id)}
                        className="text-sm font-bold text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 px-4 py-2.5 rounded-xl transition-colors flex-1 sm:flex-none text-center"
                      >
                        + Adicionar Linha do Grupo
                      </button>
                      
                      <div className="flex flex-1 gap-2">
                        <input
                          type="text"
                          list="all-products-list"
                          placeholder="Buscar outro código na base geral..."
                          value={customCodes[product.id] || ''}
                          onChange={(e) => setCustomCodes(prev => ({ ...prev, [product.id]: e.target.value }))}
                          className="flex-1 border border-slate-300 dark:border-slate-600 rounded-xl shadow-sm py-2 px-3 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-900 focus:border-blue-500 sm:text-sm font-medium text-slate-900 dark:text-white transition-all bg-white dark:bg-slate-900"
                        />
                        <datalist id="all-products-list">
                          {currentProducts.map(p => (
                            <option key={p.id} value={p.codigo}>
                              {p.codigo} - {p.item} ({p.tipo})
                            </option>
                          ))}
                        </datalist>
                        <button
                          onClick={() => addCustomCodeRow(product.id)}
                          disabled={!customCodes[product.id] || customCodes[product.id].trim() === ''}
                          className="text-sm font-bold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-4 py-2.5 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          + Adicionar Código
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 rounded-b-2xl flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-6 py-2 border border-slate-200 dark:border-slate-700 rounded-xl shadow-sm text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/50 focus:outline-none transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={handleProgram}
            disabled={loading}
            className="inline-flex justify-center px-6 py-2 border border-transparent rounded-xl shadow-sm text-sm font-medium text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? 'Adicionando...' : 'Adicionar ao Carrinho'}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
