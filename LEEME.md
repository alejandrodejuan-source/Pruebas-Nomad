# Nomad Raid Challenge · Prototipo de app

Prototipo para la prueba de campo. Tiene dos partes que funcionan en el navegador, sin servidor ni base de datos:

- **App del participante** (`index.html`): mapa vectorial propio (pistas, curvas de nivel y relieve sombreado), que se ve nítido a cualquier zoom. El botón de la brújula elige *Norte arriba* o *Marcha arriba*; en este modo el mapa gira con el rumbo que da el GPS, sin usar la brújula del móvil, así que apenas gasta más batería. Mientras se navega, el mapa sigue la posición del equipo; si se arrastra, se queda quieto hasta pulsar ◎ (que se pone naranja mientras el mapa está suelto). Además: mapa con los WP y sus puntos, validación automática al entrar en el radio, puntos provisionales, hora límite, tiempo restante, distancia a meta, carné de ruta digital y envío del track en GPX. Se instala en el móvil (Android e iOS) y funciona sin cobertura.
- **Panel de organización** (`panel.html`): organizado por competición, con cinco pestañas:
  - **Resumen:** estado de cada etapa (Borrador, Publicada, Provisional, Definitiva), tracks recibidos y equipos en revisión. Desde aquí se exporta e importa la competición completa.
  - **Equipos:** inscritos con dorsal, equipo, categoría, piloto y copiloto. Se importan desde Excel o CSV. La categoría de cada equipo sale de aquí, no del móvil.
  - **Etapas:** cada etapa tiene tres partes. En *Recorrido* se crean los WP tocando el mapa, se arrastran para moverlos y se cambian o borran desde el propio punto. En *Tracks* se cargan los GPX y se ve quién falta. En *Resultados* se revisan anomalías (el mapa del track se puede ampliar a pantalla completa), se añaden penalizaciones manuales y se valida.
  - **General:** suma por categoría con el desempate del reglamento.
  - **Configuración:** puntos y radios por tipo de WP y categoría, penalizaciones, rangos de dorsales y detección de anomalías.

## 1. Publicarla

El GPS del navegador solo funciona con HTTPS, así que hay que alojar los archivos en una web segura. Todos los archivos van sueltos, sin subcarpetas.

**En Netlify (sitio pruebas-nomad):**

1. Descomprime el zip y abre la carpeta `nomad-app`.
2. Selecciona todos los archivos de dentro (Ctrl + A, o Cmd + A en Mac).
3. Arrástralos al recuadro *«Make a new agent run by prompting or dropping files»* del panel izquierdo del sitio.
4. Se crea una versión nueva. Si no pasa sola a *Live*, ábrela y pulsa *Publish*.
5. En *Manage → Who can see it*, el sitio debe ser público para que puedan abrirlo otros móviles.

Direcciones:

- App del participante: `https://pruebas-nomad.netlify.app/`
- Panel de organización: `https://pruebas-nomad.netlify.app/panel.html`

**El mapa:** son dos archivos que se suben junto con los demás: `mapa-gran-canaria.pmtiles` (pistas, carreteras, curvas…) y `mapa-gran-canaria-relieve.pmtiles` (sombreado del relieve). Ocupan 9,1 MB y 3,9 MB. Si faltan, la app funciona pero el mapa sale en blanco con los WP encima, y al pulsar *Descargar mapa de la etapa* avisa de que el mapa no está en el servidor. El servidor tiene que permitir descargas por partes («rangos HTTP»). Si Netlify no las permite o rechaza archivos tan grandes (recomienda no pasar de 10 MB por archivo), la app lo dice al descargar, y el mapa se puede alojar en GitHub Pages o en tu web.

**En otro hosting con HTTPS:** sube todos los archivos a una carpeta del servidor (por FTP o con el administrador de archivos) y abre esa carpeta en el navegador.

## 2. Instalar la app en el móvil

- **Android (Chrome):** abre la dirección y pulsa *Instalar app* o *Añadir a pantalla de inicio*.
- **iPhone (Safari):** abre la dirección, pulsa *Compartir* → *Añadir a pantalla de inicio*.

La primera vez pide permiso de ubicación: hay que aceptarlo.

## 3. Probarla en casa (modo simulación)

1. En la app, abre ☰ → *Etapa de prueba* (sur de Gran Canaria).
2. Escribe un dorsal y elige categoría.
3. Activa *Modo simulación*: cada toque en el mapa mueve tu posición.
4. Pulsa *Iniciar etapa* y ve tocando cerca de cada WP. Al entrar en su radio suena un aviso y suma los puntos.
5. Toca cerca de la META: la etapa se cierra y puedes enviar o descargar el GPX.

En el panel, *Resumen* → *Cargar competición de prueba* crea una competición con 5 equipos, 2 etapas y 8 tracks con distintos casos: salida adelantada, CP no pasado, retraso en meta, llegada fuera de tiempo, un track con saltos y un equipo que no envía track.

Los tracks grabados en simulación quedan marcados y el panel los señala en revisión.

## 4. Flujo de una competición

1. **Configuración:** revisa puntos, radios, penalizaciones y primer dorsal de cada categoría. Al crear una competición nueva (desplegable de arriba → *Nueva competición*) se copia la configuración de la actual.
2. **Equipos:** importa la lista de inscritos desde Excel o CSV (columnas Dorsal, Equipo, Categoría, Piloto, Copiloto) o añádelos a mano.
3. **Etapas → Nueva etapa → Recorrido:** rellena fecha, hora oficial, hora límite y ventanas de salida. Crea los WP en el mapa: elige el tipo (WP, WPR, WPRR, CP, SALIDA, META) y toca el mapa. Los nombres se ponen solos (WP01, WP02…). También puedes importar un GPX o KML de Google Earth y luego ajustar en el mapa.
4. **Publicar etapa:** el panel comprueba que no falte nada (una salida, una meta, ventanas, hora límite…). Al publicar, el recorrido y la configuración de esa etapa quedan congelados. *Exportar para participantes* genera el archivo que se manda a los equipos por WhatsApp; cada uno lo abre en la app con ☰ → *Cargar etapa*.
5. **Antes de salir, con wifi:** en la app, ☰ → *Descargar mapa de la etapa*. Del mapa del servidor se descarga solo la zona de la etapa (todos sus puntos más 3 km de margen) con todo su detalle, y se guarda en el móvil como un único archivo. Antes de empezar, la app dice el tamaño de la zona y cuántos MB son (la etapa de prueba, de 10 × 17 km, ocupa 2,1 MB). Si la descarga se corta, no se guarda nada a medias: basta con volver a pulsar. Sin cobertura se puede acercar todo lo que se quiera, porque las líneas se redibujan nítidas a cualquier escala. En Ajustes se pueden borrar los mapas de etapas anteriores.
6. **En carrera:** *Iniciar etapa* en la fila de salida. La app debe ir abierta en pantalla, en el soporte y conectada a la corriente. Al llegar a meta, la etapa se cierra sola y el equipo envía el GPX.
   - Si la app deja de grabar (pantalla bloqueada, cambio de app, llamada, app cerrada o más de 30 s sin señal GPS), lo anota. Al volver avisa al participante: *«La app ha estado 4 min sin grabar. Mantén la pantalla encendida y la app abierta»*. Los cortes viajan en el resumen firmado del GPX, y el panel los muestra como anomalía cuando superan el *Hueco sin señal (min)* de Configuración.
7. **Tracks:** arrastra los GPX recibidos. La lista muestra quién falta.
8. **Resultados:** revisa los equipos *En revisión*, añade penalizaciones manuales y valida. *Validar los … sin anomalías* valida de una vez los que no tienen avisos. Al terminar, *Cerrar como definitiva*.
   - **Columna App:** los puntos que la app mostró al equipo durante la etapa. Viajan en el GPX firmados junto con el track. Si no coinciden con lo que el panel encuentra en el track (un WP o la meta), el equipo pasa a *En revisión* con el detalle.
   - **Correcciones del director:** en el detalle de cada equipo, cada WP se puede *Anular* o *Dar por alcanzado*, y se pueden sumar o restar puntos. Siempre hay que indicar un motivo. Las correcciones quedan anotadas (✎ en la tabla y en el CSV), cuentan en la general y quitan la validación del resultado hasta revisarlo de nuevo. Con la etapa definitiva no se pueden hacer.
9. **General:** se actualiza sola. Se puede incluir o no las etapas aún provisionales y exportar a CSV.

Si cambias la configuración con etapas ya publicadas, esas etapas no cambian. Si quieres aplicarla a una de ellas, usa *Aplicar configuración actual* dentro de la etapa.

**Copia de seguridad:** el panel guarda todo en el navegador del ordenador. Usa *Exportar competición* (en Resumen) cada día de carrera; el archivo lleva también los tracks y se puede abrir en otro ordenador con *Importar competición*.

## 5. Qué comprobar en la prueba de campo

- Precisión del GPS y validación de WP con radios reales, en Android y en iPhone.
- Consumo de batería en 4–6 horas con la pantalla encendida.
- Que el mapa descargado se ve sin cobertura (modo avión) y que las pistas del mapa coinciden con las reales.
- Que el envío del GPX por WhatsApp llega bien y el panel lo lee.
- Tiempo que tarda la organización en tener la clasificación.

## Limitaciones del prototipo

- **El track no se envía solo.** Se comparte desde el móvil al terminar. El envío automático necesita un servidor, que es el siguiente paso.
- **iPhone:** si la pantalla se apaga o se cambia de app, iOS deja de dar posiciones. La app pide mantener la pantalla encendida, pero el equipo no debe salir de ella.
- **Mapas:** la app usa el mapa propio, hecho con datos de OpenStreetMap (pistas y caminos) y del modelo de elevación Copernicus (curvas y relieve). Se puede usar sin pagar licencias, citando las fuentes. Por ahora solo hay mapa de Gran Canaria; para Marruecos se genera igual con los datos de esa zona. El **panel** sigue usando OpenTopoMap.
- **Datos del panel:** se guardan solo en el navegador del ordenador donde se usa. No hay usuarios ni acceso compartido; para trabajar en otro ordenador hay que exportar e importar la competición.
- **Leer Excel** necesita conexión la primera vez. Sin conexión, guarda la lista como CSV.
- **Hora oficial:** se elige por etapa en el panel (Marruecos UTC+1, o UTC+0 en Ramadán).

## Archivos

| Archivo | Qué es |
| --- | --- |
| `index.html` | App del participante |
| `panel.html` | Panel de organización |
| `core.js` | Cálculo de WP, penalizaciones, anomalías y lectura/escritura de GPX (lo comparten app y panel) |
| `maplibre-gl.*`, `pmtiles.js`, `mapa-etapa.js`, `estilo-mapa.js`, `glifos-*` | Motor del mapa, recorte de la zona de cada etapa, colores del mapa y letras de los rótulos |
| `mapa-gran-canaria*.pmtiles` | El mapa de Gran Canaria (datos de OpenStreetMap del 1/12/2026 y Copernicus DEM) |
| `sw.js`, `manifest.webmanifest`, `icon*` | Instalación en el móvil y funcionamiento sin cobertura |
| `demo-…` | Competición de prueba: dos etapas, inscritos y tracks (panel → Resumen → *Cargar competición de prueba*) |
