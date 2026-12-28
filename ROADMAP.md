# BR Sonic Studio — Roadmap v0.5 Foundation
Actualización 27/12/2026. Basado en Music Ecosystem v2.0; no modifica su numeración. Estado describe evidencia, no porcentaje estimado.

| Fase | Alcance | Estado |
|---|---|---|
| SS-00A | Foundation & Audit | Auditoría técnica ejecutada: 14/14 regresiones, 12/12 renders preview, WAV binario verificado (1 descarga); pendiente validación física y perfil de RAM |
| SS-00B | Project Foundation: sesión, assets, pistas, tempo, derechos, tests | Siguiente recomendado, condicionado a autorización; contrato preliminar documentado |
| SS-01 | Smart Composition | Planificado |
| SS-02 | Instrumental Studio, exportación multipista real | Planificado |
| SS-03 | Lyrics Studio | Planificado |
| SS-04 | Music AI, adaptadores, colas, cuotas, costos/procedencia | Planificado; seguridad y pruebas del proveedor obligatorias |
| SS-05 | Voice Studio autorizado | Planificado |
| SS-06 | Track Studio (DAW-01–06) | Planificado |
| SS-07 | Smart Mixing (DAW-07–09) | Planificado |
| SS-08 | Smart Mastering | Planificado |
| SS-09 | Project Library | Planificado; base obligatoria desde SS-00B |
| SS-10 | Music Recognition | Planificado; análisis no reproductivo |
| SS-11 | Audio Engine Bridge | Planificado; contrato desde SS-00B |
| SS-12 | Beat Room Bridge | Planificado; publicación con confirmación explícita |

## DAW Studio (dentro de Sonic)
| Fase | Entregable | Dependencia |
|---|---|---|
| DAW-01 | Transporte/reloj, BPM, compás, loop, seek | SS-00A/B, validación física |
| DAW-02 | Timeline/pistas/clips/undo-redo | DAW-01, DAW-14 básico |
| DAW-03 | Grabación/importación autorizada, edición no destructiva | DAW-02 |
| DAW-04 | MIDI/Piano Roll | DAW-01/02 |
| DAW-05 | Step Sequencer | DAW-04 |
| DAW-06 | Instrument Studio | DAW-04/05, AE-05 |
| DAW-07 | Mixing Console | DAW-02/03 |
| DAW-08 | FX Rack | DAW-07, AE-06 |
| DAW-09 | Automatización | DAW-07/08 |
| DAW-10 | Stem Studio | AE-07, DAW-03 |
| DAW-11 | Hybrid/AI Studio | SS-02/04, DAW-02 |
| DAW-12 | Mastering | AE-09/10, DAW-07/08 |
| DAW-13 | Export Engine (WAV primero; MIDI/MP3/stems según capacidad) | DAW-02/12 avanzada |
| DAW-14 | Persistencia, snapshots, recuperación | SS-00B; básico antes de DAW-02 |
| DAW-15 | Performance & Stability | Continuo; AE-12 |
| DAW-16 | Collaboration | DAW-14, identidad/seguridad |
| DAW-17 | Commercial Bridge | SS-12, DAW-13, licencias |

Todos los DAW están planificados, no implementados. Se conservan hitos v0.5 Foundation (SS-00A/B, DAW-01); v0.6 DAW Lite; v0.7 Production; v0.8 Hybrid; v0.9 Professional Beta; v1.0 Studio. AE-00/01 se coordinan temprano, tras inventario y autorización separada; no se crea repositorio nuevo desde esta fase.

## Orden inmediato
- P0: comprobar Mac/iPhone, 15/30/60 s, BPM extremos, repetición y descarga/lectura de archivo, memoria y errores. Mantener IA externa sin habilitar; diseñar auth y cuota.
- P0: SS-00B contrato versionado, validación de sesión y assets, persistencia básica y regresión; diseño DAW-01.
- P1: DAW-01 transporte estable, luego DAW-02/03 más persistencia básica; paridad y criterio de extracción de Audio Engine.
- P2: capacidades musicales avanzadas, FX, híbrido, IA externa solo tras seguridad y costos verificados.
- P3: comercial y colaboración con autorización y contratos.

Referencias: [auditoría SS-00A](docs/SS-00A.md), [fundamentos DAW](docs/DAW-FOUNDATION.md). Rama de auditoría aislada, sin cambios de main o producción.
