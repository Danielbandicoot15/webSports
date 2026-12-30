# WebSports

**WebSports** es un prototipo de deportes 3D para jugar en pantalla grande usando uno o varios teléfonos como mandos.

La misma página HTML permite elegir entre dos modos:
- **Pantalla:** se abre en el PC o televisor, crea una sala y muestra un PIN numérico de seis cifras.
- **Mando:** se abre en el teléfono, permite introducir el PIN y utiliza los sensores de movimiento y los botones táctiles.

## Estado actual

- Servidor Node.js con Express y Socket.IO.
- Salas con PIN aleatorio de seis cifras.
- Hasta cuatro mandos conectados por sala.
- Retransmisión de orientación, aceleración, puntero y botones.
- Eventos de vibración enviados desde la pantalla al móvil.
- Interfaz adaptable para pantalla y mando en el mismo HTML.
- Menú con nueve deportes previstos.
- **Bolos 3D** es el primer deporte incluido en esta versión.
- Los otros deportes aparecen como opciones previstas y aún no están implementados.

## Requisitos

- Node.js 20 o superior.
- Navegador moderno con WebGL.
- Para sensores en teléfonos, abre WebSports mediante HTTPS. En iOS, acepta los permisos de movimiento desde el botón de conexión del mando.

## Instalación local

Clona el repositorio y entra en su carpeta:

```bash
git clone https://github.com/Danielbandicoot15/webSports.git
cd webSports
npm install
npm start
```

Abre en el ordenador:

```text
http://localhost:3000
```

Comprobación del servidor:

```text
http://localhost:3000/health
```

La ruta `/health` debe responder con JSON indicando `ok: true`.

## Conectar teléfonos

Para que otros dispositivos puedan conectarse, el servidor debe ser accesible desde ellos y el mando debe cargarse desde un contexto HTTPS.

Durante las pruebas locales puedes crear un túnel HTTPS hacia el puerto 3000, por ejemplo con ngrok:

```bash
ngrok http 3000
```

Abre la URL HTTPS del túnel en el PC y en cada teléfono. En el PC selecciona **Pantalla**; en cada móvil selecciona **Mando** e introduce el PIN que aparece en la pantalla.

También se puede desplegar el servidor en un proveedor que ejecute aplicaciones Node.js. Configura el comando de inicio como `npm start` y utiliza el puerto indicado por la variable de entorno `PORT`.

> **GitHub Pages no puede ejecutar este servidor Node.js.** Para el multijugador se necesita un alojamiento que mantenga activo Express y Socket.IO. El repositorio de GitHub guarda el código fuente, pero no sustituye al servidor.

## Estructura

```text
webSports/
├── package.json
├── server.js
├── README.md
└── public/
    └── index.html
```

## Controles de Bolos

- Inclina el teléfono suavemente a izquierda/derecha para apuntar.
- Ajusta la inclinación hacia delante/atrás para modificar la potencia.
- Pulsa **A** para lanzar.
- En PC también hay controles de teclado indicados dentro del juego.

Sujeta el teléfono con seguridad; no hace falta agitarlo ni lanzarlo físicamente.

## Tecnologías

- Node.js
- Express
- Socket.IO
- Three.js
- cannon-es
- Web Audio API
- DeviceOrientationEvent y DeviceMotionEvent

## Notas

- Las salas se almacenan en memoria; al reiniciar el servidor se cierran las salas activas.
- El prototipo usa Three.js y cannon-es desde CDN.
- No compartas secretos, tokens ni claves privadas en el repositorio.
