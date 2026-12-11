import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../lib/useAuth';
import Nav from '../components/Nav';
import TabelaRolavel from '../components/TabelaRolavel';
import { BotaoEditarIcone, BotaoApagarIcone } from '../components/Icones';
import { atualizarBackupDoMes } from '../lib/backupContas';
import CampoComSugestoes from '../components/CampoComSugestoes';
import {
  formatParcela,
  formatDataCurta,
  sanitizeValorComCentavos,
  previewValorComCentavos,
  parseValorComCentavos,
} from '../lib/masks';

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const STATUS_OPTIONS = [
  { codigo: 'aberto', texto: 'Pagamento em aberto', cor: '#f7d2ab', corTexto: '#5a3a12' },
  { codigo: 'agendado', texto: 'Pagamento agendado', cor: '#c2e8c6', corTexto: '#1e6b3a' },
  { codigo: 'débito', texto: 'Pagamento programado em débito automático na c/c', cor: '#dcd0f0', corTexto: '#3a2a5e' },
  { codigo: 'pago', texto: 'Pagamento efetuado', cor: '#bcdcf2', corTexto: '#1c3f5e' },
  { codigo: 'reembolso', texto: 'Pagamento efetuado passível de reembolso', cor: '#d9342b', corTexto: '#ffffff' },
  { codigo: 'não pago', texto: 'Pagamento não efetuado ou isento', cor: '#e6e6e6', corTexto: '#4a4a4a' },
  { codigo: 'info', texto: 'Completar informação', cor: '#f3e6a3', corTexto: '#5a4a06' },
  { codigo: 'indefinido', texto: 'Pagamento indefinido', cor: '#b5b5b5', corTexto: '#232323' },
];

const REFERENCIA_OPCOES = ['Mês corrente', 'Mês anterior', 'Parcela'];

function labelReferencia(item) {
  if (item.referencia_tipo === 'parcela') return item.referencia || '—';
  if (!item.referencia_tipo) return item.referencia || '—';

  let ano = item.ano;
  let mes = item.mes;
  if (item.referencia_tipo === 'anterior') {
    mes -= 1;
    if (mes < 1) {
      mes = 12;
      ano -= 1;
    }
  }
  return `${MESES[mes - 1].toLowerCase()}/${String(ano).slice(-2)}`;
}

const emptyForm = {
  pagamento: '',
  referenciaTipo: 'Mês corrente',
  parcela: '',
  recebedor: '',
  pagador: '',
  dia_vencimento: '',
  status: '',
  data_pagamento: '',
  valor_pago: '',
  valor_previsto: '',
  observacoes: '',
  recorrencia: 1,
};

export default function ContasAPagar() {
  const { loading, canEdit, canDelete } = useAuth();
  const [anos, setAnos] = useState([]);
  const [anoSelecionado, setAnoSelecionado] = useState(() => new Date().getFullYear());
  const [linhaSelecionada, setLinhaSelecionada] = useState(null);
  const [mesSelecionado, setMesSelecionado] = useState(() => new Date().getMonth() + 1);
  const [items, setItems] = useState([]);
  const [todasContas, setTodasContas] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Sugestões (histórico) que o usuário tirou da lista: guardadas como "campo|valor".
  const [sugestoesOcultas, setSugestoesOcultas] = useState(() => new Set());

  async function loadSugestoesOcultas() {
    const { data } = await supabase.from('sugestoes_ocultas').select('campo, valor');
    setSugestoesOcultas(new Set((data || []).map((r) => `${r.campo}|${r.valor}`)));
  }

  async function removerSugestao(campo, valor) {
    const chave = `${campo}|${valor}`;
    setSugestoesOcultas((prev) => new Set(prev).add(chave));
    const { error: insertError } = await supabase.from('sugestoes_ocultas').insert({ campo, valor });
    if (insertError && insertError.code !== '23505') {
      setSugestoesOcultas((prev) => {
        const novo = new Set(prev);
        novo.delete(chave);
        return novo;
      });
      alert('Não foi possível remover essa sugestão agora. Tente novamente.');
    }
  }

  // Coluna "Visualizar": quadrinhos que escondem linhas só nesta tela.
  const [ocultos, setOcultos] = useState(() => new Set());
  const [visualizarLiberado, setVisualizarLiberado] = useState(false);
  const [menuVisualizar, setMenuVisualizar] = useState(null);

  // Ao trocar de ano ou mês, volta tudo ao normal (todas as contas à mostra e quadrinhos bloqueados).
  useEffect(() => {
    setOcultos(new Set());
    setVisualizarLiberado(false);
    setMenuVisualizar(null);
  }, [anoSelecionado, mesSelecionado]);

  // Fecha o menu ao clicar fora, rolar ou redimensionar a janela.
  useEffect(() => {
    if (!menuVisualizar) return undefined;
    function fecharSeFora(e) {
      if (e.target.closest && (e.target.closest('.menu-flutuante') || e.target.closest('.btn-visualizar'))) return;
      setMenuVisualizar(null);
    }
    function fechar() {
      setMenuVisualizar(null);
    }
    document.addEventListener('mousedown', fecharSeFora);
    window.addEventListener('scroll', fechar, true);
    window.addEventListener('resize', fechar);
    return () => {
      document.removeEventListener('mousedown', fecharSeFora);
      window.removeEventListener('scroll', fechar, true);
      window.removeEventListener('resize', fechar);
    };
  }, [menuVisualizar]);

  function toggleMenuVisualizar(e) {
    if (menuVisualizar) {
      setMenuVisualizar(null);
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    setMenuVisualizar({ top: r.bottom + 4, left: r.left });
  }

  function desabilitarVisualizar() {
    setVisualizarLiberado(true);
    setMenuVisualizar(null);
  }

  function exibirTodos() {
    setOcultos(new Set());
    setVisualizarLiberado(false);
    setMenuVisualizar(null);
  }

  function ocultarConta(id) {
    setOcultos((prev) => {
      const novo = new Set(prev);
      novo.add(id);
      return novo;
    });
  }

  const itensVisiveis = items.filter((i) => !ocultos.has(i.id));
  const qtdOcultas = items.length - itensVisiveis.length;

  async function loadAnos() {
    const { data } = await supabase.from('contas_pagar_anos').select('ano').order('ano');
    setAnos((data || []).map((a) => a.ano));
  }

  async function loadTodasContas() {
    const { data } = await supabase
      .from('contas_pagar')
      .select('pagamento, recebedor, pagador');
    setTodasContas(data || []);
  }

  async function loadItems() {
    if (!anoSelecionado || !mesSelecionado) {
      setItems([]);
      return;
    }
    const { data } = await supabase
      .from('contas_pagar')
      .select('*')
      .eq('ano', anoSelecionado)
      .eq('mes', mesSelecionado)
      .order('dia_vencimento', { ascending: true, nullsFirst: true })
      .order('pagamento', { ascending: true });
    setItems(data || []);
  }

  useEffect(() => {
    if (!loading) {
      loadAnos();
      loadTodasContas();
      loadSugestoesOcultas();
    }
  }, [loading]);

  useEffect(() => {
    loadItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anoSelecionado, mesSelecionado]);

  const sugestoesPagamento = useMemo(
    () =>
      [...new Set(todasContas.map((c) => c.pagamento).filter(Boolean))].filter(
        (v) => !sugestoesOcultas.has(`pagamento|${v}`)
      ),
    [todasContas, sugestoesOcultas]
  );
  const sugestoesRecebedor = useMemo(
    () =>
      [...new Set(todasContas.map((c) => c.recebedor).filter(Boolean))].filter(
        (v) => !sugestoesOcultas.has(`recebedor|${v}`)
      ),
    [todasContas, sugestoesOcultas]
  );
  const sugestoesPagador = useMemo(
    () =>
      [...new Set(todasContas.map((c) => c.pagador).filter(Boolean))].filter(
        (v) => !sugestoesOcultas.has(`pagador|${v}`)
      ),
    [todasContas, sugestoesOcultas]
  );

  async function handleCriarAno() {
    const proximoAno = anos.length > 0 ? Math.max(...anos) + 1 : new Date().getFullYear();
    const { error: insertError } = await supabase.from('contas_pagar_anos').insert([{ ano: proximoAno }]);
    if (!insertError) {
      loadAnos();
    }
  }

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function openNewForm() {
    setEditingId(null);
    setForm(emptyForm);
    setError('');
    setShowForm(true);
  }

  function openEditForm(item) {
    let referenciaTipo = 'Mês corrente';
    let parcela = '';
    if (item.referencia_tipo === 'anterior') {
      referenciaTipo = 'Mês anterior';
    } else if (item.referencia_tipo === 'parcela') {
      referenciaTipo = 'Parcela';
      parcela = item.referencia || '';
    }

    setForm({
      pagamento: item.pagamento || '',
      referenciaTipo,
      parcela,
      recebedor: item.recebedor || '',
      pagador: item.pagador || '',
      dia_vencimento: item.dia_vencimento || '',
      status: item.status || '',
      data_pagamento: item.data_pagamento || '',
      valor_pago: item.valor_pago != null ? String(item.valor_pago).replace('.', ',') : '',
      valor_previsto: item.valor_previsto != null ? String(item.valor_previsto).replace('.', ',') : '',
      observacoes: item.observacoes || '',
      recorrencia: 1,
    });
    setEditingId(item.id);
    setError('');
    setShowForm(true);
  }

  function handleCancelar() {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
    setError('');
  }

  function handleLimpar() {
    if (!confirm('Tem certeza que quer limpar todas as informações inseridas?')) return;
    setForm(emptyForm);
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();

    if (!editingId && form.pagamento && form.valor_previsto) {
      const valorPrevistoChecagem = parseValorComCentavos(form.valor_previsto);
      const { data: duplicados } = await supabase
        .from('contas_pagar')
        .select('id')
        .eq('ano', anoSelecionado)
        .eq('mes', mesSelecionado)
        .ilike('pagamento', form.pagamento.trim())
        .eq('valor_previsto', valorPrevistoChecagem);
      if (duplicados && duplicados.length > 0) {
        if (
          !confirm(
            `Já existe uma conta chamada "${form.pagamento.trim()}" com o mesmo valor previsto neste mês. Deseja cadastrar mesmo assim?`
          )
        ) {
          return;
        }
      }
    }

    setSaving(true);
    setError('');

    const referenciaTipoSalvo =
      form.referenciaTipo === 'Mês corrente' ? 'corrente' : form.referenciaTipo === 'Mês anterior' ? 'anterior' : 'parcela';
    const referencia = form.referenciaTipo === 'Parcela' ? form.parcela : null;

    const basePayload = {
      pagamento: form.pagamento || null,
      referencia_tipo: referenciaTipoSalvo,
      referencia: referencia || null,
      recebedor: form.recebedor || null,
      pagador: form.pagador || null,
      dia_vencimento: form.dia_vencimento ? parseInt(form.dia_vencimento, 10) : null,
      status: form.status || null,
      data_pagamento: form.data_pagamento || null,
      valor_pago: form.valor_pago ? parseValorComCentavos(form.valor_pago) : null,
      valor_previsto: form.valor_previsto ? parseValorComCentavos(form.valor_previsto) : null,
      observacoes: form.observacoes || null,
      atualizado_em: new Date().toISOString(),
    };

    let idsParaSincronizar = [];

    if (editingId) {
      const { error: updateError } = await supabase
        .from('contas_pagar')
        .update(basePayload)
        .eq('id', editingId);
      if (updateError) {
        setSaving(false);
        setError(`Não foi possível salvar: ${updateError.message}`);
        return;
      }
      idsParaSincronizar = [editingId];
    } else {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const repeticoes = Math.min(Math.max(parseInt(form.recorrencia, 10) || 1, 1), 14);
      const registros = [];
      let anoAtual = Number(anoSelecionado);
      let mesAtual = Number(mesSelecionado);

      for (let i = 0; i < repeticoes; i++) {
        registros.push({
          ...basePayload,
          ano: anoAtual,
          mes: mesAtual,
          created_by: session?.user?.id || null,
        });
        mesAtual += 1;
        if (mesAtual > 12) {
          mesAtual = 1;
          anoAtual += 1;
        }
      }

      const { data: inseridos, error: insertError } = await supabase
        .from('contas_pagar')
        .insert(registros)
        .select('id');
      if (insertError) {
        setSaving(false);
        setError(`Não foi possível salvar: ${insertError.message}`);
        return;
      }
      idsParaSincronizar = (inseridos || []).map((r) => r.id);
    }

    const mesesAfetados = new Map();

    try {
      const { data: linhasCompletas } = await supabase
        .from('contas_pagar')
        .select('*')
        .in('id', idsParaSincronizar);
      for (const linha of linhasCompletas || []) {
        mesesAfetados.set(`${linha.ano}-${linha.mes}`, { ano: linha.ano, mes: linha.mes });
        await sincronizarPagamento(linha);
      }
    } catch (syncError) {
      // A sincronização com Pagamentos não deve travar o cadastro principal.
    }

    // Atualiza a cópia de segurança em PDF de cada mês que foi alterado.
    for (const { ano, mes } of mesesAfetados.values()) {
      await atualizarBackupDoMes(ano, mes);
    }

    setSaving(false);
    handleCancelar();
    loadItems();
    loadTodasContas();
  }

  // Sempre que uma conta é salva com status "pago", cria (ou atualiza) o
  // pagamento correspondente. Se deixar de ser "pago", o pagamento some junto.
  async function sincronizarPagamento(conta) {
    const condicaoAtendida = conta.status === 'pago';

    if (!condicaoAtendida) {
      await supabase.from('pagamentos').delete().eq('conta_pagar_id', conta.id);
      return;
    }

    const { data: existente } = await supabase
      .from('pagamentos')
      .select('id')
      .eq('conta_pagar_id', conta.id)
      .maybeSingle();

    const payload = {
      conta_pagar_id: conta.id,
      ano: conta.ano,
      mes: conta.mes,
      pagamento: conta.pagamento,
      referencia: labelReferencia(conta),
      recebedor: conta.recebedor,
      pagador: conta.pagador,
      valor: conta.valor_pago,
      data_pagamento: conta.data_pagamento,
      atualizado_em: new Date().toISOString(),
    };

    if (existente) {
      await supabase.from('pagamentos').update(payload).eq('id', existente.id);
    } else {
      await supabase.from('pagamentos').insert([payload]);
    }
  }

  async function handleDelete(id) {
    if (!confirm('Apagar esta conta?')) return;
    await supabase.from('pagamentos').delete().eq('conta_pagar_id', id);
    await supabase.from('contas_pagar').delete().eq('id', id);
    await atualizarBackupDoMes(Number(anoSelecionado), Number(mesSelecionado));
    loadItems();
  }

  function statusStyle(codigo) {
    const opcao = STATUS_OPTIONS.find((s) => s.codigo === codigo);
    if (!opcao) return {};
    return { backgroundColor: opcao.cor, color: opcao.corTexto };
  }

  function formatMoney(value) {
    if (value == null) return '—';
    return Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  if (loading) {
    return (
      <div className="page-center">
        <p className="loading-text">Carregando...</p>
      </div>
    );
  }

  return (
    <div className="wide-page">
      <div className="wide-page-inner">
        <Nav />

        <h1 style={{ marginBottom: 18 }}>Contas a Pagar</h1>

        <div className="filters-bar" style={{ alignItems: 'flex-end' }}>
          <div>
            <label>Ano</label>
            <select value={anoSelecionado} onChange={(e) => { setAnoSelecionado(e.target.value); setMesSelecionado(''); }}>
              <option value="">Selecione...</option>
              {anos.map((ano) => (
                <option key={ano} value={ano}>
                  {ano}
                </option>
              ))}
            </select>
          </div>
          {anoSelecionado && (
            <div>
              <label>Mês</label>
              <select value={mesSelecionado} onChange={(e) => setMesSelecionado(e.target.value)}>
                <option value="">Selecione...</option>
                {MESES.map((mes, index) => (
                  <option key={mes} value={index + 1}>
                    {mes}
                  </option>
                ))}
              </select>
            </div>
          )}
          {canEdit && (
            <div>
              <button type="button" className="btn-secondary" onClick={handleCriarAno}>
                + Criar ano
              </button>
            </div>
          )}
        </div>

        {anoSelecionado && mesSelecionado && (
          <>
            <div className="section-card">
              <h2 style={{ marginBottom: 10 }}>Legenda de status</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {STATUS_OPTIONS.map((s) => (
                  <span
                    key={s.codigo}
                    style={{
                      backgroundColor: s.cor,
                      color: s.corTexto,
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                  >
                    <strong style={{ textTransform: 'capitalize' }}>{s.codigo}</strong> - {s.texto}
                  </span>
                ))}
              </div>
            </div>

            {canEdit && !showForm && (
              <button
                type="button"
                onClick={openNewForm}
                style={{ width: 'auto', padding: '10px 18px', marginBottom: 20 }}
              >
                + Nova conta
              </button>
            )}

            {canEdit && showForm && (
              <form
                className="section-card"
                onSubmit={handleSubmit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.preventDefault();
                }}
                style={{ marginBottom: 24 }}
              >
                <div className="toolbar" style={{ marginBottom: 4 }}>
                  <h2>{editingId ? 'Editar conta' : 'Nova conta'}</h2>
                  <button type="button" className="btn-secondary" onClick={handleCancelar}>
                    Cancelar
                  </button>
                </div>

                {error && <div className="error-box">{error}</div>}

                <div className="form-grid">
                  <div>
                    <label>Pagamento</label>
                    <CampoComSugestoes
                      value={form.pagamento}
                      onChange={(v) => updateField('pagamento', v)}
                      sugestoes={sugestoesPagamento}
                      onRemover={(v) => removerSugestao('pagamento', v)}
                    />
                  </div>

                  <div>
                    <label>Referência</label>
                    <select
                      value={form.referenciaTipo}
                      onChange={(e) => updateField('referenciaTipo', e.target.value)}
                    >
                      {REFERENCIA_OPCOES.map((op) => (
                        <option key={op} value={op}>
                          {op}
                        </option>
                      ))}
                    </select>
                  </div>

                  {form.referenciaTipo === 'Parcela' && (
                    <div>
                      <label>Parcela (ex: 02/06)</label>
                      <input
                        value={form.parcela}
                        onChange={(e) => updateField('parcela', formatParcela(e.target.value))}
                        placeholder="00/00"
                        inputMode="numeric"
                      />
                    </div>
                  )}

                  <div>
                    <label>Recebedor</label>
                    <CampoComSugestoes
                      value={form.recebedor}
                      onChange={(v) => updateField('recebedor', v)}
                      sugestoes={sugestoesRecebedor}
                      onRemover={(v) => removerSugestao('recebedor', v)}
                    />
                  </div>

                  <div>
                    <label>Pagador</label>
                    <CampoComSugestoes
                      value={form.pagador}
                      onChange={(v) => updateField('pagador', v)}
                      sugestoes={sugestoesPagador}
                      onRemover={(v) => removerSugestao('pagador', v)}
                    />
                  </div>

                  <div>
                    <label>Dia do vencimento</label>
                    <select
                      value={form.dia_vencimento}
                      onChange={(e) => updateField('dia_vencimento', e.target.value)}
                    >
                      <option value="">Selecione...</option>
                      {Array.from({ length: 31 }, (_, i) => i + 1).map((dia) => (
                        <option key={dia} value={dia}>
                          {String(dia).padStart(2, '0')}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label>Status</label>
                    <select
                      value={form.status}
                      onChange={(e) => updateField('status', e.target.value)}
                      style={form.status ? statusStyle(form.status) : {}}
                    >
                      <option value="">Selecione...</option>
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s.codigo} value={s.codigo}>
                          {s.codigo}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label>Data do pagamento</label>
                    <input
                      value={form.data_pagamento}
                      onChange={(e) => updateField('data_pagamento', formatDataCurta(e.target.value))}
                      placeholder="DD/MM/AA"
                      inputMode="numeric"
                    />
                  </div>

                  <div>
                    <label>Valor pago</label>
                    <input
                      value={form.valor_pago}
                      onChange={(e) => updateField('valor_pago', sanitizeValorComCentavos(e.target.value))}
                      placeholder="1500 ou 1500,50"
                      inputMode="decimal"
                    />
                    {form.valor_pago && (
                      <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: -12, marginBottom: 18 }}>
                        = {previewValorComCentavos(form.valor_pago)}
                      </p>
                    )}
                  </div>

                  <div>
                    <label>Valor previsto</label>
                    <input
                      value={form.valor_previsto}
                      onChange={(e) => updateField('valor_previsto', sanitizeValorComCentavos(e.target.value))}
                      placeholder="1500 ou 1500,50"
                      inputMode="decimal"
                    />
                    {form.valor_previsto && (
                      <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: -12, marginBottom: 18 }}>
                        = {previewValorComCentavos(form.valor_previsto)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="form-grid">
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label>Observações</label>
                    <input
                      value={form.observacoes}
                      onChange={(e) => updateField('observacoes', e.target.value)}
                    />
                  </div>
                </div>

                {!editingId && (
                  <div style={{ marginTop: 4, marginBottom: 10 }}>
                    <label>Recorrência mensal (repetir por quantos meses)</label>
                    <select
                      value={form.recorrencia}
                      onChange={(e) => updateField('recorrencia', e.target.value)}
                      style={{ maxWidth: 200 }}
                    >
                      <option value={1}>Não repetir</option>
                      {Array.from({ length: 13 }, (_, i) => i + 2).map((n) => (
                        <option key={n} value={n}>
                          {n} meses
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="form-actions">
                  <button type="submit" disabled={saving}>
                    {saving ? 'Salvando...' : 'Salvar conta'}
                  </button>
                  <button
                    type="button"
                    onClick={handleLimpar}
                    style={{ marginLeft: 24, background: 'var(--danger)', color: 'white' }}
                  >
                    LIMPAR
                  </button>
                </div>
              </form>
            )}

            {!showForm && (
              <TabelaRolavel>
                {items.length === 0 ? (
                  <p className="empty-hint">Nenhuma conta cadastrada neste mês.</p>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        {canEdit && <th></th>}
                        <th>
                          <button
                            type="button"
                            className="icon-btn btn-visualizar"
                            onClick={toggleMenuVisualizar}
                            title="Visualizar"
                            aria-label="Visualizar"
                            style={{ color: 'var(--primary)' }}
                          >
                            <svg
                              width="20"
                              height="20"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                          </button>
                        </th>
                        <th>Pagamento</th>
                        <th>Referência</th>
                        <th>Recebedor</th>
                        <th>Pagador</th>
                        <th>Venc.</th>
                        <th>Status</th>
                        <th>Data pagto.</th>
                        <th>$ Pago</th>
                        <th>$ Previsto</th>
                        {canDelete && <th></th>}
                      </tr>
                    </thead>
                    <tbody>
                      {itensVisiveis.map((item) => (
                        <tr
                          key={item.id}
                          className={[
                            item.status === 'pago' ? 'linha-pago' : '',
                            item.status === 'não pago' ? 'linha-nao-pago' : '',
                            linhaSelecionada === item.id ? 'linha-selecionada' : '',
                          ].join(' ').trim()}
                          onClick={() => setLinhaSelecionada(linhaSelecionada === item.id ? null : item.id)}
                        >
                          {canEdit && (
                            <td>
                              <BotaoEditarIcone onClick={() => openEditForm(item)} />
                            </td>
                          )}
                          <td onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked
                              disabled={!visualizarLiberado}
                              onChange={() => ocultarConta(item.id)}
                              title={visualizarLiberado ? 'Desmarque para esconder esta conta' : 'Bloqueado'}
                              style={{
                                width: 16,
                                height: 16,
                                margin: 0,
                                padding: 0,
                                cursor: visualizarLiberado ? 'pointer' : 'not-allowed',
                              }}
                            />
                          </td>
                          <td>{item.pagamento || '—'}</td>
                          <td>{labelReferencia(item)}</td>
                          <td>{item.recebedor || '—'}</td>
                          <td>{item.pagador || '—'}</td>
                          <td>{item.dia_vencimento ? String(item.dia_vencimento).padStart(2, '0') : '—'}</td>
                          <td>
                            <span className="tag" style={statusStyle(item.status)}>
                              {item.status || '—'}
                            </span>
                          </td>
                          <td>{item.data_pagamento || '—'}</td>
                          <td>{formatMoney(item.valor_pago)}</td>
                          <td>{formatMoney(item.valor_previsto)}</td>
                          {canDelete && (
                            <td>
                              <BotaoApagarIcone onClick={() => handleDelete(item.id)} />
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        {canEdit && <td></td>}
                        <td></td>
                        <td colSpan={7} style={{ textAlign: 'right', fontWeight: 700 }}>
                          {qtdOcultas > 0 ? 'Totais das contas exibidas:' : 'Totais do mês:'}
                        </td>
                        <td style={{ fontWeight: 700 }}>
                          {formatMoney(itensVisiveis.reduce((soma, i) => soma + (Number(i.valor_pago) || 0), 0))}
                        </td>
                        <td style={{ fontWeight: 700 }}>
                          {formatMoney(itensVisiveis.reduce((soma, i) => soma + (Number(i.valor_previsto) || 0), 0))}
                        </td>
                        {canDelete && <td></td>}
                      </tr>
                    </tfoot>
                  </table>
                )}
              </TabelaRolavel>
            )}

            {!showForm && qtdOcultas > 0 && (
              <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 8 }}>
                {qtdOcultas} conta(s) escondida(s) nesta tela; os totais acima somam apenas as contas exibidas. Para ver
                todas de novo: clique no ícone de olho da coluna e escolha "Exibir todos".
              </p>
            )}

            {menuVisualizar && (
              <div className="menu-flutuante" style={{ top: menuVisualizar.top, left: menuVisualizar.left }}>
                <button type="button" onClick={desabilitarVisualizar}>
                  Desabilitar
                </button>
                <button type="button" onClick={exibirTodos}>
                  Exibir todos
                </button>
              </div>
            )}
          </>
        )}

      </div>
    </div>
  );
}
