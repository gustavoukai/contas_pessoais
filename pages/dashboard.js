import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { supabase } from '../lib/supabaseClient';
import Nav from '../components/Nav';
import {
  getContasProximasDoVencimento,
  getContasAtrasadas,
  mensagemVencimento,
  mensagemAtraso,
} from '../lib/contasPagarLembretes';

const ROLE_LABELS = {
  admin: 'Administrador',
  operador: 'Operador',
  visualizante: 'Visualizante',
};

const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;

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

      const perfilAtual = error || !data ? { email: session.user.email, role: 'visualizante' } : data;
      setProfile(perfilAtual);
      const roleAtual = perfilAtual.role || 'visualizante';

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

      // Avisos de contas a pagar não aparecem pra quem só visualiza.
      if (roleAtual !== 'visualizante') {
        const { data: contas } = await supabase
          .from('contas_pagar')
          .select('id, pagamento, ano, mes, dia_vencimento, status, valor_previsto');
        setContasProximas(getContasProximasDoVencimento(contas));
        setContasAtrasadas(getContasAtrasadas(contas));
      }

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

  const role = profile?.role || 'visualizante';
  const nomeExibicao = profile?.nome || profile?.email;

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
            <p>Use o menu acima para cadastrar as contas a pagar e acompanhar os pagamentos já feitos.</p>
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
      </div>
    </div>
  );
}
