import React, { useEffect, useState } from 'react';
import { ArrowRight, Camera, CircleDollarSign, Disc3, ImageOff, Inbox, ListChecks, LogOut, LucideIcon, Table2, Truck } from 'lucide-react';
import { getInventory, getPhotoOverrides } from '../lib/supabase';
import { useHomeSummary } from '../services/homeSummary';
import { countSCLoadOrders } from '../services/scLoadOrderService';
import { getWheelPhotoDetails, setPhotoOverrides } from '../utils/photoUtils';
import { cn } from '../utils';
import { ShellMode } from './ui/AppShell';
import { BotaoTopo, Opcao, Topo } from './ui/campos';
import { TelaAdmin } from './ui/EntrarEquipe';
import { Stripes } from './ui/parts';

type Modulo = 'pendencies' | 'complete' | 'settings' | 'romaneio' | 'prices' | 'specs' | 'price-table';

interface AdminDashboardProps {
    onSelectModule: (module: Modulo) => void;
    onLogout: () => void;
    onNavigate: (mode: ShellMode) => void;
}

const nf = (n: number) => n.toLocaleString('pt-BR');

const Cartao: React.FC<{ icon: LucideIcon; nome: string; texto: string; destaque?: boolean; onClick: () => void }> = ({ icon: Icon, nome, texto, destaque, onClick }) => (
    <button type="button" className={cn('mk-tile', destaque && 'mk-red')} onClick={onClick}>
        {destaque && <Stripes />}<Icon size={30} /><b>{nome}</b><small>{texto}</small><i><ArrowRight size={18} /></i>
    </button>
);

/** Só leitura: null enquanto carrega ou se não der para conferir */
function useAtencao() {
    const [sc, setSc] = useState<number | null>(null);
    const [cm, setCm] = useState<number | null>(null);
    const [semFoto, setSemFoto] = useState<number | null>(null);
    useEffect(() => {
        let ativo = true;
        const falhou = (e: unknown) => console.warn('Administração: aviso indisponível', e);
        countSCLoadOrders('SC').then(n => { if (ativo) setSc(n); }).catch(falhou);
        countSCLoadOrders('CM').then(n => { if (ativo) setCm(n); }).catch(falhou);
        Promise.all([getInventory(), getPhotoOverrides()]).then(([itens, trocas]) => {
            if (!ativo || !itens?.length) return;
            setPhotoOverrides(trocas);
            setSemFoto(itens.filter((i: any) => getWheelPhotoDetails(i.descricao, i.codigo).status === 'none').length);
        }).catch(falhou);
        return () => { ativo = false; };
    }, []);
    return { sc, cm, semFoto };
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onSelectModule, onLogout, onNavigate }) => {
    const { summary: { cargas, pendencias } } = useHomeSummary();
    const { sc, cm, semFoto } = useAtencao();
    const pendentes = pendencias && (Object.values(pendencias) as number[]).reduce((t, n) => t + n, 0);
    const recebido = (n: number) => `${nf(n)} ${n === 1 ? 'recebido' : 'recebidos'} pelo app`;

    return (
        <TelaAdmin painel onNavigate={onNavigate}>
            <Topo titulo="Administração" texto="Cargas, pendências, preços e fotos" onBack={() => onNavigate('menu')}>
                <BotaoTopo icon={LogOut} nome="Sair" onClick={onLogout} />
            </Topo>
            <div className="mk-tiles mk-adm">
                <Cartao destaque icon={Truck} nome="Cargas" texto={cargas ? `${nf(cargas.total)} ${cargas.total === 1 ? 'carga' : 'cargas'}, ${nf(cargas.rodas)} rodas` : 'Planilhas e pedidos'} onClick={() => onSelectModule('romaneio')} />
                <Cartao icon={ListChecks} nome="Pendências" texto={pendentes != null ? `${nf(pendentes)} pendentes` : 'Das 4 fábricas'} onClick={() => onSelectModule('complete')} />
                <Cartao icon={CircleDollarSign} nome="Preços" texto="Rodas e pneus" onClick={() => onSelectModule('prices')} />
                <Cartao icon={Table2} nome="Tabela" texto="Aba Preços do Estoque" onClick={() => onSelectModule('price-table')} />
                <Cartao icon={Disc3} nome="Fichas" texto="Cubo, carga, assento" onClick={() => onSelectModule('specs')} />
                <Cartao icon={Camera} nome="Fotos" texto={semFoto ? `${nf(semFoto)} sem foto` : 'Fotos das rodas'} onClick={() => onSelectModule('settings')} />
            </div>
            {!!(sc || cm || semFoto) && <>
                <h2 className="mk-sub">Precisa de atenção</h2>
                <ul className="mk-li mk-menu">
                    {!!sc && <Opcao icon={Inbox} nome="Pedidos de SC" texto={recebido(sc)} n={nf(sc)} onClick={() => onSelectModule('romaneio')} />}
                    {!!cm && <Opcao icon={Inbox} nome="Pedidos de CM" texto={recebido(cm)} n={nf(cm)} onClick={() => onSelectModule('romaneio')} />}
                    {!!semFoto && <Opcao icon={ImageOff} nome="Rodas sem foto" texto="Aparecem sem imagem no Estoque" n={nf(semFoto)} onClick={() => onSelectModule('settings')} />}
                </ul>
            </>}
        </TelaAdmin>
    );
};
