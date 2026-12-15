/**
 * Liga as linhas de preço do PDF (já extraídas por scripts/precos_pdf.py) aos códigos
 * das rodas do cadastro e grava src/data/precos.json ({ codigo: [unitário, jogo] }).
 *
 * Uso: npx tsx scripts/importar-precos.mts linhas.json
 *
 * O PDF não traz código: casa por modelo + aro x tala + furação + ET e, quando há mais
 * de uma roda assim, pela sigla do acabamento no fim do código (BD, HD, P de polida…).
 * Linhas que não casam com certeza ficam sem preço e aparecem no relatório.
 */
import fs from 'fs';
import { createClient } from '@supabase/supabase-js';
import { buildStockWheels, splitFuracao } from '../src/utils/stockSearch';

const input = process.argv[2];
if (!input) { console.error('Uso: npx tsx scripts/importar-precos.mts linhas.json'); process.exit(1); }

const env = Object.fromEntries(
    fs.readFileSync('.env.local', 'utf8').split(/\r?\n/).filter(l => l.includes('='))
        .map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')])
);
const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);

const inventory: { codigo: string; descricao: string }[] = [];
for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('inventario_itens').select('codigo,descricao').range(from, from + 999);
    if (error) throw error;
    inventory.push(...data);
    if (data.length < 1000) break;
}

const empty = new Map<string, number>();
const wheels = buildStockWheels(inventory.map(i => ({ ...i, local: '' })), { PR: empty, SC: empty, SP: empty })
    .filter(w => w.kind === 'roda');

// 'C09' e 'C9' são o mesmo modelo
const model = (m: string) => m.toUpperCase().replace(/^([A-Z]+)0+(\d)/, '$1$2');
const key = (m: string, medida: string, pcd: string, et: string) =>
    [model(m), medida.toUpperCase().replace(/,0$/, ''), pcd, String(Number(et))].join('|');
const suffix = (codigo: string) => codigo.toUpperCase().match(/\d([A-Z]*)$/)?.[1] ?? '';

// Segundo índice ignora o sinal do ET: o cadastro às vezes escreve "ET10" onde o PDF diz "-10".
const index = new Map<string, Set<(typeof wheels)[number]>>();
const indexAbs = new Map<string, Set<(typeof wheels)[number]>>();
const add = (map: typeof index, k: string, w: (typeof wheels)[number]) => {
    if (!map.has(k)) map.set(k, new Set());
    map.get(k)!.add(w);
};
for (const w of wheels) {
    for (const pcd of w.furacaoKeys) {
        add(index, key(w.model, w.medida, pcd, w.et || '0'), w);
        add(indexAbs, key(w.model, w.medida, pcd, String(Math.abs(Number(w.et) || 0))), w);
    }
}

type Row = { page: number; model: string; medida: string; pcd: string; et: string; acab: string; unit: number; jogo: number };
const rows: Row[] = JSON.parse(fs.readFileSync(input, 'utf8'));
const prices: Record<string, [number, number]> = {};
const missing: string[] = [];

for (const r of rows) {
    const pcd = splitFuracao(r.pcd)[0] || r.pcd;
    const candidates = [...(index.get(key(r.model, r.medida, pcd, r.et)) || [])];
    let sigla = r.acab.split(/[\s(]/)[0].toUpperCase();
    if (sigla === 'POLIDA') sigla = 'P';
    if (sigla === 'BRUTA') sigla = '';
    let hits = candidates.filter(w => suffix(w.codigo) === sigla);
    if (hits.length === 0) {
        hits = [...(indexAbs.get(key(r.model, r.medida, pcd, String(Math.abs(Number(r.et))))) || [])]
            .filter(w => suffix(w.codigo) === sigla);
    }
    if (hits.length === 1) {
        prices[hits[0].codigo] ??= [r.unit, r.jogo];
    } else {
        missing.push(`p.${r.page} ${r.model} ${r.medida} ${r.pcd} ET${r.et} ${r.acab} (${candidates.length ? candidates.map(w => w.codigo).join(', ') : 'nenhum código'})`);
    }
}

const sorted = Object.fromEntries(Object.entries(prices).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync('src/data/precos.json', JSON.stringify(sorted, null, 0).replace(/\],/g, '],\n') + '\n');
console.log(`${Object.keys(prices).length} códigos com preço de ${rows.length} linhas do PDF`);
console.log(`${missing.length} linhas sem código certo:`);
missing.forEach(m => console.log('  ' + m));
