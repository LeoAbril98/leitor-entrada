import React, { useEffect, useId, useMemo, useState } from 'react';
import { logoAnimada } from './logoAnimada';

/** Só a logo acendendo faixa por faixa (na placa escura, no tema claro) */
export const LogoPlaca: React.FC = () => {
    const id = useId().replace(/[^\w-]/g, '');
    const logo = useMemo(() => ({ __html: logoAnimada(id) }), [id]);
    return <span className="mkr-placa" aria-hidden="true" dangerouslySetInnerHTML={logo} />;
};

/** Carregando: a logo da MKR com o texto embaixo. */
export const LogoCarregando: React.FC<{ texto?: string; tela?: boolean }> = ({ texto = 'Carregando', tela }) => (
    <div role="status" className={tela ? 'mkr-carrega mkr-carrega-tela' : 'mkr-carrega'}>
        <LogoPlaca />
        <p>{texto}</p>
    </div>
);

/** Janela enquanto o PDF é montado: logo animada e quantas fotos já foram. "Esconder" deixa seguir usando a tela. */
export const GerandoArquivo: React.FC<{ feito: number; total: number; onEsconder: () => void }> = ({ feito, total, onEsconder }) => {
    const logo = useMemo(() => ({ __html: logoAnimada('gerando') }), []);
    const fotos = total > 0 && feito < total;
    return (
        <div className="mkr-gera">
            <div role="dialog" aria-labelledby="gera-tit">
                <span className="mkr-gera-topo" dangerouslySetInnerHTML={logo} />
                <h2 id="gera-tit">Gerando o PDF</h2>
                <p role="status">{!total ? 'Preparando a lista' : fotos ? `Fotos: ${feito} de ${total}` : 'Montando as páginas'}</p>
                <i aria-hidden="true"><b style={{ transform: `scaleX(${total ? feito / total : 0})` }} /></i>
                <button type="button" onClick={onEsconder}>Esconder e continuar usando</button>
            </div>
        </div>
    );
};

const JA_ABRIU = '@MK_ABERTURA';
/** Abertura do app: a logo acende uma vez, cerca de 1 segundo, só ao abrir (não a cada tela nem ao recarregar).
 *  A tela carrega por trás e o leitor já funciona; um toque pula. */
export const Abertura: React.FC = () => {
    const [mostra, setMostra] = useState(() => !sessionStorage.getItem(JA_ABRIU) && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const logo = useMemo(() => ({ __html: logoAnimada('abertura') }), []);
    useEffect(() => {
        sessionStorage.setItem(JA_ABRIU, '1');
        const t = setTimeout(() => setMostra(false), 1300);
        return () => clearTimeout(t);
    }, []);
    return mostra ? <div className="mkr-abre" aria-hidden="true" onClick={() => setMostra(false)} dangerouslySetInnerHTML={logo} /> : null;
};
