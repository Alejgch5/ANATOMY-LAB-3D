# ANATOMY LAB 3D

Plataforma universitaria integral para estudiar anatomía humana con modelos
tridimensionales interactivos y académicamente fundamentados. Web, Android e iOS.
_Explora. Comprende. Relaciona. Aprende._

> **Estado: Fase 5 (Aprendizaje) completada: plataforma académica funcional.** Ya están la
> infraestructura local, la autenticación (con verificación del correo y restablecimiento de
> la contraseña), la base de conocimiento anatómico con flujo editorial y API pública, el
> **visor 3D** con las 20 funciones del documento maestro, el **atlas** conectado a la base de
> datos y el **aprendizaje**: lecciones, recorridos y disecciones guiadas con su guía paso a
> paso en el visor, la biblioteca (glosario, imágenes y bibliografía) y el progreso del
> estudiante. **Todavía no hay contenido anatómico ni didáctico real:** todo lo publicado es
> FICTICIO y está marcado como tal. Ver la [hoja de ruta](docs/ROADMAP.md) y el
> [informe de la Fase 5](docs/reports/PHASE_5_REPORT.md).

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
docker compose exec backend pytest --cov                       # pruebas del backend
pnpm install && pnpm verify                                    # comprobaciones de JavaScript
docker compose down                                            # detener
```

## Tecnología

| Capa            | Tecnología                                                                                                                                         |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web             | React 19, TypeScript 6 (estricto), Vite 8, Tailwind CSS 4, Zustand, TanStack Query, React Router 8                                                 |
| Visor 3D        | Three.js r187, React Three Fiber 9, Drei 10, camera-controls; GLB/glTF con Draco, KTX2 y Meshopt; núcleo propio sin React (`packages/viewer-core`) |
| Móvil (Fase 7)  | React Native + Expo                                                                                                                                |
| Backend         | Python 3.13, Django 5.2 LTS, Django REST Framework, JWT, Celery, OpenAPI                                                                           |
| Datos           | PostgreSQL 17, Redis 7                                                                                                                             |
| Infraestructura | Docker Compose, GitHub Actions; Cloudflare y almacenamiento S3 compatible en producción                                                            |

## Estructura

```text
apps/backend         API Django (monolito modular)
apps/web             Aplicación web React
apps/mobile          Aplicación móvil (Fase 7; hoy, su plan)
packages/api-client  Contrato OpenAPI y cliente TypeScript tipado
packages/viewer-core Núcleo del visor 3D (Three.js, sin React)
tools/asset-pipeline Modelo 3D ficticio de desarrollo e inspección de GLB
infrastructure       Dockerfiles (y, en la Fase 10, despliegue y monitorización)
scripts              Verificación del entorno (Windows y Linux/macOS)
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
| [DEPLOYMENT](docs/DEPLOYMENT.md)                  | Plan de despliegue                                                              |
| [TESTING](docs/TESTING.md)                        | Estrategia de pruebas                                                           |
| [CHANGELOG](docs/CHANGELOG.md)                    | Historial de cambios                                                            |
| [Decisiones (ADR)](docs/decisions/README.md)      | Registro de decisiones de arquitectura                                          |
| [Guía editorial](docs/anatomy/EDITORIAL_GUIDE.md) | Cómo crear, revisar y publicar contenido anatómico y actividades de aprendizaje |

## Licencia

Código privado: todos los derechos reservados (`UNLICENSED`). La licencia definitiva está
pendiente de decisión ([LICENSING](docs/LICENSING.md)).
