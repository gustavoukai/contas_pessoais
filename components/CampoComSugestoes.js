import { useState } from 'react';

// Campo de texto com lista de sugestões (o "histórico" do campo).
// - Ao clicar no campo, a lista aparece antes mesmo de digitar.
// - Passe o mouse sobre uma sugestão e tecle Delete (ou clique no ×) para tirá-la da lista.
//   Isso só remove a sugestão: as contas já salvas não são alteradas.
export default function CampoComSugestoes({ value, onChange, sugestoes, onRemover, id }) {
  const [aberto, setAberto] = useState(false);
  const [destaque, setDestaque] = useState(-1);

  const termo = (value || '').trim().toLowerCase();
  const filtradas = [...sugestoes]
    .filter((s) => !termo || s.toLowerCase().includes(termo))
    .sort((a, b) => a.localeCompare(b, 'pt-BR'))
    .slice(0, 60);

  function escolher(valor) {
    onChange(valor);
    setAberto(false);
    setDestaque(-1);
  }

  function remover(valor) {
    onRemover(valor);
    setDestaque(-1);
  }

  function handleKeyDown(e) {
    if (!aberto) {
      if (e.key === 'ArrowDown') setAberto(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setDestaque((d) => Math.min(d + 1, filtradas.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setDestaque((d) => Math.max(d - 1, -1));
    } else if (e.key === 'Enter') {
      if (destaque >= 0 && filtradas[destaque] !== undefined) {
        e.preventDefault();
        escolher(filtradas[destaque]);
      }
    } else if (e.key === 'Escape') {
      setAberto(false);
      setDestaque(-1);
    } else if (e.key === 'Delete') {
      // Só intercepta o Delete quando há uma sugestão destacada (mouse em cima ou setas).
      if (destaque >= 0 && filtradas[destaque] !== undefined) {
        e.preventDefault();
        remover(filtradas[destaque]);
      }
    }
  }

  return (
    <div style={{ position: 'relative', marginBottom: 18 }}>
      <input
        id={id}
        value={value}
        autoComplete="off"
        style={{ marginBottom: 0 }}
        onChange={(e) => {
          onChange(e.target.value);
          setAberto(true);
          setDestaque(-1);
        }}
        onFocus={() => setAberto(true)}
        onClick={() => setAberto(true)}
        onBlur={() => {
          setAberto(false);
          setDestaque(-1);
        }}
        onKeyDown={handleKeyDown}
      />

      {aberto && filtradas.length > 0 && (
        <div
          onMouseLeave={() => setDestaque(-1)}
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            marginTop: 2,
            zIndex: 30,
            maxHeight: 240,
            overflowY: 'auto',
            background: '#ffffff',
            border: '1px solid var(--border)',
            borderRadius: 6,
            boxShadow: '0 6px 18px rgba(0, 0, 0, 0.12)',
          }}
        >
          {filtradas.map((s, i) => (
            <div
              key={s}
              onMouseEnter={() => setDestaque(i)}
              onMouseDown={(e) => {
                e.preventDefault(); // não tira o foco do campo
                escolher(s);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '8px 10px',
                fontSize: 14,
                cursor: 'pointer',
                background: i === destaque ? '#eaf0ee' : 'transparent',
              }}
            >
              <span>{s}</span>
              <button
                type="button"
                title="Remover esta sugestão (ou tecle Delete)"
                aria-label={`Remover a sugestão ${s}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  remover(s);
                }}
                style={{
                  width: 'auto',
                  background: 'transparent',
                  color: 'var(--muted)',
                  padding: '0 6px',
                  fontSize: 18,
                  lineHeight: 1,
                  fontWeight: 400,
                }}
              >
                ×
              </button>
            </div>
          ))}
          <div style={{ padding: '6px 10px', fontSize: 11, color: 'var(--muted)', borderTop: '1px solid var(--border)' }}>
            Para tirar uma sugestão da lista: passe o mouse sobre ela e tecle Delete (ou clique no ×).
          </div>
        </div>
      )}
    </div>
  );
}
