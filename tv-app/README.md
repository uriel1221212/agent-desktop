# Antena TV

Antena TV es una app para ver canales de televisión gratuitos por internet. Funciona en el celular (Android e iPhone) y en la PC (Windows, Mac y Linux) con el mismo código.

Por defecto carga las listas públicas de [iptv-org](https://github.com/iptv-org/iptv), que solo reúnen transmisiones que los propios canales ofrecen gratis. También puedes agregar tus propias listas M3U o canales sueltos. La app no incluye ni desbloquea canales de pago.

## Qué hace

- Listas por idioma, por país (toda Latinoamérica, España y EE. UU.) y por temática (noticias, deportes, música, infantil, etc.).
- Búsqueda sin importar acentos, filtro por categoría, favoritos y canales recientes.
- Listas M3U propias desde una dirección web o un archivo, y canales sueltos.
- Pantalla completa, ventana flotante y botones para cambiar de canal.
- Teclado en la PC: ↑ y ↓ cambian de canal, F pone pantalla completa y / abre la búsqueda.
- Si no hay internet, muestra la última lista descargada.

## Descargar las apps ya compiladas

Cada cambio en `tv-app/` compila las apps en GitHub Actions (flujo **Antena TV**). En la pestaña *Actions* del repositorio, abre la última ejecución y descarga lo que necesites desde *Artifacts*:

| Archivo | Para | Cómo instalar |
| --- | --- | --- |
| `Antena-TV-Android` | Celular Android | Descomprime y abre `Antena-TV.apk`. Android te pedirá permitir instalar apps de origen desconocido. |
| `Antena-TV-PC-Windows` | Windows | `Antena-TV-Instalador-….exe` la instala; `Antena-TV-portable-….exe` funciona sin instalar. Si aparece SmartScreen, elige *Más información → Ejecutar de todas formas* (la app no está firmada). |
| `Antena-TV-PC-macOS` | Mac | Abre el `.dmg` y arrastra la app a Aplicaciones. La primera vez, ábrela con clic derecho → *Abrir* (no está firmada). |
| `Antena-TV-PC-Linux` | Linux | `.AppImage` (márcalo como ejecutable) o `.deb`. |

En iPhone, la forma más simple es la versión web: ábrela en Safari y elige *Compartir → Agregar a inicio*. Una app de la App Store necesita una Mac con Xcode y una cuenta de Apple Developer (ver abajo).

## Estructura

```
tv-app/
  web/       la app (HTML, CSS y JavaScript, sin compilación); también funciona como PWA instalable
  desktop/   envoltura de Electron para la PC
  mobile/    envoltura de Capacitor para Android e iOS
  tests/     pruebas del lector de listas M3U
```

## Probar en tu equipo

La versión web necesita un servidor local (no basta con abrir el archivo):

```bash
cd tv-app/web
npx serve .            # o: python3 -m http.server 8080
```

PC (Electron):

```bash
cd tv-app/desktop
npm install
npm start              # abre la app
npm run dist           # crea el instalador para tu sistema en dist/
```

Android (necesita Android Studio y JDK 21):

```bash
cd tv-app/mobile
npm install
npx cap add android
npm run icons
npx cap sync android
npx cap open android   # compila y ejecuta desde Android Studio
```

iPhone (necesita una Mac con Xcode): igual que Android, pero con `npx cap add ios`, `npx cap sync ios` y `npx cap open ios`.

Pruebas:

```bash
node --test tv-app/tests/m3u.test.js
```

## Por qué algunos canales no abren

- **El canal está caído.** Las transmisiones públicas cambian seguido; la app avisa y puedes pasar a otro.
- **Bloqueo por país.** Los canales marcados `Geo-blocked` solo funcionan desde su país.
- **CORS o http.** El navegador bloquea transmisiones que no permiten reproducirse desde otra página o que usan `http://`. Las apps de PC y Android no tienen esa limitación en la mayoría de los casos, así que abren más canales que la versión web.

## Legalidad

Usa solo listas de canales que se transmiten gratis o que tienes derecho a ver. Agregar listas de canales de pago sin licencia es piratería.

## Licencias

El reproductor usa [hls.js](https://github.com/video-dev/hls.js) (Apache 2.0), incluido en `web/vendor/`.
