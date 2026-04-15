import React, { useState } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid';
import { PurchaseOrder, PurchaseOrderItem } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useApp } from '../contexts/AppContext';
import { motion } from 'motion/react';

interface EditPurchaseModalProps {
  order: PurchaseOrder;
  onClose: () => void;
  onSuccess: () => void;
}

export const EditPurchaseModal: React.FC<EditPurchaseModalProps> = ({ order, onClose, onSuccess }) => {
  const { user } = useAuth();
  const { settings } = useApp();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<PurchaseOrderItem[]>([...order.items]);

  const handleQuantityChange = (index: number, newQuantity: number) => {
    setItems(prev => {
      const current = [...prev];
      const item = current[index];
      const totalUsd = newQuantity * item.unitPriceUsd;
      current[index] = {
        ...item,
        quantity: newQuantity,
        totalUsd,
        totalBrl: totalUsd * (settings?.exchangeRate || 5)
      };
      return current;
    });
  };

  const handleSave = async () => {
    if (!user || !settings) return;
    setLoading(true);
    setError(null);

    try {
      // Mark original as edited
      await updateDoc(doc(db, 'purchaseOrders', order.id), {
        status: 'edited'
      });

      // Create new order
      const newOrderId = uuidv4();
      const totalUsd = items.reduce((sum, item) => sum + item.totalUsd, 0);
      
      const newOrder: PurchaseOrder = {
        id: newOrderId,
        userId: user.uid,
        userName: user.displayName || user.email || 'Usuário',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        status: 'programmed',
        totalUsd,
        totalBrl: totalUsd * settings.exchangeRate,
        items: items.filter(i => i.quantity > 0),
        originalOrderId: order.id
      };

      await setDoc(doc(db, 'purchaseOrders', newOrderId), newOrder);
      
      onSuccess();
    } catch (err: any) {
      console.error(err);
      setError('Erro ao salvar a revisão da compra.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-slate-900/40 dark:bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col border border-slate-100 dark:border-slate-700"
      >
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center bg-white dark:bg-slate-800 rounded-t-2xl">
          <div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">Editar Programação de Compra</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium bg-slate-50 dark:bg-slate-900/50 inline-block px-2 py-1 rounded-md">Revisão do pedido {order.id}</p>
          </div>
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

          <div className="space-y-4">
            {items.map((item, index) => (
              <div key={index} className="border border-slate-200 dark:border-slate-700 rounded-xl p-5 flex items-center gap-6 bg-white dark:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600 transition-colors">
                <div className="flex-1">
                  <h4 className="font-bold text-slate-900 dark:text-white">{item.itemDescription}</h4>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">Código: <span className="font-mono">{item.code}</span> | M:{item.malha} F:{item.fio} L:{item.largura}</p>
                </div>
                <div className="w-32">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">Quantidade (m²)</label>
                  <input
                    type="number"
                    value={item.quantity}
                    onChange={(e) => handleQuantityChange(index, parseInt(e.target.value) || 0)}
                    className="block w-full border border-slate-300 dark:border-slate-600 rounded-xl shadow-sm py-2 px-3 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-900 focus:border-blue-500 sm:text-sm text-right font-medium text-slate-900 dark:text-white bg-white dark:bg-slate-900 transition-all"
                  />
                </div>
                <div className="w-32 text-right">
                  <span className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">Total (USD)</span>
                  <span className="text-sm font-bold text-slate-900 dark:text-white">${item.totalUsd.toFixed(2)}</span>
                </div>
              </div>
            ))}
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
            onClick={handleSave}
            disabled={loading}
            className="inline-flex justify-center px-6 py-2 border border-transparent rounded-xl shadow-sm text-sm font-medium text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? 'Salvando...' : 'Salvar Nova Versão'}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
