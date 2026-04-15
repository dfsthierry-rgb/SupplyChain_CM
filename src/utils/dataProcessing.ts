import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import { RawProduct, Product, ConsolidatedProduct, Settings } from '../types';
import { v4 as uuidv4 } from 'uuid';

export const parseFile = async (file: File): Promise<RawProduct[]> => {
  return new Promise((resolve, reject) => {
    const isCsv = file.name.endsWith('.csv');

    if (isCsv) {
      Papa.parse(file, {
        header: true,
        dynamicTyping: true,
        skipEmptyLines: true,
        complete: (results) => {
          resolve(results.data as RawProduct[]);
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
          resolve(json as RawProduct[]);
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
  return rawProducts.map(raw => ({
    id: uuidv4(),
    datasetId,
    tipo: raw.TIPO || '',
    item: raw.ITEM || '',
    codigo: String(raw.CÓDIGO || ''),
    material: raw.MATERIAL || '',
    malha: String(raw.MALHA || ''),
    fio: String(raw.FIO || ''),
    largura: String(raw.LARGURA || ''),
    kgM2: Number(raw['kg/m²']) || 0,
    usdM2: Number(raw['USD/m²']) || 0,
    estoque: Number(raw.ESTOQUE) || 0,
    emTransito: Number(raw['EM TRÂNSITO']) || 0,
    cotacao: raw.COTAÇÃO || '',
    po: raw.PO || '',
    producao: raw.PRODUÇÃO || '',
    aguardando: raw.AGUARDANDO || '',
    notaFiscal: raw['NOTA FISCAL'] || '',
    container: raw.CONTAINER || '',
    embarcado: raw.EMBARCADO || '',
    transbordo: raw.TRANSBORDO || '',
    atracado: raw.ATRACADO || '',
    liberado: raw.LIBERADO || '',
    consumoAnoAtualDia: Number(raw['CONSUMO ANO ATUAL POR DIA']) || 0,
    consumoAnoAnteriorDia: Number(raw['CONSUMO ANO ANTERIOS POR DIA']) || 0,
    consumo24MesesDia: Number(raw['CONSUMO EM 24 MESES POR DIA']) || 0,
    quantidadeTotal24Meses: Number(raw['QUANTIDADE TOTAL EM 24 MESES']) || 0,
    relativo: String(raw.RELATIVO || raw.GRUPO || '')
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
    const consumo24MesesDia = groupProducts.reduce((sum, p) => sum + p.consumo24MesesDia, 0);
    const quantidadeTotal24Meses = groupProducts.reduce((sum, p) => sum + p.quantidadeTotal24Meses, 0);
    
    const usdM2 = groupProducts.reduce((sum, p) => sum + p.usdM2, 0) / groupProducts.length;

    const consumoMedioMensal = consumo24MesesDia;
    
    const giroEstoqueMensalAtual = consumoMedioMensal > 0 ? estoque / consumoMedioMensal : Infinity;
    
    let statusEstoqueAtual: 'Crítico' | 'Atenção' | 'Normal' | 'Excesso' = 'Excesso';
    if (giroEstoqueMensalAtual < settings.thresholdCritical) statusEstoqueAtual = 'Crítico';
    else if (giroEstoqueMensalAtual < settings.thresholdAttention) statusEstoqueAtual = 'Atenção';
    else if (giroEstoqueMensalAtual < settings.thresholdNormal) statusEstoqueAtual = 'Normal';

    const quantidadeSugeridaCompra = consumoMedioMensal * settings.forecastMonths;

    const giroEstoqueFuturo = consumoMedioMensal > 0 
      ? (estoque + emTransito + quantidadeSugeridaCompra) / consumoMedioMensal 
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
      consumo24MesesDia,
      quantidadeTotal24Meses,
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
