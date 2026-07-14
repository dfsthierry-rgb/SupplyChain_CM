import React, { useState, useMemo, useEffect } from 'react';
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
  const { consolidatedProducts, currentProducts, updateConsolidatedProductQuantity, settings, cartItems, isDataLoaded, recalculateSuggestions } = useApp();
  const navigate = useNavigate();
  
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('Todos');
  const [statusFuturoFilter, setStatusFuturoFilter] = useState<string>('Todos');
  const [tipoFilter, setTipoFilter] = useState<string>('Ambos');
  const [itemFilter, setItemFilter] = useState<string>('');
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

  // Filter options
  const [filterWithSuggestions, setFilterWithSuggestions] = useState(false);

  // Pagination state
  const [page, setPage] = useState(1);
  const ITEMS_PER_PAGE = 50;

  // Clear expanded rows when search/filters change to maintain clean state
  useEffect(() => {
    setExpandedRows(new Set());
    setPage(1);
  }, [searchTerm, statusFilter, statusFuturoFilter, tipoFilter, itemFilter, malhaFilter, fioFilter, materialFilter, filterWithSuggestions]);

  const toggleRow = (id: string) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedRows(newExpanded);
  };
  
  const toggleExpandAll = () => {
    if (expandedRows.size === filteredProducts.length) {
      setExpandedRows(new Set());
    } else {
      setExpandedRows(new Set(filteredProducts.map(p => p.id)));
    }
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

  const getTransitStages = (product: ConsolidatedProduct | Product) => {
    const stages = new Set<string>();
    const productsToCheck = 'originalProducts' in product ? product.originalProducts : [product];
    
    const hasValue = (val: string | number | undefined | null) => {
      if (!val) return false;
      if (val === '0' || val === 0) return false;
      return true;
    };

    productsToCheck.forEach(op => {
      if (hasValue(op.cotacao)) stages.add('Cotação');
      if (hasValue(op.po)) stages.add('PO');
      if (hasValue(op.producao)) stages.add('Produção');
      if (hasValue(op.aguardando)) stages.add('Aguardando');
      if (hasValue(op.notaFiscal)) stages.add('Nota Fiscal');
      if (hasValue(op.container)) stages.add('Container');
      if (hasValue(op.embarcado)) stages.add('Embarcado');
      if (hasValue(op.transbordo)) stages.add('Transbordo');
      if (hasValue(op.atracado)) stages.add('Atracado');
      if (hasValue(op.liberado)) stages.add('Liberado');
    });
    return Array.from(stages).join(' | ');
  };

  // KPIs
  const totalLoadedItems = currentProducts.length;
  const totalConsolidatedItems = consolidatedProducts.length;

  // Filtering and Sorting
  const filteredProducts = useMemo(() => {
    if (!consolidatedProducts) return [];
    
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
    
    if (itemFilter !== '' && itemFilter !== 'Todos') {
      result = result.filter(p => p.item.toUpperCase().includes(itemFilter.toUpperCase()));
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
        p.originalProducts.some(op => 
          op.codigo.toLowerCase().includes(lowerTerm) ||
          op.item.toLowerCase().includes(lowerTerm)
        )
      );
    }
    
    if (filterWithSuggestions) {
      result = result.filter(p => Math.round(p.quantidadeSugeridaCompra) > 0);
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
  }, [consolidatedProducts, statusFilter, statusFuturoFilter, tipoFilter, itemFilter, malhaFilter, fioFilter, materialFilter, searchTerm, sortConfig, filterWithSuggestions]);

  // Dynamic filter options based on current filtered results (or consolidated to always show all options)
  // We'll use consolidatedProducts to show all available options, but you could also use filteredProducts to narrow down.
  const filterOptions = useMemo(() => {
    const malhas = new Set<string>();
    const fios = new Set<string>();
    const materiais = new Set<string>();

    if (consolidatedProducts) {
      consolidatedProducts.forEach(p => {
        if (p.malha) malhas.add(p.malha);
        if (p.fio) fios.add(p.fio);
        if (p.material) materiais.add(p.material);
      });
    }

    return {
      malhas: Array.from(malhas).sort(),
      fios: Array.from(fios).sort(),
      materiais: Array.from(materiais).sort(),
    };
  }, [consolidatedProducts]);

  const alternativesMap = useMemo(() => {
    const map = new Map<string, { similar: Product[], differentMaterial: Product[] }>();
    if (!consolidatedProducts) return map;
    
    consolidatedProducts.forEach(product => {
      if (product.isSpecialGroup) {
        map.set(product.id, { similar: [], differentMaterial: [] });
        return;
      }

      const malhaNum = parseFloat(product.malha.replace(',', '.'));
      const fioNum = parseFloat(product.fio.replace(',', '.'));
      
      const hasRelativo = product.originalProducts.some(p => p.relativo);
      const relativoValue = hasRelativo ? product.originalProducts.find(p => p.relativo)?.relativo : null;

      const hasValidSpecs = Boolean(product.malha && product.fio && product.largura);

      const similar = currentProducts.filter(p => {
        if (relativoValue && p.relativo === relativoValue) {
          return p.malha !== product.malha || p.fio !== product.fio || p.largura !== product.largura || p.material !== product.material;
        }

        if (!relativoValue) {
          if (!hasValidSpecs) return false;
          if (p.largura !== product.largura || p.material !== product.material) return false;
          
          const pMalhaNum = parseFloat(p.malha.replace(',', '.'));
          const pFioNum = parseFloat(p.fio.replace(',', '.'));
          
          const malhaDiff = Math.abs(pMalhaNum - malhaNum);
          const fioDiff = Math.abs(pFioNum - fioNum);
          
          if (isNaN(malhaDiff) || isNaN(fioDiff)) return false;
          if (malhaDiff === 0 && fioDiff === 0) return false;
          
          return malhaDiff <= 1 && fioDiff <= 0.031;
        }
        return false;
      });

      const differentMaterial = currentProducts.filter(p => {
        if (!hasValidSpecs) return false;
        return p.malha === product.malha && 
               p.fio === product.fio && 
               p.largura === product.largura && 
               p.material !== product.material;
      });

      map.set(product.id, { similar, differentMaterial });
    });
    
    return map;
  }, [consolidatedProducts, currentProducts]);

  const itemsCritico = filteredProducts.filter(p => p.statusEstoqueAtual === 'Crítico').length;
  const itemsAtencao = filteredProducts.filter(p => p.statusEstoqueAtual === 'Atenção').length;
  
  const chartData = [
    { name: 'Crítico', value: itemsCritico },
    { name: 'Atenção', value: itemsAtencao },
    { name: 'Normal', value: filteredProducts.filter(p => p.statusEstoqueAtual === 'Normal').length },
    { name: 'Excesso', value: filteredProducts.filter(p => p.statusEstoqueAtual === 'Excesso').length },
  ].filter(d => d.value > 0);

  const paginatedProducts = useMemo(() => {
    return filteredProducts.slice(0, page * ITEMS_PER_PAGE);
  }, [filteredProducts, page]);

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

    const tableColumn = ["Item", "Tipo", "Malha", "Material", "Classe", "Sub", "Estoque", "Trânsito", "Produção", "Etapas Trânsito", "Consumo (M/Mês)", "Giro Atual", "Status Atual", "Sugestão Compra", "Status Futuro"];
    const tableRows = filteredProducts.map(product => [
      product.item,
      product.tipo,
      product.malha,
      product.material,
      product.classeAbc || '',
      product.subClasseAbc || '',
      product.estoque.toLocaleString(),
      product.emTransito.toLocaleString(),
      product.emProducao.toLocaleString(),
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
      'Classe ABC': product.classeAbc || '',
      'Sub-Classe ABC': product.subClasseAbc || '',
      'Estoque': product.estoque,
      'Trânsito': product.emTransito,
      'Produção': product.emProducao,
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
            onClick={recalculateSuggestions}
            className="flex items-center gap-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 px-4 py-2.5 rounded-xl font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-all shadow-sm"
            title="Recalcular sugestões de compra com os parâmetros atuais"
          >
            Refazer Cálculos
          </button>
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
                  placeholder="Buscar por código..."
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="relative">
                <input
                  type="text"
                  placeholder="Pesquisar/Colar Item..."
                  value={itemFilter}
                  onChange={(e) => setItemFilter(e.target.value)}
                  className="block w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl leading-5 bg-slate-50 dark:bg-slate-900/50 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all sm:text-sm font-medium"
                />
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
              <div className="relative">
                <label className="flex items-center h-full px-3 gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                  <input
                    type="checkbox"
                    checked={filterWithSuggestions}
                    onChange={(e) => setFilterWithSuggestions(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  Somente com Sugestão
                </label>
              </div>
            </div>
            
            <div className="flex justify-between items-center mt-2 border-t border-slate-100 dark:border-slate-700 pt-4">
              <button
                onClick={toggleExpandAll}
                className="flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-sm font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors shadow-sm"
              >
                {expandedRows.size === filteredProducts.length && filteredProducts.length > 0 ? (
                  <><ChevronUp className="w-4 h-4" /> Recolher Tudo</>
                ) : (
                  <><ChevronDown className="w-4 h-4" /> Expandir Tudo</>
                )}
              </button>
              
              <div className="flex gap-3">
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
                <th scope="col" className="px-4 py-4 text-center w-12 border-b border-slate-200 dark:border-slate-700/50">
                  <input 
                    type="checkbox" 
                    className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500 dark:bg-slate-700 cursor-pointer"
                    checked={selectedForPurchase.size === filteredProducts.length && filteredProducts.length > 0}
                    onChange={selectAllForPurchase}
                  />
                </th>
                <th scope="col" className="px-2 py-4 w-10 border-b border-slate-200 dark:border-slate-700/50"></th>
                <th scope="col" className="px-6 py-4 text-left text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest cursor-pointer hover:text-slate-700 dark:hover:text-slate-300 transition-colors border-b border-slate-200 dark:border-slate-700/50" onClick={() => handleSort('item')}>
                  <div className="flex items-center gap-1.5">Produto / ID {sortConfig?.key === 'item' && (sortConfig.direction === 'asc' ? <ChevronUp className="w-3.5 h-3.5"/> : <ChevronDown className="w-3.5 h-3.5"/>)}</div>
                </th>
                <th scope="col" className="px-6 py-4 text-center text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest cursor-pointer hover:text-slate-700 dark:hover:text-slate-300 transition-colors border-b border-slate-200 dark:border-slate-700/50" onClick={() => handleSort('estoque')}>
                  <div className="flex items-center justify-center gap-1.5">Est.+Trâns.+Prod. {sortConfig?.key === 'estoque' && (sortConfig.direction === 'asc' ? <ChevronUp className="w-3.5 h-3.5"/> : <ChevronDown className="w-3.5 h-3.5"/>)}</div>
                </th>
                <th scope="col" className="px-6 py-4 text-center text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest cursor-pointer hover:text-slate-700 dark:hover:text-slate-300 transition-colors border-b border-slate-200 dark:border-slate-700/50" onClick={() => handleSort('consumoMedioMensal')}>
                  <div className="flex items-center justify-center gap-1.5">Média / Giro {sortConfig?.key === 'consumoMedioMensal' && (sortConfig.direction === 'asc' ? <ChevronUp className="w-3.5 h-3.5"/> : <ChevronDown className="w-3.5 h-3.5"/>)}</div>
                </th>
                <th scope="col" className="px-6 py-4 text-center text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest border-b border-slate-200 dark:border-slate-700/50">
                  Status Atual
                </th>
                <th scope="col" className="px-6 py-4 text-right text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest border-b border-slate-200 dark:border-slate-700/50">
                  Ação / Compra Sugerida
                </th>
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-slate-800 divide-y divide-slate-100 dark:divide-slate-700/50">
              {paginatedProducts.map((product) => {
                const isSelected = selectedForPurchase.has(product.id);
                return (
                <React.Fragment key={product.id}>
                  <tr className={cn("transition-colors group", expandedRows.has(product.id) ? "bg-slate-50/50 dark:bg-slate-700/50" : "hover:bg-slate-50/50 dark:hover:bg-slate-700/50", isSelected ? "bg-blue-50/40 dark:bg-blue-900/20 border-l-4 border-l-blue-500" : "border-l-4 border-l-transparent")}>
                    <td className="px-4 py-4 whitespace-nowrap text-center">
                      <input 
                        type="checkbox" 
                        className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500 dark:bg-slate-700 cursor-pointer"
                        checked={isSelected}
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
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1.5">
                        <div className="text-sm font-bold text-slate-900 dark:text-white max-w-[280px]" title={product.item}>{product.item}</div>
                        <div className="flex flex-wrap items-center gap-2">
                          {product.isSpecialGroup ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/50">
                              Grupo Especial
                            </span>
                          ) : (
                            <span className="truncate max-w-[120px] text-xs font-medium text-slate-500 dark:text-slate-400">{product.tipo}</span>
                          )}
                          <span className="truncate max-w-[150px] text-xs text-slate-400 dark:text-slate-500">{product.material}</span>
                        </div>
                        <div className="flex flex-col gap-1">
                          <div className="inline-flex max-w-max items-center font-mono text-[10px] text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700/50">
                            M:{product.malha} · F:{product.fio} · L:{product.largura}
                          </div>
                          {product.classeAbc && (
                            <div className="inline-flex max-w-max items-center font-mono text-[10px] text-slate-500 dark:text-slate-400 bg-amber-50 dark:bg-amber-900/20 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800/50">
                              ABC: {product.classeAbc} {product.subClasseAbc ? `· Sub: ${product.subClasseAbc}` : ''}
                            </div>
                          )}
                        </div>
                        {!product.isSpecialGroup && (alternativesMap.get(product.id)?.similar.length || alternativesMap.get(product.id)?.differentMaterial.length ? true : false) && (
                           <div className="flex gap-2 mt-1">
                             {alternativesMap.get(product.id)?.similar.length ? <span className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold">{alternativesMap.get(product.id)?.similar.length} Similares</span> : null}
                             {alternativesMap.get(product.id)?.differentMaterial.length ? <span className="text-[10px] text-purple-600 dark:text-purple-400 font-semibold">{alternativesMap.get(product.id)?.differentMaterial.length} Outros Mat.</span> : null}
                           </div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="flex flex-col items-center justify-center gap-1">
                        <div className="text-sm font-bold text-slate-900 dark:text-white">{product.estoque.toLocaleString()}</div>
                        {(product.emTransito > 0 || product.emProducao > 0) && (
                          <>
                            <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 px-2 py-0.5 rounded-full" title={getTransitStages(product)}>
                              +{(product.emTransito + product.emProducao).toLocaleString()}
                            </div>
                            <div className="text-[9px] text-slate-400 max-w-[100px] leading-tight mt-0.5 text-center">
                              {getTransitStages(product)}
                            </div>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="flex flex-col items-center justify-center gap-1">
                         <div className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                           {product.consumoMedioMensal.toLocaleString(undefined, { maximumFractionDigits: 0 })} <span className="text-[10px] text-slate-400 font-normal">/mês</span>
                         </div>
                         <div className="text-xs font-medium text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-md bg-white dark:bg-slate-800">
                           {product.giroEstoqueMensalAtual === Infinity ? '∞' : product.giroEstoqueMensalAtual.toFixed(1)} meses
                         </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span className={cn("inline-flex items-center px-2.5 py-1 rounded-md text-[11px] uppercase tracking-wider font-bold border", STATUS_COLORS[product.statusEstoqueAtual])}>
                        {product.statusEstoqueAtual}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex flex-col items-end gap-2">
                        {product.quantidadeSugeridaCompra > 0 && (
                          <div className="text-xs font-bold text-orange-600 dark:text-orange-400 flex items-center gap-1">
                            Sugerido: {Math.round(product.quantidadeSugeridaCompra).toLocaleString()}
                          </div>
                        )}
                        <div className="flex items-center justify-end gap-2">
                          <input
                            type="number"
                            value={Math.round(product.quantidadeSugeridaCompra)}
                            onChange={(e) => handleQuantityChange(product.id, e.target.value)}
                            className="w-24 text-right border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-1.5 text-sm font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all bg-slate-50 dark:bg-slate-900 hover:bg-white dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 shadow-inner"
                          />
                          <button
                            onClick={() => {
                              setSelectedForPurchase(new Set([product.id]));
                              setIsProgramModalOpen(true);
                            }}
                            className="bg-blue-600 dark:bg-blue-500 hover:bg-blue-700 dark:hover:bg-blue-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold shadow-sm transition-colors"
                          >
                            Add
                          </button>
                        </div>
                        <div className="text-[10px] text-slate-400 font-medium">
                          Futuro: <span className={product.statusEstoqueFuturo === 'Normal' ? 'text-emerald-500' : 'text-slate-500'}>{product.statusEstoqueFuturo}</span>
                        </div>
                      </div>
                    </td>
                  </tr>
                  
                  {/* Expandable Row Content */}
                  {expandedRows.has(product.id) && (
                    <tr className="bg-slate-50 dark:bg-slate-800/30 border-b border-slate-100 dark:border-slate-700/50">
                      <td colSpan={7} className="px-6 py-6 pb-8">
                        <div className="flex flex-wrap gap-6 items-start">
                          <div className="flex-1 min-w-[350px] bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col">
                            <div className="bg-slate-100/50 dark:bg-slate-900/50 px-4 py-3 border-b border-slate-200 dark:border-slate-700">
                              <h5 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                                Itens Consolidados ({product.originalProducts.length})
                              </h5>
                            </div>
                            <div className="overflow-auto max-h-[300px]">
                              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
                                <thead className="bg-slate-50 dark:bg-slate-900/50 sticky top-0 backdrop-blur-md">
                                  <tr>
                                    <th scope="col" className="px-4 py-2 text-left text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Cód / Item</th>
                                    <th scope="col" className="px-4 py-2 text-right text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Est.+Trâns.+Prod.</th>
                                    <th scope="col" className="px-4 py-2 text-right text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Giro</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                                  {product.originalProducts.map((op, idx) => (
                                    <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/50">
                                      <td className="px-4 py-2">
                                        <div className="text-xs font-mono text-slate-600 dark:text-slate-400">{op.codigo}</div>
                                        <div className="text-xs font-medium text-slate-900 dark:text-white line-clamp-2 pr-2" title={op.item}>{op.item}</div>
                                      </td>
                                      <td className="px-4 py-2 text-right">
                                        <div className="text-xs font-bold text-slate-700 dark:text-slate-300">{op.estoque.toLocaleString()}</div>
                                        {(op.emTransito > 0 || op.emProducao > 0) && (
                                          <div className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                            +{ (op.emTransito + op.emProducao).toLocaleString() }
                                          </div>
                                        )}
                                      </td>
                                      <td className="px-4 py-2 text-right text-xs text-slate-500 dark:text-slate-400">
                                        {op.consumo24MesesDia.toLocaleString(undefined, { maximumFractionDigits: 0 })}/m
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                                <tfoot className="bg-slate-50 dark:bg-slate-900/50 font-bold sticky bottom-0 border-t border-slate-200 dark:border-slate-700">
                                  <tr>
                                    <td className="px-4 py-2 text-right text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-400">Total</td>
                                    <td className="px-4 py-2 text-right text-xs text-slate-900 dark:text-white">{(product.estoque + product.emTransito + product.emProducao).toLocaleString()}</td>
                                    <td className="px-4 py-2 text-right text-xs text-slate-900 dark:text-white">{product.consumoMedioMensal.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                                  </tr>
                                </tfoot>
                              </table>
                            </div>
                          </div>

                          {!product.isSpecialGroup && (alternativesMap.get(product.id)?.similar.length || 0) > 0 && (
                            <div className="flex-1 min-w-[350px] bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col">
                              <div className="bg-slate-100/50 dark:bg-slate-900/50 px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                                <h5 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                                  Similares ({alternativesMap.get(product.id)?.similar.length})
                                </h5>
                              </div>
                              <div className="overflow-auto max-h-[300px]">
                                <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
                                  <thead className="bg-slate-50 dark:bg-slate-900/50 sticky top-0 backdrop-blur-md">
                                    <tr>
                                      <th scope="col" className="px-4 py-2 text-left text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Cód / Item</th>
                                      <th scope="col" className="px-4 py-2 text-left text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Specs</th>
                                      <th scope="col" className="px-4 py-2 text-right text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Qtde</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                                    {alternativesMap.get(product.id)?.similar.map((op, idx) => (
                                      <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/50">
                                        <td className="px-4 py-2">
                                          <div className="text-xs font-mono text-slate-600 dark:text-slate-400">{op.codigo}</div>
                                          <div className="text-xs font-medium text-slate-900 dark:text-white line-clamp-2 pr-2" title={op.item}>{op.item}</div>
                                        </td>
                                        <td className="px-4 py-2 whitespace-nowrap text-[10px] font-medium text-slate-500 dark:text-slate-400">M:{op.malha} F:{op.fio}</td>
                                        <td className="px-4 py-2 text-right">
                                          <div className="text-xs font-bold text-slate-700 dark:text-slate-300">{op.estoque.toLocaleString()}</div>
                                          {(op.emTransito > 0 || op.emProducao > 0) && (
                                            <div className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                              +{ (op.emTransito + op.emProducao).toLocaleString() }
                                            </div>
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                  <tfoot className="bg-slate-50 dark:bg-slate-900/50 font-bold sticky bottom-0 border-t border-slate-200 dark:border-slate-700">
                                    <tr>
                                      <td colSpan={2} className="px-4 py-2 text-right text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-400">Total Est.+Trâns.+Prod.</td>
                                      <td className="px-4 py-2 text-right text-xs text-slate-900 dark:text-white">
                                        {(alternativesMap.get(product.id)?.similar.reduce((sum, p) => sum + p.estoque + p.emTransito + p.emProducao, 0) || 0).toLocaleString()}
                                      </td>
                                    </tr>
                                  </tfoot>
                                </table>
                              </div>
                            </div>
                          )}

                          {!product.isSpecialGroup && (alternativesMap.get(product.id)?.differentMaterial.length || 0) > 0 && (
                            <div className="flex-1 min-w-[350px] bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col">
                              <div className="bg-slate-100/50 dark:bg-slate-900/50 px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                                <h5 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                                  Outros Mat. ({alternativesMap.get(product.id)?.differentMaterial.length})
                                </h5>
                              </div>
                              <div className="overflow-auto max-h-[300px]">
                                <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
                                  <thead className="bg-slate-50 dark:bg-slate-900/50 sticky top-0 backdrop-blur-md">
                                    <tr>
                                      <th scope="col" className="px-4 py-2 text-left text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Cód / Item</th>
                                      <th scope="col" className="px-4 py-2 text-left text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Material</th>
                                      <th scope="col" className="px-4 py-2 text-right text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Qtde</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                                    {alternativesMap.get(product.id)?.differentMaterial.map((op, idx) => (
                                      <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/50">
                                        <td className="px-4 py-2">
                                          <div className="text-xs font-mono text-slate-600 dark:text-slate-400">{op.codigo}</div>
                                          <div className="text-xs font-medium text-slate-900 dark:text-white line-clamp-2 pr-2" title={op.item}>{op.item}</div>
                                        </td>
                                        <td className="px-4 py-2 whitespace-nowrap text-[10px] font-medium text-slate-500 dark:text-slate-400">{op.material}</td>
                                        <td className="px-4 py-2 text-right">
                                          <div className="text-xs font-bold text-slate-700 dark:text-slate-300">{op.estoque.toLocaleString()}</div>
                                          {(op.emTransito > 0 || op.emProducao > 0) && (
                                            <div className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                              +{ (op.emTransito + op.emProducao).toLocaleString() }
                                            </div>
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                  <tfoot className="bg-slate-50 dark:bg-slate-900/50 font-bold sticky bottom-0 border-t border-slate-200 dark:border-slate-700">
                                    <tr>
                                      <td colSpan={2} className="px-4 py-2 text-right text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-400">Total Est.+Trâns.+Prod.</td>
                                      <td className="px-4 py-2 text-right text-xs text-slate-900 dark:text-white">
                                        {(alternativesMap.get(product.id)?.differentMaterial.reduce((sum, p) => sum + p.estoque + p.emTransito + p.emProducao, 0) || 0).toLocaleString()}
                                      </td>
                                    </tr>
                                  </tfoot>
                                </table>
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
                );
              })}
            </tbody>
          </table>
          {filteredProducts.length > paginatedProducts.length && (
            <div className="p-4 border-t border-slate-200 dark:border-slate-700 flex justify-center bg-slate-50/50 dark:bg-slate-900/50">
              <button
                onClick={() => setPage(p => p + 1)}
                className="px-6 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-sm"
              >
                Mostrar Mais Resultados ({filteredProducts.length - paginatedProducts.length} restantes)
              </button>
            </div>
          )}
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
