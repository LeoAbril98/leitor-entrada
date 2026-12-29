import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, FileSpreadsheet, FileText, Inbox, Loader2, Mail, RefreshCw, Trash2, TriangleAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { deleteSCLoadOrder, downloadSCOrderFile, getSCLoadOrders, type SCLoadOrder, type LoadOrderOrigin } from '../services/scLoadOrderService';
import { getOrderEmailStatuses, orderEmailLabel, sendOrderEmail, type OrderEmailStatus } from '../services/romaneioEmailService';
import { ConfirmDialog } from './ConfirmDialog';
import { OrderEmailSettings } from './OrderEmailSettings';
import { Opcao, Vazio } from './ui/campos';
import { Carregando } from './ui/EntrarEquipe';
import { Sheet, Thumb } from './ui/parts';

/** Linha de Cargas que abre os pedidos recebidos da filial */
export function SCLoadOrdersAdmin({ origem = 'SC' }: { origem?: LoadOrderOrigin }) {
    const [orders, setOrders] = useState<SCLoadOrder[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [downloading, setDownloading] = useState('');
    const [open, setOpen] = useState(false);
    const [toDelete, setToDelete] = useState<SCLoadOrder | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [emailStatuses, setEmailStatuses] = useState<Record<string, OrderEmailStatus>>({});
    const [emailError, setEmailError] = useState('');
    const [emailSending, setEmailSending] = useState('');
    const refresh = async () => {
        setLoading(true); setError('');
        try {
            const received = await getSCLoadOrders(origem);
            setOrders(received); setEmailError('');
            try {
                const statuses = await getOrderEmailStatuses(received.map(order => order.id));
                setEmailStatuses(Object.fromEntries(statuses.map(status => [status.pedido_id, status])));
            } catch { setEmailError('Nao foi possivel conferir os envios por e-mail.'); setEmailStatuses({}); }
        }
        catch { setError(`Nao foi possivel carregar os pedidos de rodas ${origem}.`); }
        finally { setLoading(false); }
    };
    useEffect(() => {
        void refresh();
        const handleUpdate = () => { void refresh(); };
        window.addEventListener(`mkr_${origem.toLowerCase()}_orders_updated`, handleUpdate);
        return () => window.removeEventListener(`mkr_${origem.toLowerCase()}_orders_updated`, handleUpdate);
    }, [origem]);
    const download = async (order: SCLoadOrder, type: 'pdf' | 'excel') => {
        const key = `${order.id}:${type}`;
        setDownloading(key);
        try { await downloadSCOrderFile(order, type); }
        catch (err) { toast.error(err instanceof Error ? err.message : 'Falha ao baixar arquivo.'); }
        finally { setDownloading(''); }
    };
    const busy = !!downloading || deleting || !!emailSending;
    const retryEmail = async (order: SCLoadOrder) => {
        if (busy) return;
        setEmailSending(order.id);
        try {
            const result = await sendOrderEmail(order.id);
            setEmailStatuses(current => ({ ...current, [order.id]: { pedido_id: order.id, estado: result.estado, enviado_em: null, mensagem: result.mensagem || null } }));
            if (result.estado === 'enviado') toast.success('E-mail enviado.');
            else toast(result.mensagem || orderEmailLabel(result.estado), { duration: 6000 });
        } finally { setEmailSending(''); }
    };
    const remove = async (alvo: SCLoadOrder) => {
        if (busy) return;
        setDeleting(true);
        try {
            await deleteSCLoadOrder(alvo);
            setOrders(current => current.filter(order => order.id !== alvo.id));
            toast.success('Pedido apagado.');
        } catch (err) { toast.error(err instanceof Error ? err.message : 'Falha ao apagar pedido.'); }
        finally { setDeleting(false); }
    };
    const n = (order: SCLoadOrder) => order.itens.reduce((sum, item) => sum + item.quantidade, 0);
    const email = (order: SCLoadOrder) => {
        const status = emailStatuses[order.id];
        const texto = emailError ? 'Não deu para conferir o e-mail' : orderEmailLabel(status?.estado).replace(/\bnao\b/g, 'não').replace('diario', 'diário');
        const enviar = !emailError && !['enviado', 'enviando', 'incerto'].includes(status?.estado || '');
        if (status?.estado === 'enviado' && !emailError) return <p className="mk-cer"><Check size={17} strokeWidth={3} />E-mail enviado</p>;
        const falhou = status?.estado === 'falhou' || status?.estado === 'incerto';
        return (
            <div className={`mk-note${falhou ? ' mk-yel' : ''}`}>
                {falhou ? <TriangleAlert size={20} /> : <Mail size={20} />}<div>{texto}{status?.mensagem && <small>{status.mensagem}</small>}</div>
                {enviar && <button type="button" onClick={() => retryEmail(order)} disabled={busy}>{emailSending === order.id ? 'Enviando' : status?.estado === 'falhou' ? 'Tentar de novo' : 'Enviar'}</button>}
            </div>
        );
    };
    return (
        <>
            <Opcao icon={Inbox} nome={`Pedidos de ${origem}`} texto={error ? 'Não deu para carregar' : 'Recebidos pelo app'} n={loading ? '...' : error ? '-' : orders.length} onClick={() => { setOpen(true); void refresh(); }} />
            {open && (
                <Sheet title={`Pedidos de ${origem}`} className="mk-tall" onClose={() => { if (!busy) setOpen(false); }}>
                    <div className="mk-add">
                        <div><OrderEmailSettings origem={origem} /></div>
                        <button type="button" className="mk-ic" onClick={refresh} disabled={loading || busy} aria-label={`Atualizar pedidos de ${origem}`}><RefreshCw size={20} className={loading ? 'animate-spin' : ''} /></button>
                    </div>
                    {error && <div className="mk-note mk-yel" role="alert"><TriangleAlert size={20} /><div>Não deu para carregar os pedidos<small>Confira a internet e atualize.</small></div></div>}
                    {loading && !orders.length && <Carregando texto="Carregando pedidos" />}
                    {!loading && !error && !orders.length && <Vazio icon={Inbox} titulo="Nenhum pedido recebido" texto={`Os pedidos de ${origem} feitos no app aparecem aqui.`} />}
                    <ul className="mk-cgs">
                        {orders.map(order => (
                            <li key={order.id} className="mk-pc">
                                <div className="mk-rowhd">
                                    <div><b>Carga {order.cargaNumero}</b>
                                        <p>{new Date(order.dataCriacao).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                                        <p>{order.itens.length} {order.itens.length === 1 ? 'modelo' : 'modelos'}, <strong>{n(order)} {n(order) === 1 ? 'roda' : 'rodas'}</strong></p></div>
                                    <button type="button" className="mk-more mk-optd" onClick={() => setToDelete(order)} disabled={busy} aria-label={`Apagar pedido da carga ${order.cargaNumero}`}><Trash2 size={20} /></button>
                                </div>
                                {email(order)}
                                <div className="mk-two" style={{ margin: 0 }}>
                                    {(['pdf', 'excel'] as const).map(type => (
                                        <button key={type} type="button" className="mk-line" onClick={() => download(order, type)} disabled={busy}>
                                            {downloading === `${order.id}:${type}` ? <Loader2 size={19} className="animate-spin" /> : type === 'pdf' ? <FileText size={19} /> : <FileSpreadsheet size={19} />}{type === 'pdf' ? 'PDF' : 'Excel'}
                                        </button>
                                    ))}
                                </div>
                                <details className="mk-det">
                                    <summary>Ver rodas pedidas<ChevronDown size={18} /></summary>
                                    <ul>
                                        {order.itens.map(item => (
                                            <li key={item.codigo}><Thumb descricao={item.descricao} codigo={item.codigo} />
                                                <div className="mk-rd"><b>{item.descricao}</b><span className="mk-cod">{item.codigo}</span><p><span>Na carga <strong>{item.quantidadeCarga}</strong></span></p></div>
                                                <strong className="mk-optn">{item.quantidade}</strong></li>
                                        ))}
                                    </ul>
                                </details>
                            </li>
                        ))}
                    </ul>
                </Sheet>
            )}
            <ConfirmDialog onClose={() => setToDelete(null)} config={toDelete ? {
                title: 'Apagar pedido?', message: `O pedido da carga ${toDelete.cargaNumero} e os arquivos PDF e Excel dele são apagados.`,
                actions: [{ label: 'Apagar pedido', variant: 'danger', onClick: () => void remove(toDelete) }, { label: 'Voltar', onClick: () => {} }],
            } : null} />
        </>
    );
}
