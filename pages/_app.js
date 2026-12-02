import Head from 'next/head';
import { useRouter } from 'next/router';
import '../styles/globals.css';

const TITULOS = {
  '/login': 'Login',
  '/dashboard': 'Home',
  '/contas-a-pagar': 'Contas a Pagar',
  '/pagamentos': 'Pagamentos',
  '/familia': 'Família',
  '/usuarios': 'Usuários',
  '/backups': 'Backups',
  '/backup-completo': 'Backup Sistema',
};

export default function App({ Component, pageProps }) {
  const router = useRouter();
  const titulo = TITULOS[router.pathname] || 'Minhas Contas';

  return (
    <>
      <Head>
        <title>{titulo} - Minhas Contas</title>
      </Head>
      <Component {...pageProps} />
    </>
  );
}
