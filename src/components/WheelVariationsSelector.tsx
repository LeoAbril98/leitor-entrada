import React, { useMemo } from 'react';
import { Layers } from 'lucide-react';
import { StockItem } from '../types';
import {
    getModelVariations,
    findBestVariationMatch
} from '../utils/wheelVariations';
import { FINISH_NAMES } from '../utils/finishes';

// Nome padrão → sigla (BLACK DIAMOND → BD), para mostrar como no filtro do Estoque
const SIGLA_OF: Record<string, string> = {};
Object.entries(FINISH_NAMES).forEach(([sigla, name]) => { if (!SIGLA_OF[name]) SIGLA_OF[name] = sigla; });
const siglaOf = (acabamento: string) => SIGLA_OF[acabamento] && SIGLA_OF[acabamento] !== acabamento ? SIGLA_OF[acabamento] : '';

interface WheelVariationsSelectorProps {
    currentItem: StockItem;
    allStock: StockItem[];
    onSelectVariation: (item: StockItem) => void;
}

export const WheelVariationsSelector: React.FC<WheelVariationsSelectorProps> = ({
    currentItem,
    allStock,
    onSelectVariation
}) => {
    const modelData = useMemo(() => {
        return getModelVariations(currentItem, allStock);
    }, [currentItem, allStock]);

    if (!modelData || modelData.totalVariations <= 1) {
        return null;
    }

    const {
        model,
        totalVariations,
        currentVariation,
        allVariations,
        availableMedidas,
        availableFuracoes,
        availableETs,
        availableAcabamentos
    } = modelData;

    const handleSelect = (attribute: 'medida' | 'furacao' | 'et' | 'acabamento', value: string) => {
        if (value === currentVariation[attribute]) return;
        const target = { [attribute]: value };
        const match = findBestVariationMatch(allVariations, target, currentVariation);
        if (match) onSelectVariation(match);
    };

    return (
        <div className="bg-gradient-to-br from-mkr-50/50 via-zinc-50 to-white dark:from-zinc-900/90 dark:via-zinc-800/60 dark:to-zinc-900 p-3.5 sm:p-4 rounded-3xl border-2 border-mkr-200/70 dark:border-mkr-900/50 mb-4 shadow-sm relative overflow-hidden">
            {/* CABEÇALHO */}
            <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-mkr-100 dark:border-zinc-700/60">
                <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-mkr-600 text-white flex items-center justify-center shadow-sm">
                        <Layers className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black uppercase tracking-wider text-mkr-950 dark:text-mkr-200">
                            Variações do Modelo
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-mkr-600 text-white font-mono font-black text-[11px]">
                            {model}
                        </span>
                    </div>
                </div>

                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-mkr-100 dark:bg-mkr-950/80 text-mkr-700 dark:text-mkr-300 border border-mkr-200/60 dark:border-mkr-800/60">
                    {totalVariations} opções
                </span>
            </div>

            {/* SELETORES E-COMMERCE */}
            <div className="space-y-2.5">
                {/* 1. SELETOR DE ARO / TALA (Ex: 15X6, 15X7, 15X8, 18X6, 18X7, 18X8) */}
                {availableMedidas.length > 0 && (
                    <div>
                        <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                Aro / Tala
                            </span>
                            {currentVariation.medida && (
                                <span className="text-[10px] font-bold text-mkr-600 dark:text-mkr-400 font-mono">
                                    {currentVariation.medida}
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                            {availableMedidas.map(medida => {
                                const isCurrent = medida === currentVariation.medida;
                                return (
                                    <button
                                        key={medida}
                                        type="button"
                                        onClick={() => handleSelect('medida', medida)}
                                        className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-black tracking-tight font-mono transition-all active:scale-95 ${isCurrent
                                            ? 'bg-mkr-600 text-white shadow-md shadow-mkr-600/30 ring-2 ring-mkr-600/30'
                                            : 'bg-white dark:bg-zinc-800 hover:bg-mkr-50 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700'
                                            }`}
                                    >
                                        {medida}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* 2. SELETOR DE FURAÇÃO */}
                {availableFuracoes.length > 0 && (
                    <div>
                        <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                Furação
                            </span>
                            {currentVariation.furacao && (
                                <span className="text-[10px] font-bold text-mkr-600 dark:text-mkr-400 font-mono">
                                    {currentVariation.furacao}
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                            {availableFuracoes.map(furacao => {
                                const isCurrent = furacao === currentVariation.furacao;
                                return (
                                    <button
                                        key={furacao}
                                        type="button"
                                        onClick={() => handleSelect('furacao', furacao)}
                                        className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-black tracking-tight font-mono transition-all active:scale-95 ${isCurrent
                                            ? 'bg-mkr-600 text-white shadow-md shadow-mkr-600/30 ring-2 ring-mkr-600/30'
                                            : 'bg-white dark:bg-zinc-800 hover:bg-mkr-50 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700'
                                            }`}
                                    >
                                        {furacao}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* 3. SELETOR DE OFFSET (ET) */}
                {availableETs.length > 0 && (
                    <div>
                        <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                Offset (ET)
                            </span>
                            {currentVariation.et && (
                                <span className="text-[10px] font-bold text-mkr-600 dark:text-mkr-400 font-mono">
                                    ET {currentVariation.et}
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                            {availableETs.map(et => {
                                const isCurrent = et === currentVariation.et;
                                return (
                                    <button
                                        key={et}
                                        type="button"
                                        onClick={() => handleSelect('et', et)}
                                        className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-black tracking-tight font-mono transition-all active:scale-95 ${isCurrent
                                            ? 'bg-mkr-600 text-white shadow-md shadow-mkr-600/30 ring-2 ring-mkr-600/30'
                                            : 'bg-white dark:bg-zinc-800 hover:bg-mkr-50 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700'
                                            }`}
                                    >
                                        ET {et}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* 4. SELETOR DE ACABAMENTO */}
                {availableAcabamentos.length > 0 && (
                    <div>
                        <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                Acabamento
                            </span>
                            {currentVariation.acabamento && (
                                <span className="text-[10px] font-bold text-mkr-600 dark:text-mkr-400">
                                    {siglaOf(currentVariation.acabamento) ? `${siglaOf(currentVariation.acabamento)} · ` : ''}{currentVariation.acabamento}
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                            {[...availableAcabamentos].sort((a, b) => (siglaOf(a) || a).localeCompare(siglaOf(b) || b)).map(acabamento => {
                                const isCurrent = acabamento === currentVariation.acabamento;
                                return (
                                    <button
                                        key={acabamento}
                                        type="button"
                                        onClick={() => handleSelect('acabamento', acabamento)}
                                        className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-black tracking-tight transition-all active:scale-95 ${isCurrent
                                            ? 'bg-mkr-600 text-white shadow-md shadow-mkr-600/30 ring-2 ring-mkr-600/30'
                                            : 'bg-white dark:bg-zinc-800 hover:bg-mkr-50 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700'
                                            }`}
                                    >
                                        {siglaOf(acabamento) ? (
                                            <>
                                                <span className="text-[13px]">{siglaOf(acabamento)}</span>
                                                <span className={`ml-1.5 text-[10px] font-semibold lowercase ${isCurrent ? 'text-white/75' : 'text-zinc-400'}`}>{acabamento}</span>
                                            </>
                                        ) : acabamento}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
