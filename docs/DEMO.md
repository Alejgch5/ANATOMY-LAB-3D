# Demostración pública

> Cómo publicar ANATOMY LAB 3D en internet para enseñarlo a todo el mundo, en un servidor tuyo y
> con un solo comando ([ADR 0055](decisions/0055-demostracion-publica.md)). La demostración usa
> las imágenes de producción con los ejemplos FICTICIOS, el pago simulado y sin enviar correos;
> no es la producción ([DEPLOYMENT](DEPLOYMENT.md)).

> **Sin servidor y sin cuentas:** la [edición estática](#edición-estática-sin-servidor) ya está
> en internet, con una copia del contenido público: **<https://alejgch5.github.io/ANATOMY-LAB-3D/>**.

## Qué verán los visitantes

- El atlas, las fichas y el visor 3D con la anatomía real (BodyParts3D 4.0, Z-Anatomy, el cuerpo
  femenino del Human Reference Atlas y las relaciones de FMA 5.1.0), con el aviso de **revisión
  académica pendiente**. Todo esto se ve sin cuenta.
- Con las **cuentas de demostración** de la universidad de ejemplo (estudiante, docente y
  administración): lecciones, recorridos, disecciones guiadas, evaluaciones, casos clínicos,
  progreso, cursos, calificaciones y el paso de Free a Plus con el **pago simulado**. Todo lo de
  ejemplo está marcado como FICTICIO.
- Cualquiera puede registrarse, pero no se envía ningún correo (no hace falta confirmarlo).
- Cada noche, a las 04:00 (hora del servidor), los datos vuelven al estado de la instalación.

## 1. Crear el servidor (lo haces tú)

En el proveedor que prefieras (Hetzner, DigitalOcean, AWS Lightsail, Google Cloud...):

- **Ubuntu 24.04**, **2 vCPU, 4 GB de memoria y 40 GB de disco** (las imágenes se construyen en
  el propio servidor).
- En el cortafuegos del proveedor, abre los puertos **22** (SSH), **80** y **443**.
- Acceso por SSH con tu clave.

El coste mensual es el del servidor, según la tarifa del proveedor.

## 2. Instalar la demostración (un solo comando)

Entra en el servidor por SSH y pega:

```bash
curl -fsSL https://raw.githubusercontent.com/Alejgch5/ANATOMY-LAB-3D/main/infrastructure/demo/install.sh | sudo bash
```

Tarda unos 15 minutos la primera vez (instala Docker, construye las imágenes y carga la
anatomía). Al terminar muestra un resumen como este, que también guarda en
`/var/lib/anatomy-lab-3d-demo/credenciales.txt` (solo root):

```text
ANATOMY LAB 3D: demostración lista en https://203-0-113-10.sslip.io

Cuentas de demostración (contraseña: Anatomia-xxxxxxxx):
  estudiante.universidad@example.com
  docente.universidad@example.com
  admin.universidad@example.com

Solo para ti, la administración: https://203-0-113-10.sslip.io/admin/gestion-xxxxxxxxxxxx/
  responsable.demo@example.com · contraseña: ...
```

Comparte la dirección y, si quieres que entren con cuenta, la contraseña de las cuentas de
demostración. La de la administración es solo para ti.

**Con un dominio propio** (después o desde el principio): apunta su registro DNS A a la IP del
servidor y, en una instalación nueva, usa
`curl -fsSL …/install.sh | sudo DEMO_DOMAIN=anatomia.tu-dominio bash`.

## 3. Mantenerla

| Tarea                                    | Orden (en el servidor)                                                                                                                                                                                                    |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Actualizar a la última versión de `main` | `sudo /opt/anatomy-lab-3d/infrastructure/demo/update.sh`                                                                                                                                                                  |
| Restablecer los datos ahora              | `sudo /opt/anatomy-lab-3d/infrastructure/demo/reset.sh`                                                                                                                                                                   |
| Ver el estado y los registros            | `cd /opt/anatomy-lab-3d/infrastructure/production && sudo docker compose ps` (o `logs -f web backend`)                                                                                                                    |
| Ver las credenciales otra vez            | `sudo cat /var/lib/anatomy-lab-3d-demo/credenciales.txt`                                                                                                                                                                  |
| Próximo reinicio nocturno                | `systemctl list-timers anatomy-lab-3d-demo-reset.timer`                                                                                                                                                                   |
| Desinstalar                              | `cd /opt/anatomy-lab-3d/infrastructure/production && sudo docker compose down -v`, después `sudo systemctl disable --now anatomy-lab-3d-demo-reset.timer` y borrar `/opt/anatomy-lab-3d` y `/var/lib/anatomy-lab-3d-demo` |

Los secretos están en `/opt/anatomy-lab-3d/infrastructure/production/.env` (solo root). Nunca
salen del servidor.

## Si algo falla

- **«No responde: ¿están abiertos los puertos 80 y 443?»**: Let's Encrypt necesita llegar al
  servidor por esos puertos para emitir el certificado. Ábrelos en el cortafuegos del proveedor y
  repite el comando de instalación (es seguro repetirlo: conserva los secretos y los datos).
- **El visor no carga un modelo**: comprueba con `sudo docker compose logs web` que se sirve
  `/modelos/...` sin errores.
- **Cualquier otro error**: el instalador para en el paso que falla y lo dice; los registros de
  los servicios están en `sudo docker compose logs`. El [manual de operación](OPERATIONS.md) sirve
  igual para la demostración.

## Qué no es

- No es la producción: no hay datos reales, el pago es simulado y no se envían correos.
- La anatomía real sigue **pendiente de revisión académica**, y así se muestra.
- Las cuentas de demostración comparten contraseña: cualquiera que la tenga puede cambiar datos
  de la universidad de ejemplo hasta el siguiente reinicio.

## Edición estática (sin servidor)

Sirve para enseñarlo sin crear cuentas ni alquilar un servidor
([ADR 0056](decisions/0056-edicion-estatica.md)). Es la misma web, con una copia del contenido
público, en dos sitios:

- **<https://alejgch5.github.io/ANATOMY-LAB-3D/>** (GitHub Pages, desde la rama `gh-pages`). Es
  pública y tiene todo, modelos 3D incluidos: es el enlace para enseñarla.
- <https://claude.ai/artifact/U6PZUWc2KDFmj3maW5yxrK>, una página de claude.ai del responsable,
  privada hasta que la compartas.

- **Funciona:** el atlas, el buscador (también con erratas), las fichas y sus relaciones, el
  visor 3D con los cinco modelos, el aprendizaje, la biblioteca y los catálogos de evaluaciones y
  planes.
- **No funciona:** las cuentas, el progreso, los cursos, las evaluaciones y los pagos. La propia
  web lo dice.
- **En claude.ai**, los **modelos 3D** solo llegan a tu organización y a quien invites como
  comentarista o editor. Con un enlace público de claude.ai se ve todo lo demás, y el visor
  explica por qué falta el modelo. En GitHub Pages no hay esa limitación.

### Actualizarla

Con la base de datos de desarrollo cargada (la misma anatomía que la demostración), desde
`apps/backend`:

```bash
python manage.py export_static_edition --output ../web/.edicion-estatica/datos
```

Y desde la raíz del repositorio:

```bash
pnpm --filter @anatomy-lab/web build:static
```

`apps/web/dist-static/` queda lista. Para GitHub Pages, desde la raíz del repositorio:

```bash
infrastructure/static-edition/publish-gh-pages.sh
```

El script hace un commit en `gh-pages` con esa carpeta, sin tocar tu rama ni tu directorio de
trabajo, y GitHub Pages la despliega en un minuto. Si no ha cambiado nada, no sube nada. A la
página de claude.ai (o a cualquier alojamiento de archivos estáticos) se sube la carpeta entera,
con sus rutas relativas.
