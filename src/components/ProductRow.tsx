import React, { memo } from 'react';
import { ChevronUp, ChevronDown } from 'lucide-react';
import { cn } from '../pages/Dashboard';
import { ConsolidatedProduct, Product } from '../types';
import { STATUS_COLORS } from '../pages/Dashboard';
import { getTransitStages } from '../pages/Dashboard';

interface ProductRowProps {
  product: ConsolidatedProduct;
  isSelected: boolean;
  isExpanded: boolean;
  togglePurchaseSelection: (id: string) => void;
  toggleRow: (id: string) => void;
  alternativesMap: Map<string, { similar: Product[], differentMaterial: Product[] }>;
  handleQuantityChange: (id: string, value: string) => void;
  onProgramPurchase: (id: string) => void;
}

export const ProductRow = memo(({
  product,
  isSelected,
  isExpanded,
  togglePurchaseSelection,
  toggleRow,
  alternativesMap,
  handleQuantityChange,
  onProgramPurchase
}: ProductRowProps) => {
  return (
    <React.Fragment>
                  <tr className={cn("transition-colors group", isExpanded ? "bg-slate-50/50 dark:bg-slate-700/50" : "hover:bg-slate-50/50 dark:hover:bg-slate-700/50", isSelected ? "bg-blue-50/40 dark:bg-blue-900/20 border-l-4 border-l-blue-500" : "border-l-4 border-l-transparent")}>
                    <td className="px-4 py-4 whitespace-nowrap text-center">
                      <input 
                        type="checkbox" 
                        className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500 dark:bg-slate-700 cursor-pointer"
                        checked={isSelected}
                        onChange={() => togglePurchaseSelection(product.id)}
                      />
                    </td>
                    <td className="px-2 py-4 whitespace-nowrap text-center">
                      <button 
                        onClick={() => toggleRow(product.id)}
                        className="text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 transition-colors p-1 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1.5">
                        <div className="text-sm font-bold text-slate-900 dark:text-white max-w-[280px]" title={product.item}>{product.item}</div>
                        <div className="flex flex-wrap items-center gap-2">
                          {product.isSpecialGroup ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/50">
                              Grupo Especial
                            </span>
                          ) : (
                            <span className="truncate max-w-[120px] text-xs font-medium text-slate-500 dark:text-slate-400">{product.tipo}</span>
                          )}
                          <span className="truncate max-w-[150px] text-xs text-slate-400 dark:text-slate-500">{product.material}</span>
                        </div>
                        <div className="flex flex-col gap-1">
                          <div className="inline-flex max-w-max items-center font-mono text-[10px] text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700/50">
                            M:{product.malha} · F:{product.fio} · L:{product.largura}
                          </div>
                          {product.classeAbc && (
                            <div className="inline-flex max-w-max items-center font-mono text-[10px] text-slate-500 dark:text-slate-400 bg-amber-50 dark:bg-amber-900/20 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800/50">
                              ABC: {product.classeAbc} {product.subClasseAbc ? `· Sub: ${product.subClasseAbc}` : ''}
                            </div>
                          )}
                        </div>
                        {!product.isSpecialGroup && (alternativesMap.get(product.id)?.similar.length || alternativesMap.get(product.id)?.differentMaterial.length ? true : false) && (
                           <div className="flex gap-2 mt-1">
                             {alternativesMap.get(product.id)?.similar.length ? <span className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold">{alternativesMap.get(product.id)?.similar.length} Similares</span> : null}
                             {alternativesMap.get(product.id)?.differentMaterial.length ? <span className="text-[10px] text-purple-600 dark:text-purple-400 font-semibold">{alternativesMap.get(product.id)?.differentMaterial.length} Outros Mat.</span> : null}
                           </div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="flex flex-col items-center justify-center gap-1">
                        <div className="text-sm font-bold text-slate-900 dark:text-white">{product.estoque.toLocaleString()}</div>
                        {(product.emTransito > 0 || product.emProducao > 0 || product.emCotacao > 0) && (
                          <>
                            <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 px-2 py-0.5 rounded-full" title={getTransitStages(product)}>
                              +{(product.emTransito + product.emProducao + product.emCotacao).toLocaleString()}
                            </div>
                            <div className="text-[9px] text-slate-400 max-w-[100px] leading-tight mt-0.5 text-center">
                              {getTransitStages(product)}
                            </div>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="flex flex-col items-center justify-center gap-1">
                         <div className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                           {product.consumoMedioMensal.toLocaleString(undefined, { maximumFractionDigits: 0 })} <span className="text-[10px] text-slate-400 font-normal">/mês</span>
                         </div>
                         <div className="text-xs font-medium text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-md bg-white dark:bg-slate-800">
                           {product.giroEstoqueMensalAtual === Infinity ? '∞' : product.giroEstoqueMensalAtual.toFixed(1)} meses
                         </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span className={cn("inline-flex items-center px-2.5 py-1 rounded-md text-[11px] uppercase tracking-wider font-bold border", STATUS_COLORS[product.statusEstoqueAtual])}>
                        {product.statusEstoqueAtual}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex flex-col items-end gap-2">
                        {product.quantidadeSugeridaCompra > 0 && (
                          <div className="text-xs font-bold text-orange-600 dark:text-orange-400 flex items-center gap-1">
                            Sugerido: {Math.round(product.quantidadeSugeridaCompra).toLocaleString()}
                          </div>
                        )}
                        <div className="flex items-center justify-end gap-2">
                          <input
                            type="number"
                            value={Math.round(product.quantidadeSugeridaCompra)}
                            onChange={(e) => handleQuantityChange(product.id, e.target.value)}
                            className="w-24 text-right border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-1.5 text-sm font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all bg-slate-50 dark:bg-slate-900 hover:bg-white dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 shadow-inner"
                          />
                          <button
                            onClick={() => {
                              onProgramPurchase(product.id);
                            }}
                            className="bg-blue-600 dark:bg-blue-500 hover:bg-blue-700 dark:hover:bg-blue-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold shadow-sm transition-colors"
                          >
                            Add
                          </button>
                        </div>
                        <div className="text-[10px] text-slate-400 font-medium">
                          Futuro: <span className={product.statusEstoqueFuturo === 'Normal' ? 'text-emerald-500' : 'text-slate-500'}>{product.statusEstoqueFuturo}</span>
                        </div>
                      </div>
                    </td>
                  </tr>
                  
                  {/* Expandable Row Content */}
                  {isExpanded && (
                    <tr className="bg-slate-50 dark:bg-slate-800/30 border-b border-slate-100 dark:border-slate-700/50">
                      <td colSpan={7} className="px-6 py-6 pb-8">
                        <div className="flex flex-wrap gap-6 items-start">
                          <div className="flex-1 min-w-[350px] bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col">
                            <div className="bg-slate-100/50 dark:bg-slate-900/50 px-4 py-3 border-b border-slate-200 dark:border-slate-700">
                              <h5 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                                Itens Consolidados ({product.originalProducts.length})
                              </h5>
                            </div>
                            <div className="overflow-auto max-h-[300px]">
                              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
                                <thead className="bg-slate-50 dark:bg-slate-900/50 sticky top-0 backdrop-blur-md">
                                  <tr>
                                    <th scope="col" className="px-4 py-2 text-left text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Cód / Item</th>
                                    <th scope="col" className="px-4 py-2 text-right text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Est.+Trâns.+Prod.+Cot.</th>
                                    <th scope="col" className="px-4 py-2 text-right text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Giro</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                                  {product.originalProducts.map((op, idx) => (
                                    <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/50">
                                      <td className="px-4 py-2">
                                        <div className="text-xs font-mono text-slate-600 dark:text-slate-400">{op.codigo}</div>
                                        <div className="text-xs font-medium text-slate-900 dark:text-white line-clamp-2 pr-2" title={op.item}>{op.item}</div>
                                      </td>
                                      <td className="px-4 py-2 text-right">
                                        <div className="text-xs font-bold text-slate-700 dark:text-slate-300">{op.estoque.toLocaleString()}</div>
                                        {(op.emTransito > 0 || op.emProducao > 0 || op.emCotacao > 0) && (
                                          <div className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                            +{ (op.emTransito + op.emProducao + op.emCotacao).toLocaleString() }
                                          </div>
                                        )}
                                      </td>
                                      <td className="px-4 py-2 text-right text-xs text-slate-500 dark:text-slate-400">
                                        {op.consumo24MesesDia.toLocaleString(undefined, { maximumFractionDigits: 0 })}/m
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                                <tfoot className="bg-slate-50 dark:bg-slate-900/50 font-bold sticky bottom-0 border-t border-slate-200 dark:border-slate-700">
                                  <tr>
                                    <td className="px-4 py-2 text-right text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-400">Total</td>
                                    <td className="px-4 py-2 text-right text-xs text-slate-900 dark:text-white">{(product.estoque + product.emTransito + product.emProducao + product.emCotacao).toLocaleString()}</td>
                                    <td className="px-4 py-2 text-right text-xs text-slate-900 dark:text-white">{product.consumoMedioMensal.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                                  </tr>
                                </tfoot>
                              </table>
                            </div>
                          </div>

                          {!product.isSpecialGroup && (alternativesMap.get(product.id)?.similar.length || 0) > 0 && (
                            <div className="flex-1 min-w-[350px] bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col">
                              <div className="bg-slate-100/50 dark:bg-slate-900/50 px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                                <h5 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                                  Similares ({alternativesMap.get(product.id)?.similar.length})
                                </h5>
                              </div>
                              <div className="overflow-auto max-h-[300px]">
                                <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
                                  <thead className="bg-slate-50 dark:bg-slate-900/50 sticky top-0 backdrop-blur-md">
                                    <tr>
                                      <th scope="col" className="px-4 py-2 text-left text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Cód / Item</th>
                                      <th scope="col" className="px-4 py-2 text-left text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Specs</th>
                                      <th scope="col" className="px-4 py-2 text-right text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Qtde</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                                    {alternativesMap.get(product.id)?.similar.map((op, idx) => (
                                      <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/50">
                                        <td className="px-4 py-2">
                                          <div className="text-xs font-mono text-slate-600 dark:text-slate-400">{op.codigo}</div>
                                          <div className="text-xs font-medium text-slate-900 dark:text-white line-clamp-2 pr-2" title={op.item}>{op.item}</div>
                                        </td>
                                        <td className="px-4 py-2 whitespace-nowrap text-[10px] font-medium text-slate-500 dark:text-slate-400">M:{op.malha} F:{op.fio}</td>
                                        <td className="px-4 py-2 text-right">
                                          <div className="text-xs font-bold text-slate-700 dark:text-slate-300">{op.estoque.toLocaleString()}</div>
                                          {(op.emTransito > 0 || op.emProducao > 0 || op.emCotacao > 0) && (
                                            <div className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                              +{ (op.emTransito + op.emProducao + op.emCotacao).toLocaleString() }
                                            </div>
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                  <tfoot className="bg-slate-50 dark:bg-slate-900/50 font-bold sticky bottom-0 border-t border-slate-200 dark:border-slate-700">
                                    <tr>
                                      <td colSpan={2} className="px-4 py-2 text-right text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-400">Total Est.+Trâns.+Prod.+Cot.</td>
                                      <td className="px-4 py-2 text-right text-xs text-slate-900 dark:text-white">
                                        {(alternativesMap.get(product.id)?.similar.reduce((sum, p) => sum + p.estoque + p.emTransito + p.emProducao + p.emCotacao, 0) || 0).toLocaleString()}
                                      </td>
                                    </tr>
                                  </tfoot>
                                </table>
                              </div>
                            </div>
                          )}

                          {!product.isSpecialGroup && (alternativesMap.get(product.id)?.differentMaterial.length || 0) > 0 && (
                            <div className="flex-1 min-w-[350px] bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col">
                              <div className="bg-slate-100/50 dark:bg-slate-900/50 px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                                <h5 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                                  Outros Mat. ({alternativesMap.get(product.id)?.differentMaterial.length})
                                </h5>
                              </div>
                              <div className="overflow-auto max-h-[300px]">
                                <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
                                  <thead className="bg-slate-50 dark:bg-slate-900/50 sticky top-0 backdrop-blur-md">
                                    <tr>
                                      <th scope="col" className="px-4 py-2 text-left text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Cód / Item</th>
                                      <th scope="col" className="px-4 py-2 text-left text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Material</th>
                                      <th scope="col" className="px-4 py-2 text-right text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Qtde</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                                    {alternativesMap.get(product.id)?.differentMaterial.map((op, idx) => (
                                      <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/50">
                                        <td className="px-4 py-2">
                                          <div className="text-xs font-mono text-slate-600 dark:text-slate-400">{op.codigo}</div>
                                          <div className="text-xs font-medium text-slate-900 dark:text-white line-clamp-2 pr-2" title={op.item}>{op.item}</div>
                                        </td>
                                        <td className="px-4 py-2 whitespace-nowrap text-[10px] font-medium text-slate-500 dark:text-slate-400">{op.material}</td>
                                        <td className="px-4 py-2 text-right">
                                          <div className="text-xs font-bold text-slate-700 dark:text-slate-300">{op.estoque.toLocaleString()}</div>
                                          {(op.emTransito > 0 || op.emProducao > 0 || op.emCotacao > 0) && (
                                            <div className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                              +{ (op.emTransito + op.emProducao + op.emCotacao).toLocaleString() }
                                            </div>
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                  <tfoot className="bg-slate-50 dark:bg-slate-900/50 font-bold sticky bottom-0 border-t border-slate-200 dark:border-slate-700">
                                    <tr>
                                      <td colSpan={2} className="px-4 py-2 text-right text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-400">Total Est.+Trâns.+Prod.+Cot.</td>
                                      <td className="px-4 py-2 text-right text-xs text-slate-900 dark:text-white">
                                        {(alternativesMap.get(product.id)?.differentMaterial.reduce((sum, p) => sum + p.estoque + p.emTransito + p.emProducao + p.emCotacao, 0) || 0).toLocaleString()}
                                      </td>
                                    </tr>
                                  </tfoot>
                                </table>
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
  );
}, (prevProps, nextProps) => {
  // custom comparison function
  return (
    prevProps.product === nextProps.product &&
    prevProps.isSelected === nextProps.isSelected &&
    prevProps.isExpanded === nextProps.isExpanded &&
    prevProps.alternativesMap.get(prevProps.product.id) === nextProps.alternativesMap.get(nextProps.product.id)
  );
});
