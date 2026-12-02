import { useState } from 'react';
import { useRouter } from 'next/router';
import { supabase } from '../lib/supabaseClient';

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [mostrarSenha, setMostrarSenha] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    setLoading(false);

    if (signInError) {
      setError('E-mail ou senha incorretos. Confira e tente novamente.');
      return;
    }

    router.push('/dashboard');
  }

  return (
    <div className="page-center">
      <div style={{ width: '100%', maxWidth: 380 }}>
      <form className="card" onSubmit={handleSubmit}>
        <h1>Entrar no sistema</h1>
        <p className="subtitle">Use o e-mail e a senha cadastrados por quem administra o sistema.</p>

        {error && <div className="error-box">{error}</div>}

        <label htmlFor="email">E-mail</label>
        <input
          id="email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="username"
        />

        <label htmlFor="password">Senha</label>
        <div style={{ position: 'relative' }}>
          <input
            id="password"
            type={mostrarSenha ? 'text' : 'password'}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            style={{ paddingRight: 44 }}
          />
          <button
            type="button"
            onClick={() => setMostrarSenha((v) => !v)}
            title={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
            aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
            style={{
              position: 'absolute',
              right: 6,
              top: 4,
              width: 34,
              height: 34,
              padding: 0,
              background: 'transparent',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8c8f91" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {mostrarSenha ? (
                <>
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                  <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                  <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                  <path d="M1 1l22 22" />
                </>
              ) : (
                <>
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </>
              )}
            </svg>
          </button>
        </div>

        <button type="submit" disabled={loading}>
          {loading ? 'Entrando...' : 'Entrar'}
        </button>
      </form>
      </div>
    </div>
  );
}
