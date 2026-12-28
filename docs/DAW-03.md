# DAW-03 — Audio Recorder & Editor

Fecha: 2026-12-27. Rama aislada a partir de DAW-02. Alcance exclusivo de Sonic Studio, sin cambios en main, producción ni BR Audio Engine.

## Entregables
- Entrada «Entrar al DAW Studio» desde la página principal, sin generar instrumental; navegación entre AI Studio y DAW Studio.
- Importación local de audio autorizado; formatos no WAV según capacidad de decodificación del navegador. Normalización WAV estéreo PCM16, 32 kHz; WAV canónico conservado sin recodificación. SHA-256 y procedencia de cada asset.
- Grabación de micrófono por MediaRecorder/getUserMedia, consentimiento explícito, detener/cancelar y limpieza de pistas, errores y límites. No monitorización ni envío remoto. Se detiene reproducción antes de grabar; no overdub sincronizado.
- Nuevas pistas independientes, inserción en posición o cursor, división de clips según cursor/snap, trim y edición no destructiva, undo/redo, transporte y exportación de arreglo.
- Sesión v2 con procedencia de importación/grabación; migración compatible de v1, persistencia local en IndexedDB. Los originales aportados no se alteran; se guarda el asset normalizado.
- Límites: 60 segundos de arreglo, 16 MB por entrada, 64 MB de assets vivos en historial, 32 pistas y 128 clips. La cuadrícula musical puede truncar una fracción inferior a un tick.

## Verificación
- Suite completa Node: 94/94 PASS, 19 nuevas respecto a DAW-02.
- Cobertura: migración, validación de derechos/procedencia, normalización y límites WAV, identidad e integridad de assets, división/offset, edición e historial, almacenamiento, grabador simulado (permisos, errores, cancelación, finalización y limpieza).
- Revisión física de micrófono, Safari/iPhone y latencia pendiente. Los formatos comprimidos dependen del navegador. No se afirma compatibilidad física ni overdub.
- IA externa permanece desactivada por defecto. No hay llamadas de generación externa, cambios en el motor independiente o integración nueva.

Próxima etapa propuesta: DAW-04 — MIDI/Piano Roll.

## Smoke test real en Preview
- Commit de implementación: `d05003c8b5dbb2a00ee9927d20bf31c7aec0ea54`; deployment `dpl_HLdKfigWtWSgHMtbLBYvJ1SAgeCS`, READY, no producción.
- Chrome: entrada directa desde inicio sin generar audio (0 pistas/0 clips), importación autorizada de fixture sintético mono PCM16 a 44,1 kHz (1 s), creación de pista y clip; división en cursor 0,5 s (2 clips, duración total 1 s); guardado r1 en IndexedDB, recarga y recuperación de los dos clips; reproducción observada y descarga WAV.
- WAV exportado y analizado con Python wave: 128044 bytes, 2 canales, PCM16, 32000 Hz, 32000 frames, 1 s, sin compresión.
- Micrófono real no activado; se mantienen pruebas simuladas y pendiente física.
- Main verificado sin cambios (`31ce9cfab307ac4b49c40d24469d7cf376b70a27`); deployment de producción intacto (`dpl_nsjahdbypzDFFQf9jtRhqxwPS1L7`).
