import { atlasEs } from './atlas.es';
import { viewerEs } from './viewer.es';

/** Textos de la interfaz en español (idioma principal). */
export const es = {
  app: {
    name: 'ANATOMY LAB 3D',
    tagline: 'Explora. Comprende. Relaciona. Aprende.',
    devBadge: 'Versión de desarrollo · Fase 4: atlas integrado',
  },
  nav: {
    skipToContent: 'Saltar al contenido principal',
    mainNavigation: 'Navegación principal',
    home: 'Inicio',
    status: 'Estado del sistema',
    login: 'Iniciar sesión',
    register: 'Crear cuenta',
    dashboard: 'Mi panel',
    logout: 'Cerrar sesión',
    loggingOut: 'Cerrando sesión…',
    signedInAs: 'Sesión iniciada como {email}',
  },
  preferences: {
    switchToLight: 'Cambiar a tema claro',
    switchToDark: 'Cambiar a tema oscuro',
    language: 'Idioma',
    spanish: 'Español',
    english: 'Inglés',
  },
  landing: {
    title: 'Anatomía humana en 3D para la universidad',
    description:
      'Una plataforma para estudiar el cuerpo humano a partir de sus estructuras, sus relaciones espaciales, sus funciones y sus implicaciones clínicas, con contenido académico verificado y referenciado.',
    ctaRegister: 'Crear una cuenta gratuita',
    ctaLogin: 'Ya tengo cuenta',
    ctaDashboard: 'Ir a mi panel',
    ctaAtlas: 'Explorar el atlas',
    buildingTitle: 'Lo que estamos construyendo',
    buildingNotice:
      'Estas capacidades forman parte del plan del producto y se incorporarán por fases. Hoy están disponibles la base técnica (cuentas, sesión segura y estado del sistema), el atlas con fichas, relaciones y buscador, y el visor 3D conectado a él. Todo el contenido anatómico publicado es, por ahora, FICTICIO de prueba: falta la revisión anatómica y los modelos con licencia.',
    pillars: {
      atlasTitle: 'Atlas 3D interactivo',
      atlasText:
        'Exploración por sistemas y regiones, con selección, aislamiento, transparencia y capas de disección.',
      relationsTitle: 'Relaciones anatómicas',
      relationsText:
        'Inervación, irrigación, drenaje y relaciones topográficas representadas como una red de estructuras.',
      assessmentTitle: 'Evaluación práctica',
      assessmentText:
        'Identificación 3D, exámenes tipo Spotter y casos clínicos con retroalimentación.',
      classroomTitle: 'Aula universitaria',
      classroomText: 'Cursos, grupos y seguimiento del aprendizaje para docentes e instituciones.',
    },
    principle:
      'Principio rector: la precisión anatómica está por encima de la cantidad de contenido. Todo contenido publicado tendrá fuentes verificables y revisión humana especializada.',
  },
  auth: {
    login: {
      title: 'Iniciar sesión',
      subtitle: 'Accede con tu correo electrónico y tu contraseña.',
      submit: 'Entrar',
      submitting: 'Entrando…',
      noAccount: '¿Todavía no tienes cuenta?',
      createAccount: 'Crea una cuenta',
    },
    register: {
      title: 'Crear cuenta',
      subtitle: 'Las cuentas nuevas empiezan con el rol de estudiante.',
      submit: 'Crear cuenta',
      submitting: 'Creando cuenta…',
      haveAccount: '¿Ya tienes cuenta?',
      signIn: 'Inicia sesión',
      passwordHint:
        'Mínimo {min} caracteres. Evita contraseñas comunes o parecidas a tu nombre o a tu correo.',
    },
    fields: {
      email: 'Correo electrónico',
      password: 'Contraseña',
      passwordConfirm: 'Confirmar contraseña',
      firstName: 'Nombre',
      lastName: 'Apellidos',
    },
    validation: {
      required: 'Este campo es obligatorio.',
      email: 'Introduce un correo electrónico válido.',
      passwordLength: 'La contraseña debe tener al menos {min} caracteres.',
      passwordMismatch: 'Las contraseñas no coinciden.',
    },
  },
  dashboard: {
    title: 'Mi panel',
    welcome: 'Hola, {name}',
    accountTitle: 'Tu cuenta',
    email: 'Correo electrónico',
    roles: 'Roles',
    memberSince: 'Miembro desde',
    loadError: 'No se pudieron cargar los datos de tu cuenta.',
    nextTitle: 'Atlas anatómico',
    nextText:
      'Busca estructuras, consulta su ficha y sus relaciones y ábrelas en el visor 3D. Por ahora el contenido es FICTICIO de prueba. La biblioteca, las lecciones y las evaluaciones llegarán en las próximas fases.',
  },
  roles: {
    STUDENT: 'Estudiante',
    TEACHER: 'Docente',
    ANATOMY_EDITOR: 'Editor anatómico',
    INSTITUTION_ADMIN: 'Administrador institucional',
    SYSTEM_ADMIN: 'Administrador del sistema',
  },
  status: {
    title: 'Estado del sistema',
    description: 'Comprobación en tiempo real de la API y de sus dependencias.',
    api: 'API (Django)',
    database: 'Base de datos (PostgreSQL)',
    cache: 'Caché y colas (Redis)',
    ok: 'Operativo',
    error: 'Con fallos',
    checking: 'Comprobando…',
    unreachable: 'No se pudo contactar con la API.',
    version: 'Versión de la API',
    lastCheck: 'Última comprobación',
    latency: '{ms} ms',
    refresh: 'Volver a comprobar',
    footerLabel: 'Estado del sistema: {state}',
  },
  errors: {
    network: 'No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo.',
    server: 'El servidor no está disponible en este momento. Inténtalo de nuevo más tarde.',
    unexpected: 'Se produjo un error inesperado.',
  },
  notFound: {
    title: 'Página no encontrada',
    description: 'La página que buscas no existe o se ha movido.',
    back: 'Volver al inicio',
  },
  common: {
    loading: 'Cargando…',
    footer: 'Plataforma universitaria de anatomía humana en 3D.',
  },
  atlas: atlasEs,
  viewer: viewerEs,
};

/** Estructura que debe cumplir cada catálogo de idioma. */
export type Messages = typeof es;
