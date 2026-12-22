import type { ReactNode } from 'react';
import { Clock } from 'lucide-react';

import FormCard from './FormCard';
import type { PublicHomeForm } from '../types';

type FormsSectionProps = {
  title: string;
  description: string;
  /** Aviso opcional bajo la descripción, antes de las tarjetas. */
  notice?: ReactNode;
  availableForms: PublicHomeForm[];
  upcomingForms: PublicHomeForm[];
  /** Qué decir cuando no hay ningún formulario: el porqué y qué hacer. */
  emptyMessage: ReactNode;
  loading?: boolean;
  onAccessClick?: (form: PublicHomeForm) => void;
};

/**
 * Bloque de la portada con un título, los formularios abiertos ahora y, si
 * los hay, los que abrirán próximamente.
 */
export default function FormsSection({
  title,
  description,
  notice,
  availableForms,
  upcomingForms,
  emptyMessage,
  loading = false,
  onAccessClick,
}: FormsSectionProps) {
  const isEmpty = availableForms.length === 0 && upcomingForms.length === 0;

  return (
    <section>
      <div className="mb-8 max-w-2xl">
        <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">{title}</h2>
        <p className="mt-2 text-lg text-slate-700">{description}</p>
        {notice && <div className="mt-4">{notice}</div>}
      </div>

      {loading ? (
        <div className="text-center py-14 bg-white rounded-xl">
          <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-600 font-medium">Cargando formularios...</p>
        </div>
      ) : isEmpty ? (
        <div className="flex flex-col sm:flex-row gap-4 px-6 py-8 sm:p-8 bg-white rounded-xl">
          <Clock className="w-8 h-8 flex-shrink-0 text-indigo-600" />
          <div className="max-w-xl text-slate-700">{emptyMessage}</div>
        </div>
      ) : (
        <>
          {availableForms.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {availableForms.map((form) => (
                <FormCard key={form.id} form={form} onAccessClick={onAccessClick} />
              ))}
            </div>
          )}

          {upcomingForms.length > 0 && (
            <div className={availableForms.length > 0 ? 'mt-10' : ''}>
              <h3 className="flex items-center gap-2 text-2xl font-bold text-slate-900 mb-5">
                <Clock className="w-5 h-5 text-slate-600" />
                Próximamente
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {upcomingForms.map((form) => (
                  <FormCard key={form.id} form={form} onAccessClick={onAccessClick} />
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
