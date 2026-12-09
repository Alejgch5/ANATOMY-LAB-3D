# Sistema de diseño

> Estado: base de la Fase 1 en `apps/web`. Se extraerá a `packages/design-system` cuando la
> aplicación móvil lo necesite (Fase 7).

## Dirección de diseño

Del documento maestro (sección 3): interfaz moderna, profesional y limpia que transmita
precisión científica y claridad académica. **El modelo anatómico es el protagonista.**

- **Modo oscuro** como opción destacada (es el predeterminado) y modo claro.
- Fondo oscuro en el visor anatómico en ambos temas (Fase 3).
- Paneles laterales organizados, navegación intuitiva, iconografía coherente, tipografía
  legible, animaciones discretas y diseño adaptable a escritorio, tablet y móvil.
- Sin recargar la interfaz ni restar espacio al visor con paneles grandes.

## Implementación

| Pieza        | Ubicación                                           | Detalle                                                                          |
| ------------ | --------------------------------------------------- | -------------------------------------------------------------------------------- |
| Tokens       | `apps/web/src/styles/index.css`                     | Variables CSS por tema expuestas a Tailwind CSS 4 (`bg-surface`, `text-fg`...)   |
| Tema         | Clase `.dark` en `<html>`                           | Un script en `index.html` aplica el tema guardado antes de pintar (sin parpadeo) |
| Preferencias | `stores/preferencesStore.ts`                        | Tema e idioma persistidos en `localStorage` (`alab-preferences`)                 |
| Textos       | `i18n/messages/{es,en}.ts`                          | Ningún texto de interfaz escrito en los componentes                              |
| Iconos       | `components/icons.tsx`                              | SVG propios: cuadrícula de 24 px, trazo de 2 px, `currentColor`, `aria-hidden`   |
| Tipografía   | Pila del sistema (`system-ui`, Segoe UI, Roboto...) | Sin descargas externas: rápida y válida sin conexión                             |

Regla: los componentes usan **solo tokens semánticos**, nunca colores literales.

## Tokens de color

| Token            | Claro     | Oscuro    | Uso                                            |
| ---------------- | --------- | --------- | ---------------------------------------------- |
| `surface`        | `#ffffff` | `#0b1220` | Fondo de página                                |
| `surface-muted`  | `#f3f6fa` | `#0f182a` | Secciones y estados _hover_                    |
| `surface-raised` | `#ffffff` | `#131e33` | Tarjetas, campos y paneles                     |
| `border`         | `#d8e1ec` | `#243252` | Bordes **decorativos** (tarjetas, separadores) |
| `border-strong`  | `#7b8aa0` | `#64748b` | Bordes de **controles** de formulario          |
| `fg`             | `#0f172a` | `#e6edf7` | Texto principal                                |
| `fg-muted`       | `#475569` | `#9fb0c8` | Texto secundario                               |
| `brand`          | `#0f766e` | `#2dd4bf` | Acción principal, enlaces, marca               |
| `brand-strong`   | `#115e59` | `#5eead4` | _Hover_ de la acción principal                 |
| `brand-fg`       | `#ffffff` | `#042f2e` | Texto sobre `brand`                            |
| `accent`         | `#be123c` | `#fb7185` | Acento de marca (logotipo)                     |
| `success`        | `#166534` | `#4ade80` | Estado correcto                                |
| `danger`         | `#b91c1c` | `#f87171` | Errores                                        |
| `warning`        | `#b45309` | `#fbbf24` | Advertencias                                   |
| `ring`           | `#0d9488` | `#5eead4` | Anillo de foco                                 |

## Contraste (WCAG 2.x, nivel AA)

Mínimo medido de cada token sobre las tres superficies. Lo comprueba automáticamente
`apps/web/src/styles/contrast.test.ts` (70 pares); la prueba falla si algún par baja del
mínimo y lo nombra.

| Tipo     | Par                                          | Claro   | Oscuro  | Mínimo exigido |
| -------- | -------------------------------------------- | ------- | ------- | -------------- |
| Texto    | `fg`                                         | 16.47:1 | 14.13:1 | 4.5:1          |
| Texto    | `fg-muted`                                   | 6.99:1  | 7.55:1  | 4.5:1          |
| Texto    | `brand`                                      | 5.05:1  | 8.94:1  | 4.5:1          |
| Texto    | `danger`                                     | 5.97:1  | 6.02:1  | 4.5:1          |
| Texto    | `success`                                    | 6.58:1  | 9.56:1  | 4.5:1          |
| Texto    | `warning`                                    | 4.63:1  | 9.97:1  | 4.5:1          |
| Texto    | `accent`                                     | 5.80:1  | 6.19:1  | 4.5:1          |
| Texto    | `brand-fg` sobre `brand`                     | 5.47:1  | 7.77:1  | 4.5:1          |
| Texto    | `brand-fg` sobre `brand-strong`              | 7.58:1  | 9.78:1  | 4.5:1          |
| Texto    | `danger` sobre su fondo al 10 % (avisos)     | 5.05:1  | 5.29:1  | 4.5:1          |
| Texto    | `success` sobre su fondo al 10 % (insignias) | 5.69:1  | 7.82:1  | 4.5:1          |
| No texto | `ring` (foco)                                | 3.45:1  | 11.26:1 | 3:1            |
| No texto | `border-strong` (controles)                  | 3.24:1  | 3.50:1  | 3:1            |

`border` no se mide: es decorativo y no identifica ningún control (WCAG 1.4.11 no aplica).

## Componentes

| Componente         | Archivo                                                         | Notas de uso y accesibilidad                                                                               |
| ------------------ | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Botón              | `components/ui/buttonStyles.ts`, `Button.tsx`                   | Variantes `primary`, `secondary` y `ghost`; `buttonClasses()` también para enlaces                         |
| Campo de texto     | `components/ui/TextField.tsx`                                   | Etiqueta asociada; ayuda y error enlazados con `aria-describedby`; `aria-invalid`                          |
| Aviso              | `components/ui/Alert.tsx`                                       | Tonos `error` (`role="alert"`), `info` y `success` (`role="status"`)                                       |
| Indicador de carga | `components/ui/Spinner.tsx`                                     | `role="status"` con texto                                                                                  |
| Estado del sistema | `features/system-status/StatusBadge.tsx`, `StatusIndicator.tsx` | Color y texto (nunca solo color)                                                                           |
| Tema e idioma      | `components/ThemeToggle.tsx`, `LanguageSwitcher.tsx`            | Etiquetas accesibles; el idioma actualiza `<html lang>`                                                    |
| Estructura         | `layouts/MainLayout.tsx`                                        | Enlace «Saltar al contenido», cabecera adaptable y pie                                                     |
| Tarjeta de acceso  | `features/authentication/AuthCard.tsx`                          | Contenedor de registro e inicio de sesión                                                                  |
| Pestañas           | `features/viewer/ViewerTabs.tsx`                                | Patrón WAI-ARIA: flechas, Inicio y Fin; un solo panel montado a la vez                                     |
| Controles de panel | `features/viewer/panels/controls.tsx`                           | Deslizadores y casillas con etiqueta visible; botones compactos                                            |
| Buscador global    | `features/atlas/GlobalSearch.tsx`                               | Combobox WAI-ARIA 1.2: `aria-activedescendant`, flechas, Intro y Escape; anuncio del número de sugerencias |
| Migas de pan       | `features/atlas/components/Breadcrumbs.tsx`                     | `nav` con etiqueta propia; la página actual lleva `aria-current="page"`                                    |
| Ficha anatómica    | `features/atlas/card/CardSections.tsx`, `StructureCardView.tsx` | Una sección por atributo del tipo con su título; sin datos, «Sin datos publicados»                         |
| Marca de ficticio  | `features/atlas/components/FictitiousBadge.tsx`                 | Texto «FICTICIO» siempre visible junto al contenido de prueba (nunca solo color)                           |
| Barra rápida       | `features/viewer/QuickToolbar.tsx`                              | `role="toolbar"`; botones de icono con nombre accesible y `title`                                          |

## Accesibilidad

- Contraste AA verificado por prueba automática (sección anterior).
- Foco visible en todos los elementos interactivos (`:focus-visible` con `ring`).
- Todos los campos tienen etiqueta; los errores se anuncian y se asocian al campo.
- Con `prefers-reduced-motion` se anulan animaciones y transiciones.
- Enlace para saltar al contenido y `lang` del documento sincronizado con el idioma.
- Visor 3D: lienzo enfocable con instrucciones, teclado completo, anuncios `aria-live` de la
  selección y de los cambios de calidad, y la lista de estructuras como alternativa al 3D
  ([3D_ENGINE](3D_ENGINE.md#accesibilidad)).
- Atlas: nombres en otros idiomas marcados con `lang` (`en`, `la`), migas de pan y
  encabezados jerárquicos en la ficha; el enlace «Ver en el modelo 3D» empieza por su texto
  visible y nombra el modelo para los lectores de pantalla (WCAG 2.5.3).
- Pendiente: auditoría automática (p. ej., axe en las pruebas E2E) y revisión con lector de
  pantalla ([TESTING](TESTING.md)). Siguen sin hacer tras la Fase 4.

## Pantallas

Pantallas principales de la sección 15 del documento maestro:

| Pantalla                                                                        | Estado                                                                      |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Landing page, registro, inicio de sesión                                        | Hechas (Fase 1)                                                             |
| Dashboard                                                                       | Versión inicial: datos de la cuenta y aviso de próximas fases               |
| Estado del sistema                                                              | Hecha (ampliación de la Fase 1, sin contenido anatómico)                    |
| Visor 3D con exploración por sistemas y regiones, capas, disección y relaciones | Hecho (Fase 3), con el modelo ficticio                                      |
| Atlas 3D conectado a la base de datos (pantalla 5)                              | Hecho (Fase 4): ficha compacta, recorridos y enlace profundo en el visor    |
| Explorador por sistemas y por regiones (pantallas 6 y 7)                        | Hechos (Fase 4): `/atlas`, `/atlas/systems/:code`, `/atlas/regions/:code`   |
| Ficha anatómica y relaciones anatómicas (pantallas 8 y 10)                      | Hechas (Fase 4): `/atlas/structures/:id`, con datos ficticios               |
| Disección, biblioteca, neuroanatomía                                            | Fase 5 (neuroanatomía: **propuesta**)                                       |
| Radiología, anatomía clínica, evaluaciones, Spotter, resultados                 | Fase 6 (radiología: **propuesta**)                                          |
| Perfil, seguimiento                                                             | Fases 5-6                                                                   |
| Cursos, panel docente, administración                                           | Fase 8                                                                      |
| Suscripciones                                                                   | Fase 9                                                                      |
| Configuración                                                                   | Tema e idioma ya disponibles en la cabecera; pantalla completa en la Fase 5 |

## Distribución del visor (Fases 3 y 4)

Según la sección 15 del documento maestro, con lo implementado
([ADR 0024](decisions/0024-distribucion-del-visor-ficha-barra-inferior-y-arbol.md)):

| Zona del documento maestro | Implementación                                                                                                                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Barra superior             | Cabecera con logo, buscador global y navegación; en el lienzo, tarjeta con el título, la región actual (enlazada), el aviso de contenido ficticio y el nivel de detalle. El perfil llegará con su pantalla         |
| Panel izquierdo            | Pestañas: Estructuras (búsqueda, sistemas, regiones y vista Lista o Árbol anatómico), Capas (con disección), Herramientas y Rendimiento                                                                            |
| Zona central               | Lienzo con gizmo de orientación y etiquetas                                                                                                                                                                        |
| Panel derecho              | Ficha de la selección: nombres en tres idiomas, datos generales, acciones (ocultar, aislar, recorrido, opacidad) y ficha compacta del tipo con función, aplicación clínica, relaciones y bibliografía; comparación |
| Panel inferior             | Barra rápida (acercar, alejar, encuadrar, enfocar la selección y vistas) apilada con la licencia del modelo                                                                                                        |

Por anchura: en móvil el lienzo ocupa la parte superior, la ficha aparece debajo y las
pestañas al final; entre 1024 y 1279 px la ficha se superpone a la derecha del lienzo; desde
1280 px hay tres columnas y la ficha solo ocupa espacio cuando hay selección.

**Colores del visor.** El fondo es `#0b1220` en ambos temas. Ninguno de estos colores es la
única pista: siempre van con texto.

| Uso                                                  | Colores                          |
| ---------------------------------------------------- | -------------------------------- |
| Selección principal y paso del ratón                 | `#2dd4bf` y `#5eead4`            |
| Comparación (2.ª, 3.ª y 4.ª estructura)              | `#f59e0b`, `#a78bfa` y `#fb7185` |
| Relaciones funcionales, estructurales y topográficas | `#38bdf8`, `#a3e635` y `#f472b6` |
| Ejes del gizmo (Izq, Sup, Ant)                       | `#f87171`, `#4ade80` y `#60a5fa` |
