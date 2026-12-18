import { domToCanvas } from 'modern-screenshot';

/**
 * Imagem do card da foto ampliada, do jeito que aparece na tela (foto, descrição e ficha técnica),
 * com os cantos arredondados, para mandar no WhatsApp. O que estiver marcado com
 * data-share-hide (código, botões, dicas) fica de fora.
 */
export async function captureCard(el: HTMLElement, name: string): Promise<File> {
    const dark = document.documentElement.classList.contains('dark');
    const scale = 3;
    const pad = 22;
    // Altura sem o que fica de fora (código, botões), para não sobrar espaço embaixo
    const hidden = [...el.querySelectorAll<HTMLElement>('[data-share-hide]')]
        .filter(h => !h.parentElement?.closest('[data-share-hide]'))
        .reduce((sum, h) => { const cs = getComputedStyle(h); return sum + h.offsetHeight + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom); }, 0);
    const inner = await domToCanvas(el, {
        scale,
        backgroundColor: dark ? '#18181b' : '#ffffff',
        style: { padding: `${pad}px`, margin: '0', boxSizing: 'content-box' },
        width: el.offsetWidth + pad * 2,
        height: el.offsetHeight - hidden + pad * 2,
        filter: node => !(node instanceof HTMLElement && node.dataset.shareHide !== undefined),
    });

    // Card arredondado sobre um fundo neutro (o WhatsApp mostra transparente como preto)
    const margin = 16 * scale;
    const radius = 28 * scale;
    const out = document.createElement('canvas');
    out.width = inner.width + margin * 2;
    out.height = inner.height + margin * 2;
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = dark ? '#09090b' : '#f4f4f5';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(margin, margin, inner.width, inner.height, radius);
    ctx.clip();
    ctx.drawImage(inner, margin, margin);
    ctx.restore();

    const blob = await new Promise<Blob>((resolve, reject) => out.toBlob(b => b ? resolve(b) : reject(new Error('toBlob')), 'image/png'));
    return new File([blob], `${name}-card.png`, { type: 'image/png' });
}
