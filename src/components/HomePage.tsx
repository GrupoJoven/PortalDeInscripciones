import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { X, Mail, Lock, AlertCircle, ShieldCheck, UserRound, Globe, BookOpen, Calculator, CirclePlay, MessageCircleQuestion, KeyRound, UserPlus, ChevronDown, RefreshCw, CircleCheck } from 'lucide-react';

import { supabase } from '../lib/supabaseClient';
import { isFormCurrentlyOpen } from '../types';
import FormsSection from './FormsSection';
import DniVerificationGate from './DniVerificationGate';
import PaymentFormGate from './PaymentFormGate';
import PublicIdRecoveryModal from './PublicIdRecoveryModal';
import PublicFormAudienceCheck from './PublicFormAudienceCheck';
import InscriptionAssistant from './assistant/InscriptionAssistant';
import Modal from './ui/Modal';
import type { AssistantAction } from './assistant/assistantTree';
import { tutorialPath } from '../lib/tutorials';

import type {
  PublicHomeForm,
  PublicFormsResponse,
  StartPublicFormEmailAccessResponse,
  DniExtractedData,
} from '../types';

const PORTAL_GUIDE_URL = 'https://sanpas.es/wp-content/uploads/2026/10/GUIA-INSCRIPCIONES.pdf';

/**
 * Último código verificado en esta pestaña. Se guarda en sessionStorage para
 * que al recargar o al volver de otra página no haya que escribirlo otra vez;
 * se olvida al cerrar la pestaña.
 */
const REMEMBERED_CODE_KEY = 'portal-inscripciones:codigo-verificado';

const readRememberedCode = () => {
  try {
    return sessionStorage.getItem(REMEMBERED_CODE_KEY) ?? '';
  } catch {
    return '';
  }
};

const rememberCode = (code: string) => {
  try {
    if (code) sessionStorage.setItem(REMEMBERED_CODE_KEY, code);
    else sessionStorage.removeItem(REMEMBERED_CODE_KEY);
  } catch {
    // Sin almacenamiento (modo privado estricto): simplemente no se recuerda.
  }
};

/** El código sin espacios a los lados y en mayúsculas (al copiarlo y pegarlo suelen colarse). */
const normalizeCode = (value: string) => value.trim().toUpperCase();

/**
 * Pasos de un formulario público de inscripción: la pregunta previa, la
 * verificación del DNI si la pide y el correo de contacto.
 */
const publicFormStepTotal = (form: PublicHomeForm) => (form.dni_verification_enabled ? 3 : 2);

/**
 * Las dos puertas de la portada: quien tiene el código SANP- de su hijo/a
 * (Preconfirmación y Confirmación) y quien no lo tiene (nuevos, Comunión y
 * Postcomunión), que va a los formularios públicos.
 */
type HomeDoor = 'code' | 'public';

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
  const [publicFormsError, setPublicFormsError] = useState('');
  const [checkingAccess, setCheckingAccess] = useState(false);
  const [error, setError] = useState('');
  // El código no existe: se ofrece recibirlo por correo.
  const [codeNotFound, setCodeNotFound] = useState(false);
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
  const codePanelRef = useRef<HTMLDivElement>(null);
  const myFormsRef = useRef<HTMLDivElement>(null);
  // Tras pulsar «Verificar», se lleva la vista a «Tus formularios».
  const scrollToMyFormsRef = useRef(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const navigate = useNavigate();

  const [door, setDoor] = useState<HomeDoor | null>(null);
  // Qué hacer cuando se haya pintado el panel de la puerta recién abierta
  // (escribir el código o ir a los formularios públicos).
  const pendingDoorActionRef = useRef<{ target: HomeDoor; mode: 'go' | 'reveal' } | null>(null);

  /** Hace visible el panel recién abierto sin mover el foco. */
  const revealDoorPanel = (target: HomeDoor) => {
    const panel = target === 'code' ? codePanelRef.current : publicFormsSectionRef.current;
    panel?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const runDoorAction = (target: HomeDoor) => {
    if (target === 'code') {
      publicIdInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      publicIdInputRef.current?.focus({ preventScroll: true });
      return;
    }

    publicFormsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  /** Abre una puerta y, una vez pintado su panel, lleva al usuario a él. */
  const goToDoor = (target: HomeDoor) => {
    if (door === target) {
      runDoorAction(target);
      return;
    }

    pendingDoorActionRef.current = { target, mode: 'go' };
    setDoor(target);
  };

  useEffect(() => {
    const pending = pendingDoorActionRef.current;
    if (!pending || pending.target !== door) return;

    pendingDoorActionRef.current = null;
    if (pending.mode === 'go') {
      runDoorAction(pending.target);
    } else {
      revealDoorPanel(pending.target);
    }
  }, [door]);

  /** Pulsar una puerta: la abre (o la cierra si ya estaba abierta). */
  const handleDoorClick = (target: HomeDoor) => {
    if (door === target) {
      setDoor(null);
      return;
    }

    pendingDoorActionRef.current = { target, mode: 'reveal' };
    setDoor(target);
  };

  const focusPublicIdInput = () => goToDoor('code');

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
        goToDoor('public');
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
      setPublicFormEmailError('Escribe tu correo electrónico para continuar.');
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
          result.message ?? 'No hemos podido abrir el formulario. Vuelve a intentarlo en un momento. Si sigue sin funcionar, escríbenos a grupojoven@sanpas.es.'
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

      setPublicFormEmailError('No hemos podido abrir el formulario. Vuelve a intentarlo en un momento. Si sigue sin funcionar, escríbenos a grupojoven@sanpas.es.');
      setSubmittingPublicFormEmail(false);
    } catch (error) {
      console.error(error);
      setPublicFormEmailError('No hemos podido abrir el formulario. Revisa tu conexión a internet y vuelve a intentarlo. Si sigue sin funcionar, escríbenos a grupojoven@sanpas.es.');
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
    setPublicFormsError('');

    const { data, error } = await supabase
      .from('registration_forms')
      .select('id, title, description, url, circular_url, authorization_url, active, open_date, close_date, access_type, dni_verification_enabled, form_type, payment_activities, payment_previous_form_id, payment_previous_activities')
      .eq('access_type', 'public')
      .eq('active', true)
      .order('created_at', { ascending: false });

    if (error) {
      console.error(error);
      setPublicFormsError('Error al cargar los formularios públicos.');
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
    const paramPublicId = normalizeCode(searchParams.get('public_id') ?? '');
    const autoCheck = searchParams.get('auto_check') === '1';

    if (!paramPublicId) {
      const remembered = readRememberedCode();
      if (remembered) {
        setPublicId(remembered);
        setDoor('code');
        checkAccessByPublicId(remembered);
      }
      return;
    }

    setPublicId(paramPublicId);
    setDoor('code');

    if (autoCheck) {
      checkAccessByPublicId(paramPublicId);
    }
  }, [searchParams]);

  const checkAccessByPublicId = async (rawPublicId: string) => {
    const cleanPublicId = normalizeCode(rawPublicId);

    setVerifiedPublicId('');

    if (!cleanPublicId) {
      setRestrictedForms([]);
      setAccessVerified(false);
      setError('');
      setCodeNotFound(false);
      setInfoMessage('');
      return;
    }

    setCheckingAccess(true);
    setError('');
    setCodeNotFound(false);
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
        setError('No hemos podido comprobar el código ahora mismo. Espera un momento y pulsa «Verificar» otra vez. Si sigue sin funcionar, escríbenos a grupojoven@sanpas.es.');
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
        rememberCode('');
        setError(`No encontramos el código ${cleanPublicId}. Revisa que esté bien escrito: tiene la forma SANP-XXXX-XXX.`);
        setCodeNotFound(true);
        setCheckingAccess(false);
        return;
      }

      const normalizedRestricted = (result.forms ?? []).filter(
        (form) => !isFormClosed(form)
      );

      setRestrictedForms(normalizedRestricted);
      setVerifiedPublicId(cleanPublicId);
      rememberCode(cleanPublicId);
      setAccessVerified(true);
      setCheckingAccess(false);
    } catch (err) {
      console.error(err);
      setError('No hemos podido comprobar el código. Revisa tu conexión a internet y pulsa «Verificar» otra vez. Si sigue sin funcionar, escríbenos a grupojoven@sanpas.es.');
      setRestrictedForms([]);
      setAccessVerified(false);
      setCheckingAccess(false);
    }
  };

  /** Deja el campo listo para el código de otro hijo/a. */
  const startAnotherCode = () => {
    setPublicId('');
    setVerifiedPublicId('');
    setRestrictedForms([]);
    setAccessVerified(false);
    setError('');
    setCodeNotFound(false);
    setInfoMessage('');
    rememberCode('');
    requestAnimationFrame(() => runDoorAction('code'));
  };

  const handleCheckAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    scrollToMyFormsRef.current = true;
    await checkAccessByPublicId(publicId);
  };

  const splitByAvailability = (forms: PublicHomeForm[]) => ({
    available: forms.filter((form) => !isFormUpcoming(form) && isFormCurrentlyOpen(form)),
    upcoming: forms.filter((form) => isFormUpcoming(form)),
  });

  const myForms = splitByAvailability(restrictedForms);
  const openForms = splitByAvailability(publicForms);

  // Si se edita el código después de verificarlo, la lista que se ve sería la
  // de otro hijo/a: se oculta hasta que se vuelva a pulsar «Verificar».
  const codeChangedSinceCheck =
    accessVerified && normalizeCode(publicId) !== verifiedPublicId;
  const showMyForms = accessVerified && !codeChangedSinceCheck;
  const myFormsCount = myForms.available.length + myForms.upcoming.length;

  // Texto que anuncia el lector de pantalla mientras se comprueba el código.
  const codeCheckStatus = checkingAccess
    ? 'Comprobando el código…'
    : showMyForms
      ? myFormsCount === 1
        ? `Código ${verifiedPublicId} verificado: tiene 1 formulario.`
        : `Código ${verifiedPublicId} verificado: tiene ${myFormsCount} formularios.`
      : '';

  useEffect(() => {
    if (!showMyForms || !scrollToMyFormsRef.current) return;

    scrollToMyFormsRef.current = false;
    myFormsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [showMyForms, verifiedPublicId]);

  return (
    <div className="max-w-5xl mx-auto px-6 pt-8 pb-12 sm:pt-12">
      <header className="text-center">
        <motion.img
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          src="https://pqycvrpdyebshkfaxzmi.supabase.co/storage/v1/object/public/public_media/logo-limpio-normal-1-removebg-preview.png"
          alt="Logo Grupo Joven"
          className="mx-auto h-12 sm:h-16 w-auto object-contain"
        />

        <motion.h1
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-4 text-3xl sm:text-5xl font-extrabold text-slate-900 tracking-tight text-balance"
        >
          Inscribe a tu hijo/a en las actividades del Grupo Joven
        </motion.h1>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.15 }}
          className="mt-3 sm:mt-4 text-lg sm:text-xl text-slate-600 max-w-2xl mx-auto leading-relaxed"
        >
          Para empezar, dinos en qué caso está tu hijo/a.
        </motion.p>
      </header>

      <div
        role="group"
        aria-label="¿En qué caso está tu hijo/a?"
        className="mt-6 sm:mt-12 max-w-3xl mx-auto grid gap-3 sm:gap-5 sm:grid-cols-2"
      >
        {([
          {
            id: 'code' as const,
            icon: KeyRound,
            title: (
              <>
                Tengo el <span className="whitespace-nowrap">código SANP-</span> de mi hijo/a
              </>
            ),
            detail: 'Para Preconfirmación y Confirmación.',
            action: 'Escribir el código',
            panelId: 'puerta-codigo',
          },
          {
            id: 'public' as const,
            icon: UserPlus,
            title: 'Mi hijo/a es nuevo/a, es de Comunión o es de Postcomunión',
            detail: 'Por eso no tengo código.',
            action: 'Ver los formularios públicos',
            panelId: 'puerta-publicos',
          },
        ]).map(({ id, icon: DoorIcon, title, detail, action, panelId }) => {
          const selected = door === id;

          return (
            <button
              key={id}
              type="button"
              onClick={() => handleDoorClick(id)}
              aria-expanded={selected}
              aria-controls={panelId}
              className={`group flex w-full gap-4 rounded-3xl border-2 p-5 sm:flex-col sm:gap-5 sm:p-7 text-left transition-[background-color,border-color,box-shadow] duration-200 outline-none focus-visible:ring-4 focus-visible:ring-indigo-200 focus-visible:ring-offset-2 ${
                selected
                  ? 'border-indigo-600 bg-indigo-600 text-white shadow-lg shadow-indigo-200'
                  : 'border-slate-200 bg-white text-slate-900 shadow-sm hover:border-indigo-300 hover:shadow-md'
              }`}
            >
              {/* La puerta elegida se enciende en Índigo confianza: es la decisión
                  que ordena el resto de la portada. */}
              <span
                className={`flex h-12 w-12 sm:h-14 sm:w-14 flex-shrink-0 items-center justify-center rounded-2xl transition-colors ${
                  selected ? 'bg-white text-indigo-700' : 'bg-indigo-600 text-white'
                }`}
              >
                <DoorIcon className="h-6 w-6" />
              </span>

              <span className="flex min-w-0 flex-1 flex-col">
                <span className="block text-xl sm:text-2xl font-extrabold leading-tight tracking-tight text-balance">
                  {title}
                </span>
                <span
                  className={`mt-2 block text-sm sm:text-base ${selected ? 'text-indigo-100' : 'text-slate-600'}`}
                >
                  {detail}
                </span>

                <span
                  className={`mt-4 sm:mt-auto sm:pt-6 flex items-center justify-between gap-3 text-sm sm:text-base font-bold ${
                    selected ? 'text-white' : 'text-indigo-700'
                  }`}
                >
                  {action}
                  <ChevronDown
                    className={`h-5 w-5 flex-shrink-0 transition-transform duration-200 ${
                      selected ? 'rotate-180' : 'group-hover:translate-y-0.5'
                    }`}
                  />
                </span>
              </span>
            </button>
          );
        })}
      </div>


      {door === 'code' && (
        <motion.div
          key="puerta-codigo"
          id="puerta-codigo"
          ref={codePanelRef}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="mt-8 sm:mt-10 scroll-mt-28"
        >
          <div className="max-w-md mx-auto">
            <form onSubmit={handleCheckAccess}>
              <label htmlFor="public-id" className="block text-sm font-bold text-slate-700 mb-2">
                Código de tu hijo/a
              </label>

              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  {/* El candado se abre en un check cuando el código es bueno:
                      la ventanilla confirma que ha reconocido a la familia. */}
                  {showMyForms ? (
                    <motion.span
                      key="verified"
                      initial={{ scale: 0.4, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 520, damping: 22 }}
                      className="flex"
                    >
                      <CircleCheck className="h-5 w-5 text-green-700" aria-hidden="true" />
                    </motion.span>
                  ) : (
                    <Lock className="h-5 w-5 text-slate-400 group-focus-within:text-indigo-500 transition-colors" />
                  )}
                </div>

                <input
                  id="public-id"
                  ref={publicIdInputRef}
                  type="text"
                  value={publicId}
                  onChange={(e) => setPublicId(e.target.value.toUpperCase())}
                  placeholder="SANP-XXXX-XXX"
                  maxLength={20}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={
                    error ? 'public-id-error' : codeChangedSinceCheck ? 'public-id-changed' : undefined
                  }
                  className={`block w-full pl-12 pr-28 py-4 bg-white border rounded-2xl ${showMyForms ? 'border-green-600' : 'border-slate-200'} focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all text-lg shadow-sm placeholder:text-slate-500`}
                />

                <button
                  type="submit"
                  disabled={checkingAccess}
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-h-10 px-4 py-2 bg-indigo-600 text-white rounded-lg font-semibold text-sm hover:bg-indigo-700 transition-colors disabled:opacity-50"
                >
                  {checkingAccess ? 'Verificando...' : 'Verificar'}
                </button>
              </div>
            </form>

            <div className="mt-2 text-center">
              <button
                type="button"
                onClick={() => setShowPublicIdRecovery(true)}
                className="min-h-11 text-sm font-semibold text-indigo-600 hover:text-indigo-700 underline-offset-4 hover:underline"
              >
                ¿No sabes el código de tu hijo/a?
              </button>
            </div>

            {error && (
              <motion.div
                id="public-id-error"
                role="alert"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-2 flex items-start gap-2 text-red-700 bg-red-50 p-3 rounded-xl border border-red-200"
              >
                <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                <div className="text-sm font-medium">
                  <p>{error}</p>
                  {codeNotFound && (
                    <button
                      type="button"
                      onClick={() => setShowPublicIdRecovery(true)}
                      className="mt-2 min-h-11 font-semibold text-red-700 underline underline-offset-4 hover:text-red-800"
                    >
                      Recibir el código por correo
                    </button>
                  )}
                </div>
              </motion.div>
            )}

            {infoMessage && (
              <motion.div
                role="status"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-2 text-sky-800 bg-sky-50 p-3 rounded-xl border border-sky-200"
              >
                <span className="text-sm font-medium">{infoMessage}</span>
              </motion.div>
            )}

            {codeChangedSinceCheck && !checkingAccess && (
              <p
                id="public-id-changed"
                role="status"
                className="mt-2 text-sm font-medium text-slate-700 bg-slate-100 p-3 rounded-xl"
              >
                Has cambiado el código. Pulsa «Verificar» para ver los formularios de este código.
              </p>
            )}

            <p role="status" className="sr-only">
              {codeCheckStatus}
            </p>
          </div>

          {showMyForms && (
            <div ref={myFormsRef} className="mt-12 scroll-mt-24">
              <FormsSection
                title="Tus formularios"
                description={`Formularios del código ${verifiedPublicId}. Se abrirán con sus datos ya rellenados.`}
                notice={
                  <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5">
                    <AlertCircle className="w-4 h-4 text-amber-700 flex-shrink-0 mt-0.5" />
                    <p className="text-sm font-semibold text-amber-800">
                      No cambies ninguno de los datos que vienen rellenados, ni siquiera el email:
                      si cambias alguno, la inscripción se borra. Si algún dato está mal, avisa a
                      su catequista o escribe a grupojoven@sanpas.es.
                    </p>
                  </div>
                }
                icon={UserRound}
                availableForms={myForms.available}
                upcomingForms={myForms.upcoming}
                emptyMessage={
                  <>
                    <p className="font-semibold text-slate-700">
                      Ahora mismo no hay ninguna actividad abierta para este código.
                    </p>
                    <p className="mt-2 text-sm">
                      Cuando abra una, aparecerá aquí y podrás entrar con el mismo código. Si
                      esperabas alguna, pregunta a su catequista o escribe a grupojoven@sanpas.es.
                    </p>
                  </>
                }
                onAccessClick={handleRestrictedFormAccessClick}
              />

              {/* Muchas familias tienen más de un hijo en el Grupo Joven, y cada
                  uno tiene su propio código. */}
              <div className="mt-10 flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5">
                <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <UserPlus className="h-5 w-5" />
                </span>
                <p className="flex-1 text-slate-700">
                  <span className="font-bold text-slate-900">¿Tienes otro hijo/a en Preconfirmación o Confirmación?</span>{' '}
                  Cada uno tiene su propio código.
                </p>
                <button
                  type="button"
                  onClick={startAnotherCode}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-indigo-200 px-4 text-sm font-bold text-indigo-700 hover:border-indigo-400 hover:bg-indigo-50 transition-colors"
                >
                  Escribir otro código
                </button>
              </div>
            </div>
          )}
        </motion.div>
      )}

      {door === 'public' && (
        <motion.div
          key="puerta-publicos"
          id="puerta-publicos"
          ref={publicFormsSectionRef}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="mt-10 sm:mt-12 scroll-mt-28"
        >
          {publicFormsError && !loadingPublic ? (
            <section>
              <div className="flex items-center gap-3 mb-6">
                <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center flex-shrink-0">
                  <Globe className="w-5 h-5" />
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                  Formularios públicos
                </h2>
              </div>

              <div role="alert" className="flex flex-col sm:flex-row sm:items-center gap-3 text-red-700 bg-red-50 p-4 rounded-2xl border border-red-200">
                <div className="flex items-center gap-2 flex-1">
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  <span className="text-sm font-medium">{publicFormsError}</span>
                </div>
                <button
                  type="button"
                  onClick={loadPublicForms}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-red-700 border border-red-200 hover:bg-red-100 transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                  Reintentar
                </button>
              </div>
            </section>
          ) : (
            <FormsSection
              title="Formularios públicos"
              description="Para niños/as nuevos, de Comunión o de Postcomunión. No necesitas código."
              icon={Globe}
              availableForms={openForms.available}
              upcomingForms={openForms.upcoming}
              emptyMessage={
                <>
                  <p className="font-semibold text-slate-700">
                    Ahora mismo no hay ninguna inscripción abierta.
                  </p>
                  <p className="mt-2 text-sm">
                    Cuando abramos una para niños/as nuevos, de Comunión o de Postcomunión,
                    aparecerá aquí. Si tienes alguna duda, escríbenos a grupojoven@sanpas.es.
                  </p>
                </>
              }
              loading={loadingPublic}
              onAccessClick={handleFormAccessClick}
            />
          )}
        </motion.div>
      )}

      <nav
        aria-label="Ayuda"
        className="mt-12 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm"
      >
        <button
          type="button"
          onClick={() => setAssistantOpen(true)}
          className="inline-flex min-h-11 items-center gap-2 font-bold text-indigo-700 hover:text-indigo-800 underline-offset-4 hover:underline"
        >
          <MessageCircleQuestion className="w-4 h-4 flex-shrink-0" />
          Te ayudamos paso a paso
        </button>
        <Link
          to="/tutoriales"
          className="inline-flex min-h-11 items-center gap-2 font-bold text-indigo-700 hover:text-indigo-800 underline-offset-4 hover:underline"
        >
          <CirclePlay className="w-4 h-4 flex-shrink-0" />
          Vídeos tutoriales
        </Link>
        <a
          href={PORTAL_GUIDE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-2 font-bold text-indigo-700 hover:text-indigo-800 underline-offset-4 hover:underline"
        >
          <BookOpen className="w-4 h-4 flex-shrink-0" />
          Guía del portal (PDF)
          <span className="sr-only">, se abre en otra pestaña</span>
        </a>
        <Link
          to="/calculadora-pagos"
          className="inline-flex min-h-11 items-center gap-2 font-bold text-emerald-700 hover:text-emerald-800 underline-offset-4 hover:underline"
        >
          <Calculator className="w-4 h-4 flex-shrink-0" />
          Calculadora de pagos
        </Link>
      </nav>

      {selectedPublicForm && (
        <Modal onClose={closePublicFormAccessModal} labelledBy="public-form-email-title" closeOnBackdrop>
            <button
              type="button"
              onClick={closePublicFormAccessModal}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
              aria-label="Cerrar"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="mb-6 pr-8">
              <h2 id="public-form-email-title" className="text-2xl font-bold text-slate-900 mb-2">
                Tu correo de contacto
              </h2>
              <p className="text-sm font-semibold text-slate-800">
                {selectedPublicForm.title}
                <span className="font-medium text-slate-600">
                  {' · '}Paso {publicFormStepTotal(selectedPublicForm)} de{' '}
                  {publicFormStepTotal(selectedPublicForm)}
                </span>
              </p>
              <p className="text-slate-600 text-sm mt-2">
                Es el correo que usaremos para comunicarnos contigo, y aparecerá ya puesto en el
                formulario.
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
                <label htmlFor="public-form-email" className="block text-sm font-medium text-slate-700 mb-2">
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    id="public-form-email"
                    type="email"
                    autoComplete="email"
                    aria-invalid={publicFormEmailError ? true : undefined}
                    aria-describedby={publicFormEmailError ? 'public-form-email-error' : undefined}
                    value={publicFormEmail}
                    onChange={(e) => setPublicFormEmail(e.target.value)}
                    placeholder="correo@ejemplo.com"
                    className="w-full pl-10 pr-4 py-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    data-autofocus
                  />
                </div>
              </div>

              {publicFormEmailError && (
                <div id="public-form-email-error" role="alert" className="flex items-start gap-2 text-red-700 bg-red-50 p-3 rounded-xl border border-red-200">
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <span className="text-sm font-medium">{publicFormEmailError}</span>
                </div>
              )}

              {publicFormEmailInfo && (
                <div role="status" className="text-sky-800 bg-sky-50 p-3 rounded-xl border border-sky-200">
                  <p className="text-sm font-medium">{publicFormEmailInfo}</p>
                  <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
                    <li>
                      Abre el correo de no-reply@sanpas.es. Si no lo ves, mira en la carpeta de
                      spam.
                    </li>
                    <li>Pulsa «Verificar correo»: el formulario se abrirá en otra pestaña.</li>
                    <li>
                      Si no te llega, espera unos minutos y pulsa «Continuar» otra vez: te lo
                      enviaremos de nuevo.
                    </li>
                  </ol>
                </div>
              )}

              <button
                type="submit"
                disabled={submittingPublicFormEmail}
                className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submittingPublicFormEmail ? 'Comprobando...' : 'Continuar'}
              </button>
              <button
                type="button"
                onClick={closePublicFormAccessModal}
                className="w-full py-3 rounded-xl font-bold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancelar
              </button>
            </form>
        </Modal>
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
          step={{ current: 2, total: publicFormStepTotal(dniGateForm) }}
          onCancel={() => setDniGateForm(null)}
          onVerified={handleDniVerified}
        />
      )}

      {audienceCheckForm && (
        <PublicFormAudienceCheck
          form={audienceCheckForm}
          step={{ current: 1, total: publicFormStepTotal(audienceCheckForm) }}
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
