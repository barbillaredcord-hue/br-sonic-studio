# DAW-05 — Step Sequencer
Fecha: 2026-12-27. Rama de desarrollo aislada desde DAW-04.

## Alcance
- Secuenciador de ocho percusiones: kick, snare, clap, hi-hat cerrado/abierto, tom, crash y claves. Cuadrícula de 16 pasos por compás, patrones de 1, 2 o 4 compases, intensidad (1–127), activar/borrar, actualizar intensidad, selector de compás y posición de reproducción resaltada.
- Una pista de percusión por sesión; múltiples patrones, creación, duplicado, movimiento, cambio de longitud (no pierde golpes), borrado y undo/redo del timeline. Las notas son independientes de los assets de audio. No se incluyen presets de canciones, samples externos ni reproducción de material protegido.
- Sesión v4 migra v1–v3 sin pérdida, con validación de pitch GM, cuadrícula, duración, identidad y unicidad de paso. Conserva los límites de 60 s, 32 pistas, 128 clips, 512 notas/clip, 2048 notas/sesión. Persistencia local IndexedDB.
- Preview de percusión determinista con envolventes simples, ocho timbres de referencia. La mezcla WAV conserva las pistas de audio y MIDI; las colas se acortan al final del clip. Sin IA externa ni cambios al generador BR Native o al proyecto independiente BR Audio Engine. No incluye choke de hi-hats, swing, humanización ni instrumentos avanzados.
- MIDI SMF tipo 1 con PPQ 960, tempo/compás y canal GM 10 (byte de canal 9), junto a pistas melódicas en canales independientes. Exporta notas, no timbres; las notas solapadas del mismo pitch/canal se unen según la política DAW-04.
- El editor no añade patrones musicales automáticamente; el usuario controla todos los pasos.

## Verificación
130/130 pruebas Node aprobadas; 18 nuevas. Cubre esquema/retrocompatibilidad, pasos, intensidad, tamaños, límites, edición/historial, persistencia, voces, mezcla y salida WAV/MIDI. Validación física Mac/iPhone pendiente.

## Dependencia siguiente
DAW-06 Instrument Studio puede iniciar su UI y adaptador, pero no debe extraer ni duplicar el motor. Solicitar en el chat BR Audio Engine un contrato versionado de instrumentos y percusión, catálogo y render local original, con pruebas y licencia verificada. No modificar BR Sonic Studio desde ese proyecto; la integración consumidor se autoriza aquí.

## Smoke test real en Preview
- Commit `2cbb5ae6a91c5a4fc677f59cd3f42e3e0abbcc96`, deployment `dpl_7Z6btnbGamfmHGfZwz7fHuzHR7sF` READY (preview).
- Chrome: entrada DAW, 128 celdas, dos golpes, cambio de intensidad a 65; resize a dos compases, entrada de un golpe en el segundo compás y duplicado, undo/redo, guardado r1, recarga/reapertura de dos clips (tres golpes cada uno), reproducción observada. Corrección posterior del plural «compases» sin cambios funcionales.
- Descarga MIDI: 112 bytes, MThd, formato 1, dos pistas (tempo + percusión), PPQ 960, note-on 0x99/note-off 0x89. WAV analizado con Python wave: PCM16 estéreo, 32000 Hz, 341333 frames, 10,66665625 segundos.
- Main verificado intacto (`31ce9cfab307ac4b49c40d24469d7cf376b70a27`); producción sigue en `dpl_nsjahdbypzDFFQf9jtRhqxwPS1L7`. BR Audio Engine no modificado.
