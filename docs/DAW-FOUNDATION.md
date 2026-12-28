# DAW Studio — fundamentos propuestos (SS-00A)
Diseño no implementado. DAW vive en BR Sonic Studio; BR Audio Engine será biblioteca/servicio de procesamiento extraíble tras paridad, derechos y autorización.

## Límites
Sonic UI/Project domain → Session validation → Timeline/Transport → Audio Engine adapter → plan de eventos → grafo de render → exportación.
- Sonic posee sesión, historial, permisos, assets y experiencia de edición. Motor posee cálculo y procesamiento, no usuarios, comercio ni credenciales.
- La mezcla estéreo beta es un asset, no cuatro stems; no prometer pistas recuperables hasta render multipista real o separación autorizada.
- AI Studio, DAW Studio y Hybrid comparten la sesión, sin duplicar modelos de datos.

## Contrato candidato v0 (SS-00B deberá definir y probar)
Declarar schemeVersion y unidades; usar ticks musicales enteros (PPQ 960 recomendado, por confirmar) y posición de audio en frames enteros, sampleRate explícito; convertir mediante tempoMap versionado. Guardar timestamps UTC separados de reloj musical.
- Session: id, schemaVersion, revision, title, tempoMap, timeSignature, sampleRate, tracks[], assets[], masterBus, metadata.
- Track: id, type (audio/midi/instrument), name, clips[], gainDb, pan, mute, solo, busId, fx[].
- Clip: id, trackId, assetId o patternId, startTick, durationTicks, sourceOffsetFrames, fades, gainDb; edición no destructiva.
- Asset: id, mediaType, sampleRate, channels, frames, checksum, storageRef opaco, provenance (original/importado/autorizado, consentimiento/licencia/autoría), ownerId; no URLs públicas ni secretos en sesión.
- RenderRequest: schemaVersion, sessionRevision, range, outputFormat, sampleRate, channels, seed opcional, qualityProfile; jobId para seguimiento/cancelación.
- RenderResult: jobId, estado, assetId, métricas (frames, peak, RMS, clipping), engineVersion y advertencias. Idempotencia y errores tipados.

Persistencia inicial local y versionada; distinguir descriptor JSON de blobs; snapshots y migración sin perder datos, guardado atómico y recuperación probada. No crear DB ni credenciales en esta fase.

## DAW-01 Transport
Estados stopped, playing, paused; posición, seek, loop, tempo/compás y reloj de audio monotónico. La UI consume snapshots; no usar setInterval como fuente de precisión musical. Probar transiciones, reanudación, seek, loop, cambio de tempo, fin de sesión, suspensión/reanudación de contexto y prevención de dobles schedulers. Medir jitter/drift real antes de fijar SLA; validar físico en Mac/iPhone.

## SS-00B y gates
1. Extraer funciones puras en Sonic sin alterar interfaz ni formato WAV 0.4; conservar las 14 regresiones y 12 combinaciones de preview.
2. Validar esquema, referencias, duraciones, versiones, límites y datos inválidos; pruebas de roundtrip y migración.
3. Añadir contrato de adaptador local con sutura para BR Audio Engine; probar paridad por configuración y métricas.
4. Diseñar transport y render jobs cancelables; fijar tolerancias después del benchmark físico.
5. Confirmar titularidad/procedencia, límites y seguridad antes de independizar AE-00/01. DAW-02 solo tras DAW-01 y persistencia básica.

## Actualización SS-00B
El contrato v1 de sesión, adaptador BR Native y persistencia IndexedDB ya tienen implementación inicial; consultar [SS-00B](SS-00B.md) para límites y resultados. El transporte y los jobs cancelables siguen en DAW-01/fases posteriores. Ningún modelo de IA avanzado ni motor separado fue creado.
