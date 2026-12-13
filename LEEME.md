# Tienda 3D: versión HTML + Google Sheets

La misma tienda y el mismo panel admin, pero hechos solo con **HTML, CSS y JavaScript**.
La base de datos es una **planilla de Google Sheets** y las fotos se guardan en tu **Google Drive**.
No necesitás pagar hosting.

## Probarla ya (sin configurar nada)

Descomprimí el zip y abrí `index.html` con doble clic. Se abre en **modo demo**, con productos de ejemplo, así ves cómo queda.

## Conectarla a tu Google Sheet (unos 10 minutos)

### 1. Crear la planilla y pegar el script
1. Entrá a [sheets.new](https://sheets.new) y creá una planilla nueva. Ponele un nombre, por ejemplo "Tienda 3D".
2. En el menú andá a **Extensiones → Apps Script**.
3. Borrá todo lo que aparece en el editor y pegá el contenido completo de `apps-script/Codigo.gs`.
4. En la línea `const CLAVE_ADMIN = 'cambiar-esta-clave';` poné **tu contraseña** entre las comillas. Es la que vas a usar para entrar al panel.
5. Guardá con el ícono del disquete.

### 2. Crear las pestañas
1. Arriba, en el selector de funciones, elegí **configurar** y apretá **▶ Ejecutar**.
2. Google te pide permisos: **Revisar permisos**, elegí tu cuenta, después **Configuración avanzada → Ir a (nombre del proyecto)** y **Permitir**. Te lo pide porque el script es tuyo y no está "verificado" por Google. Es normal.
3. Volvé a la planilla. Ahora tiene las pestañas **Productos, Categorias, Ajustes, Visitas y Eventos**, con un producto de ejemplo.

### 3. Publicar el script como "aplicación web"
1. En Apps Script: **Implementar → Nueva implementación**.
2. Tocá el engranaje ⚙ y elegí **Aplicación web**.
3. Completá así:
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier usuario**
4. **Implementar** y copiá la **URL de la aplicación web** (termina en `/exec`).

### 4. Pegar la URL en la tienda
> En tu copia ya está pegada la URL de tu Apps Script, así que este paso ya está hecho.

Abrí `config.js` con el Bloc de notas y pegá la URL entre las comillas:

```js
window.TIENDA_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/XXXXXXXX/exec'
};
```

Guardá y abrí `index.html`. Ya muestra los productos de tu planilla.
Abrí `admin.html`, entrá con tu contraseña, completá **Ajustes** (sobre todo tu usuario de **Instagram**) y cargá tus productos.

## Pedidos por Instagram y/o WhatsApp

- Si completás tu **Instagram** en Ajustes, los clientes pueden mandar el pedido por mensaje de Instagram.
- Si además completás tu **WhatsApp**, se habilita también esa opción: en el carrito aparecen los dos botones ("Enviar pedido por Instagram" y "Enviar pedido por WhatsApp") y en cada producto los dos botones de consulta.
- En **Canal principal** elegís cuál aparece primero y cuál usa el botón flotante.

Instagram no permite que una página deje el mensaje escrito en el chat. Por eso, con Instagram:
1. La tienda **copia** el pedido (o la consulta) y muestra una ventanita con el texto. Todavía no abre Instagram.
2. El cliente toca **Abrir Instagram** y se abre el chat con tu cuenta.
3. Mantiene apretado, toca **Pegar** y lo envía.

Con WhatsApp el mensaje ya llega escrito. En los dos casos el carrito se vacía después de enviar el pedido.

## Publicarla en internet gratis

Opción más fácil, **Netlify Drop**:
1. Entrá a [app.netlify.com/drop](https://app.netlify.com/drop) (podés crear la cuenta con Google).
2. Arrastrá la carpeta completa de la tienda (la que tiene `index.html`).
3. Te da un link del tipo `https://nombre.netlify.app`. En la configuración del sitio podés cambiarle el nombre o conectar tu dominio.

Otras opciones gratis: GitHub Pages, Cloudflare Pages o Vercel.
Cada vez que cambies `config.js` o algún archivo, volvé a arrastrar la carpeta. **Los productos no**: esos se cargan desde el panel o la planilla y se ven al instante.

## Publicada en Vercel: carga rápida y visible para Google y las IA

En Vercel la tienda se arma con los productos **ya escritos en la página** (lo hace `build.js`, lo indica `vercel.json`). Así:
- carga al instante, sin esperar a la planilla;
- Google, ChatGPT y otras IA pueden leer cada producto con su precio;
- cada producto tiene su propia dirección (`/p/nombre-del-producto/`) y al compartirla se ve con su foto;
- se generan `sitemap.xml`, `robots.txt`, `llms.txt` y `productos.json` (la lista de productos para IA).

Los visitantes igual ven los cambios de la planilla al momento. Las páginas fijas (las que leen las IA) se rearman cada vez que Vercel publica.

**Para que se rearmen solas cuando cambiás productos:**
1. En Vercel: tu proyecto → **Settings → Git → Deploy Hooks**. Nombre: `planilla`, rama: `main` → **Create Hook** y copiá la URL.
2. En Apps Script pegala en `const VERCEL_DEPLOY_HOOK = '';` (entre las comillas) y guardá.
3. Elegí la función **activarActualizacionAutomatica** y apretá **▶ Ejecutar**. Aceptá los permisos.
4. **Implementar → Administrar implementaciones → ✏️ → Nueva versión → Implementar.**

Desde ahí, hasta 10 minutos después de cada cambio, Vercel vuelve a armar la página (tarda 1 o 2 minutos más). Sin el hook, se actualiza cuando hacés **Redeploy** en Vercel o subís algo al repositorio.

## Cómo se usa

- **Panel** (`admin.html`): Estadísticas, Productos (con subida de fotos), Categorías y Ajustes.
- **También podés editar directo en la planilla**: cada fila de "Productos" es un producto. En `destacado` y `publicado` poné SI o NO. En `disponibilidad` poné disponible, a_pedido o agotado. En `fotos` va un link por renglón (sirven links de Google Drive compartidos). Los cambios hechos a mano en la planilla pueden tardar **hasta 5 minutos** en verse, por la memoria rápida. Los que hacés desde el panel se ven enseguida.
- **Visitas**: cada visita queda como una fila en la pestaña "Visitas" y cada clic a WhatsApp, producto agregado o pedido enviado en "Eventos". El panel hace los gráficos. Tus visitas desde el navegador donde entraste al panel no se cuentan.
- **Instagram**: en la bio poné el link de tu tienda con `?utm_source=instagram` al final, por ejemplo `https://nombre.netlify.app/?utm_source=instagram`, y vas a ver cuántas visitas llegan de ahí.

## Productos con varias versiones y precios distintos

En **Opciones** del producto poné una versión por renglón. Si una versión tiene otro precio, escribilo después de una barra:

```
Chico | 3500
Mediano | 5000
Grande | 7000
```

La tienda muestra "Desde $3.500", el cliente elige la versión y el precio cambia solo. En el pedido llega la versión con su precio. Las opciones sin precio (por ejemplo `Rojo`) usan el precio normal del producto. Si todas las opciones tienen precio, podés dejar vacío el precio del producto.

## Cambiar la contraseña o actualizar el script

1. Cambiá `CLAVE_ADMIN` (o el código) en Apps Script y guardá.
2. **Implementar → Administrar implementaciones → ✏️ Editar → Versión: Nueva versión → Implementar.**
   Así se mantiene **la misma URL** y no tenés que tocar `config.js`.

## Bueno saber

- Es ideal para **probar y para tiendas chicas o medianas** (cientos de productos y miles de visitas por mes). Google Apps Script es gratis, pero tiene límites de uso diarios y es un poco más lento que un servidor propio: la primera carga tarda 1 o 2 segundos y después queda guardada en el navegador.
- La contraseña vive en el script, que es privado y solo lo ves vos. Igual, no la compartas y no uses la misma de tu mail.
- Las fotos que subís desde el panel quedan en la carpeta **"Tienda 3D - fotos"** de tu Drive, compartidas como "cualquiera con el link puede ver" para que se vean en la tienda.
- Los pedidos llegan por Instagram o WhatsApp. No hay cobro online.

## Archivos

```
index.html, tienda.js, tienda.css   la tienda
admin.html, admin.js, admin.css     el panel
config.js                           acá va la URL de tu Apps Script
demo.js                             productos de ejemplo (modo demo)
apps-script/Codigo.gs               el código que va en tu Google Sheet
build.js, vercel.json               arman la versión rápida en Vercel (no se tocan)
```
