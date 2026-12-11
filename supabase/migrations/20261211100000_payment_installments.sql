-- =====================================================================
-- Pagos en dos plazos ("segundo plazo" de un formulario de pago)
-- =====================================================================
-- Hay actividades que comparten descuento por hermanos pero no se pueden
-- pagar a la vez. Caso típico: las acampadas de la segunda mitad del curso.
-- Postcomunión y confirmación se pagan en febrero, pero la admisión en la de
-- preconfirmación (abril) no se sabe hasta abril. Así que:
--
--   - En febrero se paga como si el hijo de preconfirmación NO estuviera
--     admitido (formulario de pago normal, sin preconfirmación).
--   - En abril, si es admitido, se paga solo la diferencia:
--       nuevo total (todos los hijos) − lo ya pagado en febrero.
--
-- El formulario de abril es el "segundo plazo" del de febrero. Por
-- formulario de pago se guarda:
--   - payment_previous_form_id: formulario de pago del plazo anterior
--     (opcional; sirve para enlazarlos en la calculadora y en los avisos).
--   - payment_previous_activities: actividades que ya se pagaron en el plazo
--     anterior. Cuentan para el descuento, pero no se vuelven a cobrar.
--   - payment_previous_activity_prices: precio de esas actividades.
--
-- Las actividades y precios del plazo anterior se guardan copiados en el
-- propio formulario: cuando el de febrero cierra, el cron lo desactiva y deja
-- de verse en el portal, pero el de abril tiene que seguir pudiendo calcular
-- la diferencia por sí solo.
-- =====================================================================

alter table public.registration_forms
  add column if not exists payment_previous_form_id uuid
    references public.registration_forms (id) on delete set null,
  add column if not exists payment_previous_activities text[] not null default '{}',
  add column if not exists payment_previous_activity_prices jsonb not null default '{}'::jsonb;

comment on column public.registration_forms.payment_previous_form_id is
  'Solo formularios de pago: formulario de pago del plazo anterior del que este es el segundo plazo.';

comment on column public.registration_forms.payment_previous_activities is
  'Solo formularios de pago: actividades ya pagadas en el plazo anterior. Cuentan para el descuento por hermanos, pero no se cobran en este formulario.';

comment on column public.registration_forms.payment_previous_activity_prices is
  'Solo formularios de pago: precio de cada actividad del plazo anterior, como objeto {"clave": importe}.';


alter table public.registration_forms
  drop constraint if exists registration_forms_payment_previous_check;

alter table public.registration_forms
  add constraint registration_forms_payment_previous_check
  check (
    payment_previous_activities <@ array[
      'acampada_postcomunion',
      'acampada_preconfirmacion',
      'acampada_confirmacion',
      'retiro_confirmacion',
      'campamento_verano',
      'camino_preconfirmacion',
      'camino_confirmacion'
    ]::text[]
    -- Una actividad no puede estar a la vez pagada antes y en este pago.
    and not (payment_previous_activities && payment_activities)
    -- Solo los formularios de pago tienen plazo anterior, y no de sí mismos.
    and (
      form_type = 'payment'
      or (payment_previous_form_id is null and cardinality(payment_previous_activities) = 0)
    )
    and (payment_previous_form_id is null or payment_previous_form_id <> id)
  );
