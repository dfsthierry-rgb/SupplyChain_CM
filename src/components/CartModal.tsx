import React, { useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { X, Trash2, ShoppingCart, AlertCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { db } from '../firebase';
import { doc, setDoc } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid';
import { PurchaseOrder } from '../types';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useNavigate } from 'react-router-dom';
import ExcelJS from 'exceljs';
import { addDataToSheet, saveWorkbook } from '../utils/excel';

interface CartModalProps {
  onClose: () => void;
}

export const CartModal: React.FC<CartModalProps> = ({ onClose }) => {
  const { cartItems, removeFromCart, clearCart, settings } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalUsd = cartItems.reduce((sum, item) => sum + item.totalUsd, 0);
  const totalBrl = totalUsd * (settings?.exchangeRate || 1);

  const handleCheckout = async () => {
    if (!user || !settings || cartItems.length === 0) return;

    setLoading(true);
    setError(null);

    try {
      const orderId = uuidv4();

      const order: PurchaseOrder = {
        id: orderId,
        userId: user.uid,
        userName: user.displayName || user.email || 'Usuário',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        status: 'programmed',
        totalUsd,
        totalBrl,
        items: cartItems
      };

      await setDoc(doc(db, 'purchaseOrders', orderId), order);
      
      // Generate PDF
      const pdfDoc = new jsPDF();
      
      // Header
      pdfDoc.setFontSize(20);
      pdfDoc.text('Relatório de Programação de Compra', 14, 22);
      
      pdfDoc.setFontSize(10);
      pdfDoc.text(`ID: ${order.id}`, 14, 30);
      pdfDoc.text(`Data: ${format(new Date(order.createdAt), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}`, 14, 35);
      pdfDoc.text(`Usuário: ${order.userName}`, 14, 40);
      
      // Summary
      pdfDoc.setFontSize(12);
      pdfDoc.text('Resumo Executivo', 14, 50);
      pdfDoc.setFontSize(10);
      pdfDoc.text(`Total de Itens: ${order.items.length}`, 14, 57);
      pdfDoc.text(`Quantidade Total (m²): ${order.items.reduce((sum, item) => sum + item.quantity, 0).toLocaleString()}`, 14, 62);

      // Table
      const tableData = order.items.map(item => [
        item.itemDescription,
        item.code,
        item.type,
        `${item.malha} / ${item.fio} / ${item.largura}`,
        item.material,
        Number(item.quantity).toLocaleString('pt-BR')
      ]);

      autoTable(pdfDoc, {
        startY: 70,
        head: [['Item', 'Código', 'Tipo', 'M/F/L', 'Material', 'Qtd (m²)']],
        body: tableData,
        theme: 'grid',
        styles: { fontSize: 8 },
        headStyles: { fillColor: [15, 23, 42] } // slate-900
      });

      pdfDoc.save(`Compra_${format(new Date(order.createdAt), 'yyyyMMdd_HHmm')}.pdf`);

      // Generate Excel
      const excelData = order.items.map(item => ({
        'Item': item.itemDescription,
        'Código': item.code,
        'Tipo': item.type,
        'Malha': item.malha,
        'Fio': item.fio,
        'Largura': item.largura,
        'Material': item.material,
        'Quantidade (m²)': Number(item.quantity) || 0,
        'Giro Atual': item.currentTurnover === Infinity ? 'Inf' : Number(item.currentTurnover),
        'Status Atual': item.currentStatus,
        'Giro Futuro': item.futureTurnover === Infinity ? 'Inf' : Number(item.futureTurnover),
        'Status Futuro': item.futureStatus
      }));

      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Programação de Compra');
      addDataToSheet(ws, excelData);
      
      await saveWorkbook(wb, `Compra_${format(new Date(order.createdAt), 'yyyyMMdd_HHmm')}.xlsx`);

      clearCart();
      onClose();
      navigate('/history');
      
    } catch (err: any) {
      console.error(err);
      setError('Erro ao salvar o pedido.');
    } finally {
      setLoading(false);
    }
  };

  if (cartItems.length === 0) {
    return (
      <div className="fixed inset-0 z-[100] overflow-y-auto bg-slate-900/40 dark:bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-md w-full p-8 text-center border border-slate-100 dark:border-slate-700"
        >
          <div className="mx-auto flex items-center justify-center h-16 w-16 rounded-full bg-slate-50 dark:bg-slate-900/50 mb-6">
            <ShoppingCart className="h-8 w-8 text-slate-400 dark:text-slate-500" />
          </div>
          <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2 tracking-tight">Carrinho Vazio</h3>
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-8">
            Você ainda não adicionou nenhum item ao lote de compras.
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
        className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-5xl w-full max-h-[90vh] flex flex-col border border-slate-100 dark:border-slate-700"
      >
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center bg-white dark:bg-slate-800 rounded-t-2xl">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-50 dark:bg-blue-900/30 rounded-lg">
              <ShoppingCart className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">Lote de Compras ({cartItems.length})</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 p-2 hover:bg-slate-50 dark:hover:bg-slate-700/50 rounded-xl transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50 dark:bg-slate-900/50">
          {error && (
            <div className="mb-6 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 px-4 py-3 rounded-xl flex items-center gap-3">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <p className="text-sm font-medium">{error}</p>
            </div>
          )}

          <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
                <thead className="bg-slate-50 dark:bg-slate-800/50">
                  <tr>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Item</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Código</th>
                    <th scope="col" className="px-6 py-3 text-right text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Qtd (m²)</th>
                    <th scope="col" className="px-6 py-3 text-center text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Ações</th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-slate-800 divide-y divide-slate-200 dark:divide-slate-700">
                  {cartItems.map((item, index) => (
                    <tr key={index} className="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-bold text-slate-900 dark:text-white">{item.itemDescription}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{item.type} • {item.material}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-200">
                          {item.code}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium text-slate-900 dark:text-white">
                        {item.quantity.toLocaleString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-center">
                        <button
                          onClick={() => removeFromCart(index)}
                          className="text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
                          title="Remover item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-b-2xl flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="flex flex-col">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">Quantidade Total</span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900 dark:text-white">
                {cartItems.reduce((sum, item) => sum + item.quantity, 0).toLocaleString()} m²
              </span>
            </div>
          </div>
          
          <div className="flex gap-3 w-full sm:w-auto">
            <button
              onClick={onClose}
              className="flex-1 sm:flex-none px-6 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl shadow-sm text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/50 focus:outline-none transition-colors"
            >
              Continuar Comprando
            </button>
            <button
              onClick={handleCheckout}
              disabled={loading}
              className="flex-1 sm:flex-none inline-flex justify-center px-6 py-2.5 border border-transparent rounded-xl shadow-sm text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? 'Gerando...' : 'Fechar Pedido e Gerar PDF/Excel'}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
