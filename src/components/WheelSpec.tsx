import React, { useState } from 'react';
import { Info, Loader2, Pencil, Trash2, Weight } from 'lucide-react';
import toast from 'react-hot-toast';
import { deleteWheelSpec, saveWheelSpec, WheelSpec } from '../lib/supabase';
import type { StockWheel } from '../utils/stockSearch';
import { cn } from '../utils';

const ASSENTAMENTO = { conico: 'Cônico', esferico: 'Esférico', plano: 'Plano' } as const;
const ASSENTAMENTO_SUB = { conico: '60°', esferico: 'arredondado', plano: 'com arruela' } as const;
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
const HubBadge: React.FC<{ furos: number; className?: string }> = ({ furos, className }) => {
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

/** Quadro pequeno: ícone em cima, nome, valor grande e detalhe */
const Stat: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; sub?: React.ReactNode }> = ({ icon, label, value, sub }) => (
    <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-100 dark:border-zinc-800 px-2 pt-3 pb-2.5 flex flex-col items-center text-center min-w-0">
        <span className="w-10 h-10 rounded-full bg-mkr-50 dark:bg-mkr-950/60 text-mkr-600 dark:text-red-400 flex items-center justify-center ring-4 ring-mkr-50/50 dark:ring-mkr-950/30">{icon}</span>
        <p className="mt-2 text-[10px] font-black uppercase tracking-[0.08em] text-zinc-400 truncate max-w-full">{label}</p>
        <div className="text-[19px] font-black text-zinc-900 dark:text-white leading-tight whitespace-nowrap">{value}</div>
        {sub && <div className="text-[11.5px] font-bold text-zinc-500 dark:text-zinc-400 leading-snug">{sub}</div>}
    </div>
);

const Tile: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; sub?: React.ReactNode; wide?: boolean }> = ({ icon, label, value, sub, wide }) => (
    <div className={cn('rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-100 dark:border-zinc-800 p-3 flex gap-2.5 items-start', wide && 'col-span-full')}>
        <span className="w-10 h-10 shrink-0 rounded-xl bg-mkr-50 dark:bg-mkr-950/60 text-mkr-600 dark:text-red-400 flex items-center justify-center">{icon}</span>
        <div className="min-w-0 flex-1">
            <p className="text-[10.5px] font-black uppercase tracking-[0.1em] text-zinc-400">{label}</p>
            <div className="text-[18px] font-black text-zinc-900 dark:text-white leading-tight">{value}</div>
            {sub && <div className="text-[12px] font-bold text-zinc-500 dark:text-zinc-400 leading-snug mt-0.5">{sub}</div>}
        </div>
    </div>
);

/** "73,1 → 57,1 (VW) · 73,1 → 56,1 (GM)" vira uma etiqueta por anel */
const ringList = (text: string) => text.split(/\s*[·;\n]\s*|\s*,\s+(?=\d)/).map(t => t.trim()).filter(Boolean);

/** Ficha técnica na foto ampliada. Com login, dá para preencher ou corrigir ali mesmo. */
export const SpecPanel: React.FC<{
    wheel: StockWheel;
    spec: WheelSpec | null;
    canEdit: boolean;
    onSaved: () => void;
}> = ({ wheel: w, spec, canEdit, onSaved }) => {
    const [editing, setEditing] = useState(false);
    if (w.kind !== 'roda') return null;
    if (editing) return <SpecEditor wheel={w} spec={spec} onDone={changed => { setEditing(false); if (changed) onSaved(); }} />;

    const filled = spec && (spec.cubo || spec.carga_kg || spec.assentamento || spec.aneis || spec.obs);
    if (!filled && !canEdit) return null;
    const Seat = spec?.assentamento ? SeatIcons[spec.assentamento] : null;

    return (
        <section className="mt-3 rounded-[22px] overflow-hidden border border-zinc-200/80 dark:border-zinc-800">
            <header className="px-3.5 py-2.5 bg-gradient-to-r from-[#2B2B2B] to-[#4A4A4A] flex items-center gap-2">
                <span className="w-1 h-4 rounded-sm bg-mkr-600" />
                <div className="flex-1 min-w-0">
                    <h3 className="text-[11px] font-black uppercase tracking-[0.14em] text-white">Ficha técnica</h3>
                    <p className="text-[11px] font-bold text-white/60 truncate">{w.model} · aro {w.aro} · {w.furacao}{w.et && ` · ET${w.et}`}</p>
                </div>
                {canEdit && (
                    <button onClick={() => setEditing(true)} className="h-8 px-3 rounded-full bg-white/10 hover:bg-white/20 text-[12px] font-bold text-white flex items-center gap-1.5">
                        <Pencil className="w-3.5 h-3.5" /> {filled ? 'Editar' : 'Preencher'}
                    </button>
                )}
            </header>

            {filled ? (
                <div className="p-2.5 space-y-2 bg-white dark:bg-zinc-900">
                    {spec.cubo != null && (
                        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-700 px-3 pt-2 pb-3">
                            <p className="text-[9.5px] font-black uppercase tracking-[0.08em] text-zinc-500 dark:text-zinc-400 text-center">Legenda de cubo (CB) e furação (PCD)</p>
                            <div className="mt-1.5 flex items-center gap-3">
                                <HubBadge furos={Number(w.furacao[0])} className="w-[68px] h-[68px] shrink-0" />
                                <div className="flex-1 min-w-0">
                                    <p className="text-[26px] font-black tracking-tight text-zinc-900 dark:text-white leading-none">{w.furacao}</p>
                                    <p className="mt-1 inline-block text-[17px] font-black text-zinc-800 dark:text-zinc-100 leading-tight border-b-[3px] border-orange-500 pb-0.5">{mm(spec.cubo)} MM</p>
                                    {spec.cubo_tipo && (
                                        <p className={cn('mt-1.5 text-[12px] font-black uppercase tracking-wide', spec.cubo_tipo === 'anel' ? 'text-orange-600 dark:text-orange-400' : 'text-zinc-700 dark:text-zinc-200')}>
                                            {spec.cubo_tipo === 'anel' ? 'Cubo com anel' : 'Cubo específico'}
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                    {(() => {
                        const stats = [
                            spec.carga_kg != null && (
                                <Stat key="carga" icon={<Weight className="w-5 h-5" />} label="Carga máx." value={<>{spec.carga_kg.toLocaleString('pt-BR')}<span className="text-[12px] font-bold text-zinc-500 ml-0.5">kg</span></>} sub="por roda" />
                            ),
                            Seat && spec.assentamento && (
                                <Stat key="assento" icon={<Seat className="w-5.5 h-5.5" />} label="Parafuso" value={ASSENTAMENTO[spec.assentamento]} sub={ASSENTAMENTO_SUB[spec.assentamento]} />
                            ),
                        ].filter(Boolean);
                        return stats.length > 0 && (
                            <div className={cn('grid gap-2', stats.length === 2 ? 'grid-cols-2' : 'grid-cols-1')}>{stats}</div>
                        );
                    })()}
                    {spec.aneis && (
                        <Tile wide icon={<RingIcon className="w-5.5 h-5.5" />} label="Anéis de centralização" value={
                            <div className="mt-1 flex flex-wrap gap-1.5">
                                {ringList(spec.aneis).map(r => (
                                    <span key={r} className="px-2 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[13px] font-black">{r}</span>
                                ))}
                            </div>
                        } />
                    )}
                    {spec.obs && (
                        <div className="flex gap-2 items-start px-1 pt-0.5 text-[13px] font-semibold text-zinc-600 dark:text-zinc-300">
                            <Info className="w-4 h-4 shrink-0 mt-0.5 text-zinc-400" /> {spec.obs}
                        </div>
                    )}
                </div>
            ) : (
                <div className="p-4 flex items-center gap-3 bg-white dark:bg-zinc-900">
                    <span className="w-10 h-10 shrink-0 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-400 flex items-center justify-center"><HubIcon className="w-5.5 h-5.5" /></span>
                    <p className="text-[13px] font-semibold text-zinc-500 dark:text-zinc-400">Ainda sem ficha. Toque em Preencher para colocar cubo, anéis, carga e assentamento.</p>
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

const SpecEditor: React.FC<{ wheel: StockWheel; spec: WheelSpec | null; onDone: (changed: boolean) => void }> = ({ wheel: w, spec, onDone }) => {
    const [cubo, setCubo] = useState(spec?.cubo != null ? String(spec.cubo).replace('.', ',') : '');
    const [tipo, setTipo] = useState<WheelSpec['cubo_tipo']>(spec?.cubo_tipo ?? null);
    const [aneis, setAneis] = useState(spec?.aneis ?? '');
    const [carga, setCarga] = useState(spec?.carga_kg != null ? String(spec.carga_kg) : '');
    const [assento, setAssento] = useState<WheelSpec['assentamento']>(spec?.assentamento ?? null);
    const [obs, setObs] = useState(spec?.obs ?? '');
    // Para todos os aros do modelo (nesta furação) ou só para este aro
    const [allAros, setAllAros] = useState(spec ? spec.aro === '' : false);
    const [busy, setBusy] = useState(false);

    const save = async () => {
        setBusy(true);
        try {
            const next: WheelSpec = {
                modelo: w.model, aro: allAros ? '' : w.aro, furacao: w.furacao,
                cubo: num(cubo), cubo_tipo: tipo, aneis: aneis.trim() || null,
                carga_kg: num(carga) != null ? Math.round(num(carga)!) : null,
                assentamento: assento, obs: obs.trim() || null,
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

    const remove = async () => {
        if (!spec || !confirm('Apagar a ficha técnica?')) return;
        setBusy(true);
        try { await deleteWheelSpec(spec); toast.success('Ficha apagada'); onDone(true); }
        catch { toast.error('Não foi possível apagar'); }
        finally { setBusy(false); }
    };

    return (
        <div className="mt-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-3">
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
                <input inputMode="decimal" placeholder="Ex: 73,1" value={cubo} onChange={e => setCubo(e.target.value)} className={field} />
                <div className="flex gap-2 mt-2">
                    <Choice on={tipo === 'especifico'} onClick={() => setTipo(tipo === 'especifico' ? null : 'especifico')}>Específico</Choice>
                    <Choice on={tipo === 'anel'} onClick={() => setTipo(tipo === 'anel' ? null : 'anel')}>Com anel</Choice>
                </div>
            </div>

            {tipo === 'anel' && (
                <div>
                    <Label icon={<RingIcon className="w-4 h-4" />}>Anéis (separe com ·)</Label>
                    <input placeholder="Ex: 73,1 → 57,1 (VW) · 73,1 → 56,1 (GM)" value={aneis} onChange={e => setAneis(e.target.value)} className={field} />
                </div>
            )}

            <div>
                <Label icon={<Weight className="w-4 h-4" />}>Carga máxima por roda (kg)</Label>
                <input inputMode="numeric" placeholder="Ex: 650" value={carga} onChange={e => setCarga(e.target.value)} className={field} />
            </div>

            <div>
                <Label icon={React.createElement(SeatIcons.conico, { className: 'w-4 h-4' })}>Assentamento do parafuso</Label>
                <div className="flex gap-2">
                    {(Object.keys(ASSENTAMENTO) as (keyof typeof ASSENTAMENTO)[]).map(k => (
                        <Choice key={k} on={assento === k} onClick={() => setAssento(assento === k ? null : k)}>
                            {React.createElement(SeatIcons[k], { className: 'w-6 h-6' })}{ASSENTAMENTO[k]}
                        </Choice>
                    ))}
                </div>
            </div>

            <div>
                <Label icon={<Info className="w-4 h-4" />}>Observação</Label>
                <input placeholder="Opcional" value={obs} onChange={e => setObs(e.target.value)} className={field} />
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
