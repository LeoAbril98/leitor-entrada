import React, { useEffect, useState } from 'react';
import {
    Boxes, ChevronRight, ClipboardCheck, Cloud, Eraser, Home, ListTodo, MapPin, Moon, Plus, RefreshCw,
    ScanBarcode, Settings, ShieldCheck, Sun, Tag, Truck, User, X, LucideIcon,
} from 'lucide-react';
import { clearLocalInventoryCache, getLastUpdate } from '../../lib/supabase';
import { dataCurta } from '../../services/homeSummary';
import { cn } from '../../utils';
import { getExportImageStyle, setExportImageStyle, ExportImageStyle } from '../../utils/exportImageStyle';
import { getDoubleBoxRules, saveDoubleBoxRules, resetDoubleBoxRules, DEFAULT_DOUBLE_BOX_RULES } from '../../utils/volumeRules';
import { BrandLogo, Sheet } from './parts';

export type ShellMode = 'menu' | 'counting' | 'locator' | 'romaneio' | 'pendencies' | 'stock' | 'conference' | 'update-wheels' | 'labels' | 'admin-login';

const MENU: [ShellMode, string, LucideIcon][] = [
    ['menu', 'Início', Home],
    ['counting', 'Contagem', ScanBarcode],
    ['locator', 'Localização', MapPin],
    ['romaneio', 'Romaneio', Truck],
    ['pendencies', 'Pendências', ListTodo],
    ['stock', 'Estoque', Boxes],
    ['conference', 'Conferência', ClipboardCheck],
    ['update-wheels', 'Locais', RefreshCw],
    ['labels', 'Etiquetas', Tag],
    ['admin-login', 'Administração', ShieldCheck],
];

type Janela = 'ajustes' | 'perfil' | null;

const PerfilSheet: React.FC<{ onClose: () => void; onAdmin: () => void }> = ({ onClose, onAdmin }) => (
    <Sheet title="Perfil" onClose={onClose}>
        <div className="mk-opt">
            <span><User size={22} /></span>
            <div><b>Terminal de Expedição e Estoque</b><small>MKR Rodas, Almoxarifado Central</small></div>
        </div>
        <ul className="mk-li" style={{ marginTop: 8 }}>
            <li>
                <button type="button" className="mk-opt" onClick={onAdmin}>
                    <span><ShieldCheck size={22} /></span>
                    <div><b>Administração</b><small>Cargas, preços e fotos</small></div>
                    <ChevronRight size={20} />
                </button>
            </li>
        </ul>
        <button type="button" className="mk-line" onClick={onClose}>Fechar</button>
    </Sheet>
);

const AjustesSheet: React.FC<{
    dark: boolean; setDark: (v: boolean) => void; onClose: () => void; onAdmin: () => void; onRulesChange?: () => void;
}> = ({ dark, setDark, onClose, onAdmin, onRulesChange }) => {
    const [confirmar, setConfirmar] = useState(false);
    const [atualizado, setAtualizado] = useState<string | null>(null);
    const [imagem, setImagem] = useState<ExportImageStyle>(getExportImageStyle);
    const [regras, setRegras] = useState<string[]>(getDoubleBoxRules);
    const [nova, setNova] = useState('');
    const mudarRegras = (r: string[]) => { setRegras(r); onRulesChange?.(); };

    useEffect(() => {
        let active = true;
        getLastUpdate().then(r => { if (active) setAtualizado(dataCurta(r?.date)); });
        return () => { active = false; };
    }, []);

    if (confirmar) return (
        <Sheet title="Limpar a cópia do aparelho?" onClose={() => setConfirmar(false)}>
            <p className="mk-hint">O app recarrega e baixa os dados de novo. Resolve número desatualizado. Precisa de internet.</p>
            <div style={{ display: 'grid', gap: 8 }}>
                <button type="button" className="mk-line mk-del" onClick={() => clearLocalInventoryCache()}><Eraser size={20} />Limpar e recarregar</button>
                <button type="button" className="mk-line" onClick={() => setConfirmar(false)}>Voltar</button>
            </div>
        </Sheet>
    );

    return (
        <Sheet title="Ajustes" onClose={onClose}>
            <h3>Aparência</h3>
            <div className="mk-tabs">
                <button type="button" aria-pressed={!dark} className={cn(!dark && 'mk-sel')} onClick={() => setDark(false)}><Sun size={19} />Claro</button>
                <button type="button" aria-pressed={dark} className={cn(dark && 'mk-sel')} onClick={() => setDark(true)}><Moon size={19} />Escuro</button>
            </div>

            <h3>Imagem da contagem</h3>
            <p className="mk-hint">Nova: cartões para o WhatsApp. Clássica: tabela antiga.</p>
            <div className="mk-tabs">
                {(['nova', 'classica'] as const).map(op => (
                    <button key={op} type="button" aria-pressed={imagem === op} className={cn(imagem === op && 'mk-sel')}
                        onClick={() => { setExportImageStyle(op); setImagem(op); }}>{op === 'nova' ? 'Nova' : 'Clássica'}</button>
                ))}
            </div>

            <h3>
                Duas rodas por caixa
                {regras.join('|') !== DEFAULT_DOUBLE_BOX_RULES.join('|') && (
                    <button type="button" onClick={() => mudarRegras(resetDoubleBoxRules())}>Voltar ao padrão</button>
                )}
            </h3>
            <p className="mk-hint">Rodas com estas medidas na descrição vão duas por caixa. As outras, uma.</p>
            <div className="mk-chips">
                {regras.map(r => (
                    <span key={r} className="mk-chip">{r}
                        <button type="button" aria-label={`Tirar ${r}`} onClick={() => mudarRegras(saveDoubleBoxRules(regras.filter(x => x !== r)))}><X size={17} /></button>
                    </span>
                ))}
                {!regras.length && <p className="mk-hint">Nenhuma medida. Toda roda conta uma caixa.</p>}
            </div>
            <form className="mk-add" onSubmit={e => {
                e.preventDefault();
                if (!nova.trim()) return;
                mudarRegras(saveDoubleBoxRules([...regras, nova]));
                setNova('');
            }}>
                <label className="mk-in"><span className="mk-sr">Nova medida</span>
                    <input value={nova} onChange={e => setNova(e.target.value.toUpperCase())} placeholder="Ex: 15X7" />
                </label>
                <button type="submit" className="mk-line"><Plus size={19} />Adicionar</button>
            </form>

            <ul className="mk-li">
                <li>
                    <div className="mk-opt">
                        <span><Cloud size={22} /></span>
                        <div><b>Estoque MK</b><small>{atualizado ? `Atualizado ${atualizado}` : 'Sem resposta da nuvem agora'}</small></div>
                    </div>
                </li>
                <li>
                    <button type="button" className="mk-opt" onClick={() => setConfirmar(true)}>
                        <span><Eraser size={22} /></span>
                        <div><b>Limpar cópia do aparelho</b><small>Baixa tudo de novo</small></div>
                        <ChevronRight size={20} />
                    </button>
                </li>
            </ul>
            <button type="button" className="mk-line" onClick={onAdmin}><ShieldCheck size={20} />Administração</button>
            <p className="mk-ver">MKR Expedição v2.4 • PWA</p>
        </Sheet>
    );
};

/** Moldura das telas novas: menu ao lado no computador, barra embaixo no celular, Ajustes e Perfil */
export const AppShell: React.FC<{
    active: ShellMode; onNavigate: (mode: ShellMode) => void; onRulesChange?: () => void;
    /** Barra de baixo própria da tela (celular) */
    nav?: React.ReactNode;
    /** Avisa quando Ajustes ou Perfil abre, para a tela parar de capturar o leitor */
    onOverlay?: (aberta: boolean) => void;
    /** Botão principal ao lado de Início, Ajustes e Perfil (celular) */
    acao?: React.ReactNode;
    /** Tela que já cuida do claro/escuro (Estoque tem o automático) */
    tema?: { dark: boolean; setDark: (v: boolean) => void };
    /** Tela de dentro: tocar na área atual do menu volta para o começo dela */
    interna?: boolean;
    children: React.ReactNode;
}> = ({ active, onNavigate, onRulesChange, nav, onOverlay, acao, tema, interna, children }) => {
    const [janela, setJanela] = useState<Janela>(null);
    useEffect(() => { onOverlay?.(janela !== null); }, [janela, onOverlay]);
    const [dark, setDark] = useState(() => {
        const saved = localStorage.getItem('theme');
        return saved ? saved === 'dark' : document.documentElement.classList.contains('dark');
    });
    const temTema = !!tema;
    useEffect(() => {
        if (temTema) return;
        document.documentElement.classList.toggle('dark', dark);
        localStorage.setItem('theme', dark ? 'dark' : 'light');
    }, [dark, temTema]);

    const go = (mode: ShellMode) => {
        setJanela(null);
        if (mode === active && !interna) window.scrollTo({ top: 0, behavior: 'smooth' });
        else onNavigate(mode);
    };

    return (
        <div className="mk print:hidden">
            <div className={cn('mk-shell', active === 'menu' && 'mk-shell-home')}>
                <aside className="mk-side" aria-label="Menu">
                    <BrandLogo height={50} />
                    {MENU.map(([mode, nome, Icon]) => (
                        <button key={mode} type="button" className={cn(mode === active && 'on')} aria-current={mode === active ? 'page' : undefined} onClick={() => go(mode)}>
                            <Icon size={20} />{nome}
                        </button>
                    ))}
                    <hr />
                    <button type="button" onClick={() => setJanela('ajustes')}><Settings size={20} />Ajustes</button>
                    <button type="button" onClick={() => setJanela('perfil')}><User size={20} />Perfil</button>
                </aside>
                <main className="mk-main">{children}</main>
            </div>
            {nav ?? <nav className={cn('mk-nav', active === 'menu' && 'mk-nav-home', acao && 'mk-nav-acao')} aria-label="Atalhos">
                <button type="button" className={cn(active === 'menu' && 'on')} aria-current={active === 'menu' ? 'page' : undefined} onClick={() => go('menu')}><Home size={23} />Início</button>
                <button type="button" onClick={() => setJanela('ajustes')}><Settings size={23} />Ajustes</button>
                <button type="button" onClick={() => setJanela('perfil')}><User size={23} />Perfil</button>
                {acao}
            </nav>}
            {janela === 'ajustes' && <AjustesSheet dark={tema ? tema.dark : dark} setDark={tema ? tema.setDark : setDark} onClose={() => setJanela(null)} onAdmin={() => go('admin-login')} onRulesChange={onRulesChange} />}
            {janela === 'perfil' && <PerfilSheet onClose={() => setJanela(null)} onAdmin={() => go('admin-login')} />}
        </div>
    );
};
