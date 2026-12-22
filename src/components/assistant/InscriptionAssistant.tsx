import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, BookOpen, MessageCircleQuestion, RotateCcw, X } from 'lucide-react';

import { ASSISTANT_TREE } from './assistantTree';
import type { AssistantAction, AssistantNodeId } from './assistantTree';

type InscriptionAssistantProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAction: (action: AssistantAction) => void;
};

// Cada paso de la conversación: el nodo y, salvo en el primero, la opción
// que eligió la familia para llegar a él.
type ConversationEntry = { nodeId: AssistantNodeId; choice?: string };

const INITIAL_CONVERSATION: ConversationEntry[] = [{ nodeId: 'start' }];

/**
 * Asistente de la portada: una conversación guiada con botones (no texto
 * libre) que lleva a la familia al sitio exacto del portal. La conversación
 * se conserva al cerrar el panel, para poder volver a ella tras una acción.
 */
export default function InscriptionAssistant({
  open,
  onOpenChange,
  onAction,
}: InscriptionAssistantProps) {
  const [conversation, setConversation] = useState<ConversationEntry[]>(INITIAL_CONVERSATION);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastEntryRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  // Si el panel se cierra por una acción (p. ej. «Escribir el código»), el
  // foco lo coloca esa acción; si se cierra con la X o con Escape, vuelve al
  // botón flotante.
  const closedByActionRef = useRef(false);
  const wasOpenRef = useRef(open);
  // Hay una conversación empezada: el botón flotante invita a retomarla.
  const hasProgress = conversation.length > 1;

  useEffect(() => {
    if (open) {
      // Al abrir, el foco va al último mensaje para que se lea.
      lastEntryRef.current?.focus({ preventScroll: true });
    } else if (wasOpenRef.current && !closedByActionRef.current) {
      // El botón flotante vuelve a montarse tras la animación de salida.
      requestAnimationFrame(() => launcherRef.current?.focus());
    }

    wasOpenRef.current = open;
    closedByActionRef.current = false;
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      // Si hay una ventana modal encima, Escape es suyo.
      if (event.key !== 'Escape' || document.querySelector('[aria-modal="true"]')) return;
      onOpenChange(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onOpenChange]);

  // Se coloca al principio del último intercambio (no al final): las
  // respuestas con pasos son largas y hay que leerlas desde arriba.
  useEffect(() => {
    if (!open || !scrollRef.current || !lastEntryRef.current) return;
    scrollRef.current.scrollTo({ top: lastEntryRef.current.offsetTop - 16, behavior: 'smooth' });
  }, [conversation, open]);

  // Al elegir una opción, sus botones desaparecen: el foco pasa a la nueva
  // respuesta para que el lector de pantalla la lea entera.
  const focusNewEntryRef = useRef(false);
  useEffect(() => {
    if (!focusNewEntryRef.current) return;
    focusNewEntryRef.current = false;
    lastEntryRef.current?.focus({ preventScroll: true });
  }, [conversation]);

  const choose = (label: string, next: AssistantNodeId) => {
    focusNewEntryRef.current = true;
    setConversation((current) => [...current, { nodeId: next, choice: label }]);
  };

  const goBack = () => {
    focusNewEntryRef.current = true;
    setConversation((current) => (current.length > 1 ? current.slice(0, -1) : current));
  };

  const restart = () => {
    focusNewEntryRef.current = true;
    setConversation(INITIAL_CONVERSATION);
  };

  const runAction = (action: AssistantAction) => {
    // La guía se abre en otra pestaña: el panel puede quedarse abierto.
    if (action !== 'guide') {
      closedByActionRef.current = true;
      onOpenChange(false);
    }
    onAction(action);
  };

  return (
    <>
      <AnimatePresence>
        {!open && (
          <motion.button
            ref={launcherRef}
            type="button"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            onClick={() => onOpenChange(true)}
            className="fixed bottom-4 right-4 z-40 flex items-center gap-2 bg-indigo-600 text-white pl-4 pr-5 py-3 rounded-full font-bold shadow-lg shadow-indigo-200 hover:bg-indigo-700 transition-colors"
          >
            <MessageCircleQuestion className="w-5 h-5" />
            {hasProgress ? 'Ver los pasos' : '¿Te ayudamos?'}
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            role="dialog"
            aria-labelledby="assistant-title"
            className="fixed bottom-4 right-4 z-40 w-[min(26rem,calc(100vw-2rem))] h-[min(40rem,calc(100dvh-6rem))] bg-white rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
          >
            <div className="flex items-center gap-3 px-5 py-4 bg-indigo-600 text-white">
              <MessageCircleQuestion className="w-6 h-6 flex-shrink-0" />
              <div className="min-w-0 flex-1">
                <h2 id="assistant-title" className="font-bold leading-tight">Asistente de inscripción</h2>
                <p className="text-xs text-indigo-100">Te guiamos paso a paso</p>
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-indigo-100 hover:text-white"
                aria-label="Cerrar el asistente"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div ref={scrollRef} className="relative flex-1 overflow-y-auto px-4 py-5 space-y-4 bg-slate-50">
              {conversation.map((entry, index) => {
                const node = ASSISTANT_TREE[entry.nodeId];
                const isCurrent = index === conversation.length - 1;

                return (
                  <div
                    key={`${entry.nodeId}-${index}`}
                    ref={isCurrent ? lastEntryRef : undefined}
                    tabIndex={isCurrent ? -1 : undefined}
                    className="space-y-4 rounded-2xl outline-none"
                  >
                    {entry.choice && (
                      <div className="flex justify-end">
                        <p className="max-w-[85%] bg-indigo-600 text-white text-sm font-medium px-4 py-2.5 rounded-2xl rounded-br-md">
                          {entry.choice}
                        </p>
                      </div>
                    )}

                    <div className="max-w-[92%] bg-white border border-slate-200 text-slate-700 text-sm px-4 py-3 rounded-2xl rounded-bl-md space-y-2">
                      {node.message.map((paragraph) => (
                        <p key={paragraph}>{paragraph}</p>
                      ))}

                      {node.steps && (
                        <ol className="space-y-2 pt-1">
                          {node.steps.map((step, stepIndex) => (
                            <li key={step} className="flex gap-2.5">
                              <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                                {stepIndex + 1}
                              </span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>
                      )}

                      {node.notes?.map((note) => (
                        <p
                          key={note}
                          className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                        >
                          {note}
                        </p>
                      ))}
                    </div>

                    {isCurrent && (node.actions || node.options) && (
                      <div className="space-y-2">
                        {node.actions?.map((action) => (
                          <button
                            key={action.label}
                            type="button"
                            onClick={() => runAction(action.action)}
                            className="w-full bg-indigo-600 text-white text-sm font-bold px-4 py-2.5 rounded-xl hover:bg-indigo-700 transition-colors"
                          >
                            {action.label}
                          </button>
                        ))}

                        {node.options?.map((option) => (
                          <button
                            key={option.label}
                            type="button"
                            onClick={() => choose(option.label, option.next)}
                            className="w-full text-left bg-white text-indigo-700 text-sm font-semibold px-4 py-2.5 rounded-xl border border-indigo-200 hover:bg-indigo-50 transition-colors"
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-1 px-3 py-2 border-t border-slate-200 bg-white text-sm">
              <button
                type="button"
                onClick={goBack}
                disabled={conversation.length === 1}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent"
              >
                <ArrowLeft className="w-4 h-4" />
                Atrás
              </button>
              <button
                type="button"
                onClick={restart}
                disabled={conversation.length === 1}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent"
              >
                <RotateCcw className="w-4 h-4" />
                Inicio
              </button>
              <button
                type="button"
                onClick={() => runAction('guide')}
                className="ml-auto flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold text-indigo-600 hover:bg-indigo-50"
              >
                <BookOpen className="w-4 h-4" />
                Guía
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
