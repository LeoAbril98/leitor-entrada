import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, LogIn, LucideIcon, Mail } from 'lucide-react';
import toast from 'react-hot-toast';
import { signIn } from '../../lib/auth';
import { AppShell, ShellMode } from './AppShell';
import { Campo, Topo } from './campos';
import { Avisos } from './parts';

type Props = { titulo: string; texto: string; icon: LucideIcon; onBack: () => void; onNavigate: (mode: ShellMode) => void };

/** Moldura das telas de dentro da Administração */
export const TelaAdmin: React.FC<{ onNavigate: (mode: ShellMode) => void; nav?: React.ReactNode; acao?: React.ReactNode; painel?: boolean; children: React.ReactNode }> = ({ onNavigate, nav, acao, painel, children }) => (
    <>
        <Avisos />
        <AppShell active="admin-login" onNavigate={onNavigate} nav={nav} acao={acao} interna={!painel}>{children}</AppShell>
    </>
);

export const Carregando: React.FC<{ texto: string }> = ({ texto }) => (
    <div role="status"><span className="mk-sr">{texto}</span>{[0, 1, 2, 3, 4].map(i => <div key={i} className="mk-skel" />)}</div>
);

/** Preços, Tabela e Fichas pedem o e-mail e a senha da equipe */
export const EntrarEquipe: React.FC<Props> = ({ titulo, texto, icon: Icon, onBack, onNavigate }) => {
    const [email, setEmail] = useState('');
    const [senha, setSenha] = useState('');
    const [ver, setVer] = useState(false);
    const [busy, setBusy] = useState(false);
    const [erro, setErro] = useState('');

    const entrar = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!email.trim() || !senha) { setErro('Preencha e-mail e senha'); return; }
        setBusy(true); setErro('');
        const err = await signIn(email, senha);
        setBusy(false);
        if (err) { setErro(err); return; }
        toast.success('Pronto, acesso liberado');
    };

    return (
        <TelaAdmin onNavigate={onNavigate}>
            <Topo dentro titulo={titulo} texto="Entre com a conta da equipe" onBack={onBack} voltar="Voltar à Administração" />
            <form className="mk-lg" onSubmit={entrar}>
                <span><Icon size={38} /></span>
                <h2>{texto}</h2>
                <Campo nome="E-mail" icon={Mail} type="email" inputMode="email" autoComplete="username" placeholder="nome@empresa.com.br" value={email} onChange={setEmail} />
                <Campo nome="Senha" icon={KeyRound} type={ver ? 'text' : 'password'} autoComplete="current-password" placeholder="Digite a senha" value={senha} onChange={setSenha}
                    acao={<button type="button" className="mk-olho" onClick={() => setVer(v => !v)} aria-label={ver ? 'Esconder senha' : 'Mostrar senha'}>{ver ? <EyeOff size={20} /> : <Eye size={20} />}</button>} />
                {erro && <p className="mk-erro" role="alert">{erro}</p>}
                <button type="submit" className="mk-go" disabled={busy}>{busy ? <Loader2 size={21} className="animate-spin" /> : <LogIn size={21} />}Entrar</button>
            </form>
        </TelaAdmin>
    );
};
