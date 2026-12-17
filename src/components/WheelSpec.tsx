import React, { useState } from 'react';
import { Loader2, Pencil, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { deleteWheelSpec, saveWheelSpec, WheelSpec } from '../lib/supabase';
import type { StockWheel } from '../utils/stockSearch';
import { cn } from '../utils';

const ASSENTAMENTO = { conico: 'Cônico 60°', esferico: 'Esférico', plano: 'Plano' } as const;
const mm = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mm`;

/** Ficha da roda: a do aro dela vale por cima da que vale para todos os aros do modelo. */
export function findSpec(specs: WheelSpec[], w: StockWheel): WheelSpec | null {
    if (w.kind !== 'roda') return null;
    const same = specs.filter(s => s.modelo === w.model && s.furacao === w.furacao);
    return same.find(s => s.aro === w.aro) ?? same.find(s => s.aro === '') ?? null;
}

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
    <div className="flex items-start gap-3 py-2">
        <span className="w-[92px] shrink-0 text-[11px] font-black uppercase tracking-wide text-zinc-400 pt-0.5">{label}</span>
        <span className="flex-1 text-[15px] font-bold text-zinc-900 dark:text-white leading-snug">{children}</span>
    </div>
);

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

    return (
        <div className="mt-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 px-3.5 py-1.5">
            <div className="flex items-center justify-between pt-1.5">
                <h3 className="text-[11px] font-black uppercase tracking-[0.12em] text-mkr-600 dark:text-red-400">Ficha técnica</h3>
                {canEdit && (
                    <button onClick={() => setEditing(true)} className="h-8 px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[12px] font-bold text-zinc-600 dark:text-zinc-300 flex items-center gap-1">
                        <Pencil className="w-3.5 h-3.5" /> {filled ? 'Editar' : 'Preencher'}
                    </button>
                )}
            </div>
            {filled ? (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {spec.cubo != null && (
                        <Row label="Cubo">
                            {mm(spec.cubo)}
                            {spec.cubo_tipo && <span className="ml-1.5 text-[13px] font-bold text-zinc-500 dark:text-zinc-400">{spec.cubo_tipo === 'anel' ? 'com anel' : 'específico'}</span>}
                        </Row>
                    )}
                    {spec.aneis && <Row label="Anéis">{spec.aneis}</Row>}
                    {spec.carga_kg != null && <Row label="Carga máx.">{spec.carga_kg.toLocaleString('pt-BR')} kg por roda</Row>}
                    {spec.assentamento && <Row label="Parafuso">Assentamento {ASSENTAMENTO[spec.assentamento].toLowerCase()}</Row>}
                    {spec.obs && <Row label="Obs.">{spec.obs}</Row>}
                </div>
            ) : (
                <p className="pb-2 pt-1 text-[13px] font-semibold text-zinc-500 dark:text-zinc-400">Ainda sem ficha para {w.model} aro {w.aro} {w.furacao}.</p>
            )}
        </div>
    );
};

const field = 'w-full h-11 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-[15px] font-semibold text-zinc-900 dark:text-white placeholder:text-zinc-400 outline-none focus:ring-2 focus:ring-mkr-600/40';
const num = (v: string) => { const n = Number(v.replace(',', '.')); return v.trim() && Number.isFinite(n) && n > 0 ? n : null; };

const Choice: React.FC<{ on: boolean; onClick: () => void; children: React.ReactNode }> = ({ on, onClick, children }) => (
    <button
        type="button"
        onClick={onClick}
        className={cn(
            'flex-1 h-10 rounded-xl text-[13px] font-bold border transition-colors',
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
                <p className="text-[11px] font-black uppercase tracking-wide text-zinc-400 mb-1.5">Cubo (mm)</p>
                <input inputMode="decimal" placeholder="Ex: 73,1" value={cubo} onChange={e => setCubo(e.target.value)} className={field} />
                <div className="flex gap-2 mt-2">
                    <Choice on={tipo === 'especifico'} onClick={() => setTipo(tipo === 'especifico' ? null : 'especifico')}>Específico</Choice>
                    <Choice on={tipo === 'anel'} onClick={() => setTipo(tipo === 'anel' ? null : 'anel')}>Com anel</Choice>
                </div>
            </div>

            {tipo === 'anel' && (
                <div>
                    <p className="text-[11px] font-black uppercase tracking-wide text-zinc-400 mb-1.5">Anéis</p>
                    <input placeholder="Ex: 73,1 → 57,1 (VW) · 73,1 → 56,1 (GM)" value={aneis} onChange={e => setAneis(e.target.value)} className={field} />
                </div>
            )}

            <div>
                <p className="text-[11px] font-black uppercase tracking-wide text-zinc-400 mb-1.5">Carga máxima por roda (kg)</p>
                <input inputMode="numeric" placeholder="Ex: 650" value={carga} onChange={e => setCarga(e.target.value)} className={field} />
            </div>

            <div>
                <p className="text-[11px] font-black uppercase tracking-wide text-zinc-400 mb-1.5">Assentamento do parafuso</p>
                <div className="flex gap-2">
                    {(Object.keys(ASSENTAMENTO) as (keyof typeof ASSENTAMENTO)[]).map(k => (
                        <Choice key={k} on={assento === k} onClick={() => setAssento(assento === k ? null : k)}>{ASSENTAMENTO[k]}</Choice>
                    ))}
                </div>
            </div>

            <div>
                <p className="text-[11px] font-black uppercase tracking-wide text-zinc-400 mb-1.5">Observação</p>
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
