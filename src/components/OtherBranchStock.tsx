import React, { useEffect, useState } from 'react';
import { ChevronDown, RefreshCw } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { FlagCM } from './FlagCM';
import { FlagSC } from './StateFlags';

type BranchStock = { origem: string; quantidade: number | null; unavailable: boolean };

export const OtherBranchStock: React.FC<{ codigo: string }> = ({ codigo }) => {
    const [open, setOpen] = useState(false);
    const [stocks, setStocks] = useState<BranchStock[] | null>(null);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        if (!open) return;
        const controller = new AbortController();
        let cancelled = false;
        setStocks(null);
        void Promise.all(['SC', 'CM'].map(async origem => {
            try {
                const { data, error } = await supabase.from(`romaneio_estoque_${origem.toLowerCase()}`)
                    .select('quantidade').eq('codigo', String(codigo).trim().toUpperCase())
                    .abortSignal(AbortSignal.any([controller.signal, AbortSignal.timeout(10000)])).maybeSingle();
                if (error) throw error;
                return { origem, quantidade: data?.quantidade ?? null, unavailable: false };
            } catch {
                return { origem, quantidade: null, unavailable: true };
            }
        })).then(result => { if (!cancelled) setStocks(result); });
        return () => { cancelled = true; controller.abort(); };
    }, [open, codigo, attempt]);

    return (
        <details className="mk-of" onToggle={event => setOpen(event.currentTarget.open)}>
            <summary><span>Ver outras filiais</span><FlagSC className="mk-flag" /><FlagCM className="mk-flag" /><ChevronDown size={20} aria-hidden="true" /></summary>
            {open && <div aria-label="Estoque em outras filiais" aria-live="polite">
                {stocks ? <>
                    <dl>
                        {stocks.map(stock => {
                            const semNumero = stock.unavailable || stock.quantidade === null;
                            return <div key={stock.origem}>
                                {stock.origem === 'SC' ? <FlagSC className="mk-flag" /> : <FlagCM className="mk-flag" />}
                                <dt>{stock.origem === 'SC' ? 'Santa Catarina' : 'Campinas'}</dt>
                                <dd className={semNumero ? 'mk-soft' : stock.quantidade === 0 ? 'mk-warn' : undefined}>{stock.unavailable ? 'Sem resposta' : stock.quantidade === null ? 'Sem registro' : stock.quantidade.toLocaleString('pt-BR')}</dd>
                            </div>;
                        })}
                    </dl>
                    {stocks.some(stock => stock.unavailable) && <button type="button" className="mk-line" onClick={() => setAttempt(value => value + 1)}>
                        <RefreshCw size={18} aria-hidden="true" />Tentar de novo
                    </button>}
                </> : <p role="status">Consultando</p>}
            </div>}
        </details>
    );
}
