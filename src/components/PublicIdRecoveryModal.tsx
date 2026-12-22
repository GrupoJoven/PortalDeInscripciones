import { useState, type FormEvent } from 'react';
import { X, Mail, AlertCircle, KeyRound } from 'lucide-react';

import Modal from './ui/Modal';

type PublicIdRecoveryModalProps = {
  onClose: () => void;
};

/**
 * "No sé mi código": pide el email de contacto y, si es el de algún alumno,
 * le llegan por correo los identificadores de todos sus hijos. La respuesta
 * es siempre la misma, para no revelar qué correos están registrados.
 */
export default function PublicIdRecoveryModal({ onClose }: PublicIdRecoveryModalProps) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      setError('Escribe tu correo electrónico para continuar.');
      setInfo('');
      return;
    }

    setSubmitting(true);
    setError('');
    setInfo('');

    try {
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/recover-public-ids`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
          },
          body: JSON.stringify({ email: cleanEmail }),
        }
      );

      const result: { ok: boolean; message?: string } = await response.json();

      if (!response.ok || !result.ok) {
        setError(result.message ?? 'No hemos podido enviarte los códigos. Vuelve a intentarlo en un momento. Si sigue sin funcionar, escríbenos a grupojoven@sanpas.es.');
        return;
      }

      setInfo(result.message ?? 'Revisa tu bandeja de entrada.');
    } catch (err) {
      console.error(err);
      setError('No hemos podido enviarte los códigos. Revisa tu conexión a internet y vuelve a intentarlo. Si sigue sin funcionar, escríbenos a grupojoven@sanpas.es.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal onClose={onClose} labelledBy="public-id-recovery-title" closeOnBackdrop>
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
          aria-label="Cerrar"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="mb-6 pr-8">
          <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
            <KeyRound className="w-5 h-5" />
          </div>
          <h2 id="public-id-recovery-title" className="text-2xl font-bold text-slate-900 mb-2">
            ¿No sabes el código de tu hijo/a?
          </h2>
          <p className="text-slate-600 text-sm">
            Escribe el correo electrónico de contacto que nos diste al apuntar a tu hijo/a. Te
            enviaremos a ese correo los códigos de todos tus hijos.
          </p>
        </div>

        {info ? (
          <div className="space-y-4">
            <div role="status" className="text-sky-800 bg-sky-50 p-3 rounded-xl border border-sky-200">
              <span className="text-sm font-medium">{info}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-colors"
            >
              Entendido
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="public-id-recovery-email"
                className="block text-sm font-medium text-slate-700 mb-2"
              >
                Correo electrónico de contacto
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="public-id-recovery-email"
                  type="email"
                  autoComplete="email"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? 'public-id-recovery-error' : undefined}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="correo@ejemplo.com"
                  className="w-full pl-10 pr-4 py-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  data-autofocus
                />
              </div>
            </div>

            {error && (
              <div
                id="public-id-recovery-error"
                role="alert"
                className="flex items-start gap-2 text-red-700 bg-red-50 p-3 rounded-xl border border-red-200"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <span className="text-sm font-medium">{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting ? 'Enviando...' : 'Enviarme mis códigos'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 rounded-xl font-bold text-slate-600 hover:bg-slate-100 transition-colors"
            >
              Cancelar
            </button>
          </form>
        )}
    </Modal>
  );
}
