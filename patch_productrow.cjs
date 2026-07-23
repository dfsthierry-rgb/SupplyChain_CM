const fs = require('fs');

const path = 'src/components/ProductRow.tsx';
let code = fs.readFileSync(path, 'utf8');

code = code.replace(
`  const getTransitStages = (p: Product | ConsolidatedProduct) => {
    const stages = [];
    if (p.po > 0) stages.push(\`PO: \${p.po.toLocaleString()}\`);
    if (p.producao > 0) stages.push(\`Prod: \${p.producao.toLocaleString()}\`);
    if (p.aguardando > 0) stages.push(\`Ag: \${p.aguardando.toLocaleString()}\`);
    if (p.notaFiscal > 0) stages.push(\`NF: \${p.notaFiscal.toLocaleString()}\`);
    if (p.container > 0) stages.push(\`Cont: \${p.container.toLocaleString()}\`);
    if (p.embarcado > 0) stages.push(\`Emb: \${p.embarcado.toLocaleString()}\`);
    if (p.transbordo > 0) stages.push(\`Trans: \${p.transbordo.toLocaleString()}\`);
    if (p.atracado > 0) stages.push(\`Atrac: \${p.atracado.toLocaleString()}\`);
    if (p.liberado > 0) stages.push(\`Lib: \${p.liberado.toLocaleString()}\`);
    return stages.join(' • ');
  };`,
`  const getTotalTransit = (p: Product | ConsolidatedProduct) => {
    return (p.cotacao || 0) + (p.po || 0) + (p.producao || 0) + (p.aguardando || 0) + (p.notaFiscal || 0) + (p.container || 0) + (p.embarcado || 0) + (p.transbordo || 0) + (p.atracado || 0) + (p.liberado || 0);
  };
  
  const getTransitStages = (p: Product | ConsolidatedProduct) => {
    const stages = [];
    if (p.cotacao > 0) stages.push(\`Cot: \${p.cotacao.toLocaleString()}\`);
    if (p.po > 0) stages.push(\`PO: \${p.po.toLocaleString()}\`);
    if (p.producao > 0) stages.push(\`Prod: \${p.producao.toLocaleString()}\`);
    if (p.aguardando > 0) stages.push(\`Ag: \${p.aguardando.toLocaleString()}\`);
    if (p.notaFiscal > 0) stages.push(\`NF: \${p.notaFiscal.toLocaleString()}\`);
    if (p.container > 0) stages.push(\`Cont: \${p.container.toLocaleString()}\`);
    if (p.embarcado > 0) stages.push(\`Emb: \${p.embarcado.toLocaleString()}\`);
    if (p.transbordo > 0) stages.push(\`Trans: \${p.transbordo.toLocaleString()}\`);
    if (p.atracado > 0) stages.push(\`Atrac: \${p.atracado.toLocaleString()}\`);
    if (p.liberado > 0) stages.push(\`Lib: \${p.liberado.toLocaleString()}\`);
    return stages.join(' • ');
  };`);

code = code.replace(/product\.emTransito \+ product\.emProducao/g, 'getTotalTransit(product)');
code = code.replace(/product\.emTransito > 0 \|\| product\.emProducao > 0/g, 'getTotalTransit(product) > 0');

code = code.replace(/op\.emTransito \+ op\.emProducao/g, 'getTotalTransit(op)');
code = code.replace(/op\.emTransito > 0 \|\| op\.emProducao > 0/g, 'getTotalTransit(op) > 0');

code = code.replace(/sum \+ p\.estoque \+ p\.emTransito \+ p\.emProducao/g, 'sum + p.estoque + getTotalTransit(p)');

fs.writeFileSync(path, code);
