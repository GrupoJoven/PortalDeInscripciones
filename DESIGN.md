---
name: Portal de Inscripciones del Grupo Joven
description: Inscripciones, pagos y verificación de la parroquia San Pascual Baylón, explicados paso a paso a las familias.
colors:
  indigo-confianza: "#4f46e5"
  indigo-confianza-deep: "#4338ca"
  indigo-confianza-soft: "#eef2ff"
  indigo-confianza-ring: "#e0e7ff"
  indigo-confianza-focus: "#6366f1"
  esmeralda-pagos: "#047857"
  esmeralda-pagos-soft: "#ecfdf5"
  esmeralda-pagos-line: "#a7f3d0"
  ambar-aviso: "#92400e"
  ambar-aviso-soft: "#fffbeb"
  ambar-aviso-line: "#fde68a"
  rojo-error: "#b91c1c"
  rojo-error-soft: "#fef2f2"
  rojo-error-line: "#fecaca"
  cielo-info: "#075985"
  cielo-info-soft: "#f0f9ff"
  cielo-info-line: "#bae6fd"
  verde-activo: "#15803d"
  verde-activo-soft: "#f0fdf4"
  pizarra-tinta: "#0f172a"
  pizarra-titulo: "#1e293b"
  pizarra-fuerte: "#334155"
  pizarra-texto: "#475569"
  pizarra-suave: "#64748b"
  pizarra-tenue: "#94a3b8"
  pizarra-borde-fuerte: "#cbd5e1"
  pizarra-borde: "#e2e8f0"
  pizarra-relleno: "#f1f5f9"
  pizarra-fondo: "#f8fafc"
  blanco: "#ffffff"
typography:
  display:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  title:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.4
  lead:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.625
  body:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
  label:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.33
    letterSpacing: "0.1em"
  code:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  lg: "8px"
  xl: "12px"
  2xl: "16px"
  3xl: "24px"
  full: "9999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "6": "24px"
  "8": "32px"
  "12": "48px"
  "16": "64px"
components:
  button-primary:
    backgroundColor: "{colors.indigo-confianza}"
    textColor: "{colors.blanco}"
    typography: "{typography.body}"
    rounded: "{rounded.xl}"
    padding: "12px 16px"
  button-primary-hover:
    backgroundColor: "{colors.indigo-confianza-deep}"
  button-secondary:
    backgroundColor: "{colors.pizarra-relleno}"
    textColor: "{colors.pizarra-fuerte}"
    typography: "{typography.body}"
    rounded: "{rounded.xl}"
    padding: "12px 16px"
  button-secondary-hover:
    backgroundColor: "{colors.pizarra-borde}"
  button-hero:
    backgroundColor: "{colors.indigo-confianza}"
    textColor: "{colors.blanco}"
    rounded: "{rounded.2xl}"
    padding: "16px 32px"
  button-assistant:
    backgroundColor: "{colors.indigo-confianza}"
    textColor: "{colors.blanco}"
    rounded: "{rounded.full}"
    padding: "12px 20px 12px 16px"
  input:
    backgroundColor: "{colors.pizarra-fondo}"
    textColor: "{colors.pizarra-tinta}"
    typography: "{typography.body}"
    rounded: "{rounded.xl}"
    padding: "12px 16px"
  input-code:
    backgroundColor: "{colors.blanco}"
    textColor: "{colors.pizarra-tinta}"
    rounded: "{rounded.2xl}"
    padding: "16px 112px 16px 48px"
  card:
    backgroundColor: "{colors.blanco}"
    textColor: "{colors.pizarra-texto}"
    rounded: "{rounded.2xl}"
    padding: "24px"
  modal:
    backgroundColor: "{colors.blanco}"
    rounded: "{rounded.3xl}"
    padding: "24px"
  chip-activo:
    backgroundColor: "{colors.verde-activo-soft}"
    textColor: "{colors.verde-activo}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "4px 10px"
  notice-pago:
    backgroundColor: "{colors.esmeralda-pagos-soft}"
    textColor: "{colors.esmeralda-pagos}"
    rounded: "{rounded.xl}"
    padding: "10px 12px"
  notice-aviso:
    backgroundColor: "{colors.ambar-aviso-soft}"
    textColor: "{colors.ambar-aviso}"
    rounded: "{rounded.xl}"
    padding: "10px 12px"
  notice-error:
    backgroundColor: "{colors.rojo-error-soft}"
    textColor: "{colors.rojo-error}"
    rounded: "{rounded.xl}"
    padding: "12px"
  nav-bar:
    backgroundColor: "{colors.blanco}"
    textColor: "{colors.pizarra-texto}"
    padding: "16px 24px"
  tab-segmented:
    backgroundColor: "{colors.pizarra-relleno}"
    rounded: "{rounded.xl}"
    padding: "4px"
  tab-segmented-active:
    backgroundColor: "{colors.blanco}"
    textColor: "{colors.indigo-confianza}"
    rounded: "{rounded.lg}"
    padding: "8px 24px"
---

# Design System: Portal de Inscripciones del Grupo Joven

## Overview

**Creative North Star: "La ventanilla amable"**

El portal funciona como la ventanilla de la parroquia en un buen día: está ordenada, se entiende a la primera y hay alguien que te dice qué hacer después. El fondo es un gris pizarra muy claro y sobre él se colocan tarjetas blancas de esquinas generosas, una por formulario o por tarea. El índigo marca lo que se puede hacer y los avisos de colores suaves explican lo que hay que saber antes de hacerlo. No hay decoración que no ayude a completar una inscripción.

La calidez no sale de adornos, sino de la claridad. Hay botones grandes que ocupan todo el ancho de la tarjeta, frases completas en lugar de etiquetas crípticas, y cada estado (abierto, próximamente, ya respondido, error) se nombra en voz alta. La jerarquía es directa: un título grande, una frase que explica y una acción principal. Lo secundario va en gris, nunca compitiendo con el índigo.

El sistema se apoya entero en los valores por defecto de Tailwind CSS v4 (paleta `slate`, `indigo`, `emerald`, `amber`, `red`, `sky` y `green`, y tipografía del sistema), sin tema propio. Esa sobriedad es intencionada: el portal debe parecer una herramienta fiable de la parroquia, no una campaña.

**Key Characteristics:**
- Tarjetas blancas sobre fondo pizarra claro, con borde fino y sombra apenas perceptible.
- Un único color de acción, el Índigo confianza, y un color reservado al dinero, la Esmeralda pagos.
- Avisos tintados (fondo 50, borde 200 y texto 700/800) con icono a la izquierda y frase completa.
- Esquinas muy redondeadas (de 12 a 24px) y botones anchos y altos, pensados para el dedo.
- Tipografía del sistema, con títulos en negrita extra y ligeramente apretados.

## Páginas para familias: «Las dos puertas de la parroquia»

La portada (`/`), los tutoriales (`/tutoriales`) y la calculadora (`/calculadora-pagos`) comparten un aspecto propio: cercano, claro y cristiano. El resto del portal (panel, verificaciones) sigue el sistema general de este documento. Lo que aquí se dice manda sobre lo general solo dentro de la clase `.para-familias`, que `AppLayout` pone en esas rutas y que alcanza también a la barra, el pie, el asistente y los modales que se abren desde ellas.

- **La idea:** la fachada de una parroquia dibujada a tinta, con el mismo trazo que el logotipo del Grupo Joven. El logotipo hace de rosetón y las dos opciones son dos puertas de medio punto. Al pulsar una, sus hojas se recogen hacia los lados y la luz cae al suelo hasta el contenido que había detrás. Es el único gesto llamativo de la página; todo lo demás se queda quieto.
- **Color:** **Azul manto** (#1d4fa3, hover #173f85) sustituye al Índigo confianza como único color de acción (se consigue redefiniendo la familia `indigo` dentro de `.para-familias`). **Cielo** (#bbdcf3) para la barra y el fondo de la fachada. **Luz** (#ffd45c) solo para lo que está abierto o elegido (la puerta, la sección de tutoriales). **Luz suave** (#fff3c9) para el contenido que eso muestra y para los estados vacíos. La tinta es Pizarra tinta. Esmeralda, ámbar, cielo info y rojo conservan su significado.
- **Tipografía:** **Sansita** (700 y 800) en los títulos y **Atkinson Hyperlegible Next** en el texto, elegida por su legibilidad. Como cruza siempre el cero, los importes van con la letra del sistema (clase `importe`). Se sirven desde el propio portal (`@fontsource`), sin peticiones a terceros.
- **Trazo:** líneas de tinta de 3px en la fachada y de 2px en las tarjetas y el campo del código. Sin sombras en reposo ni insignias de icono junto a los títulos.
- **Páginas interiores:** la cabecera (`PageHeader`) repite el cielo y la línea de suelo, con el título a la izquierda y una sola puerta pequeña con el icono a la derecha (oculta en el móvil): azul, o Esmeralda pagos si la página es de dinero. La fachada completa es solo de la portada. En los tutoriales, la sección elegida se pone de color Luz y sus vídeos van sobre Luz suave, igual que al abrir una puerta. En la calculadora, los pagos llevan borde Esmeralda, los segundos plazos borde Cielo info, y los botones de sumar y restar miden 44px.
- **Composición de la portada:** texto a la izquierda y fachada a la derecha desde 1024px. Por debajo, el texto va arriba y las dos puertas siguen una al lado de la otra, para que quepan en la primera pantalla del móvil.
- **Movimiento:** la apertura dura 380ms y se anula con `prefers-reduced-motion`.

## Colors

La paleta es fría y neutra, con pizarra para el texto y la estructura. Encima hay un índigo saturado para la acción y familias tintadas que comunican el tipo de aviso.

### Primary
- **Índigo confianza** (#4f46e5): botones principales, el botón grande de la guía, el botón flotante «¿Te ayudamos?», enlaces de texto, la pestaña activa del panel y la cabecera del acceso de coordinadores. En hover pasa a **Índigo confianza profundo** (#4338ca).
- **Índigo confianza suave** (#eef2ff): fondo de las insignias con icono de cada sección y de los bloques destacados.
- **Índigo confianza foco** (#6366f1) y **Anillo índigo** (#e0e7ff): borde y anillo de 4px de los campos al recibir el foco.

### Secondary
- **Esmeralda pagos** (#047857): todo lo relacionado con dinero, como el enlace a la calculadora, el aviso «Formulario de pago» de las tarjetas, el borde de las tarjetas de pago (#a7f3d0) y los importes. Su fondo es #ecfdf5 y su borde #a7f3d0.

### Tertiary (avisos)
- **Ámbar aviso** (#92400e, fondo #fffbeb, borde #fde68a): requisitos previos, como «Requiere verificar el DNI con el móvil», y la fecha «Cierra pronto» cuando a un formulario abierto le quedan tres días o menos.
- **Cielo info** (#075985, fondo #f0f9ff, borde #bae6fd): información de contexto, como el segundo plazo de un pago, la insignia «Ya respondido» y la fecha «Abre» de los formularios que todavía no han abierto.
- **Rojo error** (#b91c1c, fondo #fef2f2, borde #fecaca): errores y acciones destructivas.
- **Verde activo** (#15803d, fondo #f0fdf4): la insignia «Abierto» de las tarjetas de formulario. «Ya respondido» va en Cielo info (no en Esmeralda, que es solo para dinero) y «Próximamente» en Pizarra relleno.

### Neutral
- **Pizarra tinta** (#0f172a): titulares principales y texto de los campos.
- **Pizarra título** (#1e293b): títulos de las tarjetas.
- **Pizarra fuerte** (#334155): texto de los botones secundarios y de las etiquetas destacadas.
- **Pizarra texto** (#475569): el texto corrido, que es el color más usado.
- **Pizarra suave** (#64748b) y **Pizarra tenue** (#94a3b8): metadatos (fechas de apertura y cierre), placeholders, iconos en reposo y pie de página.
- **Pizarra borde** (#e2e8f0): bordes de tarjetas, campos, barra de navegación y separadores.
- **Pizarra relleno** (#f1f5f9): botones secundarios y el carril de las pestañas.
- **Pizarra fondo** (#f8fafc): el fondo de toda la aplicación y el relleno de los campos de formulario.

### Named Rules
**The One Action Color Rule.** Solo el Índigo confianza invita a pulsar. Ningún otro color se usa para un botón principal, y si hay dos acciones, la segunda va en Pizarra relleno.

**The Green Means Money Rule.** La Esmeralda pagos aparece solo cuando hay un importe, un pago o un justificante de por medio. No se usa para decir «correcto» en general.

**The Tinted Notice Rule.** Cada aviso usa la misma familia en tres tonos: fondo 50, borde 200 y texto 700/800, con un icono del mismo color. Nunca se usa un fondo saturado con texto blanco para un aviso.

## Typography

**Fuente única:** la pila de sistema de Tailwind (`ui-sans-serif, system-ui, sans-serif`), que en Windows se ve como Segoe UI y en iOS y macOS como San Francisco. Así parece nativa en cada dispositivo y carga al instante. **Monoespaciada:** `ui-monospace`, solo para identificadores y códigos (`SANP-XXXX-XXX`) en los campos.

### Hierarchy
- **Display** (800, 3rem, interlineado 1, tracking -0.025em): reservado (el titular de la portada usa Sansita, ver «Páginas para familias»). Las cabeceras de las páginas internas usan Headline.
- **Headline** (700, 1.875rem, tracking -0.025em): títulos de sección («Tus formularios», «Calculadora de pagos») y cabeceras de página.
- **Title** (700, 1.25rem): títulos de las tarjetas de formulario y subtítulos de grupo («Próximamente»).
- **Lead** (400, 1.25rem, interlineado 1.625, con un ancho máximo de unos 42rem): la frase que explica, bajo el titular.
- **Body** (400, 1rem, 1.5): descripciones y párrafos. Los botones usan este tamaño en negrita (700).
- **Body-sm** (400, 0.875rem): el tamaño de trabajo del portal, usado en avisos secundarios, metadatos, ayudas bajo los campos y la mayor parte del panel de administración.
- **Label** (700, 0.75rem, mayúsculas, tracking 0.05–0.1em): etiquetas de campo en el acceso, insignias de estado y rótulos pequeños.

### Named Rules
**The Bold Is The Button Rule.** El texto de acción va siempre en negrita (700) o en negrita extra (800) en el botón principal de la portada. El texto corrido nunca pasa de semibold (600).

## Layout

- **Contenedor:** el contenido se centra con `max-width: 64rem` (5xl) y 24px de margen lateral. Los flujos de un solo paso (acceso, campo del código, modales) se estrechan a 28rem (md), y los textos explicativos a 42rem (2xl).
- **Ritmo vertical:** las secciones de la portada se separan 64px (`mb-16`), la cabecera de página tiene 48px de padding superior y el pie 80px de margen superior. Dentro de las tarjetas, 16–24px entre bloques.
- **Rejilla de formularios:** una columna en móvil, dos desde `md` (768px) y tres desde `lg` (1024px), con 32px de separación.
- **Espaciado:** escala de 4px de Tailwind. Los saltos más usados son 8, 12, 16 y 24px.
- **Breakpoints:** `sm` 640px (aparecen los textos de los enlaces de navegación), `md` 768px y `lg` 1024px. Todo se diseña primero para móvil.

## Elevation & Depth

Las superficies están en capas, pero las sombras son discretas: el fondo pizarra, las tarjetas blancas con borde y una sombra mínima, y los modales por encima con una sombra grande y una capa oscura translúcida. La profundidad organiza; no decora.

**Shadow Vocabulary**
- **Reposo** (`0 1px 3px rgb(0 0 0 / .1), 0 1px 2px -1px rgb(0 0 0 / .1)`): tarjetas, campo del código y pestaña activa.
- **Hover de tarjeta** (`0 4px 6px -1px rgb(0 0 0 / .1), 0 2px 4px -2px rgb(0 0 0 / .1)`): solo para tarjetas que se pueden pulsar enteras, como las dos puertas de la portada. Las tarjetas de formulario no se elevan, porque lo que se pulsa son sus botones.
- **Halo de acción** (`0 10px 15px -3px #e0e7ff, 0 4px 6px -4px #e0e7ff`, es decir, `shadow-lg` teñida de índigo 100/200): el botón de la guía, el botón principal de las tarjetas y el botón flotante del asistente.
- **Modal** (`0 25px 50px -12px rgb(0 0 0 / .25)`) sobre una capa `rgb(15 23 42 / .5)` con `backdrop-blur` de 4px.

### Named Rules
**The Lift On Intent Rule.** Una superficie solo se eleva cuando responde al usuario y se puede pulsar entera. En reposo, todo está casi plano.

## Shapes

Las esquinas son generosas y crecen con el tamaño de la superficie: 8px en botones pequeños y pestañas, 12px en botones, campos y avisos, 16px en tarjetas y en el campo del código, 24px en modales, el acceso y los estados vacíos, y forma de píldora en las insignias, el botón flotante y los avatares de icono. Los bordes son de 1px en Pizarra borde. El estado vacío usa un borde discontinuo de 2px. El único borde grueso de color es el de 4px en rojo del modal de aviso crítico.

## Components

### Buttons
Son grandes, en negrita y dicen lo que hacen, con mayúscula solo al principio («Rellenar el formulario»).
- **Principal:** Índigo confianza con texto blanco, esquinas de 12px y 12px de padding vertical. Dentro de una tarjeta ocupa todo el ancho y lleva una flecha de 16px a la derecha. En hover pasa a Índigo confianza profundo. En un formulario ya respondido se convierte en «Volver a rellenarlo», blanco con borde índigo de 2px.
- **Secundario:** Pizarra relleno con texto Pizarra fuerte y la misma forma. En hover usa Pizarra borde. Se usa para «Ver la circular» y «Ver la autorización».
- **Héroe:** el botón de la guía en la portada. Esquinas de 16px, 16px × 32px de padding, texto de 18px en negrita extra y en mayúsculas, con tracking ancho, icono de 24px y halo de acción.
- **Asistente flotante:** píldora índigo fija abajo a la derecha, con icono y el texto «¿Te ayudamos?» (o «Ver los pasos» si ya hay una conversación empezada).
- **Enlace de texto:** Índigo confianza (o Esmeralda pagos si lleva a pagos) en negrita, subrayado solo en hover con un offset de 4px.
- **Deshabilitado:** opacidad del 50–60% y `cursor: not-allowed`. Mientras carga, el texto cambia («Verificando...»).

### Inputs
- **Campo estándar:** fondo Pizarra fondo, borde Pizarra borde, esquinas de 12px y 12px × 16px de padding. Con el foco, el borde pasa a Índigo confianza foco y aparece un anillo de 4px en Anillo índigo, sin outline. Los identificadores y las entradas `entry.XXXX` van en monoespaciada.
- **Campo del código:** el de la portada es blanco, con esquinas de 16px y texto de 18px. Lleva un candado a la izquierda (que se vuelve índigo con el foco) y el botón «Verificar» embebido a la derecha. El valor se convierte a mayúsculas mientras se escribe.
- **Checkbox:** de 20px, esquinas de 4px, borde Pizarra borde fuerte y marca índigo.

### Cards
**Puertas de la portada:** ver «Páginas para familias». Cerradas son azules con el texto blanco y la acción en una placa blanca; al pasar por encima, el marco se ilumina; abiertas son de color Luz con texto en tinta y la placa azul.

**Tarjeta de formulario:** blanca, con borde de 2px en Pizarra tinta (Esmeralda pagos si es de pago), esquinas de 12px y sin sombra. Lleva arriba la insignia de estado y debajo el título en Sansita de 24px, la descripción recortada a cuatro líneas con «Leer más», los avisos tintados según el tipo (pago, segundo plazo, DNI) en 14px, las fechas con icono de calendario y los botones, alineados abajo entre tarjetas vecinas. Si el formulario ya está respondido, lleva una nota de texto debajo que lo explica.

### Chips
**Insignia de estado:** píldora de 14px en negrita, sin mayúsculas forzadas. «Abierto» va en Verde activo, «Ya respondido» en Cielo info y «Próximamente» en Pizarra, cada uno sobre su fondo suave.

### Notices
**Aviso tintado:** fila con icono de 16px y texto de 12–14px en semibold, sobre fondo, borde y texto de la misma familia (Esmeralda, Ámbar, Cielo o Rojo). Esquinas de 12px y 10px × 12px de padding. Los errores de página aparecen con una pequeña animación de entrada (opacidad y 10px de desplazamiento).

### Navigation
**Barra superior:** blanca, fija arriba (`sticky`) con un borde inferior en Pizarra borde. Tiene el logotipo de San Pascual Baylón (56px de alto, 44px en el móvil) y «Portal de Inscripciones» en negrita a la izquierda (solo «Inscripciones» por debajo de 640px, para que quepa en una línea). A la derecha van los enlaces con icono, cuyo texto se oculta por debajo de 640px y que siempre miden al menos 44px; en hover se vuelven índigo o esmeralda. Las familias no ven ningún acceso de administración arriba: los coordinadores entran desde el enlace «Acceso coordinadores» del pie, y una vez dentro la barra muestra «Panel Admin» y «Salir».

**Pestañas del panel:** un carril Pizarra relleno con 4px de padding y esquinas de 12px. La pestaña activa es blanca, con texto índigo y sombra de reposo, y las inactivas van en Pizarra suave.

### Modals
El panel es blanco, con esquinas de 24px, borde Pizarra borde, sombra de modal y 24px de padding, y su ancho va de 28 a 42rem según el contenido. Se abre sobre una capa oscura translúcida con desenfoque y entra con opacidad y una escala de 0.95–0.98 a 1.

### Section header
Título en Sansita (30–36px) alineado a la izquierda y debajo una línea de texto de 18px. Sin insignia de icono.

### Empty and loading states
Bloque blanco con esquinas de 12px. Contiene un spinner circular azul de 48px, o un icono de reloj a la izquierda y el mensaje que explica por qué no hay nada y qué hacer.

## Do's and Don'ts

### Do:
- **Do** usar Índigo confianza (#4f46e5) para la única acción principal de cada tarjeta, modal o pantalla, y #4338ca en hover.
- **Do** reservar Esmeralda pagos (#047857) para importes, pagos, justificantes y la calculadora.
- **Do** escribir los avisos como frase completa dentro de un bloque tintado (fondo 50, borde 200 y texto 700/800), con su icono.
- **Do** mantener los botones con al menos 12px de padding vertical, en negrita y a todo el ancho dentro de las tarjetas, para que se puedan pulsar con el dedo.
- **Do** dar a cada campo el foco visible de borde #6366f1 más un anillo de 4px #e0e7ff.
- **Do** usar esquinas de 12px en controles, 16px en tarjetas y 24px en modales.
- **Do** nombrar siempre el estado de un formulario («Abierto», «Próximamente» o «Ya respondido»).

### Don't:
- **Don't** introducir un segundo color de acción. Si hay una acción secundaria, va en Pizarra relleno (#f1f5f9).
- **Don't** usar el verde esmeralda como «éxito» genérico.
- **Don't** usar fondos saturados con texto blanco para avisos; ese tratamiento es solo para botones.
- **Don't** añadir sombras en reposo más allá de la de reposo; la elevación se gana con la interacción.
- **Don't** traer tipografías web o un tema de color propio sin actualizar este documento: el sistema descansa en los valores por defecto de Tailwind v4.
- **Don't** usar etiquetas de una sola palabra cuando una frase corta explica mejor la acción.
