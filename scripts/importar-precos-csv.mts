/**
 * Importa preços do relatório RGM568 exportado em CSV pelo ERP (já vem com o código).
 * Junta em src/data/precos.json: códigos do CSV ganham o preço novo, os demais ficam.
 *
 * Uso: npx tsx scripts/importar-precos-csv.mts "RGM568.REL....csv"
 *
 * Colunas usadas: Produto (código), Preco (unitário), PrecoJogo. Separador ";", texto em Latin-1.
 */
import fs from 'fs';

const input = process.argv[2];
if (!input) { console.error('Uso: npx tsx scripts/importar-precos-csv.mts arquivo.csv'); process.exit(1); }

const money = (s = '') => {
    const v = Number(s.trim().replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(v) && v > 0 ? v : null;
};

const lines = new TextDecoder('latin1').decode(fs.readFileSync(input)).split(/\r?\n/).filter(l => l.trim());
const header = lines[0].split(';').map(h => h.trim().toLowerCase());
const col = (name: string) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`Coluna "${name}" não encontrada. Cabeçalho: ${lines[0]}`);
    return i;
};
const [iCodigo, iUnit, iJogo] = [col('produto'), col('preco'), col('precojogo')];

const path = 'src/data/precos.json';
const prices: Record<string, [number, number]> = JSON.parse(fs.readFileSync(path, 'utf8'));
let added = 0, changed = 0, same = 0, skipped = 0;

for (const line of lines.slice(1)) {
    const cells = line.split(';');
    const codigo = cells[iCodigo]?.trim();
    const unit = money(cells[iUnit]);
    const jogo = money(cells[iJogo]) ?? (unit !== null ? unit * 4 : null);
    if (!codigo || unit === null || jogo === null) { skipped++; continue; }
    const old = prices[codigo];
    if (!old) added++;
    else if (old[0] !== unit || old[1] !== jogo) { changed++; console.log(`  ${codigo}: ${old[0]} → ${unit}`); }
    else same++;
    prices[codigo] = [unit, jogo];
}

const sorted = Object.fromEntries(Object.entries(prices).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(path, JSON.stringify(sorted, null, 0).replace(/\],/g, '],\n') + '\n');
console.log(`${added} novos, ${changed} alterados, ${same} iguais, ${skipped} linhas sem preço. Total: ${Object.keys(sorted).length} códigos.`);
