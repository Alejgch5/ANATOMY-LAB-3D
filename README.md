# ANATOMY LAB 3D

Plataforma universitaria integral para estudiar anatomía humana con modelos
tridimensionales interactivos y académicamente fundamentados. Web, Android e iOS.
_Explora. Comprende. Relaciona. Aprende._

> **Estado: Fase 6 en curso — anatomía real y laboratorio de evaluación.** Sobre la plataforma
> de las Fases 1 a 5 (autenticación, base de conocimiento con flujo editorial, visor 3D, atlas,
> aprendizaje, biblioteca y progreso) ya está la **anatomía humana real** de las fuentes
> verificadas: BodyParts3D 4.0 (esqueleto y cuerpo completo), Z-Anatomy y el cuerpo femenino del
> Human Reference Atlas, con las relaciones de FMA 5.1.0 (unas 2400 estructuras y cuatro
> modelos 3D). Es contenido real **pendiente de revisión académica**, y así se muestra. Encima,
> el **laboratorio de evaluación** (`/evaluations`): preguntas generadas desde esa anatomía
> (sistemas, regiones, relaciones, identificación 3D y spotter), práctica y examen con tiempo,
> resultados, estadísticas y estructuras dominadas, y casos clínicos editoriales. Las lecciones,
> las evaluaciones de ejemplo y los casos siguen siendo FICTICIOS de desarrollo. Ver la
> [hoja de ruta](docs/ROADMAP.md) y el
> [último informe de avance de la Fase 6](docs/reports/PHASE_6_ADVANCE_5_REPORT.md).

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
tools/asset-pipeline Modelos 3D: ficticio de desarrollo, esqueleto de BodyParts3D e inspección de GLB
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
