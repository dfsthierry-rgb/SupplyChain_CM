export interface SpecialGroup {
  id: string;
  name: string;
  codes: string[];
}

export interface Settings {
  forecastMonths: number;
  safetyMargin: number;
  daysInMonth: number;
  exchangeRate: number;
  thresholdCritical: number;
  thresholdAttention: number;
  thresholdNormal: number;
  updatedAt: string;
  specialGroups?: SpecialGroup[];
}

export interface RawProduct {
  TIPO?: string;
  ITEM?: string;
  'Item'?: string;
  CÓDIGO?: string;
  'Código'?: string;
  MATERIAL?: string;
  MALHA?: string;
  Malha?: string;
  FIO?: string;
  Fio?: string;
  LARGURA?: string;
  Largura?: string;
  'kg/m²'?: number;
  'USD/m²'?: number;
  ESTOQUE?: number;
  Estoque?: number;
  'EM TRÂNSITO'?: number;
  'Em Trânsito (total)'?: number;
  'Em Produção (total)'?: number;
  COTAÇÃO?: string | number;
  Cotado?: string | number;
  PO?: string | number;
  'PO Comprado'?: string | number;
  PRODUÇÃO?: string | number;
  'Em Produção (PO)'?: string | number;
  AGUARDANDO?: string | number;
  Aguardando?: string | number;
  'NOTA FISCAL'?: string | number;
  'Inserido em Invoice'?: string | number;
  CONTAINER?: string | number;
  'Inserido em Container'?: string | number;
  EMBARCADO?: string | number;
  Embarcado?: string | number;
  TRANSBORDO?: string | number;
  'Em Transbordo'?: string | number;
  ATRACADO?: string | number;
  'Atracado Brasil'?: string | number;
  LIBERADO?: string | number;
  Liberado?: string | number;
  'CONSUMO ANO ATUAL POR DIA'?: number;
  'Consumo Médio (Ano Atual)'?: number;
  'CONSUMO ANO ANTERIOS POR DIA'?: number;
  'Consumo Médio (Ano Anterior)'?: number;
  'CONSUMO EM 24 MESES POR DIA'?: number;
  'Consumo Médio (24m)'?: number;
  'QUANTIDADE TOTAL EM 24 MESES'?: number;
  RELATIVO?: string;
  GRUPO?: string;
  'Classe ABC'?: string;
  'Sub-Classe ABC'?: string;
  'Sub-classe ABC'?: string;
}

export interface Product {
  id: string;
  datasetId: string;
  tipo: string;
  item: string;
  codigo: string;
  material: string;
  malha: string;
  fio: string;
  largura: string;
  kgM2: number;
  usdM2: number;
  estoque: number;
  emTransito: number;
  emProducao: number;
  cotacao: number;
  po: number;
  producao: number;
  aguardando: number;
  notaFiscal: number;
  container: number;
  embarcado: number;
  transbordo: number;
  atracado: number;
  liberado: number;
  consumoAnoAtualDia: number;
  consumoAnoAnteriorDia: number;
  consumo24MesesDia: number;
  consumoMedioMensal?: number;
  quantidadeTotal24Meses: number;
  relativo: string;
  classeAbc: string;
  subClasseAbc: string;
}

export interface ConsolidatedProduct {
  id: string; // generated based on grouping keys
  isSpecialGroup?: boolean;
  tipo: string; // Misto or specific
  item: string; // from main item
  material: string;
  malha: string;
  fio: string;
  largura: string;
  usdM2: number; // weighted average or simple average
  estoque: number;
  emTransito: number;
  emProducao: number;
  cotacao: number;
  po: number;
  producao: number;
  aguardando: number;
  notaFiscal: number;
  container: number;
  embarcado: number;
  transbordo: number;
  atracado: number;
  liberado: number;
  consumo24MesesDia: number;
  quantidadeTotal24Meses: number;
  classeAbc: string;
  subClasseAbc: string;
  
  // Derived fields
  consumoMedioMensal: number;
  giroEstoqueMensalAtual: number;
  statusEstoqueAtual: 'Crítico' | 'Atenção' | 'Normal' | 'Excesso';
  
  // Interactive fields
  quantidadeSugeridaCompra: number;
  giroEstoqueFuturo: number;
  statusEstoqueFuturo: 'Crítico' | 'Atenção' | 'Normal' | 'Excesso';
  
  // Original products
  originalProducts: Product[];
}

export interface PurchaseOrderItem {
  itemDescription: string;
  type: string;
  code: string;
  malha: string;
  fio: string;
  largura: string;
  material: string;
  quantity: number;
  unitPriceUsd: number;
  totalUsd: number;
  totalBrl: number;
  currentTurnover: number;
  currentStatus: string;
  futureTurnover: number;
  futureStatus: string;
}

export interface PurchaseOrder {
  id: string;
  userId: string;
  userName: string;
  createdAt: string;
  updatedAt: string;
  status: 'programmed' | 'edited' | 'cancelled';
  totalUsd: number;
  totalBrl: number;
  items: PurchaseOrderItem[];
  originalOrderId?: string;
}

export interface Dataset {
  id: string;
  userId: string;
  createdAt: string;
  fileName: string;
  rowCount: number;
}
