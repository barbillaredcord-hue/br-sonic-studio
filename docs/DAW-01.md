# DAW-01 — Transport & Session
27/12/2026; base SS-00B 95ffe70a472c32c1449d20a844c5b2de6c0852f5.
 
## Alcance implementado
- daw/transport.mjs: máquina de estados stopped/playing/paused; reloj inyectado, ancla temporal, posición en segundos/ticks PPQ 960, compás/pulso 4/4, BPM de la sesión, seek, replay, rango loop (mínimo 0.25 s), reglas de límites y eventos de metrónomo con intervalos semiabiertos.
- daw/web-audio-transport.mjs: adaptador de reproducción del WAV local ya renderizado. AudioContext.currentTime es reloj de autoridad; AudioBufferSourceNode único, reanudación/seek/loop vía reemplazo de la fuente, protección de decodificación tardía y eventos de fuente obsoleta, suspensión/recuperación manual. Metrónomo de pulsos originales con scheduling anticipado en reloj Web Audio; timer solo alimenta ventana, nunca calcula posición.
- sonic-engine.js/index.html: controles accesibles de DAW Studio, tiempo, pulso, compás, BPM, loop configurable, metrónomo y exportación previa. Generar/abrir/nuevo proyecto detiene la reproducción anterior, nuevo render carga sesión, reapertura recupera WAV/configuración. No se modifica el formato de sesión v1 ni el motor de generación. La IA externa mantiene bloqueo por defecto.
 
## Decisiones y límites
- Se reproduce una mezcla estéreo, no pistas separadas. BPM en transporte proviene de la sesión; modificar el control de ritmo cambia la siguiente generación, no cambia tempo de un WAV ya generado (no time stretching).
- Loop y metrónomo son estado de transporte temporal; no se guardan como preferencias del proyecto todavía. El rango se define en segundos; ir fuera de un loop activo lleva a su inicio. Stop vuelve a 0; play con loop activo fuera del rango vuelve al inicio del loop.
- Auto-pausa ante interrupción del contexto; el guardado/operaciones de proyecto pausan el transporte. Navegadores móviles pueden suspender audio o throttlear el scheduler; falta validar Safari físico y medir jitter.
- El módulo es exclusivo de Sonic Studio. No se crea ni modifica BR Audio Engine. Su futura integración requiere contrato versionado y paridad; el transporte de UI no depende de su repositorio. AE-00/01 puede avanzar por separado con autorización.
 
## Evidencia
Node v24.24.0: node --test tests/* → 57/57 PASS (37 anteriores + 20 nuevos DAW-01). Cobertura: reloj, estados, seek, fin, loops, beats sin duplicación, límites, reemplazo de fuente, decodificación cancelada/reemplazada, suspensión, click, doble play, errores. Las pruebas de Web Audio usan contexto simulado, no medición acústica. node --check de módulos nuevos y controlador sin errores.
 
Pendiente: smoke en preview, validación física Mac/iPhone, jitter real del metrónomo, reproducción con interrupciones del sistema y memoria. No afirmar SLA de latencia ni cierre físico.
