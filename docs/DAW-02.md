# DAW-02 — Timeline & Tracks
27/12/2026; base de desarrollo DAW-01 ede65f994a1f22b0cf0883cf4a410e5e299e9f23.

## Implementación
- daw/timeline.mjs: operaciones puras y atómicas sobre sesión v1 (pistas audio, nombre, orden y eliminación; clips, selección por ID, mover a otra pista, copiar, recortar por offset/longitud, eliminar). Snap libre/1/4 pulso/pulso/compás; límites de tiempo y referencias; historial de 40 pasos undo/redo en memoria y rebase de revisión después de guardar.
- daw/timeline-ui.mjs: regla por compases, clips visuales, pista seleccionada, scroll horizontal, zoom, playhead y seek desde regla, drag horizontal con mouse, controles numéricos/táctiles para mover/recortar, destino de pista, duplicar, ordenar, undo/redo. No usa innerHTML para nombres del usuario.
- daw/timeline-preview.mjs: composición de previsualización PCM16 estéreo de assets ya existentes y autorizados, posición y offset en frames, suma de clips simultáneos, silencios y límites de saturación. Conserva los bytes originales cuando el arreglo no cambia. No modifica el WAV fuente, ni genera stems, no extrae motor independiente. Los valores existentes de mute/solo/gain/pan se respetan; consola de mezcla sigue en DAW-07.
- sonic-engine.js: transport DAW-01 reproduce el arreglo renderizado, export WAV corresponde al arreglo y no al archivo fuente; guardar conserva descriptores y audio original en IndexedDB. Reabrir recalcula el arreglo; los resultados temporales no se duplican en almacenamiento. Si falla una edición, no se acepta el historial nuevo. Nueva generación reemplaza timeline previa con confirmación.

## Criterios y límites
- Máximo 60 s de línea de tiempo en la beta (mismo límite del transporte), 32 pistas, 128 clips, 360 s de trabajo acumulado por arreglo para acotar memoria. Si el duplicado supera 60 s se rechaza sin perder datos. Recorte no destructivo; duración se cuantiza a frames. Solapamiento puede saturar PCM, se reporta conteo. No hay mastering automático.
- Proyecto con cero clips puede guardarse, no reproduce ni exporta hasta que haya audio; undo permite recuperar borrados durante la sesión. El historial de edición actual no persiste entre recargas; IndexedDB conserva cinco revisiones guardadas conforme SS-00B.
- Actualmente solo la mezcla estéreo original de BR Native es el asset disponible. Las pistas pueden organizar copias/fragmentos del mismo audio, no separar instrumentos. Importación/grabación y nuevos assets propios llegan en DAW-03, piano roll en DAW-04; mezcla avanzada en DAW-07.
- No se modifica BR Audio Engine, main, producción, API externa ni otros proyectos. La IA externa permanece desactivada por defecto.

## Evidencia
Node v24.24.0: node --test tests/* → 75/75 PASS (57 regresiones + 18 nuevas). Pruebas: snap, identidad, límites, mover/copiar/recortar/reordenar, undo/redo, revisión y persistencia lógica, recuperación de fuente, PCM de silencios/offset/mezcla/saturación, WAV original idéntico, corrupción rechazada. Verificación sintáctica de módulos sin errores. Pendiente smoke Chrome remoto, prueba física iPhone/Mac y perfil de rendimiento/memoria.
