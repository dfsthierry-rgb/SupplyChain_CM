import React, { useState, useMemo } from 'react';
import { useApp } from '../contexts/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { 
  BarChart3, AlertTriangle, CheckCircle, Package, 
  ShoppingCart, Filter, Search, ChevronDown, ChevronUp,
  ArrowRightLeft, X
} from 'lucide-react';
import { Treemap, ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { ConsolidatedProduct, Product } from '../types';
import { ProgramPurchaseModal } from '../components/ProgramPurchaseModal';
import { CartModal } from '../components/CartModal';
import { motion } from 'motion/react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const STATUS_COLORS = {
  'Crítico': 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800',
  'Atenção': 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800',
  'Normal': 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
  'Excesso': 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800',
};

const STATUS_CHART_COLORS = {
  'Crítico': '#ef4444',
  'Atenção': '#f59e0b',
  'Normal': '#10b981',
  'Excesso': '#3b82f6',
};

// Custom Treemap Content
const CustomizedContent = (props: any) => {
  const { root, depth, x, y, width, height, index, name, value } = props;
  if (!root || !root.children) return null;
  const total = root.children.reduce((sum: number, child: any) => sum + (child.value || 0), 0);
  const percent = total > 0 ? ((value / total) * 100).toFixed(1) : '0.0';

  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        style={{
          fill: STATUS_CHART_COLORS[name as keyof typeof STATUS_CHART_COLORS] || '#ccc',
          stroke: '#fff',
          strokeWidth: 2,
          strokeOpacity: 1,
        }}
      />
      {width > 50 && height > 30 && (
        <text x={x + width / 2} y={y + height / 2} textAnchor="middle" fill="#fff" fontSize={14} fontWeight="bold">
          {name}
        </text>
      )}
      {width > 50 && height > 50 && (
        <text x={x + width / 2} y={y + height / 2 + 18} textAnchor="middle" fill="#fff" fontSize={12} opacity={0.9}>
          {value} ({percent}%)
        </text>
      )}
    </g>
  );
};

// Custom Tooltip for Treemap
const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 rounded-xl shadow-lg">
        <p className="font-bold text-slate-900 dark:text-white">{payload[0].payload.name}</p>
        <p className="text-slate-600 dark:text-slate-300">Quantidade: <span className="font-semibold">{payload[0].value}</span></p>
      </div>
    );
  }
  return null;
};

export const Dashboard: React.FC = () => {
  const { consolidatedProducts, currentProducts, updateConsolidatedProductQuantity, settings, cartItems, isDataLoaded } = useApp();
  const navigate = useNavigate();
  
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('Todos');
  const [statusFuturoFilter, setStatusFuturoFilter] = useState<string>('Todos');
  const [tipoFilter, setTipoFilter] = useState<string>('Ambos');
  const [itemFilter, setItemFilter] = useState<string>('Todos');
  const [malhaFilter, setMalhaFilter] = useState<string>('Todos');
  const [fioFilter, setFioFilter] = useState<string>('Todos');
  const [materialFilter, setMaterialFilter] = useState<string>('Todos');
  const [sortConfig, setSortConfig] = useState<{ key: keyof ConsolidatedProduct; direction: 'asc' | 'desc' } | null>(null);
  
  // Programming Modal state
  const [isProgramModalOpen, setIsProgramModalOpen] = useState(false);
  const [isCartModalOpen, setIsCartModalOpen] = useState(false);

  // Expandable rows state
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  
  // Selected for purchase
  const [selectedForPurchase, setSelectedForPurchase] = useState<Set<string>>(new Set());

  const toggleRow = (id: string) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedRows(newExpanded);
  };

  const togglePurchaseSelection = (id: string) => {
    const newSelected = new Set(selectedForPurchase);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedForPurchase(newSelected);
  };

  const selectAllForPurchase = () => {
    if (selectedForPurchase.size === filteredProducts.length) {
      setSelectedForPurchase(new Set());
    } else {
      setSelectedForPurchase(new Set(filteredProducts.map(p => p.id)));
    }
  };

  const selectSuggestedForPurchase = () => {
    const suggestedIds = filteredProducts
      .filter(p => p.quantidadeSugeridaCompra > 0)
      .map(p => p.id);
    setSelectedForPurchase(new Set(suggestedIds));
  };

  const getTransitStages = (product: ConsolidatedProduct) => {
    const stages = new Set<string>();
    product.originalProducts.forEach(op => {
      if (op.cotacao) stages.add('Cotação');
      if (op.po) stages.add('PO');
      if (op.producao) stages.add('Produção');
      if (op.aguardando) stages.add('Aguardando');
      if (op.notaFiscal) stages.add('Nota Fiscal');
      if (op.container) stages.add('Container');
      if (op.embarcado) stages.add('Embarcado');
      if (op.transbordo) stages.add('Transbordo');
      if (op.atracado) stages.add('Atracado');
      if (op.liberado) stages.add('Liberado');
    });
    return Array.from(stages).join(', ');
  };

  if (!isDataLoaded) {
    return (
      <div className="flex items-center justify-center h-full min-h-[60vh]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!consolidatedProducts || consolidatedProducts.length === 0) {
    return (
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex flex-col items-center justify-center h-full min-h-[60vh]"
      >
        <div className="w-24 h-24 bg-white rounded-full flex items-center justify-center mb-6 shadow-sm border border-slate-100">
          <Package className="w-10 h-10 text-slate-300" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900 mb-2 tracking-tight">Nenhum dado disponível</h2>
        <p className="text-slate-500 mb-8 text-center max-w-md">
          Faça o upload de uma planilha para visualizar a análise de estoque e sugestões de compra.
        </p>
        <button
          onClick={() => navigate('/upload')}
          className="bg-slate-900 text-white px-6 py-3 rounded-xl font-medium hover:bg-slate-800 transition-all shadow-md hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0"
        >
          Ir para Upload
        </button>
      </motion.div>
    );
  }

  // KPIs
  const totalLoadedItems = currentProducts.length;
  const totalConsolidatedItems = consolidatedProducts.length;

  // Filtering and Sorting
  const filteredProducts = useMemo(() => {
    let result = consolidatedProducts;
    
    if (statusFilter !== 'Todos') {
      result = result.filter(p => p.statusEstoqueAtual === statusFilter);
    }

    if (statusFuturoFilter !== 'Todos') {
      result = result.filter(p => p.statusEstoqueFuturo === statusFuturoFilter);
    }
    
    if (tipoFilter !== 'Ambos') {
      result = result.filter(p => 
        p.tipo.toUpperCase().includes(tipoFilter.toUpperCase()) ||
        p.originalProducts.some(op => op.tipo.toUpperCase().includes(tipoFilter.toUpperCase()))
      );
    }
    
    if (itemFilter !== 'Todos') {
      result = result.filter(p => p.item === itemFilter);
    }

    if (malhaFilter !== 'Todos') {
      result = result.filter(p => p.malha === malhaFilter);
    }

    if (fioFilter !== 'Todos') {
      result = result.filter(p => p.fio === fioFilter);
    }

    if (materialFilter !== 'Todos') {
      result = result.filter(p => p.material === materialFilter);
    }

    if (searchTerm) {
      const lowerTerm = searchTerm.toLowerCase();
      result = result.filter(p => 
        p.item.toLowerCase().includes(lowerTerm) ||
        p.malha.toLowerCase().includes(lowerTerm) ||
        p.fio.toLowerCase().includes(lowerTerm) ||
        p.material.toLowerCase().includes(lowerTerm) ||
        p.originalProducts.some(op => op.codigo.toLowerCase().includes(lowerTerm))
      );
    }
    
    if (sortConfig) {
      result = [...result].sort((a, b) => {
        const aValue = a[sortConfig.key];
        const bValue = b[sortConfig.key];
        
        if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }
    
    return result;
  }, [consolidatedProducts, statusFilter, statusFuturoFilter, tipoFilter, itemFilter, malhaFilter, fioFilter, materialFilter, searchTerm, sortConfig]);

  // Dynamic filter options based on current filtered results (or consolidated to always show all options)
  // We'll use consolidatedProducts to show all available options, but you could also use filteredProducts to narrow down.
  const filterOptions = useMemo(() => {
    const items = new Set<string>();
    const malhas = new Set<string>();
    const fios = new Set<string>();
    const materiais = new Set<string>();

    consolidatedProducts.forEach(p => {
      if (p.item) items.add(p.item);
      if (p.malha) malhas.add(p.malha);
      if (p.fio) fios.add(p.fio);
      if (p.material) materiais.add(p.material);
    });

    return {
      items: Array.from(items).sort(),
      malhas: Array.from(malhas).sort(),
      fios: Array.from(fios).sort(),
      materiais: Array.from(materiais).sort(),
    };
  }, [consolidatedProducts]);

  const itemsCritico = filteredProducts.filter(p => p.statusEstoqueAtual === 'Crítico').length;
  const itemsAtencao = filteredProducts.filter(p => p.statusEstoqueAtual === 'Atenção').length;
  
  const chartData = [
    { name: 'Crítico', value: itemsCritico },
    { name: 'Atenção', value: itemsAtencao },
    { name: 'Normal', value: filteredProducts.filter(p => p.statusEstoqueAtual === 'Normal').length },
    { name: 'Excesso', value: filteredProducts.filter(p => p.statusEstoqueAtual === 'Excesso').length },
  ].filter(d => d.value > 0);

  const handleSort = (key: keyof ConsolidatedProduct) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const formatCurrency = (value: number, currency: 'USD' | 'BRL') => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(value);
  };

  const handleQuantityChange = (id: string, value: string) => {
    const numValue = parseFloat(value);
    if (!isNaN(numValue) && numValue >= 0) {
      updateConsolidatedProductQuantity(id, numValue);
    }
  };

  const generatePDF = () => {
    const doc = new jsPDF('landscape');
    
    doc.setFontSize(16);
    doc.text('Relatório de Estoque e Compras', 14, 15);
    
    doc.setFontSize(10);
    doc.text(`Gerado em: ${format(new Date(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}`, 14, 22);

    const tableColumn = ["Item", "Tipo", "Malha", "Fio", "Material", "Estoque", "Trânsito", "Etapas Trânsito", "Consumo (M/Mês)", "Giro Atual", "Status Atual", "Sugestão Compra", "Status Futuro"];
    const tableRows = filteredProducts.map(product => [
      product.item,
      product.tipo,
      product.malha,
      product.fio,
      product.material,
      product.estoque.toLocaleString(),
      product.emTransito.toLocaleString(),
      getTransitStages(product),
      product.consumoMedioMensal.toLocaleString(undefined, { maximumFractionDigits: 0 }),
      product.giroEstoqueMensalAtual === Infinity ? '∞' : product.giroEstoqueMensalAtual.toFixed(1),
      product.statusEstoqueAtual,
      Math.round(product.quantidadeSugeridaCompra).toLocaleString(),
      product.statusEstoqueFuturo
    ]);

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: 30,
      styles: { fontSize: 7 },
      headStyles: { fillColor: [37, 99, 235] }, // blue-600
    });

    doc.save(`relatorio_estoque_${format(new Date(), 'yyyy-MM-dd_HHmm')}.pdf`);
  };

  const generateExcel = () => {
    const data = filteredProducts.map(product => ({
      'Item': product.item,
      'Tipo': product.tipo,
      'Malha': product.malha,
      'Fio': product.fio,
      'Material': product.material,
      'Estoque': product.estoque,
      'Trânsito': product.emTransito,
      'Etapas Trânsito': getTransitStages(product),
      'Consumo Médio Mensal': product.consumoMedioMensal,
      'Giro Estoque Atual': product.giroEstoqueMensalAtual === Infinity ? 'Infinito' : product.giroEstoqueMensalAtual,
      'Status Atual': product.statusEstoqueAtual,
      'Sugestão de Compra': Math.round(product.quantidadeSugeridaCompra),
      'Status Futuro': product.statusEstoqueFuturo
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Estoque");
    XLSX.writeFile(wb, `relatorio_estoque_${format(new Date(), 'yyyy-MM-dd_HHmm')}.xlsx`);
  };

  const alternativesMap = useMemo(() => {
    const map = new Map<string, { similar: Product[], differentMaterial: Product[] }>();
    
    consolidatedProducts.forEach(product => {
      if (product.isSpecialGroup) {
        map.set(product.id, { similar: [], differentMaterial: [] });
        return;
      }

      const malhaNum = parseFloat(product.malha.replace(',', '.'));
      const fioNum = parseFloat(product.fio.replace(',', '.'));
      
      const hasRelativo = product.originalProducts.some(p => p.relativo);
      const relativoValue = hasRelativo ? product.originalProducts.find(p => p.relativo)?.relativo : null;

      const similar = currentProducts.filter(p => {
        if (relativoValue && p.relativo === relativoValue) {
          return p.malha !== product.malha || p.fio !== product.fio || p.largura !== product.largura || p.material !== product.material;
        }

        if (!relativoValue) {
          if (p.largura !== product.largura || p.material !== product.material) return false;
          
          const pMalhaNum = parseFloat(p.malha.replace(',', '.'));
          const pFioNum = parseFloat(p.fio.replace(',', '.'));
          
          const malhaDiff = Math.abs(pMalhaNum - malhaNum);
          const fioDiff = Math.abs(pFioNum - fioNum);
          
          if (malhaDiff === 0 && fioDiff === 0) return false;
          
          return malhaDiff <= 1 && fioDiff <= 0.031;
        }
        return false;
      });

      const differentMaterial = currentProducts.filter(p => {
        return p.malha === product.malha && 
               p.fio === product.fio && 
               p.largura === product.largura && 
               p.material !== product.material;
      });

      map.set(product.id, { similar, differentMaterial });
    });
    
    return map;
  }, [consolidatedProducts, currentProducts]);

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.05 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 10 },
    show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } }
  };

  return (
    <motion.div 
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="space-y-8"
    >
      {/* Header & Actions */}
      <motion.div variants={itemVariants} className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight">Dashboard</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 font-medium">Análise consolidada e sugestões de reposição</p>
        </div>
        <div className="flex gap-3">
          <button 
            onClick={selectSuggestedForPurchase}
            className="flex items-center gap-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 px-4 py-2.5 rounded-xl font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-all shadow-sm"
          >
            Selecionar Sugeridos
          </button>
          <button 
            onClick={() => setIsProgramModalOpen(true)}
            disabled={selectedForPurchase.size === 0}
            className="flex items-center gap-2 bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-900 px-5 py-2.5 rounded-xl font-medium hover:bg-slate-800 dark:hover:bg-amber-400 transition-all shadow-md hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-md"
          >
            <Package className="w-4 h-4" />
            {selectedForPurchase.size > 0 ? `Programar (${selectedForPurchase.size})` : 'Selecione itens'}
          </button>
          <button 
            onClick={() => setIsCartModalOpen(true)}
            className="flex items-center gap-2 bg-blue-600 dark:bg-blue-500 text-white px-5 py-2.5 rounded-xl font-medium hover:bg-blue-700 dark:hover:bg-blue-600 transition-all shadow-md hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0"
          >
            <ShoppingCart className="w-4 h-4" />
            {cartItems.length > 0 ? `Ver Lote (${cartItems.length})` : 'Lote Vazio'}
          </button>
        </div>
      </motion.div>

      {/* KPIs */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Itens Carregados</p>
              <h3 className="text-3xl font-bold text-slate-900 dark:text-white mt-2">{totalLoadedItems}</h3>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-700/50 rounded-xl">
              <Package className="w-6 h-6 text-slate-600 dark:text-slate-400" />
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Itens Consolidados</p>
              <h3 className="text-3xl font-bold text-slate-900 dark:text-white mt-2">{totalConsolidatedItems}</h3>
            </div>
            <div className="p-3 bg-blue-50 dark:bg-blue-500/10 rounded-xl">
              <Package className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            </div>
          </div>
        </div>
        
        <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Estado Crítico</p>
              <h3 className="text-3xl font-bold text-red-600 dark:text-red-400 mt-2">{itemsCritico}</h3>
            </div>
            <div className="p-3 bg-red-50 dark:bg-red-500/10 rounded-xl">
              <AlertTriangle className="w-6 h-6 text-red-600 dark:text-red-400" />
            </div>
          </div>
        </div>
      </motion.div>

      {/* Filters & Charts */}
      <motion.div variants={itemVariants} className="flex flex-col gap-6">
        <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col justify-center">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4 uppercase tracking-wider">Filtros e Busca</h3>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1 relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <Search className="h-5 w-5 text-slate-400" />
                </div>
                <input
                  type="text"
                  placeholder="Busca geral..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="block w-full pl-11 pr-4 py-3 border border-slate-200 dark:border-slate-700 rounded-xl leading-5 bg-slate-50 dark:bg-slate-900/50 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all sm:text-sm font-medium"
                />
              </div>
              <div className="sm:w-48 relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <Filter className="h-5 w-5 text-slate-400" />
                </div>
                <select
                  value={tipoFilter}
                  onChange={(e) => setTipoFilter(e.target.value)}
                  className="block w-full pl-11 pr-10 py-3 border border-slate-200 dark:border-slate-700 rounded-xl leading-5 bg-slate-50 dark:bg-slate-900/50 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all sm:text-sm appearance-none font-medium"
                >
                  <option value="Ambos">Ambos (Tipos)</option>
                  <option value="IMPORTADA">Importada</option>
                  <option value="ZAMPESE">Zampese</option>
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center px-4 pointer-events-none">
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                </div>
              </div>
              <div className="sm:w-48 relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <Filter className="h-5 w-5 text-slate-400" />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="block w-full pl-11 pr-10 py-3 border border-slate-200 dark:border-slate-700 rounded-xl leading-5 bg-slate-50 dark:bg-slate-900/50 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all sm:text-sm appearance-none font-medium"
                >
                  <option value="Todos">Status Atual</option>
                  <option value="Crítico">Crítico</option>
                  <option value="Atenção">Atenção</option>
                  <option value="Normal">Normal</option>
                  <option value="Excesso">Excesso</option>
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center px-4 pointer-events-none">
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                </div>
              </div>
              <div className="sm:w-48 relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <Filter className="h-5 w-5 text-slate-400" />
                </div>
                <select
                  value={statusFuturoFilter}
                  onChange={(e) => setStatusFuturoFilter(e.target.value)}
                  className="block w-full pl-11 pr-10 py-3 border border-slate-200 dark:border-slate-700 rounded-xl leading-5 bg-slate-50 dark:bg-slate-900/50 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all sm:text-sm appearance-none font-medium"
                >
                  <option value="Todos">Status Futuro</option>
                  <option value="Crítico">Crítico</option>
                  <option value="Atenção">Atenção</option>
                  <option value="Normal">Normal</option>
                  <option value="Excesso">Excesso</option>
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center px-4 pointer-events-none">
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="relative">
                <select
                  value={itemFilter}
                  onChange={(e) => setItemFilter(e.target.value)}
                  className="block w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl leading-5 bg-slate-50 dark:bg-slate-900/50 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all sm:text-sm appearance-none font-medium"
                >
                  <option value="Todos">Todos os Itens</option>
                  {filterOptions.items.map(item => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center px-4 pointer-events-none">
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                </div>
              </div>
              <div className="relative">
                <select
                  value={malhaFilter}
                  onChange={(e) => setMalhaFilter(e.target.value)}
                  className="block w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl leading-5 bg-slate-50 dark:bg-slate-900/50 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all sm:text-sm appearance-none font-medium"
                >
                  <option value="Todos">Todas as Malhas</option>
                  {filterOptions.malhas.map(malha => (
                    <option key={malha} value={malha}>{malha}</option>
                  ))}
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center px-4 pointer-events-none">
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                </div>
              </div>
              <div className="relative">
                <select
                  value={fioFilter}
                  onChange={(e) => setFioFilter(e.target.value)}
                  className="block w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl leading-5 bg-slate-50 dark:bg-slate-900/50 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all sm:text-sm appearance-none font-medium"
                >
                  <option value="Todos">Todos os Fios</option>
                  {filterOptions.fios.map(fio => (
                    <option key={fio} value={fio}>{fio}</option>
                  ))}
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center px-4 pointer-events-none">
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                </div>
              </div>
              <div className="relative">
                <select
                  value={materialFilter}
                  onChange={(e) => setMaterialFilter(e.target.value)}
                  className="block w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl leading-5 bg-slate-50 dark:bg-slate-900/50 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all sm:text-sm appearance-none font-medium"
                >
                  <option value="Todos">Todos os Materiais</option>
                  {filterOptions.materiais.map(material => (
                    <option key={material} value={material}>{material}</option>
                  ))}
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center px-4 pointer-events-none">
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                </div>
              </div>
            </div>
            
            <div className="flex justify-end gap-3 mt-2 border-t border-slate-100 dark:border-slate-700 pt-4">
              <button
                onClick={generatePDF}
                className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-blue-600 dark:hover:text-blue-400 transition-colors shadow-sm"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><path d="M8 13h2"/><path d="M8 17h2"/><path d="M14 13h2"/><path d="M14 17h2"/></svg>
                Exportar PDF
              </button>
              <button
                onClick={generateExcel}
                className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors shadow-sm"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><path d="M8 13h2"/><path d="M8 17h2"/><path d="M14 13h2"/><path d="M14 17h2"/></svg>
                Exportar Excel
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4 uppercase tracking-wider">Distribuição Atual</h3>
          <div className="w-full h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <Treemap
                data={chartData}
                dataKey="value"
                stroke="#fff"
                content={<CustomizedContent />}
              >
                <RechartsTooltip content={<CustomTooltip />} />
              </Treemap>
            </ResponsiveContainer>
          </div>
        </div>
      </motion.div>

      {/* Table */}
      <motion.div variants={itemVariants} className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col">
        <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-300px)] min-h-[400px] relative">
          <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
            <thead className="bg-slate-50/90 dark:bg-slate-900/90 backdrop-blur-sm sticky top-0 z-20 shadow-sm">
              <tr>
                <th scope="col" className="px-4 py-4 text-center w-12">
                  <input 
                    type="checkbox" 
                    className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500 dark:bg-slate-700"
                    checked={selectedForPurchase.size === filteredProducts.length && filteredProducts.length > 0}
                    onChange={selectAllForPurchase}
                  />
                </th>
                <th scope="col" className="px-2 py-4 w-10"></th>
                <th scope="col" className="px-6 py-4 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer hover:text-slate-700 dark:hover:text-slate-300 transition-colors" onClick={() => handleSort('item')}>
                  <div className="flex items-center gap-1">Item {sortConfig?.key === 'item' && (sortConfig.direction === 'asc' ? <ChevronUp className="w-3 h-3"/> : <ChevronDown className="w-3 h-3"/>)}</div>
                </th>
                <th scope="col" className="px-6 py-4 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Specs</th>
                <th scope="col" className="px-6 py-4 text-right text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer hover:text-slate-700 dark:hover:text-slate-300 transition-colors" onClick={() => handleSort('estoque')}>
                  <div className="flex items-center justify-end gap-1">Estoque {sortConfig?.key === 'estoque' && (sortConfig.direction === 'asc' ? <ChevronUp className="w-3 h-3"/> : <ChevronDown className="w-3 h-3"/>)}</div>
                </th>
                <th scope="col" className="px-6 py-4 text-right text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer hover:text-slate-700 dark:hover:text-slate-300 transition-colors" onClick={() => handleSort('consumoMedioMensal')}>
                  <div className="flex items-center justify-end gap-1">Consumo/Mês {sortConfig?.key === 'consumoMedioMensal' && (sortConfig.direction === 'asc' ? <ChevronUp className="w-3 h-3"/> : <ChevronDown className="w-3 h-3"/>)}</div>
                </th>
                <th scope="col" className="px-6 py-4 text-right text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer hover:text-slate-700 dark:hover:text-slate-300 transition-colors" onClick={() => handleSort('giroEstoqueMensalAtual')}>
                  <div className="flex items-center justify-end gap-1">Giro Mês {sortConfig?.key === 'giroEstoqueMensalAtual' && (sortConfig.direction === 'asc' ? <ChevronUp className="w-3 h-3"/> : <ChevronDown className="w-3 h-3"/>)}</div>
                </th>
                <th scope="col" className="px-6 py-4 text-center text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Status Atual</th>
                <th scope="col" className="px-6 py-4 text-center text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Status Futuro</th>
                <th scope="col" className="px-6 py-4 text-right text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Sugestão (m²)</th>
                <th scope="col" className="px-6 py-4 text-right text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Ações</th>
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-slate-800 divide-y divide-slate-100 dark:divide-slate-700/50">
              {filteredProducts.map((product) => (
                <React.Fragment key={product.id}>
                  <tr className={cn("hover:bg-slate-50/50 dark:hover:bg-slate-700/50 transition-colors group", expandedRows.has(product.id) ? "bg-slate-50/50 dark:bg-slate-700/50" : "")}>
                    <td className="px-4 py-4 whitespace-nowrap text-center">
                      <input 
                        type="checkbox" 
                        className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500 dark:bg-slate-700"
                        checked={selectedForPurchase.has(product.id)}
                        onChange={() => togglePurchaseSelection(product.id)}
                      />
                    </td>
                    <td className="px-2 py-4 whitespace-nowrap text-center">
                      <button 
                        onClick={() => toggleRow(product.id)}
                        className="text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 transition-colors p-1 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        {expandedRows.has(product.id) ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate max-w-[200px]" title={product.item}>{product.item}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">{product.tipo}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-700 inline-flex px-2 py-1 rounded-md">M:{product.malha} F:{product.fio} L:{product.largura}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">{product.material}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">{product.estoque.toLocaleString()}</div>
                      <div className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">+{product.emTransito.toLocaleString()} trânsito</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium text-slate-700 dark:text-slate-300">
                      {product.consumoMedioMensal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium text-slate-700 dark:text-slate-300">
                      {product.giroEstoqueMensalAtual === Infinity ? '∞' : product.giroEstoqueMensalAtual.toFixed(1)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      <span className={cn("inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border", STATUS_COLORS[product.statusEstoqueAtual])}>
                        {product.statusEstoqueAtual} <span className="ml-1 opacity-75 font-medium">({product.giroEstoqueMensalAtual === Infinity ? '∞' : product.giroEstoqueMensalAtual.toFixed(1)}m)</span>
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      <span className={cn("inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border transition-colors", STATUS_COLORS[product.statusEstoqueFuturo])}>
                        {product.statusEstoqueFuturo} <span className="ml-1 opacity-75 font-medium">({product.giroEstoqueFuturo === Infinity ? '∞' : product.giroEstoqueFuturo.toFixed(1)}m)</span>
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-2">
                        <input
                          type="number"
                          value={Math.round(product.quantidadeSugeridaCompra)}
                          onChange={(e) => handleQuantityChange(product.id, e.target.value)}
                          className="w-24 text-right border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all bg-slate-50 dark:bg-slate-900 hover:bg-white dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-800"
                        />
                        <button
                          onClick={() => {
                            setSelectedForPurchase(new Set([product.id]));
                            setIsProgramModalOpen(true);
                          }}
                          className="bg-blue-600 dark:bg-blue-500 hover:bg-blue-700 dark:hover:bg-blue-600 text-white px-3 py-1.5 rounded-lg text-sm font-bold shadow-sm transition-colors"
                        >
                          OK
                        </button>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      {product.isSpecialGroup ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold bg-purple-100 dark:bg-purple-900/30 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                          Grupo Especial
                        </span>
                      ) : (
                        <>
                          <div className="text-slate-500 dark:text-slate-400 text-xs font-semibold">
                            {alternativesMap.get(product.id)?.similar.length || 0} Similares
                          </div>
                          <div className="text-slate-500 dark:text-slate-400 text-xs font-semibold mt-1">
                            {alternativesMap.get(product.id)?.differentMaterial.length || 0} Outros Mat.
                          </div>
                        </>
                      )}
                    </td>
                  </tr>
                  
                  {/* Expandable Row Content */}
                  {expandedRows.has(product.id) && (
                    <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-700/50">
                      <td colSpan={11} className="px-12 py-4">
                        <div className="flex flex-col gap-6">
                          <div>
                            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">Itens Consolidados ({product.originalProducts.length})</div>
                            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
                                <thead className="bg-slate-50 dark:bg-slate-900/50">
                                  <tr>
                                    <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Código</th>
                                    <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Item</th>
                                    <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Estoque</th>
                                    <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Trânsito</th>
                                    <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Consumo (24m)</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                                  {product.originalProducts.map((op, idx) => (
                                    <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/50">
                                      <td className="px-4 py-3 whitespace-nowrap text-sm font-mono text-slate-600 dark:text-slate-400">{op.codigo}</td>
                                      <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-slate-900 dark:text-white truncate max-w-[200px]" title={op.item}>{op.item}</td>
                                      <td className="px-4 py-3 whitespace-nowrap text-sm text-right text-slate-700 dark:text-slate-300">{op.estoque}</td>
                                      <td className="px-4 py-3 whitespace-nowrap text-sm text-right text-slate-700 dark:text-slate-300">{op.emTransito}</td>
                                      <td className="px-4 py-3 whitespace-nowrap text-sm text-right text-slate-700 dark:text-slate-300">{op.quantidadeTotal24Meses}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>

                          {!product.isSpecialGroup && (alternativesMap.get(product.id)?.similar.length || 0) > 0 && (
                            <div>
                              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                                Alternativas Similares (Malha/Fio próximos)
                              </div>
                              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                                <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
                                  <thead className="bg-slate-50 dark:bg-slate-900/50">
                                    <tr>
                                      <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Código</th>
                                      <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Item</th>
                                      <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Specs</th>
                                      <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Estoque</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                                    {alternativesMap.get(product.id)?.similar.map((op, idx) => (
                                      <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/50">
                                        <td className="px-4 py-3 whitespace-nowrap text-sm font-mono text-slate-600 dark:text-slate-400">{op.codigo}</td>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-slate-900 dark:text-white truncate max-w-[200px]" title={op.item}>{op.item}</td>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-500 dark:text-slate-400">M:{op.malha} F:{op.fio}</td>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-right text-slate-700 dark:text-slate-300">{op.estoque}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          )}

                          {!product.isSpecialGroup && (alternativesMap.get(product.id)?.differentMaterial.length || 0) > 0 && (
                            <div>
                              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                                Alternativas (Mesmas Specs, Material Diferente)
                              </div>
                              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                                <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
                                  <thead className="bg-slate-50 dark:bg-slate-900/50">
                                    <tr>
                                      <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Código</th>
                                      <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Item</th>
                                      <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Material</th>
                                      <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Estoque</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                                    {alternativesMap.get(product.id)?.differentMaterial.map((op, idx) => (
                                      <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/50">
                                        <td className="px-4 py-3 whitespace-nowrap text-sm font-mono text-slate-600 dark:text-slate-400">{op.codigo}</td>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-slate-900 dark:text-white truncate max-w-[200px]" title={op.item}>{op.item}</td>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-500 dark:text-slate-400">{op.material}</td>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-right text-slate-700 dark:text-slate-300">{op.estoque}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </motion.div>

      {/* Program Purchase Modal */}
      {isProgramModalOpen && (
        <ProgramPurchaseModal 
          onClose={() => setIsProgramModalOpen(false)} 
          selectedIds={selectedForPurchase}
        />
      )}

      {/* Cart Modal */}
      {isCartModalOpen && (
        <CartModal onClose={() => setIsCartModalOpen(false)} />
      )}
    </motion.div>
  );
};
