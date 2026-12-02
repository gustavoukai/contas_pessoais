import Link from 'next/link';
import { useRouter } from 'next/router';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../lib/useAuth';

const LINKS_BASE = [{ href: '/dashboard', label: 'Home' }];

// Visualizante não vê Contas a Pagar nem Pagamentos.
const LINKS_RESTRITOS = [
  { href: '/contas-a-pagar', label: 'Contas a Pagar' },
  { href: '/pagamentos', label: 'Pagamentos' },
];

const LINKS_ADMIN = [
  { href: '/usuarios', label: 'Usuários' },
  { href: '/backups', label: 'Backups' },
  { href: '/backup-completo', label: 'Backup Sistema' },
];

export default function Nav() {
  const router = useRouter();
  const { role } = useAuth();

  let links = role === 'visualizante' ? LINKS_BASE : [...LINKS_BASE, ...LINKS_RESTRITOS];
  if (role === 'admin') links = [...links, ...LINKS_ADMIN];

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/login');
  }

  return (
    <div className="dashboard-header">
      <div className="nav-left">
        <Link href="/dashboard" className="nav-brand">
          Minhas Contas
        </Link>
        <div className="nav-bar" style={{ marginBottom: 0 }}>
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`nav-link ${router.pathname === link.href ? 'active' : ''}`}
            >
              {link.label}
            </Link>
          ))}
        </div>
      </div>
      <button className="logout-btn" onClick={handleLogout}>
        Sair
      </button>
    </div>
  );
}
