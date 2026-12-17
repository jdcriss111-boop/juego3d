# Serpientes y Escaleras 3D

## Estructura
- index.html: estructura, pantallas y carga de módulos.
- styles.css: interfaz adaptable y estilos.
- game.js: escena Three.js, tablero 3D, fichas, dado, reglas, turnos y sonidos.
- effects.css: efectos visuales, temas y ajustes de accesibilidad.

## Ejecutar en Windows
1. Descomprime `serpientes_escaleras_3d.zip`.
2. Abre la carpeta en Visual Studio Code.
3. Instala la extensión **Live Server**.
4. Abre `index.html` y pulsa **Go Live** (o clic derecho > Open with Live Server).
5. Se abrirá el juego en el navegador.

También puedes usar el servidor local incluido desde la terminal en la carpeta:
   py server.py
y visitar http://localhost:8000

Se necesita conexión a Internet para cargar Three.js desde jsDelivr y la fuente web. No requiere Node.js ni instalación de dependencias.

## Controles
- Interfaz adaptable a escritorio, tabletas y teléfonos.
- Arrastrar o deslizar: girar cámara; rueda o pellizco: zoom.
- Centrar cámara: volver a la vista inicial.
- Botón Lanzar dado: jugar el turno.
- Reiniciar: devolver todas las fichas a la casilla 1.
- Sonido: activar/desactivar efectos.
- Configuración: cambiar tema, volumen y reducir animaciones.

## Reglas implementadas
- 2 a 4 jugadores y nombres/colores editables.
- Multijugador local o partida contra la computadora.
- Temas Jungla, Cielo, Volcán y Espacio.
- Preferencias guardadas en el navegador.
- Efectos para dado, serpientes, escaleras y victoria; partículas ambientales.
- Movimiento táctil y opción para reducir animaciones.
- 100 casillas en recorrido serpenteante 10x10.
- Dado aleatorio 1–6 y animado.
- Avance casilla por casilla.
- Escaleras y serpientes automáticas.
- Exceso de 100: el jugador permanece en su casilla.
- Victoria al llegar exactamente a 100.
- Bloqueo de lanzamientos simultáneos y reinicio.
