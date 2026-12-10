// Vídeos de la página «Tutoriales», agrupados en secciones. Para añadir uno
// basta con añadirlo aquí (y su id a TutorialId). El id se usa en el enlace
// (/tutoriales?video=<id>) para abrir directamente ese vídeo en su sección,
// por ejemplo desde el asistente.

export type TutorialId =
  | 'inscripcion-comunion'
  | 'inscripcion-nuevos'
  | 'inscripcion-continuan'
  | 'acampada-comunion'
  | 'acampada-preconfirmacion'
  | 'campamento-verano'
  | 'camino-santiago'
  | 'formulario-pago'
  | 'expojove';

export type Tutorial = {
  id: TutorialId;
  title: string;
  description: string;
  videoUrl: string;
};

export type TutorialCategoryId = 'inicio-curso' | 'acampadas' | 'campamento-camino' | 'pagos' | 'otros';

export type TutorialCategory = {
  id: TutorialCategoryId;
  title: string;
  description: string;
  tutorials: Tutorial[];
};

export const TUTORIAL_CATEGORIES: TutorialCategory[] = [
  {
    id: 'inicio-curso',
    title: 'Inscripción de inicio de curso',
    description: 'La inscripción que se hace al empezar el curso.',
    tutorials: [
      {
        id: 'inscripcion-comunion',
        title: 'Comunión',
        description: 'Paso a paso para inscribir a tu hijo/a en comunión al empezar el curso.',
        videoUrl: 'https://sanpas.es/wp-content/uploads/2026/10/TutorialComu.mp4',
      },
      {
        id: 'inscripcion-nuevos',
        title: 'Preconfirmación y Confirmación: nuevos',
        description:
          'Para quien entra nuevo/a este curso en un grupo de Preconfirmación o Confirmación del Grupo Joven.',
        videoUrl: 'https://sanpas.es/wp-content/uploads/2026/10/TutorialNuevos.mp4',
      },
      {
        id: 'inscripcion-continuan',
        title: 'Preconfirmación y Confirmación: quienes continúan',
        description:
          'Para quien ya estaba en el Grupo Joven el curso pasado y sigue este curso en Preconfirmación o Confirmación.',
        videoUrl: 'https://sanpas.es/wp-content/uploads/2026/10/TutorialInicioViejos.mp4',
      },
    ],
  },
  {
    id: 'acampadas',
    title: 'Inscripción en acampadas',
    description: 'Cómo apuntarse a las acampadas.',
    tutorials: [
      {
        id: 'acampada-comunion',
        title: 'Comunión y postcomunión',
        description: 'Paso a paso para inscribir a tu hijo/a en la acampada de comunión o postcomunión.',
        videoUrl: 'https://sanpas.es/wp-content/uploads/2026/10/TutorialAcampadaPOST.mp4',
      },
      {
        id: 'acampada-preconfirmacion',
        title: 'Preconfirmación y Confirmación',
        description: 'Paso a paso para inscribir a tu hijo/a en la acampada de Preconfirmación o Confirmación.',
        videoUrl: 'https://sanpas.es/wp-content/uploads/2026/10/TutorialAcampadaPreConfir.mp4',
      },
    ],
  },
  {
    id: 'campamento-camino',
    title: 'Inscripción en campamento/camino',
    description: 'Cómo apuntarse al campamento de verano y al Camino de Santiago.',
    tutorials: [
      {
        id: 'campamento-verano',
        title: 'Campamento de verano',
        description: 'Paso a paso para inscribir a tu hijo/a en el campamento de verano.',
        videoUrl: 'https://sanpas.es/wp-content/uploads/2026/10/TutorialCampa.mp4',
      },
      {
        id: 'camino-santiago',
        title: 'Camino de Santiago',
        description: 'Paso a paso para inscribir a tu hijo/a en el Camino de Santiago.',
        videoUrl: 'https://sanpas.es/wp-content/uploads/2026/10/TutorialCamino.mp4',
      },
    ],
  },
  {
    id: 'pagos',
    title: 'Pagos',
    description: 'Cómo rellenar el formulario de pago de una actividad.',
    tutorials: [
      {
        id: 'formulario-pago',
        title: 'Cómo acceder y rellenar un formulario de pago',
        description: 'Paso a paso para entrar en un formulario de pago desde el portal y rellenarlo.',
        videoUrl: 'https://sanpas.es/wp-content/uploads/2026/10/TutorialPagos.mp4',
      },
    ],
  },
  {
    id: 'otros',
    title: 'Otros',
    description: 'Inscripciones en otras actividades.',
    tutorials: [
      {
        id: 'expojove',
        title: 'Expojove',
        description: 'Paso a paso para hacer la inscripción en la Expojove.',
        videoUrl: 'https://sanpas.es/wp-content/uploads/2026/12/TutorialExpojove.mp4',
      },
    ],
  },
];

export const tutorialPath = (id: TutorialId) => `/tutoriales?video=${encodeURIComponent(id)}`;
