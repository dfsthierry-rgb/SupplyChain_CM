import React, { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { X, Upload, AlertCircle, CheckCircle, FileSpreadsheet } from 'lucide-react';
import * as XLSX from 'xlsx';
import { useApp } from '../contexts/AppContext';

interface ImportPurchaseModalProps {
  onClose: () => void;
}

export const ImportPurchaseModal: React.FC<ImportPurchaseModalProps> = ({ onClose }) => {
  const { consolidatedProducts, settings, addToCart } = useApp();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setError(null);
    setSuccess(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        
        let allItems: any[] = [];
        
        // Read all sheets
        wb.SheetNames.forEach(sheetName => {
          const ws = wb.Sheets[sheetName];
          const data = XLSX.utils.sheet_to_json(ws);
          allItems = [...allItems, ...data];
        });

        if (allItems.length === 0) {
          throw new Error('O arquivo está vazio ou não possui dados válidos.');
        }

        const itemsToAdd: any[] = [];
        let itemsFound = 0;

        allItems.forEach(row => {
          // Parse quantity (try 'Sugestão de Compra', 'Quantidade', or 'Comprar')
          const qtyField = row['Sugestão de Compra'] || row['Quantidade'] || row['Comprar'];
          const quantity = Number(qtyField);

          if (!isNaN(quantity) && quantity > 0) {
            itemsFound++;
            
            let cleanItem = String(row['Item'] || '').replace('↳', '').trim();
            let cleanCode = String(row['Código'] || '').replace('↳', '').trim();
            
            // Try to find the product in consolidated products to get usdM2 and other info
            let matchedProduct = consolidatedProducts.find(p => 
              p.item === cleanItem || 
              (p.originalProducts && p.originalProducts.some(op => op.codigo === cleanCode))
            );

            let usdM2 = 0;
            let currentTurnover = 0;
            let currentStatus = 'Normal';
            let futureTurnover = 0;
            let futureStatus = 'Normal';
            let largura = '';

            if (matchedProduct) {
              usdM2 = matchedProduct.usdM2;
              currentTurnover = matchedProduct.giroEstoqueMensalAtual;
              currentStatus = matchedProduct.statusEstoqueAtual;
              largura = matchedProduct.largura;
              
              const totalEstoque = matchedProduct.estoque + matchedProduct.emTransito + matchedProduct.emProducao;
              if (matchedProduct.consumoMedioMensal > 0) {
                futureTurnover = (totalEstoque + quantity) / matchedProduct.consumoMedioMensal;
                
                if (settings) {
                  if (futureTurnover < settings.thresholdCritical) futureStatus = 'Crítico';
                  else if (futureTurnover < settings.thresholdAttention) futureStatus = 'Atenção';
                  else if (futureTurnover < settings.thresholdNormal) futureStatus = 'Normal';
                  else futureStatus = 'Excesso';
                }
              } else {
                futureTurnover = Infinity;
              }
            }

            itemsToAdd.push({
              itemDescription: cleanItem,
              type: String(row['Tipo'] || 'N/A'),
              code: cleanCode,
              malha: String(row['Malha'] || ''),
              fio: String(row['Fio'] || ''),
              largura: largura,
              material: String(row['Material'] || ''),
              quantity: quantity,
              unitPriceUsd: usdM2,
              totalUsd: quantity * usdM2,
              totalBrl: quantity * usdM2 * (settings?.exchangeRate || 5),
              currentTurnover: currentTurnover,
              currentStatus: currentStatus,
              futureTurnover: futureTurnover,
              futureStatus: futureStatus
            });
          }
        });

        if (itemsToAdd.length === 0) {
          throw new Error('Nenhum item com "Sugestão de Compra" > 0 foi encontrado na planilha.');
        }

        addToCart(itemsToAdd);
        setSuccess(`${itemsToAdd.length} itens adicionados ao carrinho de compras com sucesso!`);
        
        setTimeout(() => {
          onClose();
        }, 2000);

      } catch (err: any) {
        console.error(err);
        setError(err.message || 'Erro ao processar o arquivo. Verifique o formato.');
      } finally {
        setLoading(false);
      }
    };
    
    reader.onerror = () => {
      setError('Erro ao ler o arquivo.');
      setLoading(false);
    };
    
    reader.readAsBinaryString(file);
  };

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-slate-900/40 dark:bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-lg w-full flex flex-col border border-slate-100 dark:border-slate-700"
      >
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-50 dark:bg-blue-900/30 rounded-lg">
              <FileSpreadsheet className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">Importar Planilha</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="p-6">
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
            Faça upload do relatório Excel previamente gerado e preenchido. O sistema lerá os itens com quantidade maior que zero na coluna <strong>Sugestão de Compra</strong> e os adicionará ao lote de compras.
          </p>

          {error && (
            <div className="mb-6 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 px-4 py-3 rounded-xl flex items-start gap-3">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <p className="text-sm font-medium">{error}</p>
            </div>
          )}

          {success && (
            <div className="mb-6 bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-400 px-4 py-3 rounded-xl flex items-start gap-3">
              <CheckCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <p className="text-sm font-medium">{success}</p>
            </div>
          )}

          <div 
            onClick={() => !loading && fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
              loading 
                ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 cursor-not-allowed' 
                : 'border-blue-200 dark:border-blue-800/50 hover:bg-blue-50 dark:hover:bg-blue-900/20 hover:border-blue-300 dark:hover:border-blue-700'
            }`}
          >
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleFileUpload} 
              accept=".xlsx,.xls" 
              className="hidden" 
              disabled={loading}
            />
            <div className="mx-auto w-12 h-12 bg-blue-100 dark:bg-blue-900/50 rounded-full flex items-center justify-center mb-4">
              <Upload className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            </div>
            <p className="text-base font-medium text-slate-900 dark:text-white mb-1">
              {loading ? 'Processando arquivo...' : 'Clique para selecionar a planilha'}
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Suporta arquivos .xlsx e .xls
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
