# ANATOMY LAB 3D

Plataforma universitaria integral para estudiar anatomía humana con modelos
tridimensionales interactivos y académicamente fundamentados. Web, Android e iOS.
_Explora. Comprende. Relaciona. Aprende._

> **Estado: Fase 10 completada en lo técnico: producto preparado para el lanzamiento.** La
> **demostración pública** se instala en un servidor con un solo comando
> ([DEMO](docs/DEMO.md)), y la **edición estática**, sin servidor, está en
> <https://alejgch5.github.io/ANATOMY-LAB-3D/> ([ADR 0056](docs/decisions/0056-edicion-estatica.md)). La producción sigue pendiente
> de los proveedores, el dominio y los secretos que decida el responsable
> ([DEPLOYMENT](docs/DEPLOYMENT.md)).
>
> - **Producción** (Fase 10): imágenes de contenedor del backend (Gunicorn) y de la web (Nginx con
>   una CSP estricta), compose para un servidor, registros JSON con identificador de petición,
>   salud por niveles, copias cifradas con restauración probada en cada envío, auditoría de
>   dependencias y secretos, y presupuestos de rendimiento, todo probado en la CI.
> - **Base** (Fases 1 a 6): autenticación, base de conocimiento con flujo editorial, visor 3D,
>   atlas, aprendizaje, biblioteca, progreso y laboratorio de evaluación.
> - **Plataforma universitaria** (Fase 8): instituciones con roles e invitaciones, cursos con
>   código para entrar, grupos y módulos, evaluaciones del curso (ventana, intentos, resultados
>   al cierre), calificaciones con CSV, panel docente, administración institucional con cifras
>   agregadas y autorización en el backend. La política legal de los datos de estudiantes está
>   pendiente del responsable antes de usar datos reales.
> - **Modelo de negocio** (Fase 9): planes Free, Plus e Institution **sin precios**, permisos
>   premium decididos en el backend (el contenido anatómico fundamental es siempre gratuito),
>   suscripciones con un proveedor de pagos por adaptador y webhooks firmados, sin datos de
>   tarjetas, y licencias institucionales con plazas. En desarrollo se paga con un proveedor
>   **simulado**; el cobro real está desactivado hasta que el responsable elija el proveedor y
>   los precios.
> - **Anatomía humana real** de fuentes verificadas: BodyParts3D 4.0, Z-Anatomy y el Human
>   Reference Atlas, con las relaciones de FMA 5.1.0. Está **pendiente de revisión académica**,
>   y así se muestra.
> - **App Android e iOS** (Fase 7, `apps/mobile`, Expo SDK 58). El mismo núcleo del visor 3D en una
>   WebView, con toques, aislamiento, capas y vistas. Además:
>   - atlas con fichas;
>   - actividades guiadas, evaluaciones, casos y práctica;
>   - progreso y sesión en el llavero del dispositivo;
>   - descargas sin conexión con versiones y gestión del espacio;
>   - sincronización del progreso al recuperar la conexión.
> - **Pruebas**: Jest para la app y, en la CI, flujos táctiles de Maestro en el emulador de
>   Android y el simulador de iOS (pasan los 8 en las dos plataformas).
> - Las lecciones, las evaluaciones de ejemplo, los casos y la institución de ejemplo siguen
>   siendo FICTICIOS de desarrollo.
>
> Ver la [hoja de ruta](docs/ROADMAP.md) y el [informe de la Fase 10](docs/reports/PHASE_10_REPORT.md).

## Inicio rápido

Requisitos: Git, Docker Desktop (con WSL2 en Windows), Node.js 24 con Corepack y Python
3.13. Guía completa para Windows 11: [docs/setup/LOCAL_DEVELOPMENT.md](docs/setup/LOCAL_DEVELOPMENT.md).

```bash
git clone https://github.com/Alejgch5/ANATOMY-LAB-3D.git
cd ANATOMY-LAB-3D
cp .env.example .env            # PowerShell: Copy-Item .env.example .env
docker compose up --build -d --wait
```

Abre <http://localhost:5173>. La API está en <http://localhost:8000/api/v1/>, su
documentación interactiva en <http://localhost:8000/api/v1/docs/> y la administración
editorial en <http://localhost:8000/admin/>. Con los datos ficticios creados (comando
siguiente), el atlas está en <http://localhost:5173/atlas>, el visor 3D en
<http://localhost:5173/viewer>, el aprendizaje en <http://localhost:5173/learning> y la
biblioteca en <http://localhost:5173/library>. En desarrollo, los correos de la cuenta se
guardan como archivos en `apps/backend/tmp/emails/`.

```bash
docker compose exec backend python manage.py createsuperuser   # administrador
docker compose exec backend python manage.py seed_fictitious_content  # datos FICTICIOS de ejemplo
docker compose exec backend python manage.py import_bodyparts3d_skeleton --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com  # esqueleto real
docker compose exec backend python manage.py import_bodyparts3d_body --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com  # cuerpo completo
docker compose exec backend python manage.py import_z_anatomy --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com  # cuerpo de Z-Anatomy (nervios, músculos...)
docker compose exec backend python manage.py import_hra --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com  # cuerpo femenino del Human Reference Atlas
docker compose exec backend python manage.py import_fma_relations --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com  # relaciones de FMA
docker compose exec backend pytest --cov                       # pruebas del backend
pnpm install && pnpm verify                                    # comprobaciones de JavaScript
docker compose down                                            # detener
```

## Tecnología

| Capa            | Tecnología                                                                                                                                          |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web             | React 19, TypeScript 6 (estricto), Vite 8, Tailwind CSS 4, Zustand, TanStack Query, React Router 8                                                  |
| Visor 3D        | Three.js r187, React Three Fiber 9, Drei 10, camera-controls; GLB/glTF con Draco, KTX2 y Meshopt; núcleo propio sin React (`packages/viewer-core`)  |
| Móvil           | React Native 0.88 con Expo SDK 58 y expo-router; visor 3D con `viewer-core` en una WebView (`packages/viewer-bridge`); `expo-secure-store`; Maestro |
| Backend         | Python 3.13, Django 5.2 LTS, Django REST Framework, JWT, Celery, OpenAPI                                                                            |
| Datos           | PostgreSQL 17, Redis 7                                                                                                                              |
| Infraestructura | Docker Compose, GitHub Actions; Cloudflare y almacenamiento S3 compatible en producción                                                             |

## Estructura

```text
apps/backend         API Django (monolito modular)
apps/web             Aplicación web React
apps/mobile          Aplicación Android e iOS (Expo)
packages/api-client  Contrato OpenAPI y cliente TypeScript tipado
packages/viewer-core Núcleo del visor 3D (Three.js, sin React)
packages/viewer-bridge  Visor 3D para la WebView de la app y su protocolo
packages/anatomy-domain Dominio anatómico compartido por la web y la app
tools/asset-pipeline Modelos 3D: ficticio de desarrollo, esqueleto de BodyParts3D e inspección de GLB
infrastructure       Dockerfiles (desarrollo y producción) y compose de producción
scripts              Verificación del entorno, copias de seguridad y prueba de carga
tests/e2e            Pruebas de extremo a extremo con Playwright
docs                 Documentación del proyecto
```

## Documentación

| Documento                                         | Contenido                                                                       |
| ------------------------------------------------- | ------------------------------------------------------------------------------- |
| [PROJECT_MASTER](docs/PROJECT_MASTER.md)          | Visión, principios, estado y decisiones pendientes                              |
| [ARCHITECTURE](docs/ARCHITECTURE.md)              | Componentes, flujos y estructura del monorepositorio                            |
| [DATABASE](docs/DATABASE.md)                      | Esquema y convenciones                                                          |
| [ANATOMY_DATA_MODEL](docs/ANATOMY_DATA_MODEL.md)  | Modelo de conocimiento anatómico (borrador, Fase 2)                             |
| [3D_ENGINE](docs/3D_ENGINE.md)                    | Motor 3D y visor (Fases 3 y 4)                                                  |
| [API_SPECIFICATION](docs/API_SPECIFICATION.md)    | Convenciones y endpoints de la API                                              |
| [DESIGN_SYSTEM](docs/DESIGN_SYSTEM.md)            | Tokens, componentes y accesibilidad                                             |
| [LICENSING](docs/LICENSING.md)                    | Licencias y registro de procedencia                                             |
| [SECURITY](docs/SECURITY.md)                      | Controles de seguridad                                                          |
| [ROADMAP](docs/ROADMAP.md)                        | Las 10 fases del proyecto                                                       |
| [CONTRIBUTING](docs/CONTRIBUTING.md)              | Cómo contribuir                                                                 |
| [DEPLOYMENT](docs/DEPLOYMENT.md)                  | Despliegue: artefactos, proveedores, variables y pasos                          |
| [OPERATIONS](docs/OPERATIONS.md)                  | Manual de operación: salud, registros, alertas, incidentes y copias             |
| [DEMO](docs/DEMO.md)                              | Demostración pública: crear el servidor, instalar con un comando y mantenerla   |
| [TESTING](docs/TESTING.md)                        | Estrategia de pruebas                                                           |
| [CHANGELOG](docs/CHANGELOG.md)                    | Historial de cambios                                                            |
| [Decisiones (ADR)](docs/decisions/README.md)      | Registro de decisiones de arquitectura                                          |
| [Guía editorial](docs/anatomy/EDITORIAL_GUIDE.md) | Cómo crear, revisar y publicar contenido anatómico y actividades de aprendizaje |

## Licencia

Código privado: todos los derechos reservados (`UNLICENSED`). La licencia definitiva está
pendiente de decisión ([LICENSING](docs/LICENSING.md)).
