import type { User } from '@supabase/supabase-js';
import { Link } from 'react-router-dom';
import NavigationBar from './NavigationBar';

interface Props {
  user: User | null;
  onLogout: () => void;
  children: React.ReactNode;
}

export default function AppLayout({ user, onLogout, children }: Props) {
  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <NavigationBar user={user} onLogout={onLogout} />

      <main>{children}</main>

      <footer className="pt-12 pb-24 px-6 border-t border-slate-200 mt-20">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="text-center md:text-left">
            <p className="font-semibold text-sm text-slate-600">
              Grupo Joven · Parroquia San Pascual Baylón
            </p>
            {!user && (
              <Link
                to="/admin"
                className="mt-1 inline-flex min-h-11 items-center text-sm text-slate-600 underline-offset-4 hover:text-indigo-700 hover:underline"
              >
                Acceso coordinadores
              </Link>
            )}
          </div>
          <p className="text-sm text-slate-600 text-center md:text-right">
            <span>
              ¿Necesitas ayuda? Escríbenos a{' '}
              <a
                href="mailto:grupojoven@sanpas.es"
                className="font-semibold text-indigo-700 underline underline-offset-4 hover:text-indigo-800"
              >
                grupojoven@sanpas.es
              </a>
            </span>
          </p>
        </div>
      </footer>
    </div>
  );
}