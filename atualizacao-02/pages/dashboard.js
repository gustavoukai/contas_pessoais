import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { supabase } from '../lib/supabaseClient';
import Nav from '../components/Nav';
import { BotaoEditarIcone, BotaoApagarIcone } from '../components/Icones';
import {
  getContasProximasDoVencimento,
  getContasAtrasadas,
  mensagemVencimento,
  mensagemAtraso,
} from '../lib/contasPagarLembretes';

const ROLE_LABELS = {
  admin: 'Administrador',
  operador: 'Operador',
};

const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;

const textareaStyle = {
  width: '100%',
  padding: '10px 12px',
  border: '1px solid var(--border)',
  borderRadius: 6,
  fontSize: 14,
  marginBottom: 12,
  background: '#fbfcfb',
  fontFamily: 'inherit',
  minHeight: 110,
  resize: 'vertical',
};

function formatDataHora(valor) {
  if (!valor) return '';
  return new Date(valor).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatMoney(value) {
  return Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export default function Dashboard() {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [contasProximas, setContasProximas] = useState([]);
  const [contasAtrasadas, setContasAtrasadas] = useState([]);
  const [mostrarBoasVindas, setMostrarBoasVindas] = useState(false);
  const [userId, setUserId] = useState(null);
  const [notas, setNotas] = useState([]);
  const [editandoNota, setEditandoNota] = useState(false);
  const [textoNota, setTextoNota] = useState('');
  const [salvandoNota, setSalvandoNota] = useState(false);
  const [erroNota, setErroNota] = useState('');

  async function carregarNotas() {
    const { data: linhas } = await supabase
      .from('notas_home')
      .select('user_id, texto, atualizado_em')
      .order('atualizado_em', { ascending: false });
    const lista = linhas || [];

    const nomes = {};
    if (lista.length > 0) {
      const { data: perfis } = await supabase
        .from('profiles')
        .select('id, nome, email')
        .in('id', lista.map((n) => n.user_id));
      (perfis || []).forEach((p) => {
        nomes[p.id] = p.nome || p.email;
      });
    }
    setNotas(lista.map((n) => ({ ...n, autor: nomes[n.user_id] || 'Outro usuário' })));
  }

  function iniciarNota(textoAtual) {
    setTextoNota(textoAtual || '');
    setErroNota('');
    setEditandoNota(true);
  }

  async function salvarNota() {
    const texto = textoNota.trim();
    if (!texto) {
      setErroNota('Escreva algo antes de salvar, ou clique em Cancelar.');
      return;
    }
    setSalvandoNota(true);
    setErroNota('');
    const { error } = await supabase
      .from('notas_home')
      .upsert({ user_id: userId, texto, atualizado_em: new Date().toISOString() });
    setSalvandoNota(false);
    if (error) {
      setErroNota('Não foi possível salvar. Tente novamente.');
      return;
    }
    setEditandoNota(false);
    await carregarNotas();
  }

  async function apagarNota() {
    if (!window.confirm('Apagar o seu lembrete?')) return;
    await supabase.from('notas_home').delete().eq('user_id', userId);
    setEditandoNota(false);
    await carregarNotas();
  }

  useEffect(() => {
    async function loadProfile() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        router.replace('/login');
        return;
      }

      const { data, error } = await supabase
        .from('profiles')
        .select('email, role, nome')
        .eq('id', session.user.id)
        .single();

      const perfilAtual = error || !data ? { email: session.user.email, role: 'operador' } : data;
      setProfile(perfilAtual);
      
      // Boas-vindas: mostra só se fizer mais de 7 dias desde a última vez.
      const { data: visita } = await supabase
        .from('visitas_usuario')
        .select('ultima_boas_vindas')
        .eq('user_id', session.user.id)
        .maybeSingle();

      const deveMostrarBoasVindas =
        !visita?.ultima_boas_vindas || Date.now() - new Date(visita.ultima_boas_vindas).getTime() > SETE_DIAS_MS;
      setMostrarBoasVindas(deveMostrarBoasVindas);
      if (deveMostrarBoasVindas) {
        await supabase
          .from('visitas_usuario')
          .upsert({ user_id: session.user.id, ultima_boas_vindas: new Date().toISOString() });
      }

      // Avisos de contas a pagar.
      const { data: contas } = await supabase
        .from('contas_pagar')
        .select('id, pagamento, ano, mes, dia_vencimento, status, valor_previsto');
      setContasProximas(getContasProximasDoVencimento(contas));
      setContasAtrasadas(getContasAtrasadas(contas));

      // Lembretes de todos os usuários.
      setUserId(session.user.id);
      await carregarNotas();

      setLoading(false);
    }

    loadProfile();
  }, [router]);

  if (loading) {
    return (
      <div className="page-center">
        <p className="loading-text">Carregando...</p>
      </div>
    );
  }

  const role = profile?.role || 'operador';
  const nomeExibicao = profile?.nome || profile?.email;
  const minhaNota = notas.find((n) => n.user_id === userId);
  const notasDosOutros = notas.filter((n) => n.user_id !== userId);

  return (
    <div className="dashboard">
      <div className="dashboard-inner">
        <Nav />

        <div style={{ marginBottom: 18 }}>
          <span className="role-badge">{ROLE_LABELS[role] || role}</span>
        </div>

        {mostrarBoasVindas && (
          <div className="section-card">
            <h2>Bem-vindo, {nomeExibicao}</h2>
            <p>Use o menu acima para cadastrar as contas a pagar, acompanhar os pagamentos já feitos e consultar os dados da família.</p>
          </div>
        )}

        {contasProximas.length > 0 && (
          <div className="section-card" style={{ borderLeft: '4px solid var(--primary)' }}>
            <h2>💰 Contas a pagar nos próximos 7 dias</h2>
            {contasProximas.map((conta) => (
              <p key={conta.id} style={{ margin: '6px 0' }}>
                {conta.pagamento || '(sem descrição)'}
                {conta.valor_previsto != null ? ` — ${formatMoney(conta.valor_previsto)}` : ''}{' '}
                {mensagemVencimento(conta.diffDias)} ({String(conta.dia_vencimento).padStart(2, '0')}/
                {String(conta.mes).padStart(2, '0')})
              </p>
            ))}
          </div>
        )}

        {contasAtrasadas.length > 0 && (
          <div className="section-card" style={{ borderLeft: '4px solid var(--danger)' }}>
            <h2>⚠️ Contas a pagar vencidas, ainda não pagas</h2>
            {contasAtrasadas.map((conta) => (
              <p key={conta.id} style={{ margin: '6px 0' }}>
                {conta.pagamento || '(sem descrição)'}
                {conta.valor_previsto != null ? ` — ${formatMoney(conta.valor_previsto)}` : ''}{' '}
                {mensagemAtraso(conta.diffDias)} ({String(conta.dia_vencimento).padStart(2, '0')}/
                {String(conta.mes).padStart(2, '0')})
              </p>
            ))}
          </div>
        )}

        <div className="section-card">
          <div className="toolbar" style={{ marginBottom: 8 }}>
            <h2 style={{ marginBottom: 0 }}>📝 Meu lembrete</h2>
            {minhaNota && !editandoNota && (
              <div style={{ display: 'flex', gap: 6 }}>
                <BotaoEditarIcone onClick={() => iniciarNota(minhaNota.texto)} />
                <BotaoApagarIcone onClick={apagarNota} />
              </div>
            )}
          </div>

          {editandoNota ? (
            <>
              {erroNota && <div className="error-box">{erroNota}</div>}
              <textarea
                style={textareaStyle}
                value={textoNota}
                onChange={(e) => setTextoNota(e.target.value)}
                placeholder="Escreva aqui lembretes, observações, recados... Todos os usuários vão ver este texto na Home, mas só você pode editá-lo ou apagá-lo."
              />
              <div className="form-actions">
                <button type="button" onClick={salvarNota} disabled={salvandoNota}>
                  {salvandoNota ? 'Salvando...' : 'Salvar'}
                </button>
                <button type="button" className="btn-secondary" onClick={() => setEditandoNota(false)}>
                  Cancelar
                </button>
              </div>
            </>
          ) : minhaNota ? (
            <>
              <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{minhaNota.texto}</p>
              <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>
                Atualizado em {formatDataHora(minhaNota.atualizado_em)}
              </p>
            </>
          ) : (
            <>
              <p style={{ color: 'var(--muted)', fontSize: 13 }}>
                Você ainda não escreveu nenhum lembrete. O que você escrever aqui aparece na Home de todos os usuários.
              </p>
              <button type="button" onClick={() => iniciarNota('')} style={{ width: 'auto', padding: '9px 16px' }}>
                + Escrever lembrete
              </button>
            </>
          )}
        </div>

        {notasDosOutros.map((nota) => (
          <div key={nota.user_id} className="section-card">
            <h2 style={{ marginBottom: 6 }}>📝 Lembrete de {nota.autor}</h2>
            <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{nota.texto}</p>
            <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>
              Atualizado em {formatDataHora(nota.atualizado_em)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
