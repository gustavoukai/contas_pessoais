import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../lib/useAuth';
import Nav from '../components/Nav';
import TabelaRolavel from '../components/TabelaRolavel';
import { BUCKET_BACKUPS, nomeArquivoBackup, tituloBackup, atualizarBackupDoMes } from '../lib/backupContas';

function formatData(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function Backups() {
  const { loading, role } = useAuth();
  const [linhas, setLinhas] = useState([]);
  const [carregandoLista, setCarregandoLista] = useState(true);
  const [linhaSelecionada, setLinhaSelecionada] = useState(null);
  const [gerando, setGerando] = useState(false);

  async function loadBackups() {
    setCarregandoLista(true);

    const { data: arquivos } = await supabase.storage.from(BUCKET_BACKUPS).list('', { limit: 1000 });

    const lista = (arquivos || [])
      .filter((a) => /^\d{4}-\d{2}\.pdf$/.test(a.name))
      .map((a) => {
        const [ano, mes] = a.name.replace('.pdf', '').split('-').map(Number);
        return { id: a.name, ano, mes, nome: tituloBackup(ano, mes), atualizadoEm: a.updated_at };
      })
      .sort((a, b) => b.ano - a.ano || b.mes - a.mes);

    setLinhas(lista);
    setCarregandoLista(false);
  }

  useEffect(() => {
    if (!loading && role === 'admin') {
      loadBackups();
    }
  }, [loading, role]);

  async function abrirBackup(arquivo) {
    const { data, error } = await supabase.storage.from(BUCKET_BACKUPS).createSignedUrl(arquivo, 60);
    if (error || !data) {
      alert('Não foi possível abrir esse backup agora. Tente novamente.');
      return;
    }
    window.open(data.signedUrl, '_blank');
  }

  // Gera (ou atualiza) a cópia de todos os meses que já têm contas cadastradas.
  async function gerarTodasAgora() {
    setGerando(true);
    const { data } = await supabase.from('contas_pagar').select('ano, mes');
    const meses = new Map();
    (data || []).forEach((c) => meses.set(nomeArquivoBackup(c.ano, c.mes), { ano: c.ano, mes: c.mes }));
    for (const { ano, mes } of meses.values()) {
      await atualizarBackupDoMes(ano, mes);
    }
    setGerando(false);
    loadBackups();
  }

  if (loading) {
    return (
      <div className="page-center">
        <p className="loading-text">Carregando...</p>
      </div>
    );
  }

  if (role !== 'admin') {
    return (
      <div className="wide-page">
        <div className="wide-page-inner">
          <Nav />
          <div className="section-card">
            <h2>Acesso restrito</h2>
            <p>Esta área é exclusiva para o Administrador.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="wide-page">
      <div className="wide-page-inner">
        <Nav />

        <div className="toolbar">
          <h1 style={{ marginBottom: 0 }}>Backups</h1>
          <button
            type="button"
            style={{ width: 'auto', padding: '10px 18px' }}
            onClick={gerarTodasAgora}
            disabled={gerando}
          >
            {gerando ? 'Gerando...' : 'Gerar cópias de todos os meses agora'}
          </button>
        </div>
        <p style={{ color: 'var(--muted)', fontSize: 13, marginBottom: 22 }}>
          Cada mês de Contas a Pagar tem uma cópia de segurança em PDF, não editável, gerada
          automaticamente toda vez que uma conta daquele mês é salva ou apagada. Cada nova cópia
          substitui a anterior.
        </p>

        <TabelaRolavel>
          {carregandoLista ? (
            <p className="empty-hint">Carregando...</p>
          ) : linhas.length === 0 ? (
            <p className="empty-hint">Nenhum backup gerado ainda.</p>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Última cópia gerada em</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((linha) => (
                  <tr
                    key={linha.id}
                    className={linhaSelecionada === linha.id ? 'linha-selecionada' : ''}
                    onClick={() => setLinhaSelecionada(linhaSelecionada === linha.id ? null : linha.id)}
                  >
                    <td>{linha.nome}</td>
                    <td>{formatData(linha.atualizadoEm)}</td>
                    <td>
                      <button className="btn-editar" onClick={() => abrirBackup(linha.id)}>
                        Abrir
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </TabelaRolavel>
      </div>
    </div>
  );
}
