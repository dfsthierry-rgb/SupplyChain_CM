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
    cotacao: String(raw.Cotado ?? raw.COTAÇÃO ?? ''),
    po: String(raw['PO Comprado'] ?? raw.PO ?? ''),
    producao: String(raw['Em Produção (PO)'] ?? raw.PRODUÇÃO ?? ''),
    aguardando: String(raw.Aguardando ?? raw.AGUARDANDO ?? ''),
    notaFiscal: String(raw['Inserido em Invoice'] ?? raw['NOTA FISCAL'] ?? ''),
    container: String(raw['Inserido em Container'] ?? raw.CONTAINER ?? ''),
    embarcado: String(raw.Embarcado ?? raw.EMBARCADO ?? ''),
    transbordo: String(raw['Em Transbordo'] ?? raw.TRANSBORDO ?? ''),
    atracado: String(raw['Atracado Brasil'] ?? raw.ATRACADO ?? ''),
    liberado: String(raw.Liberado ?? raw.LIBERADO ?? ''),
    consumoAnoAtualDia: parseSafeNumber(raw['Consumo Médio (Ano Atual)'] ?? raw['CONSUMO ANO ATUAL POR DIA']),
    consumoAnoAnteriorDia: parseSafeNumber(raw['Consumo Médio (Ano Anterior)'] ?? raw['CONSUMO ANO ANTERIOS POR DIA']),
    consumo24MesesDia: parseSafeNumber(raw['Consumo Médio (24m)'] ?? raw['CONSUMO EM 24 MESES POR DIA']),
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
      const key = `${p.malha}|${p.fio}|${p.largura}|${p.material}`.toLowerCase();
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

    const estoque = groupProducts.reduce((sum, p) => sum + p.estoque, 0);
    const emTransito = groupProducts.reduce((sum, p) => sum + p.emTransito, 0);
    const emProducao = groupProducts.reduce((sum, p) => sum + p.emProducao, 0);
    const consumo24MesesDia = groupProducts.reduce((sum, p) => sum + p.consumo24MesesDia, 0);
    const quantidadeTotal24Meses = groupProducts.reduce((sum, p) => sum + p.quantidadeTotal24Meses, 0);
    
    const classeAbc = mainProduct.classeAbc;
    const subClasseAbc = mainProduct.subClasseAbc;
    
    const usdM2 = groupProducts.reduce((sum, p) => sum + p.usdM2, 0) / groupProducts.length;

    const consumoMedioMensal = consumo24MesesDia;
    
    const giroEstoqueMensalAtual = consumoMedioMensal > 0 ? estoque / consumoMedioMensal : Infinity;
    
    let statusEstoqueAtual: 'Crítico' | 'Atenção' | 'Normal' | 'Excesso' = 'Excesso';
    if (giroEstoqueMensalAtual < settings.thresholdCritical) statusEstoqueAtual = 'Crítico';
    else if (giroEstoqueMensalAtual < settings.thresholdAttention) statusEstoqueAtual = 'Atenção';
    else if (giroEstoqueMensalAtual < settings.thresholdNormal) statusEstoqueAtual = 'Normal';

    let quantidadeSugeridaCompra = 0;
    
    if (consumoMedioMensal > 0) {
      const giroSemCompra = (estoque + emTransito + emProducao) / consumoMedioMensal;
      
      if (giroSemCompra < settings.thresholdNormal) {
        // Se estiver abaixo de Excesso, sugerimos compra baseada no forecast
        let sugestao = consumoMedioMensal * settings.forecastMonths;
        
        // Verificamos se a sugestão vai gerar Excesso
        const giroComCompra = (estoque + emTransito + emProducao + sugestao) / consumoMedioMensal;
        
        if (giroComCompra >= settings.thresholdNormal) {
          // Se gerar excesso, limitamos para ficar no topo do Normal (um pouco abaixo do threshold)
          sugestao = (settings.thresholdNormal - 0.1) * consumoMedioMensal - (estoque + emTransito + emProducao);
        }
        
        quantidadeSugeridaCompra = Math.max(0, sugestao);
      }
    }

    const giroEstoqueFuturo = consumoMedioMensal > 0 
      ? (estoque + emTransito + emProducao + quantidadeSugeridaCompra) / consumoMedioMensal 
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
