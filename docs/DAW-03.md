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
