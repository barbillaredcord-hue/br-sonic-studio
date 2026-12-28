# DAW-04 — MIDI & Piano Roll
Fecha: 2026-12-27. Rama aislada desde DAW-03.

## Entregables
- Pistas y clips MIDI independientes del audio. Piano Roll táctil/desplazable con una octava y 16 pasos por compás; navegación de octava (0–127) y compás. Edición de pitch, posición relativa, duración y velocidad; selección, borrado y undo/redo.
- Clips de un compás inicial, desplazamiento, copia independiente y resize mediante timeline; división MIDI no incluida. Reproducción WAV de referencia local (seno con envolvente y velocidad), combinada con pistas de audio. No se implementan instrumentos avanzados ni síntesis en BR Audio Engine.
- Exportación Standard MIDI File tipo 1, PPQ 960, tempo y compás, canales independientes (hasta 15 pistas melódicas; excluye canal 10). Notas solapadas del mismo pitch y pista se unen en exportación con velocidad inicial; no se exportan WAV/FX dentro del MIDI. No incluye importación MIDI ni entrada de teclado físico.
- Sesión v3 con migración compatible v1/v2, almacenamiento IndexedDB sin cambios de estructura; notas persistidas sin WAV sintético como asset. Límites existentes de 60 s, 32 pistas/128 clips más 15 pistas MIDI, 512 notas por clip, 2048 por sesión y 360 s acumulados de notas. Sin IA externa.
- Preview local tonal es una referencia provisional de edición de notas, no un instrumento final ni un motor independiente. Se mantiene frontera entre Sonic Studio y BR Audio Engine.

## Pruebas
112/112 pruebas automatizadas aprobadas; 18 nuevas. Cubre migración v1/v2, validaciones, notas, historial, clips, límites, persistencia, mezcla audio/MIDI, salida PCM y estructura MIDI binaria. Pruebas físicas Mac/iPhone y entrada MIDI externa pendientes.
Próximo: DAW-05 Step Sequencer.

## Smoke test real en Preview
- Commit de implementación `435c16be7ab5877b38115d009516b1387ff5a260`, deployment `dpl_J9wGcRikJ2pCNXifHod3zMZdzftB` READY (preview).
- Chrome: entrada directa al DAW, creación de pista/clip MIDI (192 celdas), dos notas de prueba C4/E4, cambio de duración a 0,5 pulsos y velocidad 77, undo/redo, guardado r1, recarga y recuperación de dos notas, reproducción observada.
- Descarga MIDI binaria verificada: 71 bytes, MThd / formato 1, dos pistas (tempo + notas), PPQ 960. WAV descargado y analizado con Python wave: PCM16 estéreo, 32000 Hz, 85333 frames, 2,66665625 segundos.
- Main sigue en `31ce9cfab307ac4b49c40d24469d7cf376b70a27`; producción sigue en `dpl_nsjahdbypzDFFQf9jtRhqxwPS1L7`. BR Audio Engine no modificado.
