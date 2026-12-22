import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Backpack, CalendarCheck, ChevronDown, CirclePlay, Receipt, Shapes, Tent } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { TUTORIAL_CATEGORIES } from '../lib/tutorials';
import type { TutorialCategoryId } from '../lib/tutorials';
import PageHeader from '../layout/PageHeader';

const CATEGORY_ICONS: Record<TutorialCategoryId, LucideIcon> = {
  'inicio-curso': CalendarCheck,
  acampadas: Tent,
  'campamento-camino': Backpack,
  pagos: Receipt,
  otros: Shapes,
};

/**
 * Vídeos tutoriales para rellenar los formularios. Primero se elige una
 * sección (?seccion=<id>) y dentro se despliega un vídeo (?video=<id>). El
 * asistente enlaza directamente al vídeo: se abre su sección con él
 * desplegado.
 */
export default function TutorialsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const requestedVideo = searchParams.get('video');
  const videoCategory = TUTORIAL_CATEGORIES.find((category) =>
    category.tutorials.some((tutorial) => tutorial.id === requestedVideo),
  );
  const selectedCategory =
    videoCategory ?? TUTORIAL_CATEGORIES.find((category) => category.id === searchParams.get('seccion'));
  const openVideoId = videoCategory ? requestedVideo : null;

  const listRef = useRef<HTMLDivElement>(null);
  const openVideoRef = useRef<HTMLElement>(null);

  // Al desplegar un vídeo (o llegar desde el asistente) se baja hasta él; al
  // elegir sección sin vídeo, hasta su lista.
  useEffect(() => {
    if (openVideoId) openVideoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [openVideoId]);

  useEffect(() => {
    if (selectedCategory && !openVideoId) {
      listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [selectedCategory?.id]);

  const selectCategory = (id: TutorialCategoryId) => setSearchParams({ seccion: id });

  const toggleVideo = (categoryId: TutorialCategoryId, videoId: string) =>
    setSearchParams(videoId === openVideoId ? { seccion: categoryId } : { video: videoId }, {
      replace: true,
    });

  return (
    <div>
      <PageHeader title="Tutoriales" icon={CirclePlay}>
        <p>
          Vídeos que te enseñan, paso a paso, cómo entrar en los formularios y rellenarlos. Elige qué
          formulario quieres hacer.
        </p>
      </PageHeader>

      <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-6 sm:pt-12">
      <div className="grid gap-3 sm:grid-cols-2">
        {TUTORIAL_CATEGORIES.map((category) => {
          const Icon = CATEGORY_ICONS[category.id];
          const isSelected = category.id === selectedCategory?.id;
          const count = category.tutorials.length;

          return (
            <button
              key={category.id}
              type="button"
              onClick={() => selectCategory(category.id)}
              aria-pressed={isSelected}
              className={`sm:odd:last:col-span-2 flex items-start gap-4 text-left p-4 sm:p-5 rounded-xl border-2 border-slate-900 text-slate-900 transition-colors ${
                isSelected
                  ? 'bg-luz'
                  : 'bg-white hover:bg-luz-suave'
              }`}
            >
              <Icon
                className={`h-9 w-9 flex-shrink-0 ${isSelected ? 'text-slate-900' : 'text-indigo-600'}`}
                strokeWidth={1.75}
              />
              <span className="min-w-0">
                <span className="block font-titulo text-xl font-bold leading-tight">{category.title}</span>
                <span className={`block mt-1 ${isSelected ? 'text-slate-900' : 'text-slate-700'}`}>
                  {category.description}
                </span>
                <span className={`block text-sm font-bold mt-2 ${isSelected ? 'text-slate-900' : 'text-indigo-700'}`}>
                  {count === 1 ? '1 vídeo' : `${count} vídeos`}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      </div>

      {selectedCategory ? (
        <div ref={listRef} className="scroll-mt-20 mt-10 bg-luz-suave px-4 py-10 sm:px-6 sm:py-12">
          <div className="mx-auto max-w-[45rem]">
          <h2 className="text-3xl font-extrabold text-slate-900 mb-5">{selectedCategory.title}</h2>

          <div className="space-y-3">
            {selectedCategory.tutorials.map((tutorial) => {
              const isOpen = tutorial.id === openVideoId;

              return (
                <section
                  key={tutorial.id}
                  id={tutorial.id}
                  ref={isOpen ? openVideoRef : undefined}
                  className={`scroll-mt-28 bg-white rounded-xl border-2 border-slate-900${
                    isOpen ? '' : ' hover:bg-indigo-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleVideo(selectedCategory.id, tutorial.id)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center gap-4 p-4 sm:p-5 text-left"
                  >
                    <CirclePlay className="w-8 h-8 text-indigo-600 flex-shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-titulo text-xl font-bold text-slate-900 leading-tight">{tutorial.title}</span>
                      <span className="block text-slate-700 mt-1">{tutorial.description}</span>
                    </span>
                    <ChevronDown
                      className={`w-5 h-5 text-slate-600 flex-shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-4 sm:px-5 sm:pb-5">
                      <video
                        src={tutorial.videoUrl}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full aspect-video rounded-lg bg-slate-900"
                      >
                        Tu navegador no puede reproducir este vídeo.{' '}
                        <a href={tutorial.videoUrl} target="_blank" rel="noopener noreferrer" className="underline">
                          Ábrelo aquí
                        </a>
                        .
                      </video>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
          </div>
        </div>
      ) : (
        <p className="mx-auto mt-8 max-w-3xl px-4 text-lg text-slate-700 sm:px-6">Elige una sección para ver sus vídeos.</p>
      )}
    </div>
  );
}
