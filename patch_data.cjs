const fs = require('fs');

const path = 'src/utils/dataProcessing.ts';
let code = fs.readFileSync(path, 'utf8');

code = code.replace(
`    const emTransito = groupProducts.reduce((sum, p) => sum + Number(p.emTransito || 0), 0);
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
    const liberado = groupProducts.reduce((sum, p) => sum + Number(p.liberado || 0), 0);`,
`    const emTransito = groupProducts.reduce((sum, p) => sum + Number(p.emTransito || 0), 0);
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
    
    const totalTransitDetailed = cotacao + po + producao + aguardando + notaFiscal + container + embarcado + transbordo + atracado + liberado;`);

code = code.replace(
`    if (consumoMedioMensal > 0) {
      const giroSemCompra = (estoque + emTransito + emProducao) / consumoMedioMensal;
            
      if (giroSemCompra < settings.thresholdNormal) {
        // A sugestão deve ser a quantidade necessária para atingir o topo do status "Normal"
        let sugestao = (settings.thresholdNormal - 0.1) * consumoMedioMensal - (estoque + emTransito + emProducao);
        quantidadeSugeridaCompra = Math.max(0, sugestao);
      }
    }

    const giroEstoqueFuturo = consumoMedioMensal > 0 
      ? (estoque + emTransito + emProducao + quantidadeSugeridaCompra) / consumoMedioMensal 
      : Infinity;`,
`    if (consumoMedioMensal > 0) {
      const giroSemCompra = (estoque + totalTransitDetailed) / consumoMedioMensal;
            
      if (giroSemCompra < settings.thresholdNormal) {
        // A sugestão deve ser a quantidade necessária para atingir o topo do status "Normal"
        let sugestao = (settings.thresholdNormal - 0.1) * consumoMedioMensal - (estoque + totalTransitDetailed);
        quantidadeSugeridaCompra = Math.max(0, sugestao);
      }
    }

    const giroEstoqueFuturo = consumoMedioMensal > 0 
      ? (estoque + totalTransitDetailed + quantidadeSugeridaCompra) / consumoMedioMensal 
      : Infinity;`);

fs.writeFileSync(path, code);
