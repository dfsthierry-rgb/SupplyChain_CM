const fs = require('fs');

const path = 'src/pages/Dashboard.tsx';
let code = fs.readFileSync(path, 'utf8');

code = code.replace(
`    const tableColumn = ["Código", "Item", "Tipo", "Malha", "Material", "Classe", "Sub", "Estoque", "Trânsito", "Produção", "Etapas Trânsito", "Consumo (M/Mês)", "Giro Atual", "Status Atual", "Sugestão Compra", "Status Futuro"];
    const tableRows = filteredProducts.flatMap(product => {
      const rows = [[
        'originalProducts' in product ? product.originalProducts.map(op => op.codigo).join(', ') : '',
        product.item,
        product.tipo,
        product.malha,
        product.material,
        product.classeAbc || '',
        product.subClasseAbc || '',
        Number(product.estoque).toLocaleString('pt-BR'),
        Number(product.emTransito).toLocaleString('pt-BR'),
        Number(product.emProducao).toLocaleString('pt-BR'),
        getTransitStages(product),
        Number(product.consumoMedioMensal).toLocaleString('pt-BR', { maximumFractionDigits: 0 }),
        product.giroEstoqueMensalAtual === Infinity ? '∞' : Number(product.giroEstoqueMensalAtual).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
        product.statusEstoqueAtual,
        Math.round(Number(product.quantidadeSugeridaCompra)).toLocaleString('pt-BR'),
        product.statusEstoqueFuturo
      ]];`,
`    const tableColumn = ["Código", "Item", "Tipo", "Malha", "Material", "Classe", "Sub", "Estoque", "Etapas Trânsito", "Total em Trânsito", "Consumo (M/Mês)", "Giro Atual", "Status Atual", "Sugestão Compra", "Status Futuro"];
    
    const getTotalTransit = (p: any) => {
      return (p.cotacao || 0) + (p.po || 0) + (p.producao || 0) + (p.aguardando || 0) + (p.notaFiscal || 0) + (p.container || 0) + (p.embarcado || 0) + (p.transbordo || 0) + (p.atracado || 0) + (p.liberado || 0);
    };
    
    const tableRows = filteredProducts.flatMap(product => {
      const rows = [[
        'originalProducts' in product ? product.originalProducts.map(op => op.codigo).join(', ') : '',
        product.item,
        product.tipo,
        product.malha,
        product.material,
        product.classeAbc || '',
        product.subClasseAbc || '',
        Number(product.estoque).toLocaleString('pt-BR'),
        getTransitStages(product),
        getTotalTransit(product).toLocaleString('pt-BR'),
        Number(product.consumoMedioMensal).toLocaleString('pt-BR', { maximumFractionDigits: 0 }),
        product.giroEstoqueMensalAtual === Infinity ? '∞' : Number(product.giroEstoqueMensalAtual).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
        product.statusEstoqueAtual,
        Math.round(Number(product.quantidadeSugeridaCompra)).toLocaleString('pt-BR'),
        product.statusEstoqueFuturo
      ]];`);
      
code = code.replace(
`        product.originalProducts.forEach(op => {
          rows.push([
            op.codigo,
            op.item,
            op.tipo,
            op.malha,
            op.material,
            op.classeAbc || '',
            op.subClasseAbc || '',
            Number(op.estoque).toLocaleString('pt-BR'),
            Number(op.emTransito).toLocaleString('pt-BR'),
            Number(op.emProducao).toLocaleString('pt-BR'),
            getTransitStages(op),
            Number(op.consumoMedioMensal || (op.consumo24MesesDia * 30.4)).toLocaleString('pt-BR', { maximumFractionDigits: 0 }),
            '-',
            '-',
            '-',
            '-'
          ]);
        });`,
`        product.originalProducts.forEach(op => {
          rows.push([
            op.codigo,
            op.item,
            op.tipo,
            op.malha,
            op.material,
            op.classeAbc || '',
            op.subClasseAbc || '',
            Number(op.estoque).toLocaleString('pt-BR'),
            getTransitStages(op),
            getTotalTransit(op).toLocaleString('pt-BR'),
            Number(op.consumoMedioMensal || (op.consumo24MesesDia * 30.4)).toLocaleString('pt-BR', { maximumFractionDigits: 0 }),
            '-',
            '-',
            '-',
            '-'
          ]);
        });`);

fs.writeFileSync(path, code);
