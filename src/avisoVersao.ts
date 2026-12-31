import aro from './assets/m37-aro.webp';
import face from './assets/m37-face.webp';
import './avisoVersao.css';

// Roda M37 de verdade: o aro fica parado e só a face gira (achatada como na foto)
const RODA = `<div class="av-roda" aria-hidden="true"><img src="${aro}" alt=""><span><img src="${face}" alt=""></span></div>`;

/** Janela que avisa que saiu versão nova. Sem React: aparece em qualquer tela do app e dos sites. */
export function mostrarVersaoNova(atualizar: () => void) {
    if (document.getElementById('pwa-update-modal')) return;
    const antes = document.activeElement as HTMLElement | null;
    const fundo = document.createElement('div');
    fundo.id = 'pwa-update-modal';
    fundo.innerHTML = `<div class="av-card" role="dialog" aria-labelledby="av-tit" aria-describedby="av-msg">
        <div class="av-topo">${RODA}</div>
        <div class="av-txt"><h2 id="av-tit">Tem versão nova</h2><p id="av-msg" aria-live="polite">Leva só alguns segundos. A tela vai abrir de novo, então termine antes o que estiver fazendo.</p></div>
        <div class="av-bts"><button type="button" id="pwa-cancel-btn">Mais tarde</button><button type="button" id="pwa-confirm-btn">Atualizar</button></div>
    </div>`;
    document.body.appendChild(fundo);
    const el = <T extends HTMLElement>(s: string) => fundo.querySelector(s) as T;
    const sim = el<HTMLButtonElement>('#pwa-confirm-btn'), nao = el<HTMLButtonElement>('#pwa-cancel-btn');
    requestAnimationFrame(() => fundo.classList.add('aberto'));

    const fechar = () => {
        document.removeEventListener('keydown', tecla, true);
        fundo.classList.remove('aberto');
        setTimeout(() => fundo.remove(), 250);
        antes?.focus?.();
    };
    // Não pega o foco nem as teclas: pode abrir no meio de uma contagem e o leitor precisa continuar bipando
    const tecla = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && !sim.disabled) { e.stopPropagation(); fechar(); }
    };
    document.addEventListener('keydown', tecla, true);
    nao.addEventListener('click', fechar);
    sim.addEventListener('click', () => {
        fundo.classList.add('indo');
        sim.disabled = true;
        sim.textContent = 'Atualizando';
        el('#av-msg').textContent = 'Só um instante. A tela abre de novo sozinha.';
        atualizar();
        // Se não recarregar, solta a tela para a pessoa continuar
        setTimeout(fechar, 10000);
    });
}
