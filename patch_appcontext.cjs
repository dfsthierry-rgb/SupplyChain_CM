const fs = require('fs');

const path = 'src/contexts/AppContext.tsx';
let code = fs.readFileSync(path, 'utf8');

code = code.replace(
`      const giroEstoqueFuturo = p.consumoMedioMensal > 0 
        ? (p.estoque + p.emTransito + (p.emProducao || 0) + quantity) / p.consumoMedioMensal 
        : Infinity;`,
`      const totalTransitDetailed = (p.cotacao || 0) + (p.po || 0) + (p.producao || 0) + (p.aguardando || 0) + (p.notaFiscal || 0) + (p.container || 0) + (p.embarcado || 0) + (p.transbordo || 0) + (p.atracado || 0) + (p.liberado || 0);
      const giroEstoqueFuturo = p.consumoMedioMensal > 0 
        ? (p.estoque + totalTransitDetailed + quantity) / p.consumoMedioMensal 
        : Infinity;`);

code = code.replace(
`      const giroEstoqueFuturo = p.consumoMedioMensal > 0 
        ? (p.estoque + p.emTransito + (p.emProducao || 0) + quantidadeSugeridaCompra) / p.consumoMedioMensal 
        : Infinity;`,
`      const totalTransitDetailed = (p.cotacao || 0) + (p.po || 0) + (p.producao || 0) + (p.aguardando || 0) + (p.notaFiscal || 0) + (p.container || 0) + (p.embarcado || 0) + (p.transbordo || 0) + (p.atracado || 0) + (p.liberado || 0);
      const giroEstoqueFuturo = p.consumoMedioMensal > 0 
        ? (p.estoque + totalTransitDetailed + quantidadeSugeridaCompra) / p.consumoMedioMensal 
        : Infinity;`);

fs.writeFileSync(path, code);
