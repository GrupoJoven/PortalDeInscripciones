# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Principal: las familias del Grupo Joven de la parroquia San Pascual Baylón.** Son padres, madres o tutores que inscriben a sus hijos/as en la catequesis (Comunión, Preconfirmación y Confirmación) y en las actividades del curso: acampadas, retiro, campamento de verano, Camino de Santiago y Expojove. También pagan esas actividades y, cuando el formulario lo pide, verifican el DNI. Muchas no tienen mucha soltura con la tecnología. Las decisiones de diseño se toman pensando primero en ellas.

**Secundario: coordinadores y catequistas.** Entran en `/admin` con usuario y contraseña (rol `coordinator`). Desde ahí gestionan los formularios, los grupos y a los catecúmenos, generan y envían los enlaces de acceso y revisan las verificaciones de DNI y las comparaciones de domicilio.

## Product Purpose

El portal da acceso controlado a los formularios de Google Forms de la parroquia y prerrellena los datos que ya conoce de cada niño/a: nombre, DNI, grupo, colegio, fecha de nacimiento, domicilio, correo de contacto, etc. Así las familias no tienen que volver a escribirlos y los datos llegan limpios. Funciona bien cuando la familia encuentra su formulario, lo envía con los datos correctos y paga lo que le toca sin tener que escribir a grupojoven@sanpas.es para pedir ayuda.

## Positioning

Es el canal propio de inscripción del Grupo Joven. A diferencia de pasar enlaces sueltos de Google Forms, cada niño/a tiene un código personal (formato `SANP-XXXX-XXX`) que filtra los formularios que le corresponden según su grupo y su etapa, rellena sus datos y conecta las respuestas con lo que la parroquia ya tiene registrado: verificación del correo de contacto, verificación del DNI con OCR, comprobación de la zona parroquial y cálculo de pagos con descuentos por hermanos.

## Operating Context

- Las familias entran unas veces desde el móvil y otras desde el ordenador, en proporción parecida. Muchas llegan desde un enlace que les ha pasado la parroquia o su catequista.
- Los formularios de Google se abren y se cierran por fechas. Los que aún no han abierto se muestran en «Próximamente», con su circular y su autorización ya disponibles.
- Hay formularios públicos, abiertos a cualquiera y verificados por correo, y formularios restringidos, a los que se entra con el código personal.
- El código personal es para quienes están en Preconfirmación o Confirmación, que son grupos cerrados. Los niños/as nuevos, de Comunión o de Postcomunión no tienen código y usan los formularios públicos. La Expojove también es un formulario público y no está destinada a los grupos de Preconfirmación ni de Confirmación.
- El correo de verificación llega desde `no-reply@sanpas.es`. La ayuda humana se pide en `grupojoven@sanpas.es`, al catequista o al coordinador del grupo.
- Material de apoyo: la guía en PDF del portal (enlazada desde la portada), los vídeos de «Tutoriales» y el asistente paso a paso de la portada.

## Capabilities and Constraints

- Stack actual: React 19, Vite, Tailwind CSS v4, `motion`, `lucide-react` y React Router. El backend está en Supabase (Postgres, Auth, Storage y Edge Functions en Deno; proyecto en eu-west-1) y el OCR del DNI corre en un servicio Python aparte (`dni-ocr-service`, `dni-ocr-cloudrun`). Se despliega en Vercel.
- Rutas públicas: `/` (portada, con el código, los formularios y el asistente), `/verificacion-dni`, `/calculadora-pagos`, `/tutoriales`, `/verify-parent-email` y `/verify-public-form-email`. La ruta interna es `/admin`.
- Integración con Google Forms: enlaces prerrellenados con `entry.XXXX`, watches por Pub/Sub, sincronización y borrado de respuestas.
- Pagos: las actividades están definidas en `supabase/functions/_shared/paymentActivities.ts`, hay descuentos para 2, 3 y 4 o más hermanos, pagos en dos plazos y datos bancarios en `src/lib/bankDetails.ts`. El portal no cobra: calcula el importe e indica a quién y cómo transferir.
- Las fotos del DNI se borran solas mediante cron. Son datos de menores, así que la privacidad es una restricción firme.
- Vocabulario: identificador o código personal, catecúmeno, catequista, coordinador, grupo, etapa (Preconfirmación o Confirmación), circular, autorización, formulario público o restringido, «Próximamente».
- Todo el texto de cara al usuario está en español.

## Brand Commitments

- Nombres: «Grupo Joven» y «Portal de Inscripciones del Grupo Joven», de la parroquia San Pascual Baylón (sanpas.es).
- Hay dos logotipos: el del Grupo Joven en la portada y el de San Pascual Baylón en el acceso de coordinadores. Ambos están en el Storage público de Supabase.
- Tono: cercano y cálido, tuteando, como la parroquia hablándole a familias a las que conoce. Es el tono que ya usa el asistente: instrucciones concretas paso a paso, sin jerga técnica, y diciendo siempre a quién acudir si algo falla.

## Evidence on Hand

- Guía del portal en PDF: `https://sanpas.es/wp-content/uploads/2026/10/GUIA-INSCRIPCIONES.pdf`.
- Vídeos tutoriales en sanpas.es, catalogados en `src/lib/tutorials.ts`.
- Textos de ayuda reales en `src/components/assistant/assistantTree.ts`.
- `INSTRUCCIONES DE PAGO.pdf` en la raíz del repositorio. No está en git.
- No hay testimonios, cifras de uso ni métricas publicadas. No hay que inventarlos.

## Product Principles

1. **Primero la familia que no sabe de tecnología.** Cada paso debe entenderse sin ayuda y explicarse con lenguaje llano. Si alguien puede atascarse, se le dice qué hacer y a quién escribir.
2. **Lo que la parroquia ya sabe no se vuelve a pedir.** Se prerrellena, se verifica y se muestra para que la familia lo confirme, en lugar de pedir que lo escriba otra vez.
3. **Los datos de menores se tratan con cuidado.** Solo se pide lo necesario, se borra cuando deja de hacer falta y se explica por qué se pide.
4. **Funciona igual en el móvil y en el ordenador.** Ningún flujo puede depender del tamaño de la pantalla.
5. **Hay que poder confiar en el estado de las cosas.** Debe quedar claro qué está abierto, qué está por abrir, qué se ha enviado y cuánto hay que pagar.

## Accessibility & Inclusion

- El público incluye a adultos poco habituados a los formularios web. Se priorizan el texto legible, los objetivos táctiles amplios, los mensajes de error que explican cómo resolver el problema y las alternativas cuando la cámara o el OCR del DNI fallan (por ejemplo, enviarlo por correo).
- No se ha fijado un estándar formal (WCAG). Queda pendiente decidirlo.
