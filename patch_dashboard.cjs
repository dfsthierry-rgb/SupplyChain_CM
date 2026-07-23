const fs = require('fs');

const path = 'src/pages/Dashboard.tsx';
let code = fs.readFileSync(path, 'utf8');

code = code.replace(
`        'Estoque': Number(product.estoque) || 0,
        'Trânsito (Total)': Number(product.emTransito) || 0,
        'Produção (Total)': Number(product.emProducao) || 0,
        'Cotação': Number(product.cotacao) || 0,`,
`        'Estoque': Number(product.estoque) || 0,
        'Cotação': Number(product.cotacao) || 0,`);

code = code.replace(
`            'Estoque': Number(op.estoque) || 0,
            'Trânsito (Total)': Number(op.emTransito) || 0,
            'Produção (Total)': Number(op.emProducao) || 0,
            'Cotação': Number(op.cotacao) || 0,`,
`            'Estoque': Number(op.estoque) || 0,
            'Cotação': Number(op.cotacao) || 0,`);

fs.writeFileSync(path, code);
