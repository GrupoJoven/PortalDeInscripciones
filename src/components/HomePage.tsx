import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { X, Mail, Lock, AlertCircle, ShieldCheck, UserRound, Globe, BookOpen, Calculator, CirclePlay, MessageCircleQuestion } from 'lucide-react';

import { supabase } from '../lib/supabaseClient';
import { isFormCurrentlyOpen } from '../types';
import FormsSection from './FormsSection';
import DniVerificationGate from './DniVerificationGate';
import PaymentFormGate from './PaymentFormGate';
import PublicIdRecoveryModal from './PublicIdRecoveryModal';
import PublicFormAudienceCheck from './PublicFormAudienceCheck';
import InscriptionAssistant from './assistant/InscriptionAssistant';
import type { AssistantAction } from './assistant/assistantTree';
import { tutorialPath } from '../lib/tutorials';

import type {
  PublicHomeForm,
  PublicFormsResponse,
  StartPublicFormEmailAccessResponse,
  DniExtractedData,
} from '../types';

const PORTAL_GUIDE_URL = 'https://sanpas.es/wp-content/uploads/2026/10/GUIA-INSCRIPCIONES.pdf';

export default function HomePage() {
  const [publicId, setPublicId] = useState('');
  // Identificador con el que se han cargado "Tus formularios" (el del
  // campo de texto puede haberse editado después).
  const [verifiedPublicId, setVerifiedPublicId] = useState('');
  const [publicForms, setPublicForms] = useState<PublicHomeForm[]>([]);
  const [restrictedForms, setRestrictedForms] = useState<PublicHomeForm[]>([]);
  // Se activa cuando el identificador ha sido verificado, aunque no tenga formularios
  const [accessVerified, setAccessVerified] = useState(false);
  const [loadingPublic, setLoadingPublic] = useState(true);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [searchParams] = useSearchParams();
  const [selectedPublicForm, setSelectedPublicForm] = useState<PublicHomeForm | null>(null);
  const [publicFormEmail, setPublicFormEmail] = useState('');
  const [publicFormEmailError, setPublicFormEmailError] = useState('');
  const [publicFormEmailInfo, setPublicFormEmailInfo] = useState('');
  const [submittingPublicFormEmail, setSubmittingPublicFormEmail] = useState(false);

  // Verificación de DNI previa (solo en formularios de acceso libre que la exijan)
  const [dniGateForm, setDniGateForm] = useState<PublicHomeForm | null>(null);
  const [dniSessionToken, setDniSessionToken] = useState('');
  const [dniExtracted, setDniExtracted] = useState<DniExtractedData | null>(null);

  // Paso previo de los formularios de pago (aviso + participantes)
  const [paymentGate, setPaymentGate] = useState<{
    form: PublicHomeForm;
    accessPublicId?: string;
  } | null>(null);

  // Pregunta previa de los formularios públicos de inscripción
  const [audienceCheckForm, setAudienceCheckForm] = useState<PublicHomeForm | null>(null);
  const [showPublicIdRecovery, setShowPublicIdRecovery] = useState(false);
  const publicIdInputRef = useRef<HTMLInputElement>(null);
  const publicFormsSectionRef = useRef<HTMLDivElement>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const navigate = useNavigate();

  const focusPublicIdInput = () => {
    publicIdInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    publicIdInputRef.current?.focus({ preventScroll: true });
  };

  const handleAssistantAction = (action: AssistantAction) => {
    if (typeof action === 'object') {
      navigate(tutorialPath(action.tutorial));
      return;
    }

    switch (action) {
      case 'enter_code':
        focusPublicIdInput();
        break;
      case 'recover_code':
        setShowPublicIdRecovery(true);
        break;
      case 'public_forms':
        publicFormsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        break;
      case 'calculator':
        navigate('/calculadora-pagos');
        break;
      case 'guide':
        window.open(PORTAL_GUIDE_URL, '_blank', 'noopener,noreferrer');
        break;
    }
  };

  const openPublicFormAccessModal = (form: PublicHomeForm) => {
    setSelectedPublicForm(form);
    setPublicFormEmail('');
    setPublicFormEmailError('');
    setPublicFormEmailInfo('');
  };

  /**
   * Los de pago van a su paso previo. Los de inscripción preguntan antes si
   * el alumno ya está en un grupo (en ese caso tiene que usar su código).
   */
  const handleFormAccessClick = useCallback((form: PublicHomeForm) => {
    if (form.form_type === 'payment') {
      setPaymentGate({ form });
      return;
    }

    setAudienceCheckForm(form);
  }, []);

  /**
   * Los formularios con verificación de DNI pasan primero por el aviso y el
   * QR; el resto van directamente al paso del correo electrónico.
   */
  const startPublicFormAccess = useCallback((form: PublicHomeForm) => {
    setAudienceCheckForm(null);

    if (form.dni_verification_enabled) {
      setDniSessionToken('');
      setDniExtracted(null);
      setDniGateForm(form);
      return;
    }

    setDniSessionToken('');
    setDniExtracted(null);
    openPublicFormAccessModal(form);
  }, []);

  /**
   * "Tus formularios": los de inscripción ya vienen con la URL prerrellenada;
   * los de pago pasan antes por el aviso y la pantalla de participantes.
   */
  const handleRestrictedFormAccessClick = useCallback(
    (form: PublicHomeForm) => {
      if (form.form_type === 'payment') {
        setPaymentGate({ form, accessPublicId: verifiedPublicId });
        return;
      }

      window.open(form.url, '_blank', 'noopener,noreferrer');
    },
    [verifiedPublicId],
  );

  const handleDniVerified = useCallback(
    (desktopToken: string, extracted: DniExtractedData | null) => {
      const form = dniGateForm;

      setDniSessionToken(desktopToken);
      setDniExtracted(extracted);
      setDniGateForm(null);

      if (form) {
        openPublicFormAccessModal(form);
      }
    },
    [dniGateForm],
  );

  const closePublicFormAccessModal = () => {
    setSelectedPublicForm(null);
    setPublicFormEmail('');
    setPublicFormEmailError('');
    setPublicFormEmailInfo('');
    setSubmittingPublicFormEmail(false);
    setDniSessionToken('');
    setDniExtracted(null);
  };

  const handleSubmitPublicFormEmail = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedPublicForm) return;

    const cleanEmail = publicFormEmail.trim().toLowerCase();

    if (!cleanEmail) {
      setPublicFormEmailError('Debes introducir un correo electrónico.');
      setPublicFormEmailInfo('');
      return;
    }

    setSubmittingPublicFormEmail(true);
    setPublicFormEmailError('');
    setPublicFormEmailInfo('');

    try {
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/start-public-form-email-access`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
          },
          body: JSON.stringify({
            form_id: selectedPublicForm.id,
            email: cleanEmail,
            ...(dniSessionToken ? { dni_session_token: dniSessionToken } : {}),
          }),
        }
      );

      const result: StartPublicFormEmailAccessResponse = await response.json();

      if (!response.ok || !result.ok) {
        setPublicFormEmailError(
          result.message ?? 'No se pudo procesar el acceso al formulario.'
        );
        setSubmittingPublicFormEmail(false);
        return;
      }

      if (result.status === 'verified' && result.access_url) {
        window.location.href = result.access_url;
        return;
      }

      if (result.status === 'verification_required') {
        setPublicFormEmailInfo(
          result.message ??
          'Te hemos enviado un correo de verificación. Revisa tu bandeja de entrada.'
        );
        setSubmittingPublicFormEmail(false);
        return;
      }

      setPublicFormEmailError('No se pudo procesar el acceso al formulario.');
      setSubmittingPublicFormEmail(false);
    } catch (error) {
      console.error(error);
      setPublicFormEmailError('Ha ocurrido un error al procesar el acceso.');
      setSubmittingPublicFormEmail(false);
    }
  };

  const isFormClosed = (form: PublicHomeForm) => {
    if (!form.close_date) return false;
    return new Date(form.close_date).getTime() < Date.now();
  };

  const isFormUpcoming = (form: PublicHomeForm) => {
    if (!form.open_date) return false;
    return new Date(form.open_date).getTime() > Date.now();
  };

  const loadPublicForms = async () => {
    setLoadingPublic(true);

    const { data, error } = await supabase
      .from('registration_forms')
      .select('id, title, description, url, circular_url, authorization_url, active, open_date, close_date, access_type, dni_verification_enabled, form_type, payment_activities, payment_previous_form_id, payment_previous_activities')
      .eq('access_type', 'public')
      .eq('active', true)
      .order('created_at', { ascending: false });

    if (error) {
      console.error(error);
      setError('Error al cargar los formularios públicos.');
      setLoadingPublic(false);
      return;
    }

    const normalized = (data ?? [])
      .filter((form) => !isFormClosed(form))
      .map((form) => ({
        id: form.id,
        title: form.title,
        description: form.description,
        url: form.url,
        circular_url: form.circular_url,
        authorization_url: form.authorization_url,
        open_date: form.open_date,
        close_date: form.close_date,
        access_type: form.access_type,
        dni_verification_enabled: form.dni_verification_enabled ?? false,
        form_type: form.form_type ?? 'registration',
        payment_activities: form.payment_activities ?? [],
        payment_previous_form_id: form.payment_previous_form_id ?? null,
        payment_previous_activities: form.payment_previous_activities ?? [],
      }));

    setPublicForms(normalized);
    setLoadingPublic(false);
  };

  useEffect(() => {
    loadPublicForms();
  }, []);

  useEffect(() => {
    const paramPublicId = (searchParams.get('public_id') ?? '').trim().toUpperCase();
    const autoCheck = searchParams.get('auto_check') === '1';

    if (!paramPublicId) return;

    setPublicId(paramPublicId);

    if (autoCheck) {
      checkAccessByPublicId(paramPublicId);
    }
  }, [searchParams]);

  const checkAccessByPublicId = async (rawPublicId: string) => {
    const cleanPublicId = rawPublicId.trim().toUpperCase();

    setVerifiedPublicId('');

    if (!cleanPublicId) {
      setRestrictedForms([]);
      setAccessVerified(false);
      setError('');
      setInfoMessage('');
      return;
    }

    setCheckingAccess(true);
    setError('');
    setInfoMessage('');

    try {
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/get-registration-forms-by-public-id`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
          },
          body: JSON.stringify({ public_id: cleanPublicId }),
        }
      );

      const result: PublicFormsResponse = await response.json();

      if (!response.ok || !result.ok) {
        console.error(result);
        setError('No se pudo verificar el identificador en este momento.');
        setRestrictedForms([]);
        setAccessVerified(false);
        setCheckingAccess(false);
        return;
      }

      if (result.status === 'verification_required') {
        setRestrictedForms([]);
        setAccessVerified(false);
        setInfoMessage(
          result.message ??
          'Te hemos enviado un correo de verificación. Revisa tu bandeja de entrada.'
        );
        setCheckingAccess(false);
        return;
      }

      if (result.status === 'not_found') {
        setRestrictedForms([]);
        setAccessVerified(false);
        setError('No se ha encontrado ningún acceso asociado a ese identificador.');
        setCheckingAccess(false);
        return;
      }

      const normalizedRestricted = (result.forms ?? []).filter(
        (form) => !isFormClosed(form)
      );

      setRestrictedForms(normalizedRestricted);
      setVerifiedPublicId(cleanPublicId);
      setAccessVerified(true);
      setCheckingAccess(false);
    } catch (err) {
      console.error(err);
      setError('Error al verificar el acceso.');
      setRestrictedForms([]);
      setAccessVerified(false);
      setCheckingAccess(false);
    }
  };

  const handleCheckAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    await checkAccessByPublicId(publicId);
  };

  const splitByAvailability = (forms: PublicHomeForm[]) => ({
    available: forms.filter((form) => !isFormUpcoming(form) && isFormCurrentlyOpen(form)),
    upcoming: forms.filter((form) => isFormUpcoming(form)),
  });

  const myForms = splitByAvailability(restrictedForms);
  const openForms = splitByAvailability(publicForms);

  return (
    <div className="max-w-5xl mx-auto px-6 py-12">
      <div className="text-center mb-16">
        <motion.h1
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-5xl font-extrabold text-slate-900 mb-6 tracking-tight"
        >
          Portal de Inscripciones del Grupo Joven
        </motion.h1>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="text-xl text-slate-600 max-w-2xl mx-auto leading-relaxed"
        >
          Accede a los formularios públicos o introduce tu identificador para ver los formularios disponibles para ti.
        </motion.p>

        <motion.a
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          href={PORTAL_GUIDE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-8 inline-flex items-center justify-center gap-3 bg-indigo-600 text-white px-8 py-4 rounded-2xl text-lg font-extrabold tracking-wide text-center shadow-lg shadow-indigo-200 hover:bg-indigo-700 hover:-translate-y-0.5 transition-all"
        >
          <BookOpen className="w-6 h-6 flex-shrink-0" />
          GUÍA DEL PORTAL DE INSCRIPCIONES
        </motion.a>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2"
        >
          <button
            type="button"
            onClick={() => setAssistantOpen(true)}
            className="inline-flex items-center justify-center gap-2 text-indigo-700 font-bold hover:text-indigo-800 underline-offset-4 hover:underline"
          >
            <MessageCircleQuestion className="w-5 h-5 flex-shrink-0" />
            Te ayudamos paso a paso
          </button>
          <Link
            to="/calculadora-pagos"
            className="inline-flex items-center justify-center gap-2 text-emerald-700 font-bold hover:text-emerald-800 underline-offset-4 hover:underline"
          >
            <Calculator className="w-5 h-5 flex-shrink-0" />
            Calculadora de pagos
          </Link>
          <Link
            to="/tutoriales"
            className="inline-flex items-center justify-center gap-2 text-indigo-700 font-bold hover:text-indigo-800 underline-offset-4 hover:underline"
          >
            <CirclePlay className="w-5 h-5 flex-shrink-0" />
            Vídeos tutoriales
          </Link>
        </motion.div>
      </div>

      <div className="max-w-md mx-auto mb-16">
        <div className="mb-8 flex items-center justify-center">
          <img
            src="https://pqycvrpdyebshkfaxzmi.supabase.co/storage/v1/object/public/public_media/logo-limpio-normal-1-removebg-preview.png"
            alt="Logo Grupo Joven"
            className="max-h-40 w-auto object-contain drop-shadow-sm"
          />
        </div>

        <form onSubmit={handleCheckAccess} className="relative group">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <Lock className="h-5 w-5 text-slate-400 group-focus-within:text-indigo-500 transition-colors" />
          </div>

          <input
            ref={publicIdInputRef}
            type="text"
            value={publicId}
            onChange={(e) => setPublicId(e.target.value.toUpperCase())}
            placeholder="SANP-XXXX-XXX"
            className="block w-full pl-12 pr-28 py-4 bg-white border border-slate-200 rounded-2xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all text-lg shadow-sm"
          />

          <button
            type="submit"
            disabled={checkingAccess}
            className="absolute right-2 top-1/2 -translate-y-1/2 px-4 py-2 bg-indigo-600 text-white rounded-lg font-semibold text-sm hover:bg-indigo-700 transition-colors disabled:opacity-50"
          >
            {checkingAccess ? 'Verificando...' : 'Verificar'}
          </button>
        </form>

        <div className="mt-3 text-center">
          <button
            type="button"
            onClick={() => setShowPublicIdRecovery(true)}
            className="text-sm font-semibold text-indigo-600 hover:text-indigo-700 underline-offset-4 hover:underline"
          >
            ¿No sabes el código de tu hijo/a?
          </button>
        </div>

        {error && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-4 flex items-center gap-2 text-red-600 bg-red-50 p-3 rounded-xl border border-red-100"
          >
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span className="text-sm font-medium">{error}</span>
          </motion.div>
        )}

        {infoMessage && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-4 text-blue-700 bg-blue-50 p-3 rounded-xl border border-blue-100"
          >
            <span className="text-sm font-medium">{infoMessage}</span>
          </motion.div>
        )}
      </div>

      <div className="space-y-16">
        {accessVerified && (
          <FormsSection
            title="Tus formularios"
            description="Formularios asociados a tu identificador. Se abrirán con tus datos ya rellenados."
            icon={UserRound}
            availableForms={myForms.available}
            upcomingForms={myForms.upcoming}
            emptyMessage="No tienes formularios asignados en este momento."
            onAccessClick={handleRestrictedFormAccessClick}
          />
        )}

        <div ref={publicFormsSectionRef} className="scroll-mt-28">
        <FormsSection
          title="Formularios públicos"
          description="Formularios abiertos a todo el mundo. No necesitas identificador para acceder."
          icon={Globe}
          availableForms={openForms.available}
          upcomingForms={openForms.upcoming}
          emptyMessage="No hay formularios públicos disponibles en este momento."
          loading={loadingPublic}
          onAccessClick={handleFormAccessClick}
        />
        </div>
      </div>

      {selectedPublicForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 p-6 relative"
          >
            <button
              type="button"
              onClick={closePublicFormAccessModal}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="mb-6 pr-8">
              <h2 className="text-2xl font-bold text-slate-900 mb-2">
                Verificación de acceso
              </h2>
              <p className="text-slate-600 text-sm">
                Introduce tu correo electrónico de contacto para acceder al formulario:
              </p>
              <p className="text-sm font-semibold text-slate-800 mt-2">
                {selectedPublicForm.title}
              </p>
            </div>

            {dniSessionToken && (
              <div className="mb-5 bg-green-50 border border-green-200 rounded-2xl p-4">
                <div className="flex items-center gap-2 text-green-800 mb-2">
                  <ShieldCheck className="w-4 h-4" />
                  <span className="text-sm font-bold">DNI verificado</span>
                </div>

                <p className="text-xs text-green-700">
                  Se rellenarán automáticamente en el formulario:
                  {dniExtracted?.numero ? ' el DNI' : ''}
                  {dniExtracted?.nombre ? ', el nombre' : ''}
                  {dniExtracted?.domicilio_texto ? ', el domicilio' : ''}
                  {dniExtracted?.codigo_postal ? ' y el código postal' : ''}.
                </p>
              </div>
            )}

            <form onSubmit={handleSubmitPublicFormEmail} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    value={publicFormEmail}
                    onChange={(e) => setPublicFormEmail(e.target.value)}
                    placeholder="correo@ejemplo.com"
                    className="w-full pl-10 pr-4 py-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    autoFocus
                  />
                </div>
              </div>

              {publicFormEmailError && (
                <div className="flex items-start gap-2 text-red-600 bg-red-50 p-3 rounded-xl border border-red-100">
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <span className="text-sm font-medium">{publicFormEmailError}</span>
                </div>
              )}

              {publicFormEmailInfo && (
                <div className="text-blue-700 bg-blue-50 p-3 rounded-xl border border-blue-100">
                  <span className="text-sm font-medium">{publicFormEmailInfo}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submittingPublicFormEmail}
                className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submittingPublicFormEmail ? 'Comprobando...' : 'Continuar'}
              </button>
            </form>
          </motion.div>
        </div>
      )}

      {paymentGate && (
        <PaymentFormGate
          form={paymentGate.form}
          accessPublicId={paymentGate.accessPublicId}
          nextInstallments={[...publicForms, ...restrictedForms].filter(
            (other) => other.payment_previous_form_id === paymentGate.form.id,
          )}
          onCancel={() => setPaymentGate(null)}
        />
      )}

      {dniGateForm && (
        <DniVerificationGate
          form={dniGateForm}
          onCancel={() => setDniGateForm(null)}
          onVerified={handleDniVerified}
        />
      )}

      {audienceCheckForm && (
        <PublicFormAudienceCheck
          form={audienceCheckForm}
          onCancel={() => setAudienceCheckForm(null)}
          onContinue={startPublicFormAccess}
          onEnterCode={() => {
            setAudienceCheckForm(null);
            focusPublicIdInput();
          }}
          onForgotCode={() => {
            setAudienceCheckForm(null);
            setShowPublicIdRecovery(true);
          }}
        />
      )}

      {showPublicIdRecovery && (
        <PublicIdRecoveryModal onClose={() => setShowPublicIdRecovery(false)} />
      )}

      <InscriptionAssistant
        open={assistantOpen}
        onOpenChange={setAssistantOpen}
        onAction={handleAssistantAction}
      />
    </div>
  );
}
