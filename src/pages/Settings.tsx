import React, { useState, useEffect } from 'react';
import { useApp } from '../contexts/AppContext';
import { Save, AlertCircle, CheckCircle2, Plus, Trash2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { SpecialGroup } from '../types';
import { v4 as uuidv4 } from 'uuid';

export const Settings: React.FC = () => {
  const { settings, updateSettings } = useApp();
  const [formData, setFormData] = useState({
    forecastMonths: 3,
    safetyMargin: 10,
    daysInMonth: 30.4,
    exchangeRate: 5.0,
    thresholdCritical: 4,
    thresholdAttention: 5,
    thresholdNormal: 7,
  });
  const [specialGroups, setSpecialGroups] = useState<SpecialGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  useEffect(() => {
    if (settings) {
      setFormData({
        forecastMonths: settings.forecastMonths,
        safetyMargin: settings.safetyMargin,
        daysInMonth: settings.daysInMonth,
        exchangeRate: settings.exchangeRate,
        thresholdCritical: settings.thresholdCritical,
        thresholdAttention: settings.thresholdAttention,
        thresholdNormal: settings.thresholdNormal,
      });
      setSpecialGroups(settings.specialGroups || []);
    }
  }, [settings]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: parseFloat(value) || 0
    }));
  };

  const handleAddGroup = () => {
    setSpecialGroups(prev => [...prev, { id: uuidv4(), name: '', codes: [] }]);
  };

  const handleRemoveGroup = (id: string) => {
    setSpecialGroups(prev => prev.filter(g => g.id !== id));
  };

  const handleGroupNameChange = (id: string, name: string) => {
    setSpecialGroups(prev => prev.map(g => g.id === id ? { ...g, name } : g));
  };

  const handleAddCode = (groupId: string) => {
    setSpecialGroups(prev => prev.map(g => g.id === groupId ? { ...g, codes: [...g.codes, ''] } : g));
  };

  const handleRemoveCode = (groupId: string, codeIndex: number) => {
    setSpecialGroups(prev => prev.map(g => {
      if (g.id === groupId) {
        const newCodes = [...g.codes];
        newCodes.splice(codeIndex, 1);
        return { ...g, codes: newCodes };
      }
      return g;
    }));
  };

  const handleCodeChange = (groupId: string, codeIndex: number, value: string) => {
    setSpecialGroups(prev => prev.map(g => {
      if (g.id === groupId) {
        const newCodes = [...g.codes];
        newCodes[codeIndex] = value;
        return { ...g, codes: newCodes };
      }
      return g;
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
      // Validation
      if (formData.thresholdCritical >= formData.thresholdAttention) {
        throw new Error('O limiar crítico deve ser menor que o limiar de atenção.');
      }
      if (formData.thresholdAttention >= formData.thresholdNormal) {
        throw new Error('O limiar de atenção deve ser menor que o limiar normal.');
      }

      // Clean up empty groups or codes
      const cleanedGroups = specialGroups
        .filter(g => g.name.trim() !== '')
        .map(g => ({
          ...g,
          codes: g.codes.filter(c => c.trim() !== '')
        }));

      await updateSettings({ ...formData, specialGroups: cleanedGroups });
      setMessage({ type: 'success', text: 'Configurações salvas com sucesso!' });
      
      setTimeout(() => setMessage(null), 3000);
    } catch (error: any) {
      setMessage({ type: 'error', text: error.message || 'Erro ao salvar configurações.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-4xl mx-auto space-y-8"
    >
      <div>
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight">Configurações do Sistema</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 font-medium">
          Ajuste os parâmetros utilizados para cálculos de sugestão de compra e status de estoque.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
        <form onSubmit={handleSubmit} className="p-8">
          
          <div className="space-y-10">
            {/* Seção: Parâmetros de Compra */}
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-700 pb-3 mb-6">
                Parâmetros de Compra
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">
                    Período de Previsão (Meses)
                  </label>
                  <input
                    type="number"
                    name="forecastMonths"
                    value={formData.forecastMonths}
                    onChange={handleChange}
                    min="1"
                    step="0.5"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 py-2.5 text-slate-900 dark:text-white font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-900 outline-none transition-all"
                  />
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-medium">Para quantos meses deseja comprar estoque.</p>
                </div>
                
                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">
                    Margem de Segurança (%)
                  </label>
                  <input
                    type="number"
                    name="safetyMargin"
                    value={formData.safetyMargin}
                    onChange={handleChange}
                    min="0"
                    step="1"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 py-2.5 text-slate-900 dark:text-white font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-900 outline-none transition-all"
                  />
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-medium">Acréscimo percentual sobre a necessidade calculada.</p>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">
                    Dias no Mês (Fator de Consumo)
                  </label>
                  <input
                    type="number"
                    name="daysInMonth"
                    value={formData.daysInMonth}
                    onChange={handleChange}
                    min="1"
                    step="0.1"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 py-2.5 text-slate-900 dark:text-white font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-900 outline-none transition-all"
                  />
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-medium">Usado para converter consumo diário em mensal.</p>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">
                    Taxa de Câmbio (USD/BRL)
                  </label>
                  <input
                    type="number"
                    name="exchangeRate"
                    value={formData.exchangeRate}
                    onChange={handleChange}
                    min="0.1"
                    step="0.01"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 py-2.5 text-slate-900 dark:text-white font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-900 outline-none transition-all"
                  />
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-medium">Utilizada para estimativa de valor em Reais.</p>
                </div>
              </div>
            </div>

            {/* Seção: Limiares de Giro de Estoque */}
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-700 pb-3 mb-6">
                Limiares de Status de Estoque (Giro em Meses)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <label className="block text-sm font-bold text-red-700 dark:text-red-400 mb-2">
                    Crítico (Abaixo de)
                  </label>
                  <input
                    type="number"
                    name="thresholdCritical"
                    value={formData.thresholdCritical}
                    onChange={handleChange}
                    min="0.1"
                    step="0.5"
                    className="w-full rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/30 dark:bg-red-900/10 px-4 py-2.5 text-slate-900 dark:text-red-100 font-medium focus:border-red-500 focus:ring-2 focus:ring-red-200 dark:focus:ring-red-900 outline-none transition-all"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-bold text-amber-700 dark:text-amber-400 mb-2">
                    Atenção (Abaixo de)
                  </label>
                  <input
                    type="number"
                    name="thresholdAttention"
                    value={formData.thresholdAttention}
                    onChange={handleChange}
                    min="0.1"
                    step="0.5"
                    className="w-full rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/30 dark:bg-amber-900/10 px-4 py-2.5 text-slate-900 dark:text-amber-100 font-medium focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:focus:ring-amber-900 outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-emerald-700 dark:text-emerald-400 mb-2">
                    Normal (Abaixo de)
                  </label>
                  <input
                    type="number"
                    name="thresholdNormal"
                    value={formData.thresholdNormal}
                    onChange={handleChange}
                    min="0.1"
                    step="0.5"
                    className="w-full rounded-xl border border-emerald-200 dark:border-emerald-900/50 px-4 py-2.5 text-slate-900 dark:text-emerald-100 font-medium focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 dark:focus:ring-emerald-900 outline-none transition-all bg-emerald-50/30 dark:bg-emerald-900/10"
                  />
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-medium">Acima deste valor será considerado "Excesso".</p>
                </div>
              </div>
            </div>

            {/* Seção: Grupos Especiais */}
            <div>
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-3 mb-6">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Grupos Especiais (Consolidação Personalizada)
                </h3>
                <button
                  type="button"
                  onClick={handleAddGroup}
                  className="flex items-center gap-1 text-sm font-bold text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 px-3 py-1.5 rounded-lg transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Novo Grupo
                </button>
              </div>
              
              <div className="space-y-6">
                {specialGroups.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400 italic bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl text-center">
                    Nenhum grupo especial configurado. Adicione um grupo para consolidar códigos específicos.
                  </p>
                ) : (
                  specialGroups.map((group) => (
                    <div key={group.id} className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-5 relative">
                      <button
                        type="button"
                        onClick={() => handleRemoveGroup(group.id)}
                        className="absolute top-4 right-4 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
                        title="Remover grupo"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                      
                      <div className="mb-4 pr-10">
                        <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">
                          Nome do Grupo
                        </label>
                        <input
                          type="text"
                          value={group.name}
                          onChange={(e) => handleGroupNameChange(group.id, e.target.value)}
                          placeholder="Ex: 18/0.4/1.00"
                          className="w-full md:w-1/2 rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2 text-slate-900 dark:text-white font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-900 outline-none transition-all bg-white dark:bg-slate-900"
                        />
                      </div>
                      
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="block text-sm font-bold text-slate-700 dark:text-slate-300">
                            Códigos SILÓGICA
                          </label>
                          <button
                            type="button"
                            onClick={() => handleAddCode(group.id)}
                            className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 flex items-center gap-1"
                          >
                            <Plus className="w-3 h-3" /> Adicionar Código
                          </button>
                        </div>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                          {group.codes.map((code, codeIdx) => (
                            <div key={codeIdx} className="flex items-center relative">
                              <input
                                type="text"
                                value={code}
                                onChange={(e) => handleCodeChange(group.id, codeIdx, e.target.value)}
                                placeholder="Código"
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-sm text-slate-900 dark:text-white font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-900 outline-none transition-all bg-white dark:bg-slate-900 pr-8"
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveCode(group.id, codeIdx)}
                                className="absolute right-1 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 p-1 rounded-md"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          ))}
                          {group.codes.length === 0 && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 italic col-span-full">
                              Adicione os códigos que pertencem a este grupo.
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {message && (
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className={`mt-8 p-4 rounded-xl flex items-start gap-3 ${
                message.type === 'success' ? 'bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800' : 'bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800'
              }`}
            >
              {message.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
              )}
              <p className={`text-sm font-bold ${message.type === 'success' ? 'text-emerald-800 dark:text-emerald-200' : 'text-red-800 dark:text-red-200'}`}>
                {message.text}
              </p>
            </motion.div>
          )}

          <div className="mt-10 pt-6 border-t border-slate-100 dark:border-slate-700 flex justify-end">
            <button
              type="submit"
              disabled={loading}
              className={`flex items-center gap-2 px-8 py-3 rounded-xl font-medium transition-all shadow-md ${
                loading
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed shadow-none'
                  : 'bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-700 hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0'
              }`}
            >
              {loading ? (
                <>
                  <div className="w-5 h-5 border-2 border-slate-400 border-t-transparent rounded-full animate-spin"></div>
                  <span>Salvando...</span>
                </>
              ) : (
                <>
                  <Save className="w-5 h-5" />
                  <span>Salvar Configurações</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </motion.div>
  );
};
