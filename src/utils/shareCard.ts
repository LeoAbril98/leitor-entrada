import { modelName, StockWheel } from './stockSearch';

/**
 * Imagem do card da roda para mandar ao cliente (WhatsApp): foto, modelo, acabamento
 * e a faixa Aro · Furação · ET, no mesmo visual do catálogo, com os cantos arredondados.
 * Nunca leva preço nem quantidade.
 */
const W = 1080;
const H = 1370;
const RED = '#C62828';

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
});

/** Escreve o texto diminuindo a fonte até caber na largura */
function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, weight: number, size: number, min = 24) {
    let s = size;
    do { ctx.font = `${weight} ${s}px Inter, system-ui, sans-serif`; s -= 2; } while (ctx.measureText(text).width > maxW && s >= min);
    ctx.fillText(text, x, y);
}

export async function renderWheelCard(w: StockWheel, photo: Blob | null): Promise<File> {
    await Promise.all(['400', '600', '700'].map(wt => document.fonts?.load(`${wt} 40px Inter`).catch(() => null)));
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;

    // Fundo e card branco arredondado
    ctx.fillStyle = '#F4F4F5';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.08)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 12;
    roundRect(ctx, 40, 40, W - 80, H - 80, 64);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.restore();

    // Foto
    const px = 80, py = 80, pw = W - 160, ph = 860;
    ctx.save();
    roundRect(ctx, px, py, pw, ph, 48);
    ctx.fillStyle = '#F4F4F5';
    ctx.fill();
    ctx.clip();
    if (photo) {
        const url = URL.createObjectURL(photo);
        try {
            const img = await loadImage(url);
            const scale = Math.min(pw / img.width, ph / img.height);
            const iw = img.width * scale, ih = img.height * scale;
            ctx.drawImage(img, px + (pw - iw) / 2, py + (ph - ih) / 2, iw, ih);
        } catch { /* sem foto: fica o fundo */ } finally { URL.revokeObjectURL(url); }
    } else {
        ctx.fillStyle = '#A1A1AA';
        ctx.font = '700 40px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('SEM FOTO', px + pw / 2, py + ph / 2);
        ctx.textAlign = 'left';
    }
    ctx.restore();

    // Modelo + logo
    const ty = py + ph + 110;
    let logoW = 0;
    try {
        const logo = await loadImage('/logo 2.svg');
        const lh = 74;
        logoW = (logo.width / logo.height) * lh;
        ctx.drawImage(logo, W - 80 - logoW, ty - lh + 4, logoW, lh);
    } catch { /* sem logo */ }
    ctx.fillStyle = '#18181B';
    fitText(ctx, modelName(w.model), 80, ty, W - 160 - logoW - 40, 700, 104, 56);

    // Acabamento (ou a medida do pneu)
    ctx.fillStyle = RED;
    const sub = (w.kind === 'pneu' ? `${w.medida} ${w.acabamento}` : w.acabamento || w.descricao).trim().toUpperCase();
    if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '2px';
    fitText(ctx, sub, 80, ty + 66, W - 160, 700, 46, 26);
    if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';

    // Faixa de medidas
    if (w.kind === 'roda') {
        const bx = 80, by = ty + 100, bw = W - 160, bh = 140;
        roundRect(ctx, bx, by, bw, bh, 36);
        ctx.fillStyle = '#FAFAFA';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#E4E4E7';
        ctx.stroke();
        const cols: [string, string][] = [
            ['ARO', (w.medida || w.aro).replace(/X/i, '×')],
            ['FURAÇÃO', w.furacao.replace(/X/gi, '×')],
            ['ET', w.et || '—'],
        ];
        const cw = bw / cols.length;
        ctx.textAlign = 'center';
        cols.forEach(([label, value], i) => {
            const cx = bx + cw * i + cw / 2;
            if (i > 0) {
                ctx.fillStyle = '#E4E4E7';
                ctx.fillRect(bx + cw * i - 1.5, by + 26, 3, bh - 52);
            }
            ctx.fillStyle = '#A1A1AA';
            ctx.font = '700 26px Inter, system-ui, sans-serif';
            ctx.fillText(label, cx, by + 50);
            ctx.fillStyle = '#18181B';
            fitText(ctx, value, cx, by + 112, cw - 36, 700, 60, 30);
        });
        ctx.textAlign = 'left';
    }

    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('toBlob')), 'image/png'));
    return new File([blob], `${w.codigo}-card.png`, { type: 'image/png' });
}
