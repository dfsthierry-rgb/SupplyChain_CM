import React, { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload as UploadIcon, FileSpreadsheet, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { parseFile, processProducts, consolidateProducts } from '../utils/dataProcessing';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { doc, setDoc, writeBatch, collection } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid';
import { motion } from 'motion/react';

export const Upload: React.FC = () => {
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  
  const { settings, setCurrentProducts, setConsolidatedProducts } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const onDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const droppedFile = e.dataTransfer.files[0];
      validateAndSetFile(droppedFile);
    }
  }, []);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      validateAndSetFile(e.target.files[0]);
    }
  };

  const validateAndSetFile = (selectedFile: File) => {
    setError(null);
    setSuccess(false);
    
    const validTypes = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
      'text/csv', // .csv
      'application/vnd.ms-excel' // .xls
    ];
    
    if (!validTypes.includes(selectedFile.type) && !selectedFile.name.endsWith('.csv') && !selectedFile.name.endsWith('.xlsx')) {
      setError('Por favor, selecione um arquivo .xlsx ou .csv válido.');
      setFile(null);
      return;
    }
    
    setFile(selectedFile);
  };

  const handleProcess = async () => {
    if (!file || !settings || !user) return;
    
    setLoading(true);
    setError(null);
    
    try {
      const rawData = await parseFile(file);
      
      if (rawData.length === 0) {
        throw new Error('O arquivo está vazio ou não pôde ser lido.');
      }
      
      // Basic validation of required columns
      const firstRow = rawData[0];
      const requiredColumnsGroups = [
        ['TIPO'],
        ['ITEM', 'Item'],
        ['CÓDIGO', 'Código'],
        ['MATERIAL'],
        ['MALHA', 'Malha'],
        ['FIO', 'Fio'],
        ['LARGURA', 'Largura'],
        ['ESTOQUE', 'Estoque']
      ];
      
      const missingGroups = requiredColumnsGroups.filter(
        group => !group.some(col => col in firstRow)
      );
      
      if (missingGroups.length > 0) {
        const missingLabels = missingGroups.map(g => g[0]);
        throw new Error(`Colunas obrigatórias ausentes: ${missingLabels.join(', ')}`);
      }

      const datasetId = uuidv4();
      const products = processProducts(rawData, datasetId);
      const consolidated = consolidateProducts(products, settings);
      
      const batch = writeBatch(db);
      
      const CHUNK_SIZE = 500;
      const chunks = [];
      for (let i = 0; i < products.length; i += CHUNK_SIZE) {
        chunks.push(products.slice(i, i + CHUNK_SIZE));
      }

      // Save metadata to Firestore
      const datasetRef = doc(db, 'datasets', 'latest');
      batch.set(datasetRef, {
        id: datasetId,
        userId: user.uid,
        createdAt: new Date().toISOString(),
        fileName: file.name,
        rowCount: products.length,
        chunksCount: chunks.length
      });

      chunks.forEach((chunk, index) => {
        batch.set(doc(db, 'datasetChunks', `latest_${index}`), {
          index,
          data: JSON.stringify(chunk)
        });
      });

      await batch.commit().catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `datasets/latest`);
      });

      // Update context
      setCurrentProducts(products);
      setConsolidatedProducts(consolidated);
      
      setSuccess(true);
      setTimeout(() => {
        navigate('/');
      }, 1500);
      
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Erro ao processar o arquivo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-4xl mx-auto space-y-8"
    >
      <div>
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight">Upload de Planilha</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 font-medium">
          Faça o upload da sua planilha de estoque e consumo para análise.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 p-8">
        <div 
          className={`border-2 border-dashed rounded-2xl p-12 text-center transition-all duration-200 ease-in-out ${
            isDragging ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' : 'border-slate-300 dark:border-slate-600 hover:border-slate-400 dark:hover:border-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700/50'
          }`}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
        >
          <div className={`mx-auto w-16 h-16 mb-4 rounded-full flex items-center justify-center transition-colors ${isDragging ? 'bg-blue-100 dark:bg-blue-900/40' : 'bg-slate-100 dark:bg-slate-700'}`}>
            <UploadIcon className={`w-8 h-8 ${isDragging ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'}`} />
          </div>
          
          <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1">
            Arraste e solte sua planilha aqui
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 font-medium">
            Suporta arquivos .xlsx e .csv
          </p>
          
          <div className="relative inline-block">
            <input 
              type="file" 
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              accept=".xlsx, .csv"
              onChange={onFileChange}
            />
            <button className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-300 px-6 py-2.5 rounded-xl text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-sm">
              Ou selecione um arquivo
            </button>
          </div>
        </div>

        {file && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="mt-6 bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 flex items-center justify-between border border-slate-200 dark:border-slate-700"
          >
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="w-8 h-8 text-blue-600 dark:text-blue-400" />
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">{file.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
              </div>
            </div>
            <button 
              onClick={() => setFile(null)}
              className="text-sm text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 font-medium px-3 py-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
            >
              Remover
            </button>
          </motion.div>
        )}

        {error && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-6 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-xl p-4 flex items-start gap-3"
          >
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-red-700 dark:text-red-200">
              <p className="font-bold">Erro ao processar arquivo</p>
              <p className="mt-1 font-medium">{error}</p>
            </div>
          </motion.div>
        )}

        {success && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-6 bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 rounded-xl p-4 flex items-center gap-3"
          >
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
            <p className="text-sm font-bold text-emerald-800 dark:text-emerald-200">
              Arquivo processado com sucesso! Redirecionando para o dashboard...
            </p>
          </motion.div>
        )}

        <div className="mt-8 flex justify-end">
          <button
            onClick={handleProcess}
            disabled={!file || loading || success}
            className={`flex items-center gap-2 px-6 py-3 rounded-xl font-medium transition-all shadow-md ${
              !file || loading || success
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed shadow-none'
                : 'bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-700 hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0'
            }`}
          >
            {loading ? (
              <>
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                Processando...
              </>
            ) : (
              'Analisar Dados'
            )}
          </button>
        </div>
      </div>
    </motion.div>
  );
};
