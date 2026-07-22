import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, query, where, orderBy, getDocs, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { PurchaseOrder } from '../types';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { FileText, Download, FileSpreadsheet, Eye, X, Edit2, Trash2, AlertTriangle } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { EditPurchaseModal } from '../components/EditPurchaseModal';
import { motion, AnimatePresence } from 'motion/react';

export const History: React.FC = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrder | null>(null);
  const [editingOrder, setEditingOrder] = useState<PurchaseOrder | null>(null);
  const [deletingOrder, setDeletingOrder] = useState<PurchaseOrder | null>(null);

  const fetchOrders = async () => {
    if (!user) return;
    try {
      const q = query(
        collection(db, 'purchaseOrders'),
        orderBy('createdAt', 'desc')
      );
      const snapshot = await getDocs(q);
      const fetchedOrders = snapshot.docs.map(doc => doc.data() as PurchaseOrder);
      setOrders(fetchedOrders);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'purchaseOrders');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingOrder) return;
    try {
      await deleteDoc(doc(db, 'purchaseOrders', deletingOrder.id));
      setOrders(prev => prev.filter(o => o.id !== deletingOrder.id));
      setDeletingOrder(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `purchaseOrders/${deletingOrder.id}`);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, [user]);

  const generatePDF = (order: PurchaseOrder) => {
    const doc = new jsPDF();
    
    // Header
    doc.setFontSize(20);
    doc.text('Relatório de Programação de Compra', 14, 22);
    
    doc.setFontSize(10);
    doc.text(`ID: ${order.id}`, 14, 30);
    doc.text(`Data: ${format(new Date(order.createdAt), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}`, 14, 35);
    doc.text(`Usuário: ${order.userName}`, 14, 40);
    
    // Summary
    doc.setFontSize(12);
    doc.text('Resumo Executivo', 14, 50);
    doc.setFontSize(10);
    doc.text(`Total de Itens: ${order.items.length}`, 14, 57);
    doc.text(`Valor Total Estimado (USD): $ ${order.totalUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 14, 62);
    doc.text(`Valor Total Estimado (BRL): R$ ${order.totalBrl.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 14, 67);

    // Table
    const tableData = order.items.map(item => [
      item.itemDescription,
      item.code,
      item.type,
      `${item.malha} / ${item.fio} / ${item.largura}`,
      item.material,
      Number(item.quantity).toLocaleString('pt-BR'),
      `$ ${item.unitPriceUsd.toFixed(2)}`,
      `$ ${item.totalUsd.toFixed(2)}`
    ]);

    autoTable(doc, {
      startY: 75,
      head: [['Item', 'Código', 'Tipo', 'M/F/L', 'Material', 'Qtd (m²)', 'USD/m²', 'Total USD']],
      body: tableData,
      theme: 'grid',
      styles: { fontSize: 8 },
      headStyles: { fillColor: [15, 23, 42] } // slate-900
    });

    doc.save(`Compra_${format(new Date(order.createdAt), 'yyyyMMdd_HHmm')}.pdf`);
  };

  const generateExcel = (order: PurchaseOrder) => {
    const worksheetData = order.items.map(item => ({
      'Item': item.itemDescription,
      'Código SILÓGICA': item.code,
      'Tipo': item.type,
      'Malha': item.malha,
      'Fio': item.fio,
      'Largura': item.largura,
      'Material': item.material,
      'Quantidade (m²)': Number(item.quantity) || 0,
      'Valor Unitário (USD)': Number(item.unitPriceUsd) || 0,
      'Valor Total (USD)': Number(item.totalUsd) || 0,
      'Valor Total (BRL)': Number(item.totalBrl) || 0,
      'Giro Atual (meses)': item.currentTurnover === Infinity ? 'Inf' : Number(item.currentTurnover),
      'Status Atual': item.currentStatus,
      'Giro Futuro (meses)': item.futureTurnover === Infinity ? 'Inf' : Number(item.futureTurnover),
      'Status Futuro': item.futureStatus
    }));

    const worksheet = XLSX.utils.json_to_sheet(worksheetData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Programação');
    
    XLSX.writeFile(workbook, `Compra_${format(new Date(order.createdAt), 'yyyyMMdd_HHmm')}.xlsx`);
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-900"></div>
      </div>
    );
  }

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.05 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 10 },
    show: { opacity: 1, y: 0, transition: { type: "tween", duration: 0.2, ease: "easeOut" } }
  };

  return (
    <motion.div 
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="max-w-6xl mx-auto space-y-8"
    >
      <motion.div variants={itemVariants}>
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight">Histórico de Compras</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 font-medium">
          Visualize e exporte as programações de compras realizadas.
        </p>
      </motion.div>

      {orders.length === 0 ? (
        <motion.div variants={itemVariants} className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 p-12 text-center">
          <div className="w-20 h-20 bg-slate-50 dark:bg-slate-900/50 rounded-full flex items-center justify-center mx-auto mb-6">
            <FileText className="w-10 h-10 text-slate-300 dark:text-slate-600" />
          </div>
          <h3 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">Nenhum histórico encontrado</h3>
          <p className="text-slate-500 dark:text-slate-400 mt-2 font-medium">Você ainda não programou nenhuma compra.</p>
        </motion.div>
      ) : (
        <motion.div variants={itemVariants} className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
              <thead className="bg-slate-50/80 dark:bg-slate-900/80 backdrop-blur-sm">
                <tr>
                  <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Data</th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Itens</th>
                  <th className="px-6 py-4 text-right text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total (USD)</th>
                  <th className="px-6 py-4 text-right text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total (BRL)</th>
                  <th className="px-6 py-4 text-center text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-4 text-right text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Ações</th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-slate-800 divide-y divide-slate-100 dark:divide-slate-700/50">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/50 transition-colors group">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {format(new Date(order.createdAt), "dd/MM/yyyy", { locale: ptBR })}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                        {format(new Date(order.createdAt), "HH:mm", { locale: ptBR })}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-700 dark:text-slate-300">
                      {order.items.length} itens
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900 dark:text-white text-right font-bold">
                      $ {order.totalUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500 dark:text-slate-400 text-right font-medium">
                      R$ {order.totalBrl.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${
                        order.status === 'programmed' ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800' :
                        order.status === 'edited' ? 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800' :
                        'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}>
                        {order.status === 'programmed' ? 'Programada' : order.status === 'edited' ? 'Editada' : order.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex items-center justify-end gap-3 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                        <button 
                          onClick={() => setSelectedOrder(order)}
                          className="text-slate-400 dark:text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors p-1.5 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg"
                          title="Visualizar Detalhes"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button 
                          onClick={() => generatePDF(order)}
                          className="text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 transition-colors p-1.5 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg"
                          title="Baixar PDF"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        <button 
                          onClick={() => generateExcel(order)}
                          className="text-slate-400 dark:text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors p-1.5 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 rounded-lg"
                          title="Baixar Excel"
                        >
                          <FileSpreadsheet className="w-4 h-4" />
                        </button>
                        {order.status !== 'edited' && order.status !== 'cancelled' && (
                          <button 
                            onClick={() => setEditingOrder(order)}
                            className="text-slate-400 dark:text-slate-500 hover:text-amber-600 dark:hover:text-amber-400 transition-colors p-1.5 hover:bg-amber-50 dark:hover:bg-amber-900/30 rounded-lg"
                            title="Editar Programação"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                        <button 
                          onClick={() => setDeletingOrder(order)}
                          className="text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 transition-colors p-1.5 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg"
                          title="Excluir Compra"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>
      )}

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deletingOrder && (
          <div className="fixed inset-0 z-[60] overflow-y-auto bg-slate-900/40 dark:bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-md w-full p-6 text-center border border-slate-100 dark:border-slate-700"
            >
              <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertTriangle className="w-8 h-8 text-red-600 dark:text-red-400" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Excluir Programação</h3>
              <p className="text-slate-500 dark:text-slate-400 mb-6">
                Tem certeza que deseja excluir a programação <strong>{format(new Date(deletingOrder.createdAt), "dd/MM/yyyy 'às' HH:mm")}</strong>? Esta ação não pode ser desfeita.
              </p>
              <div className="flex gap-3 justify-center">
                <button
                  onClick={() => setDeletingOrder(null)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-300 font-medium hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDelete}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl transition-colors shadow-sm"
                >
                  Sim, Excluir
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Details Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/40 dark:bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-5xl w-full max-h-[90vh] flex flex-col border border-slate-100 dark:border-slate-700"
          >
            <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center bg-white dark:bg-slate-800 rounded-t-2xl">
              <div>
                <h3 className="text-xl font-bold text-slate-900 tracking-tight">Detalhes da Compra</h3>
                <p className="text-xs text-slate-500 mt-1 font-medium bg-slate-50 inline-block px-2 py-1 rounded-md">
                  ID: {selectedOrder.id} | Programado em {format(new Date(selectedOrder.createdAt), "dd/MM/yyyy 'às' HH:mm")}
                </p>
              </div>
              <button onClick={() => setSelectedOrder(null)} className="text-slate-400 hover:text-slate-600 p-2 hover:bg-slate-50 rounded-xl transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6">
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-4 py-3 text-left font-bold text-slate-500 uppercase text-xs tracking-wider">Item</th>
                      <th className="px-4 py-3 text-left font-bold text-slate-500 uppercase text-xs tracking-wider">Código</th>
                      <th className="px-4 py-3 text-left font-bold text-slate-500 uppercase text-xs tracking-wider">Specs</th>
                      <th className="px-4 py-3 text-right font-bold text-slate-500 uppercase text-xs tracking-wider">Qtd (m²)</th>
                      <th className="px-4 py-3 text-right font-bold text-slate-500 uppercase text-xs tracking-wider">USD/m²</th>
                      <th className="px-4 py-3 text-right font-bold text-slate-500 uppercase text-xs tracking-wider">Total USD</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {selectedOrder.items.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3 text-slate-900 font-medium">{item.itemDescription}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-500">{item.code}</td>
                        <td className="px-4 py-3 text-slate-500 text-xs">
                          M:{item.malha} F:{item.fio} L:{item.largura}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-slate-900">{item.quantity}</td>
                        <td className="px-4 py-3 text-right text-slate-500 font-medium">$ {item.unitPriceUsd.toFixed(2)}</td>
                        <td className="px-4 py-3 text-right font-bold text-slate-900">$ {item.totalUsd.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-50 font-bold">
                    <tr>
                      <td colSpan={5} className="px-4 py-4 text-right text-slate-900">Total Geral:</td>
                      <td className="px-4 py-4 text-right text-slate-900 text-lg">$ {selectedOrder.totalUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
            
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 rounded-b-2xl flex justify-end gap-3">
              <button
                onClick={() => generatePDF(selectedOrder)}
                className="inline-flex items-center gap-2 px-4 py-2 border border-slate-200 rounded-xl shadow-sm text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 transition-colors"
              >
                <FileText className="w-4 h-4" />
                Baixar PDF
              </button>
              <button
                onClick={() => generateExcel(selectedOrder)}
                className="inline-flex items-center gap-2 px-4 py-2 border border-slate-200 rounded-xl shadow-sm text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Baixar Excel
              </button>
              <button
                onClick={() => setSelectedOrder(null)}
                className="inline-flex justify-center px-6 py-2 border border-transparent rounded-xl shadow-sm text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 transition-colors"
              >
                Fechar
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
};
