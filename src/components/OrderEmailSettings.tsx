import { useEffect, useState } from 'react';
import { KeyRound, Loader2, LockKeyhole, Mail, Plus, Send, Trash2, TriangleAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { readOrderEmailSettings, saveOrderEmailSettings, testOrderGmail, type OrderEmailSettings as EmailSettings } from '../services/romaneioEmailService';
import { Campo, Interruptor } from './ui/campos';
import { Sheet } from './ui/parts';
import type { LoadOrderOrigin } from '../services/scLoadOrderService';

export function OrderEmailSettings({ origem }: { origem: LoadOrderOrigin }) {
    const [open, setOpen] = useState(false);
    const [password, setPassword] = useState('');
    const [settings, setSettings] = useState<EmailSettings | null>(null);
    const [address, setAddress] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const close = () => { if (!busy) { setOpen(false); setPassword(''); setSettings(null); setAddress(''); setError(''); } };
    useEffect(() => { setOpen(false); setPassword(''); setSettings(null); }, [origem]);
    const load = async () => {
        setBusy(true); setError('');
        try { setSettings(await readOrderEmailSettings(origem, password)); }
        catch (err) { setError(err instanceof Error ? err.message : 'Não deu para carregar os e-mails.'); }
        finally { setBusy(false); }
    };
    const add = () => {
        const email = address.trim().toLowerCase();
        if (!settings || !email) return;
        if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) || email.length > 254) { setError('Confira o e-mail digitado.'); return; }
        if (settings.destinatarios.length >= 20) { setError('O limite é de 20 e-mails.'); return; }
        setSettings({ ...settings, destinatarios: [...new Set([...settings.destinatarios, email])] });
        setAddress(''); setError('');
    };
    const save = async () => {
        if (!settings) return;
        if (address.trim()) { setError('Adicione o e-mail digitado antes de salvar.'); return; }
        setBusy(true); setError('');
        try {
            setSettings(await saveOrderEmailSettings(origem, password, settings.ativo, settings.destinatarios));
            toast.success(`E-mails de ${origem} salvos.`);
        } catch (err) { setError(err instanceof Error ? err.message : 'Não deu para salvar os e-mails.'); }
        finally { setBusy(false); }
    };
    const test = async () => {
        if (busy) return;
        setBusy(true); setError('');
        try {
            const result = await testOrderGmail(origem, password);
            toast.success(`PDF e Excel de teste enviados para ${result.destinatario}.`, { duration: 8000 });
        } catch (err) { setError(err instanceof Error ? err.message : 'O teste do Gmail falhou.'); }
        finally { setBusy(false); }
    };
    return <>
        <button type="button" className="mk-line" style={{ width: '100%' }} onClick={() => setOpen(true)}><Mail size={19} />Quem recebe por e-mail</button>
        {open && (
            <Sheet title={`Quem recebe os pedidos de ${origem}`} onClose={close}>
                <p className="mk-hint">Sai de mkrrodascuritiba@gmail.com, com PDF e Excel em anexo.</p>
                {!settings ? (
                    <form onSubmit={event => { event.preventDefault(); void load(); }}>
                        <Campo nome="Senha de configuração" icon={KeyRound} type="password" autoFocus autoComplete="current-password" value={password} onChange={setPassword} disabled={busy} placeholder="Digite a senha" />
                        {error && <p className="mk-erro" role="alert">{error}</p>}
                        <button type="submit" className="mk-go" disabled={busy || !password}>{busy ? <Loader2 size={20} className="animate-spin" /> : <LockKeyhole size={20} />}Abrir</button>
                    </form>
                ) : <>
                    {!settings.pronto && <div className="mk-note mk-yel" role="status"><TriangleAlert size={20} /><div>A conexão com o Gmail ainda precisa ser ativada</div></div>}
                    <Interruptor icon={Mail} nome="Enviar pedidos por e-mail" texto="PDF e Excel em anexo" on={settings.ativo} disabled={busy} onChange={ativo => setSettings({ ...settings, ativo })} />
                    <form className="mk-somar" onSubmit={event => { event.preventDefault(); add(); }}>
                        <Campo nome="Adicionar e-mail" icon={Mail} type="email" autoFocus value={address} onChange={setAddress} disabled={busy} placeholder="nome@empresa.com.br" />
                        <button type="submit" className="mk-ic" disabled={busy || !address.trim()} aria-label="Adicionar e-mail"><Plus size={22} /></button>
                    </form>
                    {settings.destinatarios.length ? (
                        <ul className="mk-li">{settings.destinatarios.map(email => (
                            <li key={email}><div className="mk-rd"><b>{email}</b></div>
                                <button type="button" className="mk-more" style={{ margin: 0 }} disabled={busy} aria-label={`Remover ${email}`} onClick={() => setSettings({ ...settings, destinatarios: settings.destinatarios.filter(value => value !== email) })}><Trash2 size={20} /></button></li>
                        ))}</ul>
                    ) : <p className="mk-hint">Ninguém recebe ainda.</p>}
                    {error && <p className="mk-erro" role="alert">{error}</p>}
                    <div className="mk-end mk-envb2">
                        <button type="button" className="mk-line" onClick={test} disabled={busy || !settings.pronto} title={`Manda um PDF e um Excel de teste para ${settings.remetente}`}><Send size={19} />Testar</button>
                        <button type="button" className="mk-go" onClick={save} disabled={busy}>{busy && <Loader2 size={20} className="animate-spin" />}Salvar</button>
                    </div>
                </>}
            </Sheet>
        )}
    </>;
}
