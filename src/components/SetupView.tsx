import React from 'react';
import { ArrowLeft, Check, LucideIcon, PackagePlus, ScanBarcode, Sparkles, Undo2 } from 'lucide-react';
import { cn } from '../utils';
import { ORIGINS } from '../constants';
import { Origin } from '../types';
import { FlagCM } from './FlagCM';
import { FlagRS, FlagSC } from './StateFlags';
import { Stripes } from './ui/parts';

interface SetupViewProps {
    origin: Origin | null;
    setOrigin: (origin: Origin) => void;
    client: string;
    setClient: (client: string) => void;
    onStartCounting: () => void;
    defaultStockCount: number;
    onBackToMenu: () => void;
    /** Bipes já feitos: quando > 0 a tela serve para trocar a origem sem perder a contagem. */
    keptReadingsCount?: number;
}

const ORIGENS: Record<Origin, { nome: string; texto: string; icon?: LucideIcon; flag?: React.ComponentType<{ className?: string }> }> = {
    'DEVOLUÇÃO': { nome: 'Devolução', texto: 'Retorno de cliente', icon: Undo2 },
    'SC': { nome: 'SC', texto: 'Santa Catarina', flag: FlagSC },
    'RS': { nome: 'RS', texto: 'Rio Grande do Sul', flag: FlagRS },
    'CM': { nome: 'CM', texto: 'Campinas', flag: FlagCM },
    'POLIMENTO': { nome: 'Polimento', texto: 'Volta do polimento', icon: Sparkles },
    'AVULSA': { nome: 'Entrada avulsa', texto: 'Deixadas na empresa', icon: PackagePlus },
};

export function SetupView({ origin, setOrigin, client, setClient, onStartCounting, defaultStockCount, onBackToMenu, keptReadingsCount = 0 }: SetupViewProps) {
    const trocando = keptReadingsCount > 0;
    const pronto = !!origin && (origin !== 'DEVOLUÇÃO' || client.trim().length > 0);

    return (
        <>
            <div className="mk-top">
                <button type="button" className="mk-back" onClick={onBackToMenu} aria-label="Voltar ao Início"><ArrowLeft size={26} /></button>
                <div className="mk-ttl">
                    <h1>{trocando ? 'Trocar entrada' : 'Nova contagem'}</h1>
                    <p>{trocando ? `Os ${keptReadingsCount} bipes continuam salvos` : 'De onde vieram as rodas?'}</p>
                </div>
            </div>

            <div className="mk-tiles mk-setup" style={{ marginTop: 4 }}>
                {ORIGINS.map(op => {
                    const { nome, texto, icon: Icon, flag: Flag } = ORIGENS[op];
                    const on = origin === op;
                    return (
                        <button key={op} type="button" className={cn('mk-tile', on && 'mk-sel')} aria-pressed={on}
                            onClick={() => { if (!on) setClient(''); setOrigin(op); }}>
                            <Stripes />
                            {Flag && <Flag className="mk-flag" />}
                            {Icon && <Icon size={30} aria-hidden="true" />}
                            {on && <i className="mk-ok" aria-hidden="true"><Check size={19} strokeWidth={3} /></i>}
                            <b>{nome}</b>
                            <small>{texto}</small>
                        </button>
                    );
                })}
            </div>

            <div>
                {(origin === 'DEVOLUÇÃO' || origin === 'AVULSA') && (
                    <label className="mk-field" key={origin}>
                        <span>{origin === 'DEVOLUÇÃO' ? 'Cliente ou transportadora' : 'Quem deixou as rodas'} <small>{origin === 'DEVOLUÇÃO' ? 'obrigatório' : 'opcional'}</small></span>
                        <span className="mk-in">
                            <input type="text" value={client} onChange={e => setClient(e.target.value)} placeholder={origin === 'DEVOLUÇÃO' ? 'Nome do cliente' : 'Nome da pessoa ou empresa'}
                                autoFocus={origin === 'DEVOLUÇÃO'} />
                        </span>
                    </label>
                )}
                <button type="button" className="mk-go" onClick={onStartCounting} disabled={!pronto}>
                    <ScanBarcode size={22} />{trocando ? `Continuar com ${keptReadingsCount} bipes` : 'Iniciar contagem'}
                </button>
                <p className="mk-ver">{defaultStockCount ? `${defaultStockCount.toLocaleString('pt-BR')} rodas no cadastro` : 'Carregando o cadastro de rodas'}</p>
            </div>
        </>
    );
}
