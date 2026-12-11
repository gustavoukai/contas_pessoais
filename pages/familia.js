import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../lib/useAuth';
import Nav from '../components/Nav';
import { BotaoEditarIcone, BotaoApagarIcone } from '../components/Icones';
import { formatCPF, formatPhone } from '../lib/masks';

const BUCKET = 'familia-docs';
const TAMANHO_MAXIMO_MB = 10;

const PARENTESCOS = ['Titular', 'Cônjuge', 'Filho(a)', 'Pai', 'Mãe', 'Irmão(ã)', 'Avô/Avó', 'Neto(a)', 'Outro'];
const TIPOS_SANGUINEOS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const emptyForm = {
  nome: '',
  parentesco: '',
  data_nascimento: '',
  cpf: '',
  rg: '',
  rg_orgao: '',
  titulo_eleitor: '',
  cnh_numero: '',
  cnh_validade: '',
  passaporte_numero: '',
  passaporte_validade: '',
  celular: '',
  email: '',
  contato_emergencia: '',
  tipo_sanguineo: '',
  cartao_sus: '',
  operadora: '',
  plano: '',
  produto: '',
  plano_carteirinha: '',
  codigo_empresa: '',
  nome_empresa: '',
  plano_validade: '',
  alergias: '',
  medicamentos: '',
  observacoes: '',
};

// Campos exibidos em cada cartão, agrupados. "copiar" mostra o botãozinho de copiar.
const GRUPOS = [
  {
    titulo: 'Documentos',
    campos: [
      { label: 'CPF', key: 'cpf', copiar: true },
      { label: 'RG', key: 'rg', copiar: true },
      { label: 'Órgão emissor do RG', key: 'rg_orgao' },
      { label: 'Título de eleitor', key: 'titulo_eleitor', copiar: true },
      { label: 'CNH', key: 'cnh_numero', copiar: true },
      { label: 'Validade da CNH', key: 'cnh_validade', tipo: 'data' },
    ],
  },
  {
    titulo: 'Passaporte',
    campos: [
      { label: 'Número', key: 'passaporte_numero', copiar: true },
      { label: 'Validade', key: 'passaporte_validade', tipo: 'data' },
    ],
  },
  {
    titulo: 'Contato',
    campos: [
      { label: 'Celular', key: 'celular', copiar: true },
      { label: 'E-mail', key: 'email' },
      { label: 'Contato de emergência', key: 'contato_emergencia' },
    ],
  },
  {
    titulo: 'Saúde',
    campos: [
      { label: 'Tipo sanguíneo', key: 'tipo_sanguineo' },
      { label: 'Operadora', key: 'operadora' },
      { label: 'Plano', key: 'plano' },
      { label: 'Produto', key: 'produto' },
      { label: 'Cartão Nacional de Saúde (CNS)', key: 'cartao_sus', copiar: true },
      { label: 'Código de identificação (carteirinha)', key: 'plano_carteirinha', copiar: true },
      { label: 'Código da empresa', key: 'codigo_empresa', copiar: true },
      { label: 'Nome da empresa', key: 'nome_empresa' },
      { label: 'Validade do plano', key: 'plano_validade', tipo: 'data' },
      { label: 'Alergias', key: 'alergias' },
      { label: 'Medicamentos de uso contínuo', key: 'medicamentos' },
    ],
  },
];

const textareaStyle = {
  width: '100%',
  padding: '10px 12px',
  border: '1px solid var(--border)',
  borderRadius: 6,
  fontSize: 14,
  marginBottom: 18,
  background: '#fbfcfb',
  fontFamily: 'inherit',
  minHeight: 70,
  resize: 'vertical',
};

// ---------- utilitários ----------

function parseData(valor) {
  if (!valor) return null;
  const [ano, mes, dia] = String(valor).split('-').map(Number);
  if (!ano || !mes || !dia) return null;
  return new Date(ano, mes - 1, dia);
}

function formatData(valor) {
  const d = parseData(valor);
  if (!d) return '';
  return d.toLocaleDateString('pt-BR');
}

function diasAte(valor) {
  const d = parseData(valor);
  if (!d) return null;
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - hoje.getTime()) / 86400000);
}

function calcularIdade(valor) {
  const nasc = parseData(valor);
  if (!nasc) return null;
  const hoje = new Date();
  let idade = hoje.getFullYear() - nasc.getFullYear();
  const jaFezAniversario =
    hoje.getMonth() > nasc.getMonth() || (hoje.getMonth() === nasc.getMonth() && hoje.getDate() >= nasc.getDate());
  if (!jaFezAniversario) idade -= 1;
  return idade;
}

function nomeSeguro(nome) {
  return nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_');
}

function nomeExibicaoArquivo(nome) {
  return nome.replace(/^\d+-/, '');
}

// ---------- pedacinhos de tela ----------

function BotaoCopiar({ texto }) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    } catch (e) {
      // sem permissão para copiar: ignora
    }
  }

  return (
    <button
      type="button"
      className="btn-secondary"
      onClick={copiar}
      style={{ padding: '1px 8px', fontSize: 11, marginLeft: 8 }}
    >
      {copiado ? 'copiado!' : 'copiar'}
    </button>
  );
}

function ValorCampo({ campo, valor }) {
  if (campo.tipo === 'data') {
    const dias = diasAte(valor);
    let aviso = null;
    if (dias !== null && dias < 0) {
      aviso = <span style={{ color: 'var(--danger)', fontWeight: 700 }}> — vencido</span>;
    } else if (dias !== null && dias <= 90) {
      aviso = <span style={{ color: '#b7791f', fontWeight: 700 }}> — vence em {dias} dia(s)</span>;
    }
    return (
      <>
        <strong>{formatData(valor)}</strong>
        {aviso}
      </>
    );
  }
  return (
    <>
      <strong style={{ whiteSpace: 'pre-wrap' }}>{valor}</strong>
      {campo.copiar && <BotaoCopiar texto={valor} />}
    </>
  );
}

function AnexosMembro({ membroId, podeEnviar, podeApagar }) {
  const [arquivos, setArquivos] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  async function carregar() {
    setCarregando(true);
    const { data } = await supabase.storage
      .from(BUCKET)
      .list(membroId, { limit: 100, sortBy: { column: 'name', order: 'asc' } });
    setArquivos((data || []).filter((a) => !a.name.startsWith('.')));
    setCarregando(false);
  }

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [membroId]);

  async function handleEnviar(e) {
    const input = e.target;
    const lista = Array.from(input.files || []);
    input.value = '';
    if (lista.length === 0) return;

    setErro('');
    setEnviando(true);
    const problemas = [];

    for (const arquivo of lista) {
      if (arquivo.size > TAMANHO_MAXIMO_MB * 1024 * 1024) {
        problemas.push(`"${arquivo.name}" passa de ${TAMANHO_MAXIMO_MB} MB.`);
        continue;
      }
      const caminho = `${membroId}/${Date.now()}-${nomeSeguro(arquivo.name)}`;
      const { error } = await supabase.storage.from(BUCKET).upload(caminho, arquivo, {
        contentType: arquivo.type || undefined,
        upsert: false,
      });
      if (error) problemas.push(`Não foi possível enviar "${arquivo.name}".`);
    }

    setEnviando(false);
    if (problemas.length > 0) setErro(problemas.join(' '));
    carregar();
  }

  async function abrir(nome) {
    const janela = window.open('', '_blank');
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(`${membroId}/${nome}`, 60);
    if (error || !data) {
      if (janela) janela.close();
      alert('Não foi possível abrir esse arquivo agora. Tente novamente.');
      return;
    }
    if (janela) janela.location.href = data.signedUrl;
    else window.location.href = data.signedUrl;
  }

  async function apagar(nome) {
    if (!window.confirm(`Apagar o arquivo "${nomeExibicaoArquivo(nome)}"?`)) return;
    await supabase.storage.from(BUCKET).remove([`${membroId}/${nome}`]);
    carregar();
  }

  return (
    <div style={{ marginTop: 6 }}>
      {erro && <div className="error-box">{erro}</div>}

      {carregando ? (
        <p style={{ color: 'var(--muted)', fontSize: 13 }}>Carregando anexos...</p>
      ) : arquivos.length === 0 ? (
        <p style={{ color: 'var(--muted)', fontSize: 13 }}>Nenhum arquivo anexado.</p>
      ) : (
        <div style={{ marginBottom: 12 }}>
          {arquivos.map((a) => (
            <div
              key={a.name}
              style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--border)', fontSize: 14 }}
            >
              <span style={{ flex: 1, wordBreak: 'break-all' }}>{nomeExibicaoArquivo(a.name)}</span>
              <button type="button" className="btn-editar" onClick={() => abrir(a.name)}>
                Abrir
              </button>
              {podeApagar && <BotaoApagarIcone onClick={() => apagar(a.name)} title="Apagar arquivo" />}
            </div>
          ))}
        </div>
      )}

      {podeEnviar && (
        <div>
          <label htmlFor={`anexo-${membroId}`} style={{ marginBottom: 4 }}>
            Anexar documentos (foto ou PDF, até {TAMANHO_MAXIMO_MB} MB cada)
          </label>
          <input
            id={`anexo-${membroId}`}
            type="file"
            multiple
            accept="image/*,application/pdf"
            onChange={handleEnviar}
            disabled={enviando}
            style={{ background: 'transparent', border: 'none', padding: 0 }}
          />
          {enviando && <p style={{ color: 'var(--muted)', fontSize: 13, marginTop: 0 }}>Enviando...</p>}
        </div>
      )}
    </div>
  );
}

function CartaoMembro({ membro, canEdit, canDelete, onEditar, onApagar }) {
  const [mostrarAnexos, setMostrarAnexos] = useState(false);
  const idade = calcularIdade(membro.data_nascimento);

  return (
    <div className="section-card" style={{ marginBottom: 18 }}>
      <div className="toolbar" style={{ marginBottom: 6 }}>
        <div>
          <h2 style={{ marginBottom: 2 }}>{membro.nome}</h2>
          <span style={{ color: 'var(--muted)', fontSize: 13 }}>
            {[
              membro.parentesco,
              membro.data_nascimento
                ? `${formatData(membro.data_nascimento)}${idade !== null ? ` (${idade} anos)` : ''}`
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {canEdit && <BotaoEditarIcone onClick={() => onEditar(membro)} />}
          {canDelete && <BotaoApagarIcone onClick={() => onApagar(membro)} />}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '6px 24px' }}>
        {GRUPOS.map((grupo) => {
          const preenchidos = grupo.campos.filter((c) => membro[c.key]);
          if (preenchidos.length === 0) return null;
          return (
            <div key={grupo.titulo} style={{ marginTop: 10 }}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  color: 'var(--primary)',
                  marginBottom: 4,
                }}
              >
                {grupo.titulo}
              </div>
              {preenchidos.map((campo) => (
                <div key={campo.key} style={{ fontSize: 14, margin: '4px 0' }}>
                  <span style={{ color: 'var(--muted)' }}>{campo.label}: </span>
                  <ValorCampo campo={campo} valor={membro[campo.key]} />
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {membro.observacoes && (
        <p style={{ fontSize: 14, whiteSpace: 'pre-wrap', marginTop: 12 }}>
          <span style={{ color: 'var(--muted)' }}>Observações: </span>
          {membro.observacoes}
        </p>
      )}

      <div style={{ marginTop: 12 }}>
        <button
          type="button"
          className="btn-secondary"
          style={{ padding: '5px 12px', fontSize: 13 }}
          onClick={() => setMostrarAnexos((v) => !v)}
        >
          {mostrarAnexos ? 'Ocultar documentos anexados' : 'Ver documentos anexados'}
        </button>
        {mostrarAnexos && (
          <AnexosMembro membroId={membro.id} podeEnviar={false} podeApagar={false} />
        )}
      </div>
    </div>
  );
}

// ---------- página ----------

export default function Familia() {
  const { loading, canEdit, canDelete } = useAuth();
  const [membros, setMembros] = useState([]);
  const [carregandoLista, setCarregandoLista] = useState(true);
  const [busca, setBusca] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadMembros() {
    const { data } = await supabase.from('familia_membros').select('*').order('nome', { ascending: true });
    setMembros(data || []);
    setCarregandoLista(false);
  }

  useEffect(() => {
    if (!loading) loadMembros();
  }, [loading]);

  const membrosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return membros;
    return membros.filter((m) => `${m.nome || ''} ${m.parentesco || ''}`.toLowerCase().includes(termo));
  }, [membros, busca]);

  function updateField(campo, valor) {
    setForm((prev) => ({ ...prev, [campo]: valor }));
  }

  function openNewForm() {
    setForm(emptyForm);
    setEditingId(null);
    setError('');
    setAviso('');
    setShowForm(true);
  }

  function openEdit(membro) {
    const novo = { ...emptyForm };
    Object.keys(emptyForm).forEach((k) => {
      novo[k] = membro[k] ?? '';
    });
    setForm(novo);
    setEditingId(membro.id);
    setError('');
    setAviso('');
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleCancelar() {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
    setError('');
    setAviso('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setAviso('');

    if (!form.nome.trim()) {
      setError('Informe o nome do membro da família.');
      return;
    }

    const payload = {};
    Object.keys(emptyForm).forEach((k) => {
      payload[k] = String(form[k] ?? '').trim() || null;
    });

    setSaving(true);

    if (editingId) {
      const { error: updateError } = await supabase
        .from('familia_membros')
        .update({ ...payload, atualizado_em: new Date().toISOString() })
        .eq('id', editingId);
      setSaving(false);
      if (updateError) {
        setError('Não foi possível salvar. Tente novamente.');
        return;
      }
      await loadMembros();
      handleCancelar();
      return;
    }

    const { data: criado, error: insertError } = await supabase
      .from('familia_membros')
      .insert(payload)
      .select('id')
      .single();
    setSaving(false);

    if (insertError || !criado) {
      setError('Não foi possível salvar. Tente novamente.');
      return;
    }

    await loadMembros();
    // Continua no modo edição, para já permitir anexar documentos.
    setEditingId(criado.id);
    setAviso('Cadastro salvo. Agora você já pode anexar os documentos abaixo, ou clicar em "Concluir".');
  }

  async function handleApagar(membro) {
    if (
      !window.confirm(
        `Apagar o cadastro de ${membro.nome}? Os documentos anexados a essa pessoa também serão apagados.`
      )
    ) {
      return;
    }
    const { data: arquivos } = await supabase.storage.from(BUCKET).list(membro.id, { limit: 100 });
    const caminhos = (arquivos || []).map((a) => `${membro.id}/${a.name}`);
    if (caminhos.length > 0) await supabase.storage.from(BUCKET).remove(caminhos);

    await supabase.from('familia_membros').delete().eq('id', membro.id);
    loadMembros();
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

        <div className="toolbar">
          <h1 style={{ marginBottom: 0 }}>Família</h1>
          {canEdit && !showForm && (
            <button type="button" onClick={openNewForm} style={{ width: 'auto', padding: '10px 18px' }}>
              + Novo membro
            </button>
          )}
        </div>

        {canEdit && showForm && (
          <form
            className="section-card"
            onSubmit={handleSubmit}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault();
            }}
            style={{ marginBottom: 24 }}
          >
            <div className="toolbar" style={{ marginBottom: 4 }}>
              <h2>{editingId ? 'Editar membro' : 'Novo membro'}</h2>
              <button type="button" className="btn-secondary" onClick={handleCancelar}>
                {aviso ? 'Concluir' : 'Cancelar'}
              </button>
            </div>

            {error && <div className="error-box">{error}</div>}
            {aviso && (
              <div className="section-card" style={{ borderLeft: '4px solid var(--primary)', padding: '10px 14px' }}>
                {aviso}
              </div>
            )}

            <div className="form-section-title">Identificação</div>
            <div className="form-grid">
              <div>
                <label>Nome completo *</label>
                <input value={form.nome} onChange={(e) => updateField('nome', e.target.value)} />
              </div>
              <div>
                <label>Parentesco</label>
                <input
                  list="lista-parentesco"
                  value={form.parentesco}
                  onChange={(e) => updateField('parentesco', e.target.value)}
                />
                <datalist id="lista-parentesco">
                  {PARENTESCOS.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>
              <div>
                <label>Data de nascimento</label>
                <input
                  type="date"
                  value={form.data_nascimento}
                  onChange={(e) => updateField('data_nascimento', e.target.value)}
                />
              </div>
              <div>
                <label>CPF</label>
                <input
                  value={form.cpf}
                  onChange={(e) => updateField('cpf', formatCPF(e.target.value))}
                  placeholder="000.000.000-00"
                  inputMode="numeric"
                />
              </div>
              <div>
                <label>RG</label>
                <input value={form.rg} onChange={(e) => updateField('rg', e.target.value)} />
              </div>
              <div>
                <label>Órgão emissor do RG</label>
                <input
                  value={form.rg_orgao}
                  onChange={(e) => updateField('rg_orgao', e.target.value)}
                  placeholder="Ex: SSP-SP"
                />
              </div>
              <div>
                <label>Título de eleitor</label>
                <input value={form.titulo_eleitor} onChange={(e) => updateField('titulo_eleitor', e.target.value)} />
              </div>
              <div>
                <label>CNH (número)</label>
                <input value={form.cnh_numero} onChange={(e) => updateField('cnh_numero', e.target.value)} />
              </div>
              <div>
                <label>Validade da CNH</label>
                <input
                  type="date"
                  value={form.cnh_validade}
                  onChange={(e) => updateField('cnh_validade', e.target.value)}
                />
              </div>
            </div>

            <div className="form-section-title">Passaporte</div>
            <div className="form-grid">
              <div>
                <label>Número do passaporte</label>
                <input
                  value={form.passaporte_numero}
                  onChange={(e) => updateField('passaporte_numero', e.target.value.toUpperCase())}
                />
              </div>
              <div>
                <label>Validade do passaporte</label>
                <input
                  type="date"
                  value={form.passaporte_validade}
                  onChange={(e) => updateField('passaporte_validade', e.target.value)}
                />
              </div>
            </div>

            <div className="form-section-title">Contato</div>
            <div className="form-grid">
              <div>
                <label>Celular</label>
                <input
                  value={form.celular}
                  onChange={(e) => updateField('celular', formatPhone(e.target.value))}
                  placeholder="(00) 00000-0000"
                  inputMode="numeric"
                />
              </div>
              <div>
                <label>E-mail</label>
                <input type="email" value={form.email} onChange={(e) => updateField('email', e.target.value)} />
              </div>
              <div>
                <label>Contato de emergência (nome e telefone)</label>
                <input
                  value={form.contato_emergencia}
                  onChange={(e) => updateField('contato_emergencia', e.target.value)}
                />
              </div>
            </div>

            <div className="form-section-title">Saúde</div>
            <div className="form-grid form-grid-alinhado">
              <div>
                <label>Tipo sanguíneo</label>
                <select value={form.tipo_sanguineo} onChange={(e) => updateField('tipo_sanguineo', e.target.value)}>
                  <option value="">Selecione...</option>
                  {TIPOS_SANGUINEOS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label>Operadora</label>
                <input value={form.operadora} onChange={(e) => updateField('operadora', e.target.value)} />
              </div>
              <div>
                <label>Plano</label>
                <input value={form.plano} onChange={(e) => updateField('plano', e.target.value)} />
              </div>
              <div>
                <label>Produto</label>
                <input value={form.produto} onChange={(e) => updateField('produto', e.target.value)} />
              </div>
              <div>
                <label>Cartão Nacional de Saúde (CNS - cartão SUS)</label>
                <input value={form.cartao_sus} onChange={(e) => updateField('cartao_sus', e.target.value)} />
              </div>
              <div>
                <label>Código de identificação (carteirinha)</label>
                <input
                  value={form.plano_carteirinha}
                  onChange={(e) => updateField('plano_carteirinha', e.target.value)}
                />
              </div>
              <div>
                <label>Código da empresa</label>
                <input value={form.codigo_empresa} onChange={(e) => updateField('codigo_empresa', e.target.value)} />
              </div>
              <div>
                <label>Nome da empresa</label>
                <input value={form.nome_empresa} onChange={(e) => updateField('nome_empresa', e.target.value)} />
              </div>
              <div>
                <label>Validade do plano</label>
                <input
                  type="date"
                  value={form.plano_validade}
                  onChange={(e) => updateField('plano_validade', e.target.value)}
                />
              </div>
            </div>
            <label>Alergias</label>
            <textarea
              style={textareaStyle}
              value={form.alergias}
              onChange={(e) => updateField('alergias', e.target.value)}
            />
            <label>Medicamentos de uso contínuo</label>
            <textarea
              style={textareaStyle}
              value={form.medicamentos}
              onChange={(e) => updateField('medicamentos', e.target.value)}
            />

            <div className="form-section-title">Observações</div>
            <textarea
              style={textareaStyle}
              value={form.observacoes}
              onChange={(e) => updateField('observacoes', e.target.value)}
            />

            <div className="form-section-title">Documentos anexados</div>
            {editingId ? (
              <AnexosMembro membroId={editingId} podeEnviar={canEdit} podeApagar={canDelete} />
            ) : (
              <p style={{ color: 'var(--muted)', fontSize: 13 }}>
                Salve o cadastro primeiro; em seguida este campo libera o envio de fotos e PDFs dos documentos.
              </p>
            )}

            <div className="form-actions" style={{ marginTop: 18 }}>
              <button type="submit" disabled={saving}>
                {saving ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Salvar cadastro'}
              </button>
            </div>
          </form>
        )}

        {!showForm && membros.length > 0 && (
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome ou parentesco..."
            style={{ maxWidth: 360 }}
          />
        )}

        {!showForm &&
          (carregandoLista ? (
            <p className="empty-hint">Carregando...</p>
          ) : membros.length === 0 ? (
            <p className="empty-hint">Nenhum membro cadastrado ainda.</p>
          ) : membrosFiltrados.length === 0 ? (
            <p className="empty-hint">Nenhum resultado para essa busca.</p>
          ) : (
            membrosFiltrados.map((m) => (
              <CartaoMembro
                key={m.id}
                membro={m}
                canEdit={canEdit}
                canDelete={canDelete}
                onEditar={openEdit}
                onApagar={handleApagar}
              />
            ))
          ))}
      </div>
    </div>
  );
}
