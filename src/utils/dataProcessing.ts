import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import { RawProduct, Product, ConsolidatedProduct, Settings } from '../types';
import { v4 as uuidv4 } from 'uuid';

export const parseFile = async (file: File): Promise<RawProduct[]> => {
  return new Promise((resolve, reject) => {
    const isCsv = file.name.endsWith('.csv');

    const normalizeKeys = (data: any[]) => {
      return data.map(item => {
        const normalized: any = {};
        for (const key in item) {
          if (Object.prototype.hasOwnProperty.call(item, key)) {
            normalized[key.trim()] = item[key];
          }
        }
        return normalized;
      });
    };

    if (isCsv) {
      Papa.parse(file, {
        header: true,
        dynamicTyping: true,
        skipEmptyLines: true,
        complete: (results) => {
          resolve(normalizeKeys(results.data) as RawProduct[]);
        },
        error: (error) => {
          reject(error);
        }
      });
    } else {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: 'array' });
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];
          const json = XLSX.utils.sheet_to_json(worksheet, { defval: null });
          resolve(normalizeKeys(json) as RawProduct[]);
        } catch (error) {
          reject(error);
        }
      };
      reader.onerror = (error) => reject(error);
      reader.readAsArrayBuffer(file);
    }
  });
};

export const processProducts = (rawProducts: RawProduct[], datasetId: string): Product[] => {
  const parseSafeNumber = (val: any): number => {
    if (val === null || val === undefined || val === '') return 0;
    if (typeof val === 'number') return val;
    // Remove dots (thousands separators in Brazil) and replace comma with dot
    const cleanStr = String(val).replace(/\./g, '').replace(',', '.');
    const parsed = Number(cleanStr);
    return isNaN(parsed) ? 0 : parsed;
  };

  return rawProducts.map(raw => ({
    id: uuidv4(),
    datasetId,
    tipo: String(raw.TIPO || ''),
    item: String(raw.Item || raw.ITEM || ''),
    codigo: String(raw['Código'] || raw.CÓDIGO || ''),
    material: String(raw.MATERIAL || ''),
    malha: String(raw.Malha ?? raw.MALHA ?? ''),
    fio: String(raw.Fio ?? raw.FIO ?? ''),
    largura: String(raw.Largura ?? raw.LARGURA ?? ''),
    kgM2: parseSafeNumber(raw['kg/m²']),
    usdM2: parseSafeNumber(raw['USD/m²']),
    estoque: parseSafeNumber(raw.Estoque ?? raw.ESTOQUE),
    emTransito: parseSafeNumber(raw['Em Trânsito (total)'] ?? raw['EM TRÂNSITO']),
    emProducao: parseSafeNumber(raw['Em Produção (total)']),
    cotacao: parseSafeNumber(raw.Cotado ?? raw.COTAÇÃO),
    po: parseSafeNumber(raw['PO Comprado'] ?? raw.PO),
    producao: parseSafeNumber(raw['Em Produção (PO)'] ?? raw.PRODUÇÃO),
    aguardando: parseSafeNumber(raw.Aguardando ?? raw.AGUARDANDO),
    notaFiscal: parseSafeNumber(raw['Inserido em Invoice'] ?? raw['NOTA FISCAL']),
    container: parseSafeNumber(raw['Inserido em Container'] ?? raw.CONTAINER),
    embarcado: parseSafeNumber(raw.Embarcado ?? raw.EMBARCADO),
    transbordo: parseSafeNumber(raw['Em Transbordo'] ?? raw.TRANSBORDO),
    atracado: parseSafeNumber(raw['Atracado Brasil'] ?? raw.ATRACADO),
    liberado: parseSafeNumber(raw.Liberado ?? raw.LIBERADO),
    consumoAnoAtualDia: parseSafeNumber(raw['Consumo Médio (Ano Atual)'] ?? raw['CONSUMO ANO ATUAL POR DIA']),
    consumoAnoAnteriorDia: parseSafeNumber(raw['Consumo Médio (Ano Anterior)'] ?? raw['CONSUMO ANO ANTERIOS POR DIA']),
    consumo24MesesDia: (raw['Consumo Médio (24m)'] != null && String(raw['Consumo Médio (24m)']).trim() !== '') ? parseSafeNumber(raw['Consumo Médio (24m)']) / 30.4 : parseSafeNumber(raw['CONSUMO EM 24 MESES POR DIA']),
    consumoMedioMensal: (raw['Consumo Médio (24m)'] != null && String(raw['Consumo Médio (24m)']).trim() !== '') ? parseSafeNumber(raw['Consumo Médio (24m)']) : undefined,
    quantidadeTotal24Meses: parseSafeNumber(raw['QUANTIDADE TOTAL EM 24 MESES']),
    relativo: String(raw.RELATIVO || raw.GRUPO || ''),
    classeAbc: String(raw['Classe ABC'] || ''),
    subClasseAbc: String(raw['Sub-classe ABC'] || raw['Sub-Classe ABC'] || '')
  }));
};

export const consolidateProducts = (products: Product[], settings: Settings): ConsolidatedProduct[] => {
  const specialGroupsMap = new Map<string, Product[]>();
  const standardGroups = new Map<string, Product[]>();
  
  // Track which products have been grouped into special groups
  const groupedProductIds = new Set<string>();

  // 1. Process Special Groups
  if (settings.specialGroups && settings.specialGroups.length > 0) {
    settings.specialGroups.forEach(group => {
      const groupCodes = group.codes.map(c => c.trim().toLowerCase());
      const groupProducts = products.filter(p => groupCodes.includes(p.codigo.trim().toLowerCase()));
      if (groupProducts.length > 0) {
        specialGroupsMap.set(group.name, groupProducts);
        groupProducts.forEach(p => groupedProductIds.add(p.id));
      }
    });
  }

  // 2. Process Standard Groups (excluding products already in special groups)
  products.forEach(p => {
    if (!groupedProductIds.has(p.id)) {
      let key = `${p.malha}|${p.fio}|${p.largura}|${p.material}`.toLowerCase();
      if (key === '|||') {
        key = `unique-${p.id}`; // Do not group items that have no attributes to group by
      }
      if (!standardGroups.has(key)) {
        standardGroups.set(key, []);
      }
      standardGroups.get(key)!.push(p);
    }
  });

  const consolidated: ConsolidatedProduct[] = [];

  const createConsolidated = (groupProducts: Product[], isSpecial: boolean, specialName?: string): ConsolidatedProduct => {
    const mainProduct = groupProducts[0];
    
    const types = new Set(groupProducts.map(p => p.tipo));
    const tipo = types.size > 1 ? 'Misto' : mainProduct.tipo;

    const estoque = groupProducts.reduce((sum, p) => sum + Number(p.estoque || 0), 0);
    const emTransito = groupProducts.reduce((sum, p) => sum + Number(p.emTransito || 0), 0);
    const emProducao = groupProducts.reduce((sum, p) => sum + Number(p.emProducao || 0), 0);
    const cotacao = groupProducts.reduce((sum, p) => sum + Number(p.cotacao || 0), 0);
    const po = groupProducts.reduce((sum, p) => sum + Number(p.po || 0), 0);
    const producao = groupProducts.reduce((sum, p) => sum + Number(p.producao || 0), 0);
    const aguardando = groupProducts.reduce((sum, p) => sum + Number(p.aguardando || 0), 0);
    const notaFiscal = groupProducts.reduce((sum, p) => sum + Number(p.notaFiscal || 0), 0);
    const container = groupProducts.reduce((sum, p) => sum + Number(p.container || 0), 0);
    const embarcado = groupProducts.reduce((sum, p) => sum + Number(p.embarcado || 0), 0);
    const transbordo = groupProducts.reduce((sum, p) => sum + Number(p.transbordo || 0), 0);
    const atracado = groupProducts.reduce((sum, p) => sum + Number(p.atracado || 0), 0);
    const liberado = groupProducts.reduce((sum, p) => sum + Number(p.liberado || 0), 0);
    
    const totalTransitDetailed = cotacao + po + producao + aguardando + notaFiscal + container + embarcado + transbordo + atracado + liberado;

    const consumoMedioMensal = groupProducts.reduce((sum, p) => sum + (p.consumoMedioMensal ?? (p.consumo24MesesDia * (settings.daysInMonth || 30.4))), 0);
    const consumo24MesesDia = consumoMedioMensal / (settings.daysInMonth || 30.4);
    const quantidadeTotal24Meses = groupProducts.reduce((sum, p) => sum + p.quantidadeTotal24Meses, 0);
    
    const classeAbc = mainProduct.classeAbc;
    const subClasseAbc = mainProduct.subClasseAbc;
    
    const usdM2 = groupProducts.reduce((sum, p) => sum + p.usdM2, 0) / groupProducts.length;
    
    const giroEstoqueMensalAtual = consumoMedioMensal > 0 ? estoque / consumoMedioMensal : Infinity;
    
    let statusEstoqueAtual: 'Crítico' | 'Atenção' | 'Normal' | 'Excesso' = 'Excesso';
    if (giroEstoqueMensalAtual < settings.thresholdCritical) statusEstoqueAtual = 'Crítico';
    else if (giroEstoqueMensalAtual < settings.thresholdAttention) statusEstoqueAtual = 'Atenção';
    else if (giroEstoqueMensalAtual < settings.thresholdNormal) statusEstoqueAtual = 'Normal';

    let quantidadeSugeridaCompra = 0;
    
    if (consumoMedioMensal > 0) {
      const giroSemCompra = (estoque + totalTransitDetailed) / consumoMedioMensal;
      
      if (giroSemCompra < settings.thresholdNormal) {
        // A sugestão deve ser a quantidade necessária para atingir o topo do status "Normal"
        let sugestao = (settings.thresholdNormal - 0.1) * consumoMedioMensal - (estoque + totalTransitDetailed);
        quantidadeSugeridaCompra = Math.max(0, sugestao);
      }
    }

    const giroEstoqueFuturo = consumoMedioMensal > 0 
      ? (estoque + totalTransitDetailed + quantidadeSugeridaCompra) / consumoMedioMensal 
      : Infinity;
      
    let statusEstoqueFuturo: 'Crítico' | 'Atenção' | 'Normal' | 'Excesso' = 'Excesso';
    if (giroEstoqueFuturo < settings.thresholdCritical) statusEstoqueFuturo = 'Crítico';
    else if (giroEstoqueFuturo < settings.thresholdAttention) statusEstoqueFuturo = 'Atenção';
    else if (giroEstoqueFuturo < settings.thresholdNormal) statusEstoqueFuturo = 'Normal';

    return {
      id: isSpecial ? `special-${uuidv4()}` : uuidv4(),
      isSpecialGroup: isSpecial,
      tipo,
      item: isSpecial ? specialName! : mainProduct.item,
      material: isSpecial ? (new Set(groupProducts.map(p => p.material)).size === 1 ? mainProduct.material : 'Vários') : mainProduct.material,
      malha: isSpecial ? (new Set(groupProducts.map(p => p.malha)).size === 1 ? mainProduct.malha : 'Vários') : mainProduct.malha,
      fio: isSpecial ? (new Set(groupProducts.map(p => p.fio)).size === 1 ? mainProduct.fio : 'Vários') : mainProduct.fio,
      largura: isSpecial ? (new Set(groupProducts.map(p => p.largura)).size === 1 ? mainProduct.largura : 'Vários') : mainProduct.largura,
      usdM2,
      estoque,
      emTransito,
      emProducao,
      cotacao,
      po,
      producao,
      aguardando,
      notaFiscal,
      container,
      embarcado,
      transbordo,
      atracado,
      liberado,
      consumo24MesesDia,
      quantidadeTotal24Meses,
      classeAbc,
      subClasseAbc,
      consumoMedioMensal,
      giroEstoqueMensalAtual,
      statusEstoqueAtual,
      quantidadeSugeridaCompra,
      giroEstoqueFuturo,
      statusEstoqueFuturo,
      originalProducts: groupProducts
    };
  };

  // Add special groups first
  specialGroupsMap.forEach((groupProducts, name) => {
    consolidated.push(createConsolidated(groupProducts, true, name));
  });

  // Add standard groups
  standardGroups.forEach((groupProducts) => {
    consolidated.push(createConsolidated(groupProducts, false));
  });

  return consolidated;
};

export const getTotalTransit = (p: any) => {
  return (Number(p.cotacao) || 0) + (Number(p.po) || 0) + (Number(p.producao) || 0) + (Number(p.aguardando) || 0) + (Number(p.notaFiscal) || 0) + (Number(p.container) || 0) + (Number(p.embarcado) || 0) + (Number(p.transbordo) || 0) + (Number(p.atracado) || 0) + (Number(p.liberado) || 0);
};
