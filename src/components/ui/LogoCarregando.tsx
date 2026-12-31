import React, { useId, useMemo } from 'react';
import { logoAnimada } from './logoAnimada';

/** Carregando: a logo da MKR acende faixa por faixa. */
export const LogoCarregando: React.FC<{ texto?: string; tela?: boolean }> = ({ texto = 'Carregando', tela }) => {
    const id = useId().replace(/[^\w-]/g, '');
    const logo = useMemo(() => ({ __html: logoAnimada(id) }), [id]);
    return (
        <div role="status" className={tela ? 'mkr-carrega mkr-carrega-tela' : 'mkr-carrega'}>
            <span className="mkr-placa" dangerouslySetInnerHTML={logo} />
            <p>{texto}</p>
        </div>
    );
};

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
