import React, { useState } from 'react';
import { ChevronRight, ClipboardCheck, ListTodo, LucideIcon, MapPin, RefreshCw, ScanBarcode, Tag, Truck } from 'lucide-react';
import { bipesDeHoje, dataCurta, Fabrica, useHomeSummary } from '../services/homeSummary';
import { cn } from '../utils';
import rodaM37 from '../assets/roda-m37.webp';
import { FlagCM } from './FlagCM';
import { FlagPR, FlagSC } from './StateFlags';
import { AppShell, ShellMode } from './ui/AppShell';
import { BrandLogo, Stripes } from './ui/parts';

const nf = (n: number) => n.toLocaleString('pt-BR');
const plural = (n: number, um: string, varios: string) => `${nf(n)} ${n === 1 ? um : varios}`;
const FABRICAS: [Fabrica, string][] = [['mk', '#3f86ff'], ['moleri', '#27b07a'], ['cm', '#ffa23c'], ['olimpo', '#8d95a8']];

const Tile = ({ icon: Icon, nome, texto, red, onClick, children }: {
    icon: LucideIcon; nome: string; texto: string; red?: boolean; onClick: () => void; children?: React.ReactNode;
}) => (
    <button type="button" className={cn('mk-tile', red && 'mk-red')} onClick={onClick}>
        <Stripes />
        <Icon size={30} aria-hidden="true" />
        <i aria-hidden="true"><ChevronRight size={19} /></i>
        <b>{nome}</b>
        <small>{texto}</small>
        {children}
    </button>
);

export const HomeMenu: React.FC<{ onSelectMode: (mode: ShellMode) => void }> = ({ onSelectMode }) => {
    const { summary: { estoque, cargas, pendencias, atualizado }, loading } = useHomeSummary();
    const [bipes] = useState(bipesDeHoje);

    const filiais = [['PR', 'Paraná', FlagPR], ['SC', 'Santa Catarina', FlagSC], ['SP', 'Campinas', FlagCM]] as const;
    const respondeu = filiais.filter(([f]) => estoque?.[f] != null);
    const totalEstoque = respondeu.reduce((t, [f]) => t + (estoque?.[f] || 0), 0);
    const totalPend = pendencias && FABRICAS.reduce((t, [f]) => t + pendencias[f], 0);
    const espera = loading ? 'Carregando' : 'Sem conexão agora';
    const data = dataCurta(atualizado);

    return (
        <AppShell active="menu" onNavigate={onSelectMode}>
            <div className="mk-hh">
                <BrandLogo height={48} />
                <p>Atualizado<b>{data || (loading ? '...' : 'sem data')}</b></p>
            </div>
            <div className="mk-dh">
                <h1>Início</h1>
                <p>{data ? `Atualizado ${data}` : espera}</p>
            </div>

            <div className="mk-home">
                <button type="button" className="mk-hero" onClick={() => onSelectMode('stock')}>
                    <Stripes />
                    <img src={rodaM37} alt="" width={680} height={680} />
                    <div>
                        <em>Estoque</em>
                        <strong>{estoque ? nf(totalEstoque) : '...'}</strong>
                        <small>{!estoque ? espera : respondeu.length === 3 ? 'rodas nas três filiais' : `rodas, só ${respondeu.map(([, nome]) => nome).join(' e ')}`}</small>
                        <div className="mk-fs">
                            {filiais.map(([f, nome, Flag]) => (
                                <span key={f}><Flag className="mk-flag" /><span className="mk-sr">{nome}</span>{estoque?.[f] != null ? nf(estoque[f]!) : '--'}</span>
                            ))}
                        </div>
                    </div>
                </button>

                <div className="mk-tiles">
                    <Tile red onClick={() => onSelectMode('counting')} icon={ScanBarcode} nome="Contagem"
                        texto={bipes ? `${plural(bipes.total, 'bipe', 'bipes')} hoje${bipes.origem ? `, ${bipes.origem}` : ''}` : 'Entrada de rodas'} />
                    <Tile onClick={() => onSelectMode('locator')} icon={MapPin} nome="Localização" texto="Achar a rua da roda" />
                    <Tile onClick={() => onSelectMode('romaneio')} icon={Truck} nome="Romaneio"
                        texto={cargas ? (cargas.total ? `${plural(cargas.total, 'carga', 'cargas')}, ${plural(cargas.rodas, 'roda', 'rodas')}` : 'Nenhuma carga') : 'O que vem chegando'} />
                    <Tile onClick={() => onSelectMode('pendencies')} icon={ListTodo} nome="Pendências"
                        texto={totalPend != null ? `${plural(totalPend, 'roda', 'rodas')}, 4 fábricas` : 'Pedidos por fábrica'}>
                        {!!totalPend && pendencias && (
                            <div className="mk-seg" aria-hidden="true">
                                {FABRICAS.filter(([f]) => pendencias[f] > 0).map(([f, cor]) => <u key={f} style={{ flex: pendencias[f], background: cor }} />)}
                            </div>
                        )}
                    </Tile>
                </div>

                <div className="mk-x">
                    <button type="button" onClick={() => onSelectMode('conference')}><ClipboardCheck size={24} color="var(--cf)" />Conferência</button>
                    <button type="button" onClick={() => onSelectMode('update-wheels')}><RefreshCw size={24} color="var(--sy)" />Locais</button>
                    <button type="button" onClick={() => onSelectMode('labels')}><Tag size={24} color="var(--et)" />Etiquetas</button>
                </div>
            </div>
        </AppShell>
    );
};
