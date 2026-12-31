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
