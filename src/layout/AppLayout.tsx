import type { User } from '@supabase/supabase-js';
import { Link, useLocation } from 'react-router-dom';
import NavigationBar from './NavigationBar';

// Páginas para familias con el aspecto de la portada (ver «.para-familias» en
// index.css). El resto (panel, verificaciones) sigue con el aspecto general.
const FAMILY_PATHS = ['/', '/tutoriales', '/calculadora-pagos'];

interface Props {
  user: User | null;
  onLogout: () => void;
  children: React.ReactNode;
}

export default function AppLayout({ user, onLogout, children }: Props) {
  const path = useLocation().pathname.replace(/\/+$/, '') || '/';
  const forFamilies = FAMILY_PATHS.includes(path);

  return (
    <div
      className={`min-h-screen font-sans text-slate-900 ${forFamilies ? 'para-familias bg-white' : 'bg-slate-50'}`}
    >
      <NavigationBar user={user} onLogout={onLogout} onSky={forFamilies} />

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