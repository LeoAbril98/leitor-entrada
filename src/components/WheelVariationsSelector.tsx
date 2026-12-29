import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { StockItem } from '../types';
import {
    getModelVariations,
    findBestVariationMatch
} from '../utils/wheelVariations';
import { FINISH_NAMES } from '../utils/finishes';
import { cn } from '../utils';
import { Sheet } from './ui/parts';

// Nome padrão → sigla (BLACK DIAMOND → BD), para mostrar como no filtro do Estoque
const SIGLA_OF: Record<string, string> = {};
Object.entries(FINISH_NAMES).forEach(([sigla, name]) => { if (!SIGLA_OF[name]) SIGLA_OF[name] = sigla; });
const siglaOf = (acabamento: string) => SIGLA_OF[acabamento] && SIGLA_OF[acabamento] !== acabamento ? SIGLA_OF[acabamento] : '';

interface WheelVariationsSelectorProps {
    currentItem: StockItem;
    allStock: StockItem[];
    onSelectVariation: (item: StockItem) => void;
    onOverlay: (aberta: boolean) => void;
}

export const WheelVariationsSelector: React.FC<WheelVariationsSelectorProps> = ({
    currentItem,
    allStock,
    onSelectVariation,
    onOverlay
}) => {
    const [aberto, setAberto] = useState(false);
    // Avisa a tela no mesmo instante, para o leitor voltar a funcionar assim que a janela fecha
    const abrir = (v: boolean) => { setAberto(v); onOverlay(v); };
    useEffect(() => () => onOverlay(false), [onOverlay]);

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

    type Atributo = Parameters<typeof handleSelect>[0];
    const cores = [...availableAcabamentos].sort((a, b) => (siglaOf(a) || a).localeCompare(siglaOf(b) || b));
    const grupos = ([
        ['medida', 'Aro e tala', 'Aro e tala', availableMedidas],
        ['furacao', 'Furação', 'Furação', availableFuracoes],
        ['et', 'Offset (ET)', 'ET', availableETs],
        ['acabamento', 'Acabamento', 'Cor', cores],
    ] as [Atributo, string, string, string[]][]).filter(([, , , valores]) => valores.length > 0);

    const lista = (
        <div className="mk-groups">
            {grupos.map(([attr, nome, , valores]) => (
                <div key={attr}>
                    <h3>{nome}</h3>
                    <div>
                        {valores.map(v => {
                            const on = v === currentVariation[attr];
                            const sigla = attr === 'acabamento' ? siglaOf(v) : '';
                            return (
                                <button key={v} type="button" className={cn(on && 'mk-sel')} aria-pressed={on} onClick={() => handleSelect(attr, v)}>
                                    {sigla || v}{sigla && <small>{v.toLowerCase()}</small>}
                                </button>
                            );
                        })}
                    </div>
                </div>
            ))}
        </div>
    );

    return (
        <>
            {/* Celular: resumo que abre a janela */}
            <div className="mk-vr">
                {grupos.map(([attr, , curto]) => {
                    const v = currentVariation[attr];
                    return (
                        <button key={attr} type="button" onClick={() => abrir(true)} aria-label={`${curto}: ${v || 'sem dado'}. Trocar`}>
                            <small>{curto}</small><span><b>{(attr === 'acabamento' && siglaOf(v)) || v || '--'}</b><ChevronDown size={15} /></span>
                        </button>
                    );
                })}
            </div>
            {/* Computador: opções sempre à vista */}
            <section className="mk-wide">
                <div className="mk-gh" style={{ position: 'static' }}><h2>Variações do {model}</h2><span>{totalVariations} opções</span></div>
                {lista}
            </section>
            {aberto && (
                <Sheet title={`Variações do ${model}`} onClose={() => abrir(false)}>
                    <p className="mk-hint">{totalVariations} opções. Ao tocar, o local e o estoque mudam para a roda escolhida.</p>
                    {lista}
                    <button type="button" className="mk-line mk-sel" onClick={() => abrir(false)}>Ver a roda</button>
                </Sheet>
            )}
        </>
    );
};
