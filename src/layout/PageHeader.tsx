import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

type PageHeaderProps = {
  title: string;
  icon: LucideIcon;
  /** Color del arco: verde solo en las páginas de dinero. */
  tone?: 'action' | 'payment';
  children: ReactNode;
};

/**
 * Cabecera de las páginas para familias: el mismo cielo y la misma línea de
 * suelo de la portada, con una sola puerta pequeña que lleva el icono.
 */
export default function PageHeader({
  title,
  icon: Icon,
  tone = 'action',
  children,
}: PageHeaderProps) {
  return (
    <div className="-mt-px border-b-[3px] border-slate-900 bg-cielo">
      <div className="mx-auto flex max-w-3xl items-end gap-8 px-4 pt-6 sm:px-6 sm:pt-10">
        <header className="min-w-0 flex-1 pb-8 sm:pb-12">
          <h1 className="text-[2rem] sm:text-5xl font-extrabold leading-[1.05] text-slate-900 text-balance">
            {title}
          </h1>
          <div className="mt-3 sm:mt-4 space-y-3 text-lg leading-snug text-slate-900 text-pretty">
            {children}
          </div>
        </header>

        <div
          aria-hidden="true"
          className="puerta hidden h-44 w-32 flex-shrink-0 border-[3px] border-b-0 border-slate-900 bg-white p-1.5 pb-0 sm:block"
        >
          <div
            className={`puerta flex h-full items-center justify-center text-white ${
              tone === 'payment' ? 'bg-emerald-700' : 'bg-indigo-600'
            }`}
          >
            <Icon className="h-12 w-12" strokeWidth={1.75} />
          </div>
        </div>
      </div>
    </div>
  );
}
