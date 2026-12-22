import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Calendar, FileText, ShieldCheck, IdCard, CircleCheck, Receipt } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';

import type { PublicHomeForm } from '../types';
import { isFormCurrentlyOpen } from '../types';

type FormCardProps = {
  form: PublicHomeForm;
  onAccessClick?: (form: PublicHomeForm) => void;
};

export default function FormCard({ form, onAccessClick }: FormCardProps) {
  const isOpen = isFormCurrentlyOpen(form);
  const alreadyAnswered = isOpen && form.already_answered === true;
  const description = form.description?.trim() ?? '';
  const isPayment = form.form_type === 'payment';
  // Quedan tres días o menos para que cierre: la fecha se pinta en ámbar.
  const closesSoon =
    isOpen &&
    !alreadyAnswered &&
    !!form.close_date &&
    new Date(form.close_date).getTime() - Date.now() <= 3 * 24 * 60 * 60 * 1000;

  // La descripción se recorta a cuatro líneas; si no cabe, «Leer más» la
  // despliega (antes era un recuadro con su propio scroll dentro de la tarjeta).
  const descriptionRef = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const element = descriptionRef.current;
    if (!element || expanded) return;

    const check = () => setOverflows(element.scrollHeight > element.clientHeight + 1);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [description, expanded]);

  // Lo que se abre en otra pestaña son enlaces de verdad y no window.open:
  // los bloqueadores de ventanas emergentes no los paran.
  const opensDirectly = !onAccessClick || (form.access_type === 'restricted' && !isPayment);
  const accessClassName = `w-full py-3 rounded-lg font-bold flex items-center justify-center gap-2 transition-colors ${
    alreadyAnswered
      ? 'bg-white text-indigo-700 border-2 border-indigo-200 hover:border-indigo-400 hover:bg-indigo-50'
      : 'bg-indigo-600 text-white hover:bg-indigo-700'
  }`;
  const accessLabel = (
    <>
      {alreadyAnswered ? 'Volver a rellenarlo' : 'Rellenar el formulario'}
      <ArrowRight className="w-4 h-4" />
    </>
  );

  return (
    <div className="flex flex-col gap-3">
      <div
        className={`flex flex-1 flex-col bg-white border-2 rounded-xl p-5 sm:p-6 ${
          isPayment ? 'border-emerald-700' : 'border-slate-900'
        }`}
      >
        <div className="flex flex-col items-start mb-3 gap-3">
          <h3 className="order-2 max-w-full break-words text-2xl font-bold leading-tight text-slate-900">
            {form.title}
          </h3>

          <div
            className={`text-sm font-bold px-3 py-1 rounded-full whitespace-nowrap ${
              alreadyAnswered
                ? 'bg-sky-100 text-sky-800'
                : isOpen
                  ? 'bg-green-100 text-green-800'
                  : 'bg-slate-100 text-slate-700'
            }`}
          >
            {alreadyAnswered ? 'Ya respondido' : isOpen ? 'Abierto' : 'Próximamente'}
          </div>
        </div>

        {description && (
          <div className="mb-4">
            <p
              ref={descriptionRef}
              id={`form-description-${form.id}`}
              className={`text-slate-700 whitespace-pre-line ${expanded ? '' : 'line-clamp-4'}`}
            >
              {description}
            </p>
            {(overflows || expanded) && (
              <button
                type="button"
                onClick={() => setExpanded((value) => !value)}
                aria-expanded={expanded}
                aria-controls={`form-description-${form.id}`}
                className="mt-1 min-h-11 text-sm font-semibold text-indigo-700 hover:text-indigo-800 underline-offset-4 hover:underline"
              >
                {expanded ? 'Leer menos' : 'Leer más'}
              </button>
            )}
          </div>
        )}

        {form.form_type === 'payment' && (
          <div className="mb-4 flex items-start gap-2 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2.5">
            <Receipt className="w-4 h-4 text-emerald-700 flex-shrink-0 mt-0.5" />
            <span className="text-sm font-semibold text-emerald-800">
              Formulario de pago: se adjunta un único justificante por formulario
            </span>
          </div>
        )}

        {form.form_type === 'payment' && !!form.payment_previous_activities?.length && (
          <div className="mb-4 flex items-start gap-2 bg-sky-50 border border-sky-200 rounded-lg px-3 py-2.5">
            <Receipt className="w-4 h-4 text-sky-700 flex-shrink-0 mt-0.5" />
            <span className="text-sm font-semibold text-sky-800">
              Segundo plazo: se paga solo la diferencia con lo ya pagado en el plazo anterior
            </span>
          </div>
        )}

        {form.dni_verification_enabled && (
          <div className="mb-4 flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5">
            <IdCard className="w-4 h-4 text-amber-700 flex-shrink-0 mt-0.5" />
            <span className="text-sm font-semibold text-amber-800">
              Requiere verificar el DNI con el móvil
            </span>
          </div>
        )}

        <div className="space-y-2 mb-6">
          {form.open_date && (
            <div
              className={`flex items-center gap-2 text-sm ${
                isOpen ? 'text-slate-600' : 'font-semibold text-sky-800'
              }`}
            >
              <Calendar className="w-4 h-4" />
              <span>
                Abre: {format(parseISO(form.open_date), 'PPP p', { locale: es })}
              </span>
            </div>
          )}

          {form.close_date && (
            <div
              className={`flex items-center gap-2 text-sm ${
                closesSoon ? 'font-semibold text-amber-800' : 'text-slate-600'
              }`}
            >
              <Calendar className="w-4 h-4" />
              <span>
                {closesSoon ? 'Cierra pronto:' : 'Cierra:'} {format(parseISO(form.close_date), 'PPP p', { locale: es })}
              </span>
            </div>
          )}
        </div>

        {/* Los botones se alinean abajo entre tarjetas vecinas. */}
        <div className="mt-auto space-y-3">
          {isOpen ? (
            opensDirectly ? (
              <a
                href={form.url}
                target="_blank"
                rel="noopener noreferrer"
                className={accessClassName}
              >
                {accessLabel}
              </a>
            ) : (
              <button type="button" onClick={() => onAccessClick?.(form)} className={accessClassName}>
                {accessLabel}
              </button>
            )
          ) : (
            <div className="text-sm text-slate-600 font-medium">
              {form.open_date
                ? 'Todavía no está abierto. Podrás rellenarlo a partir de la fecha de apertura.'
                : 'Todavía no está abierto.'}
            </div>
          )}

          {/* La circular y la autorización se pueden consultar aunque el
              formulario aún no haya abierto. */}
          {(form.circular_url || form.authorization_url) && (
            <div className="grid grid-cols-1 gap-3">
              {form.circular_url && (
                <a
                  href={form.circular_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full bg-slate-100 text-slate-700 py-3 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-slate-200 transition-colors"
                >
                  Ver la circular
                  <FileText className="w-4 h-4" />
                </a>
              )}

              {form.authorization_url && (
                <a
                  href={form.authorization_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full bg-slate-100 text-slate-700 py-3 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-slate-200 transition-colors"
                >
                  Ver la autorización
                  <ShieldCheck className="w-4 h-4" />
                </a>
              )}
            </div>
          )}
        </div>
      </div>

      {alreadyAnswered && (
        <p className="flex items-start gap-2 px-1 text-sm text-slate-700">
          <CircleCheck className="w-4 h-4 text-sky-700 flex-shrink-0 mt-0.5" />
          <span>
            Parece que ya has respondido este formulario. Si quieres cambiar algo, o crees que no
            llegaste a enviarlo, vuelve a rellenarlo: siempre nos quedamos con la respuesta más
            reciente.
          </span>
        </p>
      )}
    </div>
  );
}