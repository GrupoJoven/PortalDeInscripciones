import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';

import Modal from './ui/Modal';

import type {
  DniExtractedData,
  DniSessionStatus,
  DniStartResponse,
  DniStatusResponse,
  PublicHomeForm,
} from '../types';

type DniVerificationGateProps = {
  /** En qué paso del acceso al formulario estamos (se muestra junto al título). */
  step?: { current: number; total: number };
  form: PublicHomeForm;
  onCancel: () => void;
  onVerified: (desktopToken: string, extracted: DniExtractedData | null) => void;
};

const functionsUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;

const INTERVALO_SONDEO_MS = 2500;
// Mientras nadie ha escaneado el código basta con mirar con menos frecuencia:
// pasar de "esperando" a "móvil conectado" es solo informativo. En cuanto el
// móvil se conecta se vuelve al intervalo corto.
const INTERVALO_SONDEO_ESPERA_MS = 5000;

/**
 * Marca la URL de captura para que sepa que se abre en una pestaña nueva del
 * mismo dispositivo: así, al terminar, no invita a "volver al ordenador"
 * (no lo hay) y esta pestaña, que sigue sondeando, puede continuar sola.
 */
const withSameDeviceFlag = (url: string) => {
  const [base, hash] = url.split('#');
  const separador = base.includes('?') ? '&' : '?';
  return `${base}${separador}same_device=1${hash ? `#${hash}` : ''}`;
};

const postFunction = async <T,>(name: string, body: unknown): Promise<T> => {
  const response = await fetch(`${functionsUrl}/${name}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    },
    body: JSON.stringify(body),
  });

  return (await response.json()) as T;
};

const MENSAJES_ESTADO: Record<DniSessionStatus, string> = {
  pending: 'Esperando a que escanees el código con el móvil...',
  capturing: 'Móvil conectado. Sigue las instrucciones en su pantalla.',
  front_uploaded: 'Anverso recibido. Falta la foto del reverso.',
  processing: 'Leyendo los datos del documento...',
  extracted: 'Datos leídos. Confírmalos en el móvil.',
  confirmed: 'Verificación completada.',
  failed: 'No se han podido leer los datos. Repite las fotos en el móvil.',
  expired: 'El código ha caducado.',
};

export default function DniVerificationGate({
  form,
  step,
  onCancel,
  onVerified,
}: DniVerificationGateProps) {
  const [phase, setPhase] = useState<'notice' | 'qr'>('notice');
  const [minorWithoutDni, setMinorWithoutDni] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  const [qrDataUrl, setQrDataUrl] = useState('');
  const [mobileUrl, setMobileUrl] = useState('');
  const [desktopToken, setDesktopToken] = useState('');
  const [status, setStatus] = useState<DniSessionStatus>('pending');
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [remaining, setRemaining] = useState('');

  const verifiedRef = useRef(false);
  // Copia del estado que el bucle de sondeo puede leer al momento, sin
  // esperar a que React vuelva a renderizar.
  const statusRef = useRef<DniSessionStatus>('pending');
  const onVerifiedRef = useRef(onVerified);
  onVerifiedRef.current = onVerified;

  const actualizarEstado = (nuevo: DniSessionStatus) => {
    statusRef.current = nuevo;
    setStatus(nuevo);
  };

  // --- Crear la sesión y generar el QR ------------------------------------
  const empezar = async () => {
    setStarting(true);
    setError('');

    try {
      const result = await postFunction<DniStartResponse>('dni-verification-start', {
        form_id: form.id,
        minor_without_dni: minorWithoutDni,
      });

      if (!result.ok || !result.mobile_url || !result.desktop_token) {
        setError(result.message ?? 'No se ha podido iniciar la verificación.');
        setStarting(false);
        return;
      }

      const dataUrl = await QRCode.toDataURL(result.mobile_url, {
        errorCorrectionLevel: 'M',
        margin: 1,
        width: 320,
        color: { dark: '#1e1b4b', light: '#ffffff' },
      });

      setQrDataUrl(dataUrl);
      setMobileUrl(result.mobile_url);
      setDesktopToken(result.desktop_token);
      setExpiresAt(result.expires_at ? new Date(result.expires_at).getTime() : null);
      actualizarEstado('pending');
      setPhase('qr');
    } catch (err) {
      console.error(err);
      setError('No se ha podido iniciar la verificación.');
    } finally {
      setStarting(false);
    }
  };

  // --- Sondeo del estado --------------------------------------------------
  const sondear = useCallback(async () => {
    if (!desktopToken || verifiedRef.current) return;

    try {
      const result = await postFunction<DniStatusResponse>('dni-verification-status', {
        desktop_token: desktopToken,
      });

      // La sesión ya no existe: la limpieza periódica borra las caducadas.
      if (!result.ok && result.error === 'invalid_session') {
        actualizarEstado('expired');
        return;
      }

      if (!result.ok || !result.status) return;

      actualizarEstado(result.status);

      if (result.status === 'confirmed' && !verifiedRef.current) {
        verifiedRef.current = true;
        onVerifiedRef.current(desktopToken, result.extracted ?? null);
      }
    } catch (err) {
      console.error(err);
    }
  }, [desktopToken]);

  // Cada consulta es una invocación de la Edge Function, así que solo se
  // pregunta mientras sirve de algo: se para al caducar o confirmarse, y se
  // pausa con la pestaña oculta. Al volver a ella se pregunta en el acto, así
  // que quien termina en el móvil (o en otra pestaña) no nota la pausa.
  useEffect(() => {
    if (phase !== 'qr' || !desktopToken) return;

    let temporizador: number | undefined;
    let cancelado = false;
    let enVuelo = false;

    const debeParar = () =>
      cancelado ||
      document.hidden ||
      verifiedRef.current ||
      statusRef.current === 'confirmed' ||
      statusRef.current === 'expired';

    const ciclo = async () => {
      window.clearTimeout(temporizador);
      if (enVuelo || debeParar()) return;

      enVuelo = true;
      try {
        await sondear();
      } finally {
        enVuelo = false;
      }

      if (debeParar()) return;

      temporizador = window.setTimeout(
        ciclo,
        statusRef.current === 'pending' ? INTERVALO_SONDEO_ESPERA_MS : INTERVALO_SONDEO_MS,
      );
    };

    const alCambiarVisibilidad = () => {
      if (!document.hidden) ciclo();
    };

    ciclo();
    document.addEventListener('visibilitychange', alCambiarVisibilidad);

    return () => {
      cancelado = true;
      window.clearTimeout(temporizador);
      document.removeEventListener('visibilitychange', alCambiarVisibilidad);
    };
  }, [phase, desktopToken, sondear]);

  // --- Cuenta atrás -------------------------------------------------------
  useEffect(() => {
    if (!expiresAt) return;

    const actualizar = () => {
      const restante = expiresAt - Date.now();

      if (restante <= 0) {
        setRemaining('caducado');
        actualizarEstado('expired');
        return;
      }

      const minutos = Math.floor(restante / 60000);
      const segundos = Math.floor((restante % 60000) / 1000);
      setRemaining(`${minutos}:${String(segundos).padStart(2, '0')}`);
    };

    actualizar();
    const intervalo = window.setInterval(actualizar, 1000);

    return () => window.clearInterval(intervalo);
  }, [expiresAt]);

  const caducado = status === 'expired';

  return (
    <Modal
      onClose={onCancel}
      labelledBy="dni-gate-title"
      overlayClassName="overflow-y-auto"
      panelClassName="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 p-6 relative my-8"
    >
        <button
          type="button"
          onClick={onCancel}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
          aria-label="Cerrar"
        >
          <X className="w-5 h-5" />
        </button>

        {phase === 'notice' ? (
          <>
            <div className="flex items-start gap-3 mb-5 pr-8">
              <div className="w-11 h-11 rounded-2xl bg-amber-100 flex items-center justify-center flex-shrink-0">
                <ShieldAlert className="w-6 h-6 text-amber-700" />
              </div>

              <div>
                <h2 id="dni-gate-title" className="text-2xl font-bold text-slate-900 leading-tight">
                  Este formulario requiere verificar el DNI
                </h2>
                <p className="text-sm font-semibold text-slate-600 mt-1">
                  {form.title}
                  {step && (
                    <span className="font-medium">
                      {' · '}Paso {step.current} de {step.total}
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="space-y-4 text-slate-600 mb-6">
              <p>
                Para este formulario hay que <strong>verificar el DNI de quien se inscribe</strong>,
                sea menor o mayor de edad. Si hay más solicitudes que plazas, damos prioridad a
                quienes viven en la <strong>zona pastoral de la parroquia</strong>, y el DNI nos
                sirve para comprobarlo.
              </p>

              <p className="flex items-start gap-2 text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-2xl p-3">
                <ShieldCheck className="w-4 h-4 text-slate-600 flex-shrink-0 mt-0.5" />
                <span>
                  Las fotos del DNI no se guardan: se borran en cuanto confirmas los datos o, si no
                  terminas, al día siguiente. Solo guardamos los datos leídos (DNI, nombre y
                  domicilio) para rellenar el formulario.
                </span>
              </p>
            </div>

            <label className="flex items-start gap-3 p-4 rounded-2xl border border-slate-200 bg-slate-50 cursor-pointer mb-6 hover:bg-slate-100 transition-colors">
              <input
                type="checkbox"
                checked={minorWithoutDni}
                onChange={(e) => setMinorWithoutDni(e.target.checked)}
                className="mt-0.5 w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-sm font-semibold text-slate-700">
                El menor tiene menos de 14 años y no dispone de DNI
              </span>
            </label>

            {minorWithoutDni && (
              <div className="mb-6 text-sm text-sky-800 bg-sky-50 border border-sky-200 rounded-2xl p-3">
                Verificaremos el DNI del padre, la madre o el tutor. El nombre del menor
                tendrás que escribirlo tú en el formulario.
              </div>
            )}

            {error && (
              <div className="mb-4 flex items-start gap-2 text-red-700 bg-red-50 border border-red-200 p-3 rounded-2xl">
                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <span className="text-sm font-medium">{error}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={onCancel}
                className="flex-1 px-6 py-3 text-slate-600 font-bold hover:bg-slate-100 rounded-xl transition-all"
              >
                Cancelar
              </button>

              <button
                type="button"
                onClick={empezar}
                disabled={starting}
                className="flex-1 bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {starting && <Loader2 className="w-4 h-4 animate-spin" />}
                Empezar la verificación del DNI
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="mb-5 pr-8">
              <h2 id="dni-gate-title" className="text-2xl font-bold text-slate-900 leading-tight">
                Escanea el código con el móvil
              </h2>
              <p className="text-sm font-semibold text-slate-600 mt-1">
                {form.title}
                {step && (
                  <span className="font-medium">
                    {' · '}Paso {step.current} de {step.total}
                  </span>
                )}
              </p>
              <p className="text-slate-600 text-sm mt-2">
                Abre la cámara del teléfono y apunta al código. Desde ahí harás las dos
                fotos del documento.
              </p>
            </div>

            <div className="flex flex-col items-center mb-5">
              <div
                className={`p-4 bg-white border-2 rounded-3xl transition-colors ${
                  caducado ? 'border-red-200 opacity-40' : 'border-slate-200'
                }`}
              >
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="Código QR de verificación" className="w-56 h-56" />
                ) : (
                  <div className="w-56 h-56 flex items-center justify-center">
                    <Loader2 className="w-8 h-8 text-slate-300 animate-spin" />
                  </div>
                )}
              </div>

              {remaining && !caducado && (
                <p className="text-xs text-slate-500 mt-3">
                  El código caduca en {remaining}
                </p>
              )}
            </div>

            <div
              role="status"
              className={`flex items-start gap-3 p-4 rounded-2xl border mb-5 ${
                status === 'confirmed'
                  ? 'bg-green-50 border-green-200 text-green-800'
                  : status === 'failed' || caducado
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              {status === 'confirmed' ? (
                <CheckCircle2 className="w-5 h-5 flex-shrink-0 mt-0.5" />
              ) : status === 'failed' || caducado ? (
                <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              ) : (
                <Loader2 className="w-5 h-5 flex-shrink-0 mt-0.5 animate-spin" />
              )}

              <span className="text-sm font-medium">{MENSAJES_ESTADO[status]}</span>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 mb-5">
              <div className="flex items-center gap-2 text-slate-700 mb-2">
                <Smartphone className="w-4 h-4" />
                <span className="text-sm font-bold">¿Ya estás en el móvil?</span>
              </div>

              <a
                href={withSameDeviceFlag(mobileUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-semibold text-indigo-600 hover:text-indigo-700 underline break-all"
              >
                Abre la verificación en este mismo dispositivo
              </a>

              <p className="text-xs text-slate-500 mt-2">
                Se abrirá en una pestaña nueva. No cierres esta: en cuanto termines, aquí
                continuará solo el proceso de inscripción.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={onCancel}
                className="flex-1 px-6 py-3 text-slate-600 font-bold hover:bg-slate-100 rounded-xl transition-all"
              >
                Cancelar
              </button>

              {(caducado || status === 'failed') && (
                <button
                  type="button"
                  onClick={empezar}
                  disabled={starting}
                  className="flex-1 bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-colors disabled:opacity-60"
                >
                  Generar un código nuevo
                </button>
              )}
            </div>
          </>
        )}
    </Modal>
  );
}
