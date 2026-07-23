const fs = require('fs');

const path = 'src/utils/dataProcessing.ts';
let code = fs.readFileSync(path, 'utf8');

code = code.replace(/const giroSemCompra = \(estoque \+ emTransito \+ emProducao\) \/ consumoMedioMensal;/g, 'const giroSemCompra = (estoque + totalTransitDetailed) / consumoMedioMensal;');
code = code.replace(/let sugestao = \(settings\.thresholdNormal - 0\.1\) \* consumoMedioMensal - \(estoque \+ emTransito \+ emProducao\);/g, 'let sugestao = (settings.thresholdNormal - 0.1) * consumoMedioMensal - (estoque + totalTransitDetailed);');
code = code.replace(/\(estoque \+ emTransito \+ emProducao \+ quantidadeSugeridaCompra\)/g, '(estoque + totalTransitDetailed + quantidadeSugeridaCompra)');

fs.writeFileSync(path, code);
