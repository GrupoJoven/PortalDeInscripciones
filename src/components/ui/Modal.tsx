import { useEffect, useRef, type ReactNode } from 'react';
import { motion } from 'motion/react';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type ModalProps = {
  /** Se llama al pulsar Escape. Debe hacer lo mismo que el botón de cerrar. */
  onClose: () => void;
  /** id del título del diálogo, para que el lector de pantalla lo anuncie. */
  labelledBy: string;
  children: ReactNode;
  /** Clases del panel blanco (ancho, padding...). */
  panelClassName?: string;
  /** Clases extra de la capa oscura (por ejemplo, overflow-y-auto). */
  overlayClassName?: string;
  /** Cerrar también al pulsar fuera del panel. Solo donde no se pierde nada. */
  closeOnBackdrop?: boolean;
};

/**
 * Ventana modal accesible de la portada: se anuncia como diálogo, se cierra
 * con Escape, mantiene el foco dentro mientras está abierta, bloquea el
 * desplazamiento de la página y, al cerrarse, devuelve el foco a donde estaba.
 */
export default function Modal({
  onClose,
  labelledBy,
  children,
  panelClassName = 'w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 p-6 relative',
  overlayClassName = '',
  closeOnBackdrop = false,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Se guarda en el primer render, antes de que un campo con autoFocus del
  // propio diálogo se quede con el foco.
  const previouslyFocusedRef = useRef<HTMLElement | null>(
    typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null,
  );

  useEffect(() => {
    const panel = panelRef.current;

    // Si este diálogo sustituye a otro (p. ej. la pregunta previa da paso al
    // del correo), el botón que lo abrió ya no existe; para entonces el
    // diálogo anterior ha devuelto el foco a su origen, que es donde se volverá.
    let previouslyFocused = previouslyFocusedRef.current;
    if (!previouslyFocused || !document.contains(previouslyFocused)) {
      const active = document.activeElement as HTMLElement | null;
      previouslyFocused = active && active !== document.body && !panel?.contains(active) ? active : null;
    }

    // El campo marcado con data-autofocus recibe el foco; si no hay ninguno,
    // se enfoca el panel para que se lea su título.
    if (panel && !panel.contains(document.activeElement)) {
      const initial = panel.querySelector<HTMLElement>('[data-autofocus]');
      (initial ?? panel).focus({ preventScroll: true });
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab' || !panel) return;

      const focusable: HTMLElement[] = Array.from<HTMLElement>(
        panel.querySelectorAll<HTMLElement>(FOCUSABLE),
      ).filter((element) => element.offsetParent !== null || element === document.activeElement);

      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      } else if (!panel.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;

      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <div
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onCloseRef.current();
      }}
      className={`fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[4px] flex items-center justify-center p-4 ${overlayClassName}`}
    >
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className={`${panelClassName} outline-none`}
      >
        {children}
      </motion.div>
    </div>
  );
}
