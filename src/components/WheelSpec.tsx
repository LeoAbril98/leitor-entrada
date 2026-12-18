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

    const rings = spec?.aneis ? ringList(spec.aneis) : [];
    const chip = 'flex items-center gap-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-700/70 px-2.5 py-2 min-w-0';
    const ico = 'w-5 h-5 shrink-0 text-mkr-600 dark:text-red-400';

    return (
        <section className="relative mt-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800 p-2.5 space-y-1.5">
            {canEdit && (
                <button onClick={() => setEditing(true)} className="absolute top-2 right-2 h-7 px-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-bold text-zinc-500 dark:text-zinc-300 flex items-center gap-1 z-10">
                    <Pencil className="w-3 h-3" /> {filled ? 'Editar' : 'Preencher'}
                </button>
            )}

            {filled ? (
                <>
                    {/* Furação + cubo, como a legenda do catálogo */}
                    <div className="flex items-center gap-2.5 pr-16">
                        <HubBadge furos={Number(w.furacao[0])} className="w-12 h-12 shrink-0" />
                        <div className="min-w-0">
                            <p className="text-[21px] font-black tracking-tight text-zinc-900 dark:text-white leading-none">{w.furacao}</p>
                            {spec.cubo != null && (
                                <p className="mt-1 text-[14px] font-black text-zinc-700 dark:text-zinc-200 leading-none flex items-center gap-1.5 flex-wrap">
                                    <span className="border-b-2 border-orange-500 pb-px">Cubo {mm(spec.cubo)} mm</span>
                                    {spec.cubo_tipo && (
                                        <span className={cn('px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wide',
                                            spec.cubo_tipo === 'anel' ? 'bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300' : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-100')}>
                                            {spec.cubo_tipo === 'anel' ? 'com anel' : 'específico'}
                                        </span>
                                    )}
                                </p>
                            )}
                        </div>
                    </div>

                    {(spec.carga_kg != null || Seat) && (
                        <div className="grid grid-cols-2 gap-1.5">
                            {spec.carga_kg != null && (
                                <div className={chip}>
                                    <Weight className={ico} />
                                    <div className="min-w-0 leading-tight">
                                        <p className="text-[15px] font-black text-zinc-900 dark:text-white whitespace-nowrap">{spec.carga_kg.toLocaleString('pt-BR')} kg</p>
                                        <p className="text-[10px] font-bold uppercase text-zinc-400">carga máx.</p>
                                    </div>
                                </div>
                            )}
                            {Seat && spec.assentamento && (
                                <div className={chip}>
                                    <Seat className={ico} />
                                    <div className="min-w-0 leading-tight">
                                        <p className="text-[15px] font-black text-zinc-900 dark:text-white whitespace-nowrap">{ASSENTAMENTO[spec.assentamento]}{spec.assentamento === 'conico' && ' 60°'}</p>
                                        <p className="text-[10px] font-bold uppercase text-zinc-400">assentamento</p>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {rings.length > 0 && (
                        <div className={cn(chip, 'flex-wrap gap-1.5')}>
                            <RingIcon className={ico} />
                            <span className="text-[10px] font-bold uppercase text-zinc-400 mr-0.5">Anéis</span>
                            {rings.map(r => (
                                <span key={r} className="px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[12.5px] font-black text-zinc-800 dark:text-zinc-100">{r}</span>
                            ))}
                        </div>
                    )}

                    {spec.obs && (
                        <p className="flex gap-1.5 items-start px-0.5 text-[12.5px] font-semibold text-zinc-600 dark:text-zinc-300 leading-snug">
                            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-zinc-400" /> {spec.obs}
                        </p>
                    )}
                </>
            ) : (
                <div className="flex items-center gap-2.5 pr-20">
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
