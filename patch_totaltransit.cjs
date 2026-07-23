const fs = require('fs');
const pathUtils = 'src/utils/dataProcessing.ts';
let codeUtils = fs.readFileSync(pathUtils, 'utf8');

codeUtils = codeUtils + `\nexport const getTotalTransit = (p: any) => {
  return (Number(p.cotacao) || 0) + (Number(p.po) || 0) + (Number(p.producao) || 0) + (Number(p.aguardando) || 0) + (Number(p.notaFiscal) || 0) + (Number(p.container) || 0) + (Number(p.embarcado) || 0) + (Number(p.transbordo) || 0) + (Number(p.atracado) || 0) + (Number(p.liberado) || 0);
};\n`;
fs.writeFileSync(pathUtils, codeUtils);

const pathDash = 'src/pages/Dashboard.tsx';
let codeDash = fs.readFileSync(pathDash, 'utf8');
codeDash = codeDash.replace(`import { ConsolidatedProduct, Product } from '../types';`, `import { ConsolidatedProduct, Product } from '../types';\nimport { getTotalTransit } from '../utils/dataProcessing';`);
codeDash = codeDash.replace(`    const getTotalTransit = (p: any) => {
      return (p.cotacao || 0) + (p.po || 0) + (p.producao || 0) + (p.aguardando || 0) + (p.notaFiscal || 0) + (p.container || 0) + (p.embarcado || 0) + (p.transbordo || 0) + (p.atracado || 0) + (p.liberado || 0);
    };`, ``);
fs.writeFileSync(pathDash, codeDash);

const pathRow = 'src/components/ProductRow.tsx';
let codeRow = fs.readFileSync(pathRow, 'utf8');
codeRow = codeRow.replace(`import { ConsolidatedProduct, Product } from '../types';`, `import { ConsolidatedProduct, Product } from '../types';\nimport { getTotalTransit } from '../utils/dataProcessing';`);
codeRow = codeRow.replace(`  const getTotalTransit = (p: Product | ConsolidatedProduct) => {
    return (p.cotacao || 0) + (p.po || 0) + (p.producao || 0) + (p.aguardando || 0) + (p.notaFiscal || 0) + (p.container || 0) + (p.embarcado || 0) + (p.transbordo || 0) + (p.atracado || 0) + (p.liberado || 0);
  };`, ``);
fs.writeFileSync(pathRow, codeRow);
