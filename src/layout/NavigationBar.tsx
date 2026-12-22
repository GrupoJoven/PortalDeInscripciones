import { Link } from 'react-router-dom';
import type { User } from '@supabase/supabase-js';
import { Calculator, CirclePlay, LogOut, Lock } from 'lucide-react';

interface Props {
  user: User | null;
  onLogout: () => void;
}

export default function NavigationBar({ user, onLogout }: Props) {
  return (
    <nav className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 sm:py-4 flex justify-between items-center gap-3 sticky top-0 z-50">
      <Link to="/" className="flex min-w-0 items-center gap-2">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <img
            src="https://pqycvrpdyebshkfaxzmi.supabase.co/storage/v1/object/public/public_media/logo-limpio-normal-1.png"
            alt="Logo San Pascual Baylón"
            className="h-11 sm:h-14 w-auto object-contain flex-shrink-0"
          />

          <span className="text-base sm:text-lg font-bold text-slate-900 whitespace-nowrap">
            <span className="hidden sm:inline">Portal de </span>Inscripciones
          </span>
        </div>
      </Link>

      <div className="flex flex-shrink-0 items-center gap-1 sm:gap-4">
        <Link
          to="/tutoriales"
          className="text-slate-600 hover:text-indigo-600 font-medium transition-colors flex min-h-11 min-w-11 items-center justify-center gap-1.5"
          title="Tutoriales"
          aria-label="Tutoriales"
        >
          <CirclePlay className="w-5 h-5" />
          <span className="hidden sm:inline">Tutoriales</span>
        </Link>

        <Link
          to="/calculadora-pagos"
          className="text-slate-600 hover:text-emerald-700 font-medium transition-colors flex min-h-11 min-w-11 items-center justify-center gap-1.5"
          title="Calculadora de pagos"
          aria-label="Calculadora de pagos"
        >
          <Calculator className="w-5 h-5" />
          <span className="hidden sm:inline">Calculadora de pagos</span>
        </Link>

        {user ? (
          <>
            <Link
              to="/admin"
              className="text-slate-600 hover:text-indigo-600 font-medium transition-colors"
            >
              Panel Admin
            </Link>

            <button
              onClick={onLogout}
              className="text-slate-500 hover:text-red-600 transition-colors flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              Salir
            </button>
          </>
        ) : (
          <Link
            to="/admin"
            className="bg-slate-100 text-slate-700 px-3 sm:px-4 min-h-11 rounded-lg hover:bg-slate-200 transition-colors font-medium flex items-center gap-2"
          >
            <Lock className="w-4 h-4" />
            Admin
          </Link>
        )}
      </div>
    </nav>
  );
}