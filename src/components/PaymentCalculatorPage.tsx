import { Fragment, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowDown,
  Calculator,
  Check,
  Clock,
  Copy,
  Landmark,
  Minus,
  Plus,
  Receipt,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { useSearchParams } from 'react-router-dom';

import { BANK_DETAILS, useCopyBankDetail } from '../lib/bankDetails';
import { supabase } from '../lib/supabaseClient';
import { isFormCurrentlyOpen } from '../types';
import {
  MAX_PARTICIPANTS_PER_ACTIVITY,
  PAYMENT_ACTIVITIES,
  calculateInstallmentAmount,
  calculatePaymentAmount,
  isPaymentActivityKey,
} from '../../supabase/functions/_shared/paymentActivities';
import type {
  ActivityPaymentAmount,
  InstallmentPaymentAmount,
  PaymentActivity,
  PaymentActivityKey,
  PaymentAmount,
  SiblingDiscounts,
} from '../../supabase/functions/_shared/paymentActivities';

type CalculatorActivity = PaymentActivity & { price: number };

type CalculatorForm = {
  id: string;
  title: string;
  // Fecha de apertura si el pago aún no ha abierto; null si ya está abierto.
  upcomingOpenDate: string | null;
  discounts: SiblingDiscounts;
  activities: CalculatorActivity[];
  /** Solo segundos plazos: formulario del plazo anterior. */
  previousFormId: string | null;
  /** Solo segundos plazos: actividades ya pagadas en el plazo anterior. */
  previousActivities: CalculatorActivity[];
};

type FormResult =
  | { kind: 'single'; amount: PaymentAmount; toPay: number }
  | {
    kind: 'installment';
    installment: InstallmentPaymentAmount;
    /** Importes con el descuento de todos los hermanos (los dos plazos). */
    amount: PaymentAmount;
    toPay: number;
  };

type Counts = Partial<Record<PaymentActivityKey, number>>;

const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

const toNumberOrNull = (value: unknown) => {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const isFormUpcoming = (row: { open_date: string | null }) =>
  !!row.open_date && new Date(row.open_date).getTime() > Date.now();

const isInstallment = (form: CalculatorForm) => form.previousActivities.length > 0;

/** Actividades de `keys` que tienen precio en `prices`, en el orden del catálogo. */
const activitiesWithPrice = (
  keys: unknown,
  prices: Record<string, unknown> | null | undefined,
  skip: (key: PaymentActivityKey) => boolean = () => false,
): CalculatorActivity[] => {
  const enabledKeys: PaymentActivityKey[] = (Array.isArray(keys) ? keys : []).filter(
    isPaymentActivityKey,
  );

  return PAYMENT_ACTIVITIES.flatMap((activity) => {
    const price = toNumberOrNull(prices?.[activity.key]);

    if (!enabledKeys.includes(activity.key) || price === null || skip(activity.key)) return [];
    return [{ ...activity, price }];
  });
};

/**
 * Formularios de pago públicos abiertos ahora mismo y, después, los que
 * abrirán próximamente; dentro de cada grupo, del más reciente al más antiguo.
 * Solo con las actividades que tienen precio. Si una actividad está en varios
 * formularios, se queda en el primero (los abiertos tienen prioridad).
 *
 * Cada segundo plazo se coloca justo detrás de su plazo anterior, si este
 * también se muestra.
 */
const buildCalculatorForms = (rows: any[]): CalculatorForm[] => {
  const usedKeys = new Set<PaymentActivityKey>();
  const forms: CalculatorForm[] = [];

  const openRows = rows.filter((row) => isFormCurrentlyOpen(row));
  const upcomingRows = rows.filter((row) => isFormUpcoming(row));

  for (const row of [...openRows, ...upcomingRows]) {
    const activities = activitiesWithPrice(
      row.payment_activities,
      row.payment_activity_prices,
      (key) => usedKeys.has(key),
    );

    if (activities.length === 0) continue;
    activities.forEach((activity) => usedKeys.add(activity.key));

    forms.push({
      id: row.id,
      title: row.title,
      upcomingOpenDate: isFormUpcoming(row) ? row.open_date : null,
      discounts: {
        pair: toNumberOrNull(row.payment_sibling_discount_pair),
        trio: toNumberOrNull(row.payment_sibling_discount_trio),
        fourPlus: toNumberOrNull(row.payment_sibling_discount_four_plus),
      },
      activities,
      previousFormId: row.payment_previous_form_id ?? null,
      previousActivities: activitiesWithPrice(
        row.payment_previous_activities,
        row.payment_previous_activity_prices,
      ),
    });
  }

  const shownIds = new Set(forms.map((form) => form.id));
  const isLinked = (form: CalculatorForm) =>
    isInstallment(form) && !!form.previousFormId && shownIds.has(form.previousFormId);

  const ordered: CalculatorForm[] = [];
  const place = (form: CalculatorForm) => {
    ordered.push(form);
    forms
      .filter((other) => isLinked(other) && other.previousFormId === form.id)
      .forEach(place);
  };

  forms.filter((form) => !isLinked(form)).forEach(place);

  return ordered;
};

const discountSummary = (discounts: SiblingDiscounts) => {
  const tiers = [
    { label: '2 hermanos', value: discounts.pair },
    { label: '3 hermanos', value: discounts.trio },
    { label: '4 o más', value: discounts.fourPlus },
  ].filter((tier) => tier.value);

  return tiers.length > 0
    ? tiers.map((tier) => `${tier.label}: ${tier.value} %`).join(' · ')
    : null;
};

const siblingsLabel = (participants: number) =>
  participants >= 4 ? '4 o más hermanos' : `${participants} hermanos`;

const joinLabels = (activities: readonly CalculatorActivity[]) =>
  activities.map((activity) => activity.label).join(', ');

type ActivityRowProps = {
  activity: CalculatorActivity;
  count: number;
  onChange: (count: number) => void;
  /** Importe con descuento; sin él (actividades ya pagadas) no se muestra importe. */
  activityAmount?: ActivityPaymentAmount;
  discountPercent?: number;
  note?: string;
};

function ActivityRow({
  activity,
  count,
  onChange,
  activityAmount,
  discountPercent = 0,
  note,
}: ActivityRowProps) {
  const discounted = !!activityAmount && count > 0 && activityAmount.discount > 0;

  return (
    <li className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-slate-800 break-words">{activity.label}</p>
        <p className="text-sm text-slate-500">{euros.format(activity.price)} por participante</p>
        {note && <p className="text-sm text-slate-500">{note}</p>}
        {discounted && (
          <p className="text-sm font-semibold text-emerald-700">
            Con descuento ({discountPercent} %):{' '}
            <span className="line-through font-normal text-slate-400">
              {euros.format(activity.price)}
            </span>{' '}
            → {euros.format(activityAmount.discountedPrice)} por participante
          </p>
        )}
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-4">
        <div className="flex items-center gap-1 bg-slate-100 rounded-xl p-1">
          <button
            type="button"
            onClick={() => onChange(count - 1)}
            disabled={count === 0}
            className="w-9 h-9 rounded-lg bg-white text-slate-700 shadow-sm flex items-center justify-center hover:bg-slate-50 disabled:opacity-40 disabled:shadow-none"
            aria-label={`Quitar un participante de ${activity.label}`}
          >
            <Minus className="w-4 h-4" />
          </button>
          <span
            className="w-10 text-center text-lg font-bold text-slate-900 tabular-nums"
            aria-live="polite"
            aria-label={`Participantes en ${activity.label}`}
          >
            {count}
          </span>
          <button
            type="button"
            onClick={() => onChange(count + 1)}
            disabled={count >= MAX_PARTICIPANTS_PER_ACTIVITY}
            className="w-9 h-9 rounded-lg bg-white text-slate-700 shadow-sm flex items-center justify-center hover:bg-slate-50 disabled:opacity-40 disabled:shadow-none"
            aria-label={`Añadir un participante a ${activity.label}`}
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <div className="w-28 text-right">
          {activityAmount ? (
            <>
              {discounted && (
                <p className="text-xs text-slate-400 line-through tabular-nums">
                  {euros.format(activityAmount.gross)}
                </p>
              )}
              <p
                className={`font-bold tabular-nums ${count > 0 ? 'text-slate-900' : 'text-slate-300'}`}
              >
                {euros.format(activityAmount.total)}
              </p>
            </>
          ) : (
            <p className="text-xs font-semibold text-sky-700">Ya pagado</p>
          )}
        </div>
      </div>
    </li>
  );
}

export default function PaymentCalculatorPage() {
  const [forms, setForms] = useState<CalculatorForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // Participantes por actividad. Son los mismos hijos aunque la actividad
  // aparezca en dos plazos (en uno se paga y en el otro cuenta como pagada).
  const [counts, setCounts] = useState<Counts>({});
  const { copiedLabel, copyBankDetail } = useCopyBankDetail();
  // Formulario desde el que se ha llegado (enlace de la pantalla de
  // participantes). Puede ser de acceso limitado: esos no se leen aquí
  // directamente, se piden a payment-form-access.
  const [searchParams] = useSearchParams();
  const linkedFormId = (searchParams.get('formulario') ?? '').trim();

  useEffect(() => {
    const loadLinkedForm = async (): Promise<any | null> => {
      if (!linkedFormId) return null;

      try {
        const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/payment-form-access`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
          },
          body: JSON.stringify({ action: 'calculator_form', form_id: linkedFormId }),
        });
        const result = await response.json();
        return result?.ok ? { ...result.form, active: true } : null;
      } catch (err) {
        // Sin él, la calculadora sigue funcionando con los formularios públicos.
        console.error(err);
        return null;
      }
    };

    const load = async () => {
      const [{ data, error: loadError }, linkedRow] = await Promise.all([
        supabase
          .from('registration_forms')
          .select(
            'id, title, active, open_date, close_date, created_at, payment_activities, payment_activity_prices, payment_sibling_discount_pair, payment_sibling_discount_trio, payment_sibling_discount_four_plus, payment_previous_form_id, payment_previous_activities, payment_previous_activity_prices',
          )
          .eq('form_type', 'payment')
          .eq('access_type', 'public')
          .eq('active', true)
          .order('created_at', { ascending: false }),
        loadLinkedForm(),
      ]);

      if (loadError) {
        console.error(loadError);
        setError('No se han podido cargar los precios. Inténtalo de nuevo más tarde.');
      } else {
        const rows = data ?? [];
        // El formulario enlazado va primero: si comparte actividad con otro,
        // se queda en el suyo.
        const allRows = linkedRow
          ? [linkedRow, ...rows.filter((row) => row.id !== linkedRow.id)]
          : rows;
        setForms(buildCalculatorForms(allRows));
      }

      setLoading(false);
    };

    load();
  }, [linkedFormId]);

  const setCount = (key: PaymentActivityKey, count: number) => {
    const clamped = Math.max(0, Math.min(MAX_PARTICIPANTS_PER_ACTIVITY, count));
    setCounts((current) => ({ ...current, [key]: clamped }));
  };

  // Actividades que se pagan en algún formulario de la página: en un segundo
  // plazo, sus hijos ya se cuentan en el bloque de su plazo anterior.
  const shownActivityKeys = useMemo(
    () => new Set(forms.flatMap((form) => form.activities.map((activity) => activity.key))),
    [forms],
  );

  // Importe de cada formulario: el descuento se calcula con los participantes
  // de todas sus actividades juntas y, en los segundos plazos, también con los
  // del plazo anterior; ahí se paga solo la diferencia.
  const results = useMemo<FormResult[]>(
    () =>
      forms.map((form) => {
        const current = form.activities.map((activity) => ({
          price: activity.price,
          count: counts[activity.key] ?? 0,
        }));

        if (!isInstallment(form)) {
          const amount = calculatePaymentAmount(current, form.discounts);
          return { kind: 'single', amount, toPay: amount.total };
        }

        const previous = form.previousActivities.map((activity) => ({
          price: activity.price,
          count: counts[activity.key] ?? 0,
        }));
        const installment = calculateInstallmentAmount(previous, current, form.discounts);

        return {
          kind: 'installment',
          installment,
          amount: installment.combined,
          toPay: installment.pending,
        };
      }),
    [forms, counts],
  );

  const grandTotal = results.reduce((sum, result) => sum + result.toPay, 0);
  const formsWithAmount = results.filter((result) => result.toPay > 0).length;
  // Los datos de la cuenta solo se muestran si hay algún pago abierto o próximo.
  const hasPayments = forms.length > 0;

  const titleOf = (formId: string | null) => forms.find((form) => form.id === formId)?.title;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <div className="text-center mb-10">
        <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-5">
          <Calculator className="w-7 h-7" />
        </div>
        <motion.h1
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-4xl font-extrabold text-slate-900 tracking-tight mb-4"
        >
          Calculadora de pagos
        </motion.h1>
        <p className="text-slate-600 max-w-xl mx-auto">
          Indica cuántos de tus hijos participan en cada actividad que requiera un pago (acampadas, campamento, camino, etc.) y te diremos cuánto tienes que
          pagar, con los descuentos por hermanos ya aplicados.
        </p>
        <p className="text-slate-600 max-w-xl mx-auto">
          Participar en las catequesis durante el año no tiene coste alguno, pero las otras actividades al requerir la contratación de autobuses, comida, alojamiento,
          etc. Tienen un coste de participación asociado.
        </p>
      </div>

      {loading ? (
        <div className="text-center py-16 bg-white rounded-3xl border border-slate-200">
          <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-500 font-medium">Cargando precios...</p>
        </div>
      ) : error ? (
        <div className="flex items-start gap-2 text-red-700 bg-red-50 border border-red-200 p-4 rounded-2xl">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span className="font-medium">{error}</span>
        </div>
      ) : forms.length === 0 ? (
        <div className="text-center py-16 bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
          <AlertCircle className="w-8 h-8 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 font-medium">
            Ahora mismo no hay ningún pago abierto ni próximo con precios publicados.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {forms.map((form, formIndex) => {
            const summary = discountSummary(form.discounts);
            const result = results[formIndex];
            const { amount } = result;
            const installment = result.kind === 'installment' ? result.installment : null;
            const previousTitle = titleOf(form.previousFormId);
            const linked = !!installment && !!previousTitle;
            // Segundos plazos que vienen justo detrás de este formulario.
            const nextInstallments = forms.filter(
              (other) => isInstallment(other) && other.previousFormId === form.id,
            );

            // En un segundo plazo, las actividades ya pagadas que no tienen su
            // propio bloque en la página se piden aquí.
            const paidHere = form.previousActivities.filter(
              (activity) => !shownActivityKeys.has(activity.key),
            );
            const paidElsewhere = form.previousActivities.filter((activity) =>
              shownActivityKeys.has(activity.key),
            );
            const previousCount = form.previousActivities.length;
            const currentParticipants = form.activities.reduce(
              (sum, activity) => sum + (counts[activity.key] ?? 0),
              0,
            );

            return (
              <Fragment key={form.id}>
                {linked && (
                  <div className="flex items-center justify-center gap-2 -my-4 text-sky-700 text-sm font-semibold">
                    <ArrowDown className="w-4 h-4" />
                    Segundo plazo
                  </div>
                )}

                <motion.section
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`bg-white border rounded-3xl shadow-sm overflow-hidden ${installment ? 'border-sky-200' : 'border-slate-200'}`}
                >
                  <div className="px-5 sm:px-6 pt-5 sm:pt-6 pb-4 border-b border-slate-100">
                    <div className="flex items-start gap-3">
                      <Receipt className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-1" />
                      <div className="min-w-0">
                        <h2 className="text-xl font-bold text-slate-900 break-words">{form.title}</h2>
                        <div className="flex flex-wrap gap-2">
                          {installment && (
                            <p className="inline-flex items-center mt-2 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-full px-2.5 py-1">
                              Segundo plazo{previousTitle ? ` de «${previousTitle}»` : ''}
                            </p>
                          )}
                          {form.upcomingOpenDate && (
                            <p className="inline-flex items-center gap-1.5 mt-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-full px-2.5 py-1">
                              <Clock className="w-3.5 h-3.5" />
                              Próximamente: el pago abre el{' '}
                              {format(parseISO(form.upcomingOpenDate), 'PPP p', { locale: es })}
                            </p>
                          )}
                        </div>
                        {summary && (
                          <p className="text-sm text-slate-500 mt-1">
                            Descuento por hermanos en este pago: {summary}
                          </p>
                        )}
                        {installment && (
                          <p className="text-sm text-slate-600 mt-2">
                            {form.upcomingOpenDate
                              ? 'Indica los hijos que pueden participar: solo pagarás por ellos si son admitidos. '
                              : 'Indica solo los hijos admitidos. '}
                            Los hijos del plazo anterior cuentan para el descuento, pero ya se
                            pagaron: aquí pagas solo la diferencia hasta el nuevo total.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {paidHere.length > 0 && (
                    <>
                      <p className="px-5 sm:px-6 pt-4 text-xs font-bold uppercase tracking-wide text-sky-700">
                        Hijos que ya pagaste en el plazo anterior
                      </p>
                      <ul className="divide-y divide-slate-100 border-b border-slate-100">
                        {paidHere.map((activity) => (
                          <ActivityRow
                            key={activity.key}
                            activity={activity}
                            count={counts[activity.key] ?? 0}
                            onChange={(count) => setCount(activity.key, count)}
                          />
                        ))}
                      </ul>
                      <p className="px-5 sm:px-6 pt-4 text-xs font-bold uppercase tracking-wide text-emerald-700">
                        {form.upcomingOpenDate ? 'Hijos en este plazo' : 'Hijos admitidos en este plazo'}
                      </p>
                    </>
                  )}

                  {paidElsewhere.length > 0 && (
                    <p className="px-5 sm:px-6 pt-4 text-sm text-slate-500">
                      Para el descuento se cuentan también tus hijos de{' '}
                      {joinLabels(paidElsewhere)} que has indicado arriba (
                      {paidElsewhere.reduce((sum, activity) => sum + (counts[activity.key] ?? 0), 0)}).
                    </p>
                  )}

                  <ul className="divide-y divide-slate-100">
                    {form.activities.map((activity, activityIndex) => (
                      <ActivityRow
                        key={activity.key}
                        activity={activity}
                        count={counts[activity.key] ?? 0}
                        onChange={(count) => setCount(activity.key, count)}
                        activityAmount={
                          amount.activities[(installment ? previousCount : 0) + activityIndex]
                        }
                        discountPercent={amount.discountPercent}
                        note={installment && form.upcomingOpenDate ? 'Solo si es admitido' : undefined}
                      />
                    ))}
                  </ul>

                  <div
                    className={`px-5 sm:px-6 py-4 border-t ${installment ? 'bg-sky-50 border-sky-100' : 'bg-emerald-50 border-emerald-100'}`}
                  >
                    {installment ? (
                      currentParticipants > 0 ? (
                        <div className="space-y-1 mb-3 pb-3 border-b border-sky-100 text-sm">
                          <div className="flex items-center justify-between gap-4 text-slate-600">
                            <span>
                              Nuevo total con todos tus hijos ({siblingsLabel(installment.combined.participants)}
                              {installment.combined.discountPercent > 0
                                ? `, ${installment.combined.discountPercent} % de descuento`
                                : ''}
                              )
                            </span>
                            <span className="tabular-nums">
                              {euros.format(installment.combined.total)}
                            </span>
                          </div>
                          {installment.previous.total > 0 && (
                            <div className="flex items-center justify-between gap-4 font-semibold text-sky-700">
                              <span>Ya pagado en el plazo anterior</span>
                              <span className="tabular-nums">
                                −{euros.format(installment.previous.total)}
                              </span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="text-sm text-slate-600 mb-3 pb-3 border-b border-sky-100">
                          Si no tienes hijos {form.upcomingOpenDate ? 'admitidos ' : ''}en este plazo, no
                          tienes que pagar nada más.
                        </p>
                      )
                    ) : (
                      amount.discount > 0 && (
                        <div className="space-y-1 mb-3 pb-3 border-b border-emerald-100 text-sm">
                          <div className="flex items-center justify-between gap-4 text-slate-600">
                            <span>Subtotal</span>
                            <span className="tabular-nums">{euros.format(amount.gross)}</span>
                          </div>
                          <div className="flex items-center justify-between gap-4 font-semibold text-emerald-700">
                            <span>
                              Descuento {siblingsLabel(amount.participants)} ({amount.discountPercent} %)
                            </span>
                            <span className="tabular-nums">−{euros.format(amount.discount)}</span>
                          </div>
                        </div>
                      )
                    )}

                    <div className="flex items-center justify-between gap-4">
                      <span className={`font-bold ${installment ? 'text-sky-900' : 'text-emerald-900'}`}>
                        {installment
                          ? form.upcomingOpenDate
                            ? 'Pagarás en este plazo (si son admitidos)'
                            : 'Te queda por pagar'
                          : 'Total de este pago'}
                      </span>
                      <span
                        className={`text-2xl font-extrabold tabular-nums ${installment ? 'text-sky-800' : 'text-emerald-800'}`}
                      >
                        {euros.format(result.toPay)}
                      </span>
                    </div>

                    {nextInstallments.length > 0 && (
                      <p className="text-sm text-slate-600 mt-3">
                        {joinLabels(nextInstallments.flatMap((next) => next.activities))} no se paga
                        ahora: se paga aparte, en el segundo plazo de abajo, cuando se confirme la
                        admisión.
                      </p>
                    )}
                  </div>
                </motion.section>
              </Fragment>
            );
          })}

          {formsWithAmount > 1 && (
            <div className="bg-slate-900 text-white rounded-3xl px-5 sm:px-6 py-5">
              <div className="flex items-center justify-between gap-4">
                <span className="font-bold">Total entre todos los pagos</span>
                <span className="text-2xl font-extrabold tabular-nums">
                  {euros.format(grandTotal)}
                </span>
              </div>
              <p className="text-sm text-slate-300 mt-2">
                Son pagos distintos: cada uno se justifica en su propio formulario de pago.
              </p>
            </div>
          )}

          <p className="text-sm text-slate-500 text-center">
            El descuento por hermanos se calcula con todos tus hijos que participan en las
            actividades de un mismo pago, aunque sean actividades distintas. Los hermanos en
            actividades de pagos distintos no se suman, salvo en los segundos plazos: ahí cuentan
            también los hijos del plazo anterior y solo se paga la diferencia hasta el nuevo total.
          </p>
        </div>
      )}

      {hasPayments && (
        <section className="mt-8 bg-white border border-slate-200 rounded-3xl shadow-sm px-5 sm:px-6 py-5">
          <div className="flex items-start gap-3 mb-4">
            <Landmark className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-1" />
            <div className="min-w-0">
              <h2 className="text-xl font-bold text-slate-900">Datos para hacer el pago</h2>
              <p className="text-sm text-slate-500 mt-1">
                Haz la transferencia a esta cuenta. Pulsa sobre cada dato para copiarlo.
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {BANK_DETAILS.map(({ label, value, display }) => {
              const copied = copiedLabel === label;

              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => copyBankDetail(label, value)}
                  className={`flex items-center gap-3 text-left px-4 py-3 rounded-2xl border transition-colors ${copied
                    ? 'bg-emerald-50 border-emerald-300'
                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                    }`}
                  aria-label={`Copiar ${label}: ${display}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {label}
                    </span>
                    <span
                      className={`block font-bold text-slate-900 break-words ${label === 'IBAN' ? 'font-mono' : ''}`}
                    >
                      {display}
                    </span>
                  </span>
                  <span
                    className={`flex items-center gap-1 text-xs font-bold flex-shrink-0 ${copied ? 'text-emerald-700' : 'text-slate-500'}`}
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copied ? 'Copiado' : 'Copiar'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
