# Limpio para Android

Una APK que instala dos íconos: **IG limpio** y **X limpio**. Cada uno abre la web
de la red en pantalla completa, sin barra de navegador, con su script de filtro ya
incluido (`app/src/main/assets`).

- Los links a la app oficial (`intent://`, `instagram://`, `twitter://`) quedan bloqueados.
- Un link de Instagram que aparece en X abre IG limpio, y al revés.
- Los demás links se abren en el navegador.
- Se pueden subir fotos y ver videos en pantalla completa.

## Compilar con GitHub, gratis y sin instalar nada

1. Crear un repositorio **privado** en github.com (por ejemplo `limpio-android`).
2. En el repo: *Add file → Upload files*. Arrastrar **todo el contenido** de esta carpeta,
   incluida la carpeta `.github`, y confirmar el commit en `main`.
3. Pestaña **Actions** → "Compilar APK". Tarda unos 5 minutos.
4. Cuando termina, la APK queda en **Releases** como `limpio.apk`.

Cada cambio que se sube (por ejemplo, un script nuevo en `assets`) genera una APK nueva
con número de versión mayor. Se instala encima de la anterior sin perder la sesión.

## Instalar en el teléfono

1. Pasar `limpio.apk` al teléfono (por WhatsApp, Drive, etc.) y abrirlo.
2. Android va a pedir permiso para "instalar apps desconocidas" a esa app: permitirlo.
3. Iniciar sesión en cada ícono **con usuario y contraseña**. "Continuar con Google"
   no funciona dentro de apps así: es una restricción de Google.

## Notas

- La firma de la APK no está en el repo: GitHub Actions la arma desde el secreto
  `LIMPIO_KEYSTORE_B64` (el archivo .jks en Base64). Guardá una copia del .jks fuera de GitHub:
  los secretos no se pueden volver a descargar, y sin esa firma no se pueden publicar
  actualizaciones que se instalen encima.
- Opcional: si en `gradle.properties` se pone `urlScripts=` con una carpeta web que tenga los
  `.user.js`, la app baja las versiones nuevas sola y las usa la próxima vez que se abre.
  Solo usa la copia bajada si su `@version` es mayor que la del script que viene adentro.
- La configuración del filtro de X (países, spoilers, etc.) se ajusta desde el panel del
  propio script, igual que en el iPhone.

## Base compartida de cuentas (X)

`base/` es un Worker de Cloudflare con una base D1. Ahí cada dispositivo sube los datos
**públicos** que averigua de cada cuenta de X (país, fecha de creación, cambios de @), y los
demás los bajan en vez de consultar a X. No se sube a quién sigue cada uno ni las permitidas.

Se publica sola con `.github/workflows/base.yml` cuando el repo tiene estos secretos
(Settings → Secrets and variables → Actions):

- `CLOUDFLARE_API_TOKEN`: token de Cloudflare con permisos de Workers Scripts (editar) y D1 (editar).
- `CLOUDFLARE_ACCOUNT_ID`: el ID de la cuenta de Cloudflare.
- `LIMPIO_CLAVE`: una clave inventada. Es la misma que después se carga en el panel de X limpio
  de cada dispositivo ("Cargar la clave de la base compartida").
