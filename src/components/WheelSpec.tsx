import React, { useState } from 'react';
import { Droplets, Loader2, Pencil, Trash2, Weight } from 'lucide-react';
import toast from 'react-hot-toast';
import { deleteWheelSpec, Ring, saveRing, saveWheelSpec, WheelSpec } from '../lib/supabase';
import type { StockWheel } from '../utils/stockSearch';
import { cn } from '../utils';
import { FINISH_NAMES } from '../utils/finishes';

/** Medida, furação, ET e acabamento da roda: aparecem sempre na ficha, com ou sem ficha técnica */
const BasicsRow: React.FC<{ wheel: StockWheel }> = ({ wheel: w }) => {
    const nome = w.acabSigla ? FINISH_NAMES[w.acabSigla] : '';
    const items: { label: string; value: string; sub?: string }[] = [
        { label: 'Aro', value: (w.medida || w.aro).replace(/,0\b/, '') },
        { label: 'Furação', value: w.furacao },
        { label: 'ET', value: w.et || '—' },
    ];
    return (
        <div className="grid grid-cols-[1fr_1.4fr_0.6fr_1.35fr] gap-1.5">
            {items.map(i => (
                <div key={i.label} className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-700/70 px-1 py-2 flex flex-col items-center justify-center text-center min-w-0">
                    <p className="text-[15px] font-black tracking-tight text-zinc-900 dark:text-white leading-none whitespace-nowrap">{i.value}</p>
                    <p className="mt-1.5 text-[9px] font-black uppercase tracking-[0.02em] text-zinc-400 leading-tight">{i.label}</p>
                </div>
            ))}
            <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-700/70 px-2 py-2 flex flex-col items-center justify-center text-center min-w-0">
                <p className="text-[15px] font-black tracking-tight text-zinc-900 dark:text-white leading-none">
                    {w.acabSigla && nome && nome !== w.acabSigla ? w.acabSigla : (nome || w.acabamento || '—')}
                </p>
                {w.acabSigla && nome && nome !== w.acabSigla && <p className="mt-0.5 text-[10px] font-bold text-zinc-500 leading-tight">{nome}</p>}
                <p className="mt-1 text-[9px] font-black uppercase tracking-[0.02em] text-zinc-400 leading-tight">Acabamento</p>
            </div>
        </div>
    );
};

const ASSENTAMENTO = { conico: 'Cônico', esferico: 'Esférico', plano: 'Reto' } as const;
/** Opções oferecidas ao preencher (esférico fica só p/ fichas antigas) */
const OPCOES_ASSENTAMENTO = ['conico', 'plano'] as const;
const ASSENTAMENTO_SUB = { conico: '60°', esferico: 'arredondado', plano: '' } as const;
/** Cubo padrão das rodas MKR abertas para anel */
export const CUBO_PADRAO = 72.6;

/** Cores dos anéis (as mesmas da legenda do catálogo) */
export const CORES_ANEL: Record<string, { nome: string; hex: string }> = {
    laranja: { nome: 'Laranja', hex: '#F97316' },
    azul: { nome: 'Azul', hex: '#1E3A8A' },
    verde: { nome: 'Verde', hex: '#2F6B3A' },
    preto: { nome: 'Preto', hex: '#18181B' },
    vermelho: { nome: 'Vermelho', hex: '#DC2626' },
    amarelo: { nome: 'Amarelo', hex: '#EAB308' },
    roxo: { nome: 'Roxo', hex: '#7C3AED' },
    cinza: { nome: 'Cinza', hex: '#9CA3AF' },
    branco: { nome: 'Branco', hex: '#FFFFFF' },
};
const corDe = (rings: Ring[], medida: number | null) => {
    const r = medida == null ? null : rings.find(x => Math.abs(x.medida - medida) < 0.01);
    return r ? CORES_ANEL[r.cor] ?? null : null;
};
/** "57,1" → 57.1 (o anel guardado na ficha é o furo de dentro, que encaixa no carro) */
const medidaAnel = (v: string | null) => {
    if (!v || v.includes('→')) return null;
    const n = Number(v.replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : null;
};

/** Anel desenhado na cor dele (com contorno, para o branco e o preto aparecerem nos dois temas) */
const ColorRing: React.FC<{ hex: string | null; className?: string }> = ({ hex, className }) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
        <circle cx="12" cy="12" r="8" fill="none" stroke={hex ?? '#F97316'} strokeWidth="6" />
        <circle cx="12" cy="12" r="11" fill="none" className="stroke-zinc-300 dark:stroke-zinc-400" strokeWidth="1" />
        <circle cx="12" cy="12" r="5" fill="none" className="stroke-zinc-300 dark:stroke-zinc-400" strokeWidth="1" />
    </svg>
);

const mm = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

/** Ficha da roda: a do aro dela vale por cima da que vale para todos os aros do modelo. */
export function findSpec(specs: WheelSpec[], w: StockWheel): WheelSpec | null {
    if (w.kind !== 'roda') return null;
    const same = specs.filter(s => s.modelo === w.model && s.furacao === w.furacao);
    return same.find(s => s.aro === w.aro) ?? same.find(s => s.aro === '') ?? null;
}

// Ícones desenhados para a ficha (mesmo traço dos ícones do app)
type IconProps = { className?: string };
const svg = (children: React.ReactNode) => ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>{children}</svg>
);
/** Cubo: a roda vista de frente, com o furo central e os furos dos parafusos */
const HubIcon = svg(<><circle cx="12" cy="12" r="9.5" /><circle cx="12" cy="12" r="3.2" /><circle cx="12" cy="5.8" r=".9" fill="currentColor" /><circle cx="18.2" cy="12" r=".9" fill="currentColor" /><circle cx="12" cy="18.2" r=".9" fill="currentColor" /><circle cx="5.8" cy="12" r=".9" fill="currentColor" /></>);
/** Anel de centralização */
const RingIcon = svg(<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4.5" /><path d="M12 3v4.5M12 16.5V21" strokeDasharray="1.5 2" /></>);
/** Assentamento do parafuso: perfil da cabeça encostando na roda */
const SeatIcons: Record<keyof typeof ASSENTAMENTO, React.FC<IconProps>> = {
    conico: svg(<><path d="M5 4h14" /><path d="M5 4l4.5 7h5L19 4" /><path d="M10 11v9M14 11v9" /></>),
    esferico: svg(<><path d="M5 4h14" /><path d="M5 4a7 7 0 0 0 14 0" /><path d="M10 10.6V20M14 10.6V20" /></>),
    plano: svg(<><rect x="4" y="4" width="16" height="4" rx="1" /><path d="M10 8v12M14 8v12" /></>),
};

/**
 * Desenho do cubo no estilo do catálogo: a roda de frente, com o número de furos da furação,
 * o furo central e o arco laranja marcando o cubo.
 */
export const HubBadge: React.FC<{ furos: number; className?: string }> = ({ furos, className }) => {
    const n = furos >= 3 && furos <= 8 ? furos : 4;
    return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden>
            <path d="M32 4a28 28 0 0 1 0 56" fill="none" stroke="#F97316" strokeWidth="5" strokeLinecap="round" />
            <circle cx="32" cy="32" r="24" className="fill-white dark:fill-zinc-900 stroke-zinc-800 dark:stroke-zinc-200" strokeWidth="3" />
            {Array.from({ length: n }, (_, i) => {
                const a = (i / n) * 2 * Math.PI - Math.PI / 2;
                return <circle key={i} cx={32 + Math.cos(a) * 14} cy={32 + Math.sin(a) * 14} r="3.3" className="fill-zinc-800 dark:fill-zinc-200" />;
            })}
            <circle cx="32" cy="32" r="7" className="fill-zinc-100 dark:fill-zinc-800 stroke-zinc-800 dark:stroke-zinc-200" strokeWidth="3" />
        </svg>
    );
};


/** "BLACK FOSCO" → "Black Fosco" */
export const titleCase = (t: string) => t.toLowerCase().replace(/(^|[\s/-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

// Ícones da lista da ficha (traço fino, como no catálogo)
const AroIcon = svg(<><circle cx="12" cy="12" r="9.5" /><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2" /></>);
const OffsetIcon = svg(<><path d="M3 6v12M21 6v12" /><path d="M6.5 12h11" /><path d="M9 9.5 6.5 12 9 14.5M15 9.5l2.5 2.5-2.5 2.5" /></>);
const CuboIcon = svg(<><circle cx="12" cy="12" r="9.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" fill="currentColor" /></>);
const FuracaoIcon: React.FC<{ furos: number; className?: string }> = ({ furos, className }) => {
    const n = furos >= 3 && furos <= 8 ? furos : 5;
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={className} aria-hidden>
            <circle cx="12" cy="12" r="9.5" />
            {Array.from({ length: n }, (_, i) => {
                const a = (i / n) * 2 * Math.PI - Math.PI / 2;
                return <circle key={i} cx={12 + Math.cos(a) * 5.2} cy={12 + Math.sin(a) * 5.2} r="1.1" fill="currentColor" stroke="none" />;
            })}
        </svg>
    );
};

/**
 * Ficha técnica da roda em lista (foto ampliada do Estoque): duas colunas com ícone, nome e valor.
 * Medidas e acabamento sempre; cubo, carga, assentamento e anel quando a ficha estiver preenchida.
 */
export const FichaTecnica: React.FC<{ wheel: StockWheel; spec: WheelSpec | null; rings: Ring[] }> = ({ wheel: w, spec, rings }) => {
    if (w.kind !== 'roda') return null;
    const nome = w.acabSigla ? FINISH_NAMES[w.acabSigla] : '';
    const filled = spec && (spec.cubo || spec.carga_kg || spec.assentamento || spec.aneis);
    const anelMm = spec?.cubo_tipo === 'anel' ? medidaAnel(spec.aneis) : null;
    const anel = spec?.cubo_tipo === 'anel' && spec.aneis
        ? (anelMm != null ? `${mm(anelMm)} mm` : spec.aneis.trim()) : '';
    const corAnel = corDe(rings, anelMm);
    const Seat = spec?.assentamento ? SeatIcons[spec.assentamento] : null;
    const ico = 'w-5 h-5 text-mkr-600 dark:text-red-400';

    // Faixa escura: as três medidas que todo mundo pergunta
    const basics = [
        { label: 'Aro', value: (w.medida || w.aro) || '—' },
        { label: 'Furação', value: w.furacao || '—' },
        { label: 'ET', value: w.et || '—' },
    ];
    const cards: { key: string; icon: React.ReactNode; label: string; value: React.ReactNode; sub?: string }[] = [
        { key: 'acab', icon: <Droplets className={ico} strokeWidth={1.75} />, label: 'Acabamento', value: titleCase(nome || w.acabamento || '—'), sub: w.acabSigla ? `(${w.acabSigla})` : undefined },
    ];
    if (filled) {
        cards.push(
            { key: 'cubo', icon: <CuboIcon className={ico} />, label: spec.cubo_tipo === 'anel' ? 'Cubo p/ anel' : spec.cubo_tipo === 'especifico' ? 'Cubo específico' : 'Cubo',
                value: spec.cubo != null ? <>{mm(spec.cubo)} <small className="text-[12px] font-bold">mm</small></> : '—' },
            { key: 'carga', icon: <Weight className={ico} strokeWidth={1.75} />, label: 'Carga máx.',
                value: spec.carga_kg != null ? <>{spec.carga_kg.toLocaleString('pt-BR')} <small className="text-[12px] font-bold">kg</small></> : '—' },
        );
        if (Seat) cards.push({ key: 'seat', icon: <Seat className={ico} />, label: 'Assentamento', value: ASSENTAMENTO[spec.assentamento!], sub: ASSENTAMENTO_SUB[spec.assentamento!] || undefined });
        if (anel) cards.push({ key: 'anel', icon: <ColorRing hex={corAnel?.hex ?? null} className="w-5 h-5" />, label: 'Anel', value: anel, sub: corAnel ? `anel ${corAnel.nome.toLowerCase()}` : undefined });
    }
    const cols = cards.length === 1 ? 'grid-cols-1' : cards.length === 2 || cards.length === 4 ? 'grid-cols-2' : 'grid-cols-3';

    return (
        <section className="mt-5 space-y-3">
            <div className="grid grid-cols-3 rounded-2xl bg-slate-800 dark:bg-zinc-800 shadow-lg shadow-slate-900/15 py-3.5">
                {basics.map((b, i) => (
                    <div key={b.label} className={cn('flex flex-col items-center text-center px-1 min-w-0', i > 0 && 'border-l border-white/15')}>
                        <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-300">{b.label}</p>
                        <p className="mt-1 text-[19px] font-black tracking-tight text-white leading-none whitespace-nowrap">{b.value}</p>
                        <span className="mt-2 w-7 h-[3px] rounded-full bg-mkr-500" aria-hidden />
                    </div>
                ))}
            </div>
            <div className={cn('grid gap-2.5', cols)}>
                {cards.map(c => (
                    <div key={c.key} className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-sm px-2 py-3 flex flex-col items-center text-center min-w-0">
                        <span className="w-9 h-9 rounded-full bg-red-50 dark:bg-red-500/10 flex items-center justify-center">{c.icon}</span>
                        <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500 dark:text-zinc-400 leading-tight">{c.label}</p>
                        <p className="mt-0.5 text-[15px] font-bold text-zinc-900 dark:text-white leading-tight break-words">{c.value}</p>
                        {c.sub && <p className="text-[11px] font-medium text-zinc-400 leading-tight">{c.sub}</p>}
                    </div>
                ))}
            </div>
            {!filled && <p data-share-hide className="text-center text-[12px] font-medium text-zinc-400">Cubo e carga ainda não cadastrados.</p>}
        </section>
    );
};

/** Ficha técnica na foto ampliada. Com login, dá para preencher ou corrigir ali mesmo. */
export const SpecPanel: React.FC<{
    wheel: StockWheel;
    spec: WheelSpec | null;
    rings: Ring[];
    canEdit: boolean;
    onSaved: () => void;
}> = ({ wheel: w, spec, rings, canEdit, onSaved }) => {
    const [editing, setEditing] = useState(false);
    if (w.kind !== 'roda') return null;
    if (editing) return <SpecEditor wheel={w} spec={spec} rings={rings} onDone={changed => { setEditing(false); if (changed) onSaved(); }} />;

    const filled = spec && (spec.cubo || spec.carga_kg || spec.assentamento || spec.aneis);
    if (!filled && !canEdit) return (
        <section className="mt-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800 p-2">
            <BasicsRow wheel={w} />
        </section>
    );
    const Seat = spec?.assentamento ? SeatIcons[spec.assentamento] : null;

    const card = 'rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-700/70 px-1.5 pt-2.5 pb-2 flex flex-col items-center text-center min-w-0';
    const label = 'mt-auto pt-1 text-[9px] font-black uppercase tracking-[0.02em] text-zinc-400 leading-tight';
    const ico = 'w-9 h-9 shrink-0 text-mkr-600 dark:text-red-400';
    const anelMm = spec?.cubo_tipo === 'anel' ? medidaAnel(spec.aneis) : null;
    const anel = spec?.cubo_tipo === 'anel' && spec.aneis
        ? (anelMm != null ? `${spec.cubo != null ? mm(spec.cubo) + ' → ' : ''}${mm(anelMm)}` : spec.aneis.trim()) : '';
    const corAnel = corDe(rings, anelMm);

    return (
        <section data-share-hide={filled ? undefined : true} className="relative mt-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800 p-2 space-y-1.5">
            {canEdit && (
                <button data-share-hide onClick={() => setEditing(true)} className={cn('h-7 px-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-bold text-zinc-500 dark:text-zinc-300 flex items-center gap-1', 'ml-auto')}>
                    <Pencil className="w-3 h-3" /> {filled ? 'Editar ficha' : 'Preencher'}
                </button>
            )}

            <BasicsRow wheel={w} />
            {filled ? (
                <>
                    <div className="grid grid-cols-3 gap-1.5">
                        {/* Cubo e furação, como a legenda do catálogo */}
                        <div className={card}>
                            <HubBadge furos={Number(w.furacao[0])} className="w-9 h-9" />
                            {/* A furação já está na linha de cima: aqui só o cubo */}
                            {spec.cubo != null ? (
                                <p className="mt-1.5 text-[15px] font-black text-zinc-900 dark:text-white leading-none border-b-2 border-orange-500 pb-0.5 whitespace-nowrap">{mm(spec.cubo)} mm</p>
                            ) : <p className="mt-1.5 text-[15px] font-black text-zinc-900 dark:text-white leading-none">—</p>}
                            <p className={label}>
                                {spec.cubo_tipo === 'anel' ? <span className="text-orange-600 dark:text-orange-400">Cubo aberto para anel</span>
                                    : spec.cubo_tipo === 'especifico' ? 'Cubo específico' : 'Cubo'}
                            </p>
                        </div>

                        <div className={card}>
                            <Weight className={ico} strokeWidth={1.75} />
                            <p className="mt-1.5 text-[17px] font-black text-zinc-900 dark:text-white leading-none whitespace-nowrap">
                                {spec.carga_kg != null ? <>{spec.carga_kg.toLocaleString('pt-BR')}<span className="text-[11px] font-bold text-zinc-500 ml-0.5">kg</span></> : '—'}
                            </p>
                            <p className={label}>Carga máx.</p>
                        </div>

                        <div className={card}>
                            {Seat ? <Seat className={ico} /> : <SeatIcons.conico className={cn(ico, 'opacity-30')} />}
                            <p className="mt-1.5 text-[15px] font-black text-zinc-900 dark:text-white leading-none whitespace-nowrap">
                                {spec.assentamento ? ASSENTAMENTO[spec.assentamento] : '—'}
                            </p>
                            {spec.assentamento && ASSENTAMENTO_SUB[spec.assentamento] && <p className="mt-0.5 text-[11px] font-bold text-zinc-500 leading-none">{ASSENTAMENTO_SUB[spec.assentamento]}</p>}
                            <p className={label}>Assentamento</p>
                        </div>
                    </div>

                    {anel && (
                        <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-700/70 px-3 py-2 flex items-center gap-2.5">
                            <ColorRing hex={corAnel?.hex ?? null} className="w-8 h-8 shrink-0" />
                            <span className="text-[10px] font-black uppercase tracking-[0.06em] text-zinc-400 leading-tight">Anel que acompanha
                                {corAnel && <span className="block text-[12px] tracking-normal normal-case font-black text-zinc-700 dark:text-zinc-200">Anel {corAnel.nome.toLowerCase()}</span>}
                            </span>
                            <span className="ml-auto text-[17px] font-black text-zinc-900 dark:text-white whitespace-nowrap">{anel}</span>
                        </div>
                    )}

                </>
            ) : (
                <div className="flex items-center gap-2.5 pr-20 py-0.5">
                    <HubBadge furos={Number(w.furacao[0])} className="w-10 h-10 shrink-0 opacity-50" />
                    <p className="text-[12.5px] font-semibold text-zinc-500 dark:text-zinc-400 leading-snug">Sem ficha técnica ainda.</p>
                </div>
            )}
        </section>
    );
};

const Label: React.FC<{ icon: React.ReactNode; children: React.ReactNode }> = ({ icon, children }) => (
    <p className="text-[11px] font-black uppercase tracking-wide text-zinc-400 mb-1.5 flex items-center gap-1.5"><span className="text-mkr-600 dark:text-red-400">{icon}</span>{children}</p>
);

const field = 'w-full h-11 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-[15px] font-semibold text-zinc-900 dark:text-white placeholder:text-zinc-400 outline-none focus:ring-2 focus:ring-mkr-600/40';
const num = (v: string) => { const n = Number(v.replace(',', '.')); return v.trim() && Number.isFinite(n) && n > 0 ? n : null; };

const Choice: React.FC<{ on: boolean; onClick: () => void; children: React.ReactNode }> = ({ on, onClick, children }) => (
    <button
        type="button"
        onClick={onClick}
        className={cn(
            'flex-1 min-h-10 py-1.5 rounded-xl text-[13px] font-bold border transition-colors flex flex-col items-center justify-center gap-0.5',
            on ? 'bg-zinc-800 dark:bg-zinc-200 text-white dark:text-zinc-900 border-transparent' : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400'
        )}
    >
        {children}
    </button>
);

export const SpecEditor: React.FC<{ wheel: StockWheel; spec: WheelSpec | null; rings: Ring[]; onDone: (changed: boolean) => void; defaultAll?: boolean }> = ({ wheel: w, spec, rings, onDone, defaultAll = false }) => {
    // Ficha nova já vem com o padrão MKR: cubo 72,6 aberto para anel
    const [cubo, setCubo] = useState(spec ? (spec.cubo != null ? mm(spec.cubo) : '') : mm(CUBO_PADRAO));
    const [tipo, setTipo] = useState<WheelSpec['cubo_tipo']>(spec ? spec.cubo_tipo : 'anel');
    const [ringList, setRingList] = useState(rings);
    const [novo, setNovo] = useState<{ medida: string; cor: string } | null>(null);
    const [aneis, setAneis] = useState(spec?.aneis ?? '');
    const [carga, setCarga] = useState(spec?.carga_kg != null ? String(spec.carga_kg) : '');
    const [assento, setAssento] = useState<WheelSpec['assentamento']>(spec?.assentamento ?? null);
    // Para todos os aros do modelo (nesta furação) ou só para este aro
    const [allAros, setAllAros] = useState(spec ? spec.aro === '' : defaultAll);
    const [busy, setBusy] = useState(false);

    const save = async () => {
        setBusy(true);
        try {
            const next: WheelSpec = {
                modelo: w.model, aro: allAros ? '' : w.aro, furacao: w.furacao,
                cubo: num(cubo), cubo_tipo: tipo, aneis: tipo === 'anel' ? aneis.trim() || null : null,
                carga_kg: num(carga) != null ? Math.round(num(carga)!) : null,
                assentamento: assento, obs: null,
            };
            await saveWheelSpec(next);
            // Mudou de "este aro" para "todos" (ou o contrário): tira a ficha antiga para não ficarem duas
            if (spec && spec.aro !== next.aro) await deleteWheelSpec(spec);
            toast.success('Ficha salva');
            onDone(true);
        } catch (err) {
            console.warn(err);
            toast.error('Não foi possível salvar. Rodou o rodas_ficha.sql e entrou com login?');
        } finally { setBusy(false); }
    };

    const addRing = async () => {
        const medida = num(novo?.medida ?? '');
        if (!novo || medida == null) { toast.error('Digite a medida do anel'); return; }
        setBusy(true);
        try {
            const ring = { medida, cor: novo.cor };
            await saveRing(ring);
            setRingList(list => [...list.filter(r => Math.abs(r.medida - medida) > 0.01), ring].sort((a, b) => a.medida - b.medida));
            setAneis(mm(medida));
            setNovo(null);
            toast.success('Anel cadastrado');
        } catch (err) {
            console.warn(err);
            toast.error('Não foi possível salvar o anel. Rodou o rodas_aneis.sql?');
        } finally { setBusy(false); }
    };

    const remove = async () => {
        if (!spec || !confirm('Apagar a ficha técnica?')) return;
        setBusy(true);
        try { await deleteWheelSpec(spec); toast.success('Ficha apagada'); onDone(true); }
        catch { toast.error('Não foi possível apagar'); }
        finally { setBusy(false); }
    };

    return (
        <div data-share-hide className="mt-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-3">
            <h3 className="text-[11px] font-black uppercase tracking-[0.12em] text-mkr-600 dark:text-red-400">Ficha técnica · {w.model} {w.furacao}</h3>

            <div>
                <p className="text-[11px] font-black uppercase tracking-wide text-zinc-400 mb-1.5">Vale para</p>
                <div className="flex gap-2">
                    <Choice on={!allAros} onClick={() => setAllAros(false)}>Só aro {w.aro}</Choice>
                    <Choice on={allAros} onClick={() => setAllAros(true)}>Todos os aros</Choice>
                </div>
            </div>

            <div>
                <Label icon={<HubIcon className="w-4 h-4" />}>Cubo (mm)</Label>
                <input inputMode="decimal" placeholder="Ex: 72,6" value={cubo} onChange={e => setCubo(e.target.value)} className={field} />
                <div className="flex gap-2 mt-2">
                    <Choice on={tipo === 'especifico'} onClick={() => setTipo(tipo === 'especifico' ? null : 'especifico')}>Cubo específico</Choice>
                    <Choice on={tipo === 'anel'} onClick={() => setTipo(tipo === 'anel' ? null : 'anel')}>Aberto para anel</Choice>
                </div>
            </div>

            {tipo === 'anel' && (
                <div>
                    <Label icon={<RingIcon className="w-4 h-4" />}>Anel que acompanha</Label>
                    <div className="flex flex-wrap gap-2">
                        {ringList.map(r => {
                            const on = medidaAnel(aneis) != null && Math.abs(medidaAnel(aneis)! - r.medida) < 0.01;
                            return (
                                <button key={r.medida} type="button" onClick={() => setAneis(on ? '' : mm(r.medida))}
                                    className={cn('h-11 pl-1.5 pr-3 rounded-xl border flex items-center gap-1.5 text-[15px] font-black',
                                        on ? 'bg-zinc-800 dark:bg-zinc-200 text-white dark:text-zinc-900 border-transparent' : 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200')}>
                                    <ColorRing hex={CORES_ANEL[r.cor]?.hex ?? null} className="w-7 h-7" />{mm(r.medida)}
                                </button>
                            );
                        })}
                        {!novo && (
                            <button type="button" onClick={() => setNovo({ medida: '', cor: 'laranja' })}
                                className="h-11 px-3 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-600 text-[13px] font-bold text-zinc-500">+ Novo anel</button>
                        )}
                    </div>
                    {aneis && medidaAnel(aneis) == null && (
                        <p className="mt-1.5 text-[12px] font-semibold text-zinc-500">Anterior: {aneis}</p>
                    )}
                    {novo && (
                        <div className="mt-2 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 p-2.5 space-y-2">
                            <input inputMode="decimal" autoFocus placeholder="Furo do anel (mm). Ex: 57,1" value={novo.medida}
                                onChange={e => setNovo({ ...novo, medida: e.target.value })} className={field} />
                            <div className="flex flex-wrap gap-1.5">
                                {Object.entries(CORES_ANEL).map(([k, c]) => (
                                    <button key={k} type="button" onClick={() => setNovo({ ...novo, cor: k })} aria-label={c.nome}
                                        className={cn('w-9 h-9 rounded-full border-2 flex items-center justify-center', novo.cor === k ? 'border-mkr-600' : 'border-transparent')}>
                                        <span className="w-7 h-7 rounded-full border border-zinc-300 dark:border-zinc-600" style={{ background: c.hex }} />
                                    </button>
                                ))}
                            </div>
                            <div className="flex gap-2">
                                <button type="button" onClick={() => setNovo(null)} className="h-10 px-3 rounded-xl bg-zinc-200/70 dark:bg-zinc-700 text-sm font-bold text-zinc-600 dark:text-zinc-200">Cancelar</button>
                                <button type="button" onClick={addRing} disabled={busy} className="flex-1 h-10 rounded-xl bg-zinc-800 dark:bg-zinc-200 text-white dark:text-zinc-900 text-sm font-black">
                                    Cadastrar anel {CORES_ANEL[novo.cor]?.nome.toLowerCase()}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            <div>
                <Label icon={<Weight className="w-4 h-4" />}>Carga máxima por roda (kg)</Label>
                <input inputMode="numeric" placeholder="Ex: 650" value={carga} onChange={e => setCarga(e.target.value)} className={field} />
            </div>

            <div>
                <Label icon={React.createElement(SeatIcons.conico, { className: 'w-4 h-4' })}>Assentamento</Label>
                <div className="flex gap-2">
                    {OPCOES_ASSENTAMENTO.map(k => (
                        <Choice key={k} on={assento === k} onClick={() => setAssento(assento === k ? null : k)}>
                            {React.createElement(SeatIcons[k], { className: 'w-6 h-6' })}{ASSENTAMENTO[k]}
                        </Choice>
                    ))}
                </div>
            </div>

            <div className="flex gap-2 pt-1">
                {spec && (
                    <button onClick={remove} disabled={busy} className="h-11 w-11 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 flex items-center justify-center" aria-label="Apagar ficha">
                        <Trash2 className="w-4 h-4" />
                    </button>
                )}
                <button onClick={() => onDone(false)} disabled={busy} className="h-11 px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-sm font-bold text-zinc-700 dark:text-zinc-200">Cancelar</button>
                <button onClick={save} disabled={busy} className="flex-1 h-11 rounded-xl bg-mkr-600 text-white text-sm font-black flex items-center justify-center gap-2 disabled:opacity-60">
                    {busy && <Loader2 className="w-4 h-4 animate-spin" />} Salvar
                </button>
            </div>
        </div>
    );
};
