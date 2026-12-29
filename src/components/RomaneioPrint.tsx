import React, { useEffect } from 'react';
import type { Romaneio } from '../services/romaneioService';
import type { RomaneioGrupo } from './RomaneioModule';

interface RomaneioPrintProps {
    activeRomaneio: Romaneio;
    tipoFilter: 'PR' | 'SC' | 'CM' | 'TODOS';
    foreignOrigin: 'SC' | 'CM';
    groupsByAro: RomaneioGrupo[];
    totalRodas: number;
    totalCaixas: number;
}

/**
 * Folha impressa do Romaneio. Não aparece na tela: é a mesma folha de sempre,
 * separada para o visual do app poder mudar sem mexer no papel.
 */
export const RomaneioPrint: React.FC<RomaneioPrintProps> = ({ activeRomaneio, tipoFilter, foreignOrigin, groupsByAro, totalRodas, totalCaixas }) => {
    // A folha usa outra fonte que a tela: baixa antes, senão a primeira impressão sai com a letra errada.
    useEffect(() => {
        ['400', '500', '600', '700'].forEach(peso => document.fonts?.load(`${peso} 12px Inter`, 'Aã').catch(() => {}));
        ['400', '500'].forEach(peso => document.fonts?.load(`${peso} 12px "JetBrains Mono"`, 'Aã').catch(() => {}));
    }, []);

    const dataDisplay = (activeRomaneio.dataCriacao ? new Date(activeRomaneio.dataCriacao) : new Date())
        .toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

    return (
        <div className="hidden print:block min-h-screen bg-[#F8FAFC] dark:bg-slate-950 text-slate-800 dark:text-slate-100 antialiased print:p-0 print:m-0 print:bg-white print:overflow-visible overflow-x-clip w-full max-w-full">
            <style dangerouslySetInnerHTML={{ __html: `
                @page {
                    size: A4 portrait;
                    margin: 8mm 8mm 8mm 8mm;
                }
                @media print {
                    html, body {
                        background: #ffffff !important;
                        color: #0f172a !important;
                        font-size: 12px !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        overflow: visible !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    /* Eliminação total de cantos arredondados e sombras no papel */
                    *, *::before, *::after {
                        box-shadow: none !important;
                        text-shadow: none !important;
                        border-radius: 0 !important;
                    }
                    div, section, main, article {
                        overflow: visible !important;
                        border-radius: 0 !important;
                    }
                    table {
                        border-collapse: collapse !important;
                        width: 100% !important;
                    }
                    thead {
                        display: table-header-group !important;
                    }
                    tr {
                        page-break-inside: avoid !important;
                        break-inside: avoid !important;
                    }
                    .print-section {
                        page-break-inside: auto;
                        break-inside: auto;
                        margin-bottom: 6px !important;
                        border-radius: 0 !important;
                    }
                    .print-aro-header {
                        page-break-after: avoid !important;
                        break-after: avoid !important;
                        border-radius: 0 !important;
                    }
                }
            ` }} />

            <div className="max-w-5xl mx-auto p-2.5 sm:p-6 md:p-8 space-y-4 sm:space-y-6 w-full max-w-full print:max-w-none print:w-full print:p-0 print:m-0 print:space-y-1.5 print:overflow-visible">
            <div className="bg-white dark:bg-slate-900 rounded-[20px] sm:rounded-[28px] p-3.5 sm:p-8 md:p-10 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4 sm:space-y-6 print:border-none print:shadow-none print:p-0 print:m-0 print:space-y-1.5 print:rounded-none print:overflow-visible w-full max-w-full overflow-visible">

                {/* CABEÇALHO DO RELATÓRIO */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 sm:pb-4 border-b border-slate-100 dark:border-slate-800/80 print:pb-2 print:mb-2 print:border-b-2 print:border-slate-900">
                    <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">

                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h1 className="text-lg sm:text-2xl font-black text-[#1E293B] dark:text-white tracking-tight uppercase truncate print:text-xl print:font-black print:tracking-normal">
                                    {tipoFilter === 'TODOS'
                                        ? 'RELATÓRIO CONSOLIDADO • PARANÁ + SANTA CATARINA'
                                        : tipoFilter === 'CM'
                                            ? 'RELATORIO DE CAMINHAO · CAMPINAS (CM)'
                                        : tipoFilter === 'SC'
                                            ? 'RELATÓRIO DE CAMINHÃO • SANTA CATARINA (SC)'
                                            : 'RELATÓRIO DE CAMINHÃO • PARANÁ (PR)'}
                                </h1>
                            </div>
                            <p className="text-[10px] sm:text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-0.5 truncate print:text-xs print:text-slate-800 print:font-bold">
                                {activeRomaneio.titulo || 'RODAS E CAIXAS EM ESTOQUE'}
                                {activeRomaneio.clienteOuDestino ? ` • ${activeRomaneio.clienteOuDestino}` : ''}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-4 text-slate-500 dark:text-slate-400 text-xs sm:text-sm font-semibold self-start sm:self-center shrink-0 print:items-center">
                        {/* Resumo de Totais em Destaque na Impressão (Grande e Fácil de Ler) */}
                        <div className="hidden print:flex items-center gap-4 px-3.5 py-1.5 bg-slate-100 border-2 border-slate-900 text-slate-900">
                            <div className="flex items-baseline gap-1.5">
                                <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">TOTAL RODAS:</span>
                                <span className="text-xl font-black text-black leading-none">{totalRodas}</span>
                                <span className="text-xs font-black uppercase text-indigo-700">un</span>
                            </div>
                            <span className="text-slate-400 font-black">|</span>
                            <div className="flex items-baseline gap-1.5">
                                <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">TOTAL CAIXAS:</span>
                                <span className="text-xl font-black text-black leading-none">{totalCaixas}</span>
                                <span className="text-xs font-black uppercase text-indigo-700">cx</span>
                            </div>
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-500 print:text-xs print:font-bold print:text-slate-700">
                            <span>{dataDisplay}</span>
                        </div>
                    </div>
                </div>

                {/* LISTA AGRUPADA POR ARO (Responsiva: Desktop Tabela | Mobile Lista Fluida Sem Scroll) */}
                <div className="space-y-3 sm:space-y-4 pt-1 w-full max-w-full print:space-y-1.5 print:pt-0">
                    {groupsByAro.length === 0 ? (
                        <div className="p-8 text-center text-slate-400 text-sm">
                            Nenhuma roda encontrada para os filtros aplicados.
                        </div>
                    ) : (
                        groupsByAro.map((group) => {
                            const aroTotalRodas = group.itens.reduce((acc, i) => acc + i.quantidade, 0);
                            const aroTotalCaixas = group.itens.reduce((acc, i) => acc + i.boxInfo.caixas, 0);

                            return (
                                <div
                                    key={group.aro}
                                    className="print-section rounded-xl sm:rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-visible shadow-xs w-full max-w-full print:rounded-none print:border print:border-slate-300 print:shadow-none print:overflow-visible"
                                >
                                    {/* CABEÇALHO UNIFICADO DO ARO + COLUNAS (STICKY AO ROLAR) */}
                                    <div className="sticky top-[47px] sm:top-[53px] z-20 bg-white dark:bg-slate-900 rounded-t-xl sm:rounded-t-2xl shadow-xs print:static print:shadow-none">
                                        {/* LINHA 1: Aro X • Y modelos • Z un • W cx */}
                                        <div className="print-aro-header bg-slate-100/95 dark:bg-slate-800/95 backdrop-blur-md px-4 py-2.5 border-b border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between flex-wrap gap-2 rounded-t-xl sm:rounded-t-2xl print:rounded-none print:bg-slate-200 print:border-b print:border-slate-300">
                                            <div className="flex items-center gap-2.5 print:gap-1.5">
                                                <span className="inline-flex items-center justify-center px-3 py-1 rounded-lg bg-indigo-600 text-white font-black text-xs tracking-wider shadow-2xs print:px-1.5 print:py-0 print:text-[10px] print:rounded print:bg-slate-900">
                                                    ARO {group.aro}
                                                </span>
                                                <span className="text-xs sm:text-sm font-black text-slate-800 dark:text-slate-100 print:text-[10px]">
                                                    {group.itens.length} {group.itens.length === 1 ? 'modelo' : 'modelos'}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2 sm:gap-3 text-xs font-bold text-slate-500 dark:text-slate-400 print:text-[10px] print:gap-1.5">
                                                <span className="inline-flex items-center gap-1">
                                                    <strong className="text-slate-800 dark:text-slate-100 font-black print:text-black">{aroTotalRodas}</strong> un
                                                </span>
                                                <span>•</span>
                                                <span className="inline-flex items-center gap-1">
                                                    <strong className="text-slate-800 dark:text-slate-100 font-black print:text-black">{aroTotalCaixas}</strong> cx
                                                </span>
                                            </div>
                                        </div>

                                    </div>

                                    {/* CONTEÚDO PRINCIPAL (100% DA LARGURA): MOBILE LISTA | TABLET & PC TABELA ALINHADA */}
                                    <div className="w-full max-w-full">

                                        {/* VISÃO DESKTOP & TABLET (>= md): TABELA AMPLIADA */}
                                        <div className="hidden md:block print:block w-full overflow-x-auto print:overflow-visible">
                                            <table className="w-full text-left text-[14px] table-fixed print:text-[12px]">
                                                <colgroup>
                                                    <col className="w-auto" />
                                                    <col className="w-52 sm:w-56 print:w-36" />
                                                    <col className="w-32 sm:w-36 print:w-24" />
                                                    <col className="w-32 sm:w-36 print:w-24" />
                                                </colgroup>
                                                {/* Thead apenas para impressão em papel para repetir cabeçalhos entre páginas */}
                                                <thead className="hidden print:table-header-group">
                                                    <tr className="print:bg-slate-100 print:text-slate-900 print:text-[11px] print:border-b print:border-slate-300">
                                                        <th className="print:py-1.5 print:px-2 text-left">DESCRIÇÃO</th>
                                                        <th className="print:py-1.5 print:px-1.5 text-center">QTD NO CAMINHÃO</th>
                                                        <th className="print:py-1.5 print:px-1 text-center">{tipoFilter === 'PR' ? 'LOCAL' : `ESTOQUE ${foreignOrigin}`}</th>
                                                        <th className="print:py-1.5 print:px-1 text-center">ESTOQUE PR</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-medium print:divide-slate-200">
                                                    {group.itens.map((it) => (
                                                        <tr
                                                            key={it.id}
                                                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors print:hover:bg-transparent print:border-b print:border-slate-200"
                                                        >
                                                            {/* FOTO E CÓDIGO (OCULTOS NO PRINT) + DESCRIÇÃO MAIOR */}
                                                            <td className="py-3.5 px-5 text-left print:py-1 print:px-2">
                                                                <div className="flex items-center gap-3.5 print:gap-0">

                                                                    <div className="min-w-0 flex-1">
                                                                        <div className="flex items-center gap-2 flex-wrap">
                                                                            <span className="font-black text-slate-900 dark:text-white text-base sm:text-[17px] block leading-snug print:text-[13px] print:font-bold print:leading-snug">
                                                                                {it.descricao || it.codigo}
                                                                            </span>

                                                                            {/* MOSTRAR QUAL É DO PARANÁ E QUAL É DE SC NO MODO VER OS 2 JUNTOS */}
                                                                            {tipoFilter === 'TODOS' && (
                                                                                <div className="inline-flex items-center gap-1.5 print:inline-block print:text-[10px] print:font-black">
                                                                                    {it.origemEstado === 'PR' && (
                                                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                                                                            <span>Carga PR</span>
                                                                                        </span>
                                                                                    )}
                                                                                    {it.origemEstado === 'SC' && (
                                                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                                                                            <span>Carga SC</span>
                                                                                        </span>
                                                                                    )}
                                                                                    {it.origemEstado === 'AMBOS' && (
                                                                                        <div className="inline-flex items-center gap-1">
                                                                                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-black uppercase bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                                                                                <span>PR: {it.qtdPR}</span>
                                                                                            </span>
                                                                                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                                                                                <span>SC: {it.qtdSC}</span>
                                                                                            </span>
                                                                                        </div>
                                                                                    )}
                                                                                </div>
                                                                            )}
                                                                        </div>

                                                                    </div>
                                                                </div>
                                                            </td>

                                                            {/* QUANTIDADE NO CAMINHÃO */}
                                                            <td className="py-3.5 px-4 text-center whitespace-nowrap print:py-1 print:px-1.5">
                                                                <div className="inline-flex flex-col items-center print:flex-row print:justify-center print:items-baseline print:gap-1.5">
                                                                    <div className="flex items-baseline gap-1">
                                                                        <span className="font-black text-slate-900 dark:text-white text-xl sm:text-2xl tracking-tight print:text-[13.5px] print:font-black">
                                                                            {it.quantidade}
                                                                        </span>
                                                                        <span className="text-xs font-black uppercase text-indigo-600 dark:text-indigo-400 print:text-[10px] print:text-slate-700">
                                                                            un
                                                                        </span>
                                                                    </div>
                                                                    <span className="text-xs sm:text-sm font-bold text-slate-400 dark:text-slate-500 mt-0.5 print:mt-0 print:text-[11.5px] print:font-medium print:text-slate-600">
                                                                        ({it.boxInfo.caixas} cx)
                                                                    </span>
                                                                </div>
                                                            </td>

                                                            {/* Estoques por estado */}
                                                            {tipoFilter === 'PR' ? (
                                                                <td className="py-3.5 px-3 text-center print:py-1 print:px-1">
                                                                    <span className="font-mono font-black text-xs sm:text-sm text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 inline-block break-words max-w-full print:p-0 print:bg-transparent print:border-none print:text-[11.5px]">
                                                                        {it.local || 'SEM LOCAL'}
                                                                    </span>
                                                                </td>
                                                            ) : (
                                                                <>
                                                                    {/* ESTOQUE SC */}
                                                                    <td className="py-3.5 px-3 text-center print:py-1 print:px-1">
                                                                        <span className="inline-flex items-center justify-center min-w-[50px] px-2.5 py-1 rounded-xl text-xs sm:text-sm font-black border shadow-2xs bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border-emerald-200/90 dark:border-emerald-900/40 print:min-w-0 print:p-0 print:bg-transparent print:border-none print:text-[11.5px] print:font-black print:shadow-none print:text-slate-800">
                                                                            {it.estoqueSC === null ? 'Indisponível' : `${it.estoqueSC} un`}
                                                                        </span>
                                                                    </td>
                                                                </>
                                                            )}

                                                                    {/* ESTOQUE PR */}
                                                                    <td className="py-3.5 px-3 text-center print:py-1 print:px-1">
                                                                        <span className="inline-flex items-center justify-center min-w-[50px] px-2.5 py-1 rounded-xl text-xs sm:text-sm font-black border shadow-2xs bg-blue-50/80 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 border-blue-200/90 dark:border-blue-900/40 print:min-w-0 print:p-0 print:bg-transparent print:border-none print:text-[11.5px] print:font-black print:shadow-none print:text-slate-800">
                                                                            {it.estoquePR} un
                                                                        </span>
                                                                    </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* RODAPÉ DO RELATÓRIO */}
                <div className="pt-3 sm:pt-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-bold text-slate-500 dark:text-slate-400 print:pt-1 print:border-t print:border-slate-300 print:text-[9.5px]">
                    <div className="flex items-center gap-2 print:text-slate-700">
                        <span>
                            Total de rodas: <strong className="text-slate-800 dark:text-slate-100 font-black print:text-black">{totalRodas}</strong>
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">|</span>
                        <span>
                            Total de caixas: <strong className="text-slate-800 dark:text-slate-100 font-black print:text-black">{totalCaixas}</strong>
                        </span>
                    </div>

                    <span className="text-[11px] font-semibold text-slate-400 print:text-[9px]">
                        Emitido em {new Date().toLocaleDateString('pt-BR')} às {new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                </div>
            </div>
            </div>
        </div>
    );
};
