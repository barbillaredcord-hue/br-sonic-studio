# BR Sonic Studio — Roadmap v0.5 Foundation / v0.6 DAW Lite — Native-first
Actualización 28/12/2026. Basado en Music Ecosystem v2.0; no modifica su numeración. Estado describe evidencia, no porcentaje estimado.

| Fase | Alcance | Estado |
|---|---|---|
| SS-00A | Foundation & Audit | Auditoría técnica ejecutada: 14/14 regresiones, 12/12 renders preview, WAV binario verificado (1 descarga); pendiente validación física y perfil de RAM |
| SS-00B | Project Foundation: sesión, assets, pistas, tempo, derechos, tests | Implementado en rama aislada: sesión v1, WAV/activos, revisiones, guardado local IndexedDB, adaptador BR Native; 37/37 pruebas, smoke preview de guardado/recarga y conflicto PASS; validación física pendiente |
| SS-01 | Smart Composition | Planificado |
| SS-02 | Instrumental Studio, exportación multipista real | Planificado |
| SS-03 | Lyrics Studio | Planificado |
| SS-04 | BR Music AI: interpretación musical, adaptador local, generación original, colas y procedencia | Planificado; IA externa opcional desactivada por defecto |
| SS-05 | Voice Studio autorizado | Planificado |
| SS-06 | Track Studio (DAW-01–06) | Planificado |
| SS-07 | Smart Mixing (DAW-07–09) | Planificado |
| SS-08 | Smart Mastering | Planificado |
| SS-09 | Project Library | Planificado; base obligatoria desde SS-00B |
| SS-10 | Music Recognition | Planificado; análisis no reproductivo |
| SS-11 | Audio Engine Bridge | Planificado; contrato desde SS-00B |
| SS-12 | Beat Room Bridge | Planificado; publicación con confirmación explícita |

## Estrategia aprobada: IA musical propia
BR Audio Engine será el motor principal de Sonic Studio. BR Native (síntesis procedural y composición por reglas) es el punto de partida, no un modelo neuronal entrenado. No depender de créditos de terceros. Local AI usará únicamente modelos y datos con derechos/licencias compatibles; BR Cloud AI será infraestructura propia si se justifica. La IA externa permanece aislada y apagada por defecto, sin fallback automático, sin consumir créditos. Su activación futura requiere autorización, presupuesto, identidad/cuotas y pruebas adicionales.

| Etapa | Entregable | Dependencia / gate |
|---|---|---|
| AE-00/01 | Inventario, licencia, extracción controlada y contrato versión 1 | SS-00A/B, pruebas de paridad; autorización separada de repositorio |
| AE-02/03 | Análisis y Music Intelligence (tempo, tonalidad, contexto y confianza) | Fixtures originales/autorizados, métricas |
| AE-04 | Smart Composition: ritmo, armonía, estructura, MIDI original, interpretación de prompts | SS-01, plan de eventos verificable |
| AE-05 | Sound Engine: instrumentos, síntesis, scheduler, stems reales | DAW-01/05/06; pruebas de audio y rendimiento |
| AE-06 | Processing Engine: formatos, efectos, medición | WAV y roundtrip |
| AE-07/08 | Stem y Voice Engine | Material autorizado, consentimiento y límites |
| AE-09/10 | Mixing y Mastering Engine | Buses, métricas y calidad verificable |
| AE-11 | Local AI Model Manager y experimentos con modelos abiertos | Evaluar licencias, datos, RAM, inferencia y cómputo antes de seleccionar modelo; sin entrenamiento masivo inicial |
| AE-12 | Performance Engine | Perfil Mac/iPhone, cancelación, CPU/RAM |
| AE-13/14 | API/SDK y Ecosystem Bridge; eventual BR Cloud AI | Compatibilidad, auth, cuotas internas, costos de infraestructura |

Secuencia: refactor y composición propia → interpretación musical/MIDI y pistas reales → instrumentos/mezcla → inferencia local y experimentos con datos autorizados → IA vocal consentida → posible entrenamiento especializado y nube propia. No afirmar modelos propios avanzados hasta tener evidencia.

## DAW Studio (dentro de Sonic)
| Fase | Entregable | Dependencia |
|---|---|---|
| DAW-01 | Transporte/reloj Web Audio, play/pause/stop, posición musical, metrónomo, loop y seek | Implementado en rama aislada; 57/57 pruebas (20 nuevas), smoke real preview PASS y WAV válido; validación física pendiente |
| DAW-02 | Timeline/pistas/clips/undo-redo; zoom, snap, edición no destructiva, reproducción/exportación de arreglo | Implementado en rama aislada; 75/75 pruebas (18 nuevas), smoke preview edición y recuperación WAV PASS; validación física pendiente |
| DAW-03 | Audio Recorder & Editor: acceso directo, grabación/importación autorizada, división y edición no destructiva | Implementado en rama aislada; 94/94 pruebas (19 nuevas), smoke preview importación, división, persistencia y WAV PASS; verificación real de micrófono pendiente |
| DAW-04 | MIDI & Piano Roll: notas editables, clips, WAV de referencia y exportación SMF | Implementado en rama aislada; 112/112 pruebas (18 nuevas), smoke preview edición, persistencia y MIDI/WAV PASS; validación física pendiente |
| DAW-05 | Step Sequencer: patrones de percusión editables, intensidad, MIDI GM y WAV de referencia | Implementado en rama aislada; 130/130 pruebas (18 nuevas), smoke preview patrón, persistencia y MIDI/WAV PASS; validación física pendiente |
| DAW-06 | Instrument Studio | DAW-04/05, AE-05 |
| DAW-07 | Mixing Console | A–G cierre técnico documentado; CI #18: 195 Node + 6 navegador + 4 benchmarks; Preview y aceptación física pendientes |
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

DAW-01 implementa el transporte sobre la mezcla estéreo y la sesión SS-00B; DAW-02 incorpora edición multipista básica de clips de la mezcla existente; DAW-03 incorpora entrada directa al DAW vacío, captura/importación local y división de clips con persistencia v2 compatible con v1; DAW-04 incorpora edición MIDI no destructiva, previsualización tonal básica y exportación SMF, con sesión v3 compatible con v1/v2. DAW-05 incorpora patrones rítmicos con ocho voces de referencia, 16 pasos por compás, edición de intensidad y exportación MIDI canal 10; sesión v4 compatible con v1–v3. DAW-06 sigue condicionado a AE-05; DAW-07 A–G verificadas técnicamente en CI y documentadas; DAW-08–17 siguen planificados. Todavía no hay overdub sincronizado, stems generados independientes, instrumentos avanzados ni time stretching. Se conservan hitos v0.5 Foundation (SS-00A/B, DAW-01); v0.6 DAW Lite; v0.7 Production; v0.8 Hybrid; v0.9 Professional Beta; v1.0 Studio. AE-00/01 se coordinan temprano, tras inventario y autorización separada; no se crea repositorio nuevo desde esta fase.

## Orden inmediato
- P0: comprobar Mac/iPhone, 15/30/60 s, BPM extremos, repetición y descarga/lectura de archivo, memoria y errores. Mantener IA externa sin habilitar; diseñar auth y cuota.
- P0: completar SS-00B/DAW-01 físico (Mac/iPhone), revisar paridad y recuperación ante cuota; AE-00/01 en su propio proyecto/chat con autorización separada.
- P1: DAW-01–05 validación física y DAW-06 Instrument Studio como próxima fase, condicionado al contrato independiente AE-05; conservar persistencia básica y paridad del transporte. BR Audio Engine se coordina mediante contratos, sin cambios desde este proyecto.
- P2: composición e IA musical propias, FX e híbrido; evaluar modelos locales con licencia. IA externa solo opt-in futuro con seguridad y costos verificados.
- P3: comercial y colaboración con autorización y contratos.

Referencias: [auditoría SS-00A](docs/SS-00A.md), [fundamentos DAW](docs/DAW-FOUNDATION.md). [Implementación SS-00B](docs/SS-00B.md). [Implementación DAW-01](docs/DAW-01.md). [Implementación DAW-02](docs/DAW-02.md). [Implementación DAW-03](docs/DAW-03.md). [Implementación DAW-04](docs/DAW-04.md). [Implementación DAW-05](docs/DAW-05.md). Rama aislada, sin cambios de main o producción.

## DAW-07 — evidencia de desarrollo
- A–E.4: controles, medidores offline, master y UI; [CI #4](https://github.com/barbillaredcord-hue/br-sonic-studio/actions/runs/52260133300): 187 pruebas unitarias y 2 de navegador (Chromium y WebKit emulado) aprobadas.
- F: persistencia IndexedDB, recuperación WAV idéntica SHA-256, exportación de pistas alineadas Mixed/Dry y ZIP con CRC32/manifiesto, descarga e invalidación de ZIP obsoleto verificadas en [CI #13](https://github.com/barbillaredcord-hue/br-sonic-studio/actions/runs/52262678866): 191 unitarias + 6 navegador. Límite PCM 64 MiB; master excluido de pistas; no separación de fuentes DAW-10. Validación física pendiente.
- G: precisión, rendimiento y regresiones verificados; cierre técnico en docs/DAW-07.md; Preview y validación física pendientes. Sin cambios a main, producción ni BR Audio Engine.

### DAW-07G — evidencia integrada (2026-12-28)

- G.1–G.5: CI #18 exitoso: 195 pruebas Node, 6 Chromium/WebKit, 4 benchmarks deterministas sin clipping. https://github.com/barbillaredcord-hue/br-sonic-studio/actions/runs/52263865165
- Light 4 pistas/15 s: 103.13 ms, 98.61 MiB pico RSS acumulado; Standard 8/30 s: 264.02 ms, 144.20 MiB; Advanced 16/60 s: 719.04 ms, 203.21 MiB; Stress 32/60 s: 1117.61 ms, 280.21 MiB.
- Stress: 15 MIDI + 17 audio, 352 segundos acumulados de clips. Render offline Linux, no latencia de reproducción en tiempo real ni benchmark físico Mac/iPhone. G.6 cierre documental en docs/DAW-07.md; Preview y validación física pendientes.

## Professional Studio Interface (UX-01)
| Fase | Entregable | Estado |
|---|---|---|
| UX-01A | Navegación por módulos sin reiniciar sesión | CI #25 aprobado: [validación](https://github.com/barbillaredcord-hue/br-sonic-studio/actions/runs/52265502603) |
| UX-01B | Transporte compacto compartido, sticky en pantallas de altura suficiente, ajustes desplegables | Cierre técnico: [CI #30](https://github.com/barbillaredcord-hue/br-sonic-studio/actions/runs/52393579584), 195 Node + 10 navegador + 4 benchmarks sin clipping; Vercel exitoso. Aceptación física pendiente |
| UX-01C | Timeline profesional | Cierre técnico: [CI #36](https://github.com/barbillaredcord-hue/br-sonic-studio/actions/runs/52394825714), 195 Node + 12 navegador + 4 benchmarks; aceptación física pendiente |
| UX-01D | Piano Roll | Cierre técnico: [CI #41](https://github.com/barbillaredcord-hue/br-sonic-studio/actions/runs/52395746560), 195 Node + 14 navegador + 4 benchmarks; aceptación física pendiente |
| UX-01E | Step Sequencer | Cierre técnico: [CI #47](https://github.com/barbillaredcord-hue/br-sonic-studio/actions/runs/52396736008), pruebas Node, navegador y benchmarks aprobados tras corregir alineación de etiquetas; aceptación física pendiente |
| UX-01F | Mixing Console | Cierre técnico: [CI #52](https://github.com/barbillaredcord-hue/br-sonic-studio/actions/runs/52397173189), 195 Node + 18 navegador + 4 benchmarks; aceptación física pendiente |
| UX-01G | Responsive y accesibilidad | Cierre técnico: [CI #57](https://github.com/barbillaredcord-hue/br-sonic-studio/actions/runs/52397966299), 195 Node + 20 navegador + 4 benchmarks; aceptación física pendiente |
| UX-01H | Validación integrada | Cierre técnico: [CI #66](https://github.com/barbillaredcord-hue/br-sonic-studio/actions/runs/52417482490), 198 Node + 22 navegador (Chromium/WebKit) + 4 benchmarks sin clipping. Guardado y recuperación verificados tras corregir persistencia binaria; aceptación física pendiente |

UX-01B reutiliza los controles y IDs del transporte existente, sin cambiar su motor; conserva el panel de proyectos y sus elementos DOM entre AI Studio y DAW. La barra permanece accesible en los módulos, con comportamiento no fijo en ventanas de altura reducida (hasta 420 px). No modifica main, producción ni BR Audio Engine.

UX-01C mejora la presentación del arreglo y el acceso a controles existentes. El inspector conserva los comandos originales y no cambia contratos, persistencia ni renderizado. En pantallas pequeñas conserva edición numérica y desplazamiento táctil; el arrastre sigue limitado al ratón. No incluye formas de onda reales ni automatización.

UX-01D conserva la resolución de dibujo de 1/16 y los comandos MIDI existentes; permite elegir duración e intensidad al crear notas, visualizar intensidad y extensión por celdas, y navegar por compases. No incorpora instrumentos avanzados, reproducción por tecla ni arrastre/resize de notas; la duración exacta se edita en el inspector.

UX-01E conserva las ocho voces de referencia, 16 pasos por compás y patrones de 1/2/4 compases. Añade navegación visual con conteo, intensidad por golpe, etiquetas fijas y lectura del paso que se reproduce. No modifica síntesis, contrato de percusión ni incorpora kits externos o swing.

UX-01F conserva la mezcla renderizada y sus comandos de volumen/pan/mute/solo, master, restauración y exportación. Los filtros solo afectan la visibilidad; los medidores son mediciones offline del render, sin análisis en tiempo real ni FX nuevos.

UX-01G mantiene zoom de navegador permitido, áreas seguras, inputs móviles de 16 px, objetivos táctiles adecuados en controles principales, desplazamiento interno y foco visible; añade navegación espacial con flechas en módulos y rejillas, y evita mostrar el panel de proyectos en módulos no relacionados. No equivale a certificación WCAG ni validación con lector de pantalla o iPhone físico.


UX-01H añade una prueba integrada de navegador con señal PCM de calibración sintética, sin música de terceros. Comprueba permisos de importación, transporte, edición reversible, exportaciones MIDI/ZIP y WAV idéntico tras recuperar un proyecto de audio, MIDI y batería. No sustituye pruebas físicas de micrófono, iPhone, Mac, audición o lector de pantalla.


UX-01H: el almacenamiento IndexedDB conserva la API de Blob WAV y la verificación de checksum, pero persiste ArrayBuffer. Registros anteriores con Blob permanecen legibles; las escrituras comprueban revisión de forma atómica tras preparar bytes fuera de la transacción. No cambia el formato de exportación ni el motor independiente.


**Cierre técnico UX-01 (28 dic 2026):** ocho fases validadas en CI. La prueba integral confirma importación, transporte, timeline, MIDI, batería, mezcla, exportación y recuperación con WAV idéntico en Chromium y WebKit. Pendientes de aceptación física: Mac/iPhone, micrófono, audición y lector de pantalla; los benchmarks corresponden al runner CI, no a hardware físico. No se modifica main, producción ni BR Audio Engine. DAW-06 sigue condicionado a entrega y validación del contrato de consumidor.


## Instrument Studio — DAW-06

| Fase | Alcance | Estado |
|---|---|---|
| DAW-06A | Consumer Foundation: frontera de catálogo, validación de instrumentos, revisión de presets, parámetros y planificación de pistas MIDI/batería | Cierre técnico de preparación: [CI #76](https://github.com/barbillaredcord-hue/br-sonic-studio/actions/runs/52432740629) Node, navegador y benchmarks aprobados; aceptación física pendiente |
| DAW-06B | Adapter de proveedor versionado, negociación de capacidades y pruebas del SDK | Cierre técnico de consumidor simulado: [CI #82](https://github.com/barbillaredcord-hue/br-sonic-studio/actions/runs/52433513457) aprobado; aceptación real y seguridad física pendientes |
| DAW-06C | Workspace de instrumentos y presets, asignación por pista y persistencia versionada | Cierre técnico de preparación offline: [CI #91](https://github.com/barbillaredcord-hue/br-sonic-studio/actions/runs/52434066723) aprobado; aceptación física pendiente |
| DAW-06D | Renderizado local e integración con mezcla/exportación, conversión explícita a formato de sesión | Cierre técnico de preparación: [CI #93](https://github.com/barbillaredcord-hue/br-sonic-studio/actions/runs/52962647220) aprobado (227 tests, 24 navegador y benchmarks); aceptación física pendiente |
| DAW-06E | Validación integrada, compatibilidad, rendimiento y dispositivos físicos | Validación aislada en progreso: 27/27 pruebas locales; CI y aceptación física pendientes |

DAW-06A define una interfaz **propia del consumidor**, no es un SDK del proveedor ni copia su implementación. Sin adaptador explícito reporta no disponible; una respuesta de catálogo solo habilita consulta, no reproducción. Los planes son temporales y no mutan la sesión v4 ni la síntesis existente. Las notas conservan sus posiciones absolutas, identidad por clip, canales MIDI y unidades del proyecto; las selecciones y parámetros se validan contra el catálogo recibido. Los fixtures se limitan a metadatos de prueba. Sin red, sin motor alternativo y sin cambios en main, producción ni BR Audio Engine. No se activa una interfaz de instrumentos de usuario hasta verificar el proveedor y persistencia.


DAW-06A — Integration Preparation: candidato autorizado `bd12de909855db368e7a74e283af0b0309673e4d`, CI del motor verificada (52432085897). El consumidor usa cliente Node inyectado y no importa el SDK en navegador. `lab/audio-engine-candidate.mjs` traduce catálogo, presets opcionales, pistas y notas; verifica formato e integridad WAV, sanitiza errores y soporta cancelación. Desactivado por defecto, sin credenciales persistidas, sin proxy público ni tráfico por defecto. `node lab/verify-audio-engine-candidate.mjs /ruta/al/checkout` verifica commit limpio, inicia el adaptador loopback efímero y ejecuta diagnóstico con el token solo en memoria. La salida 48 kHz no se adjunta a la sesión 32 kHz; conversión y mezcla posteriores requieren pruebas. No se sustituye BR Native ni se declara sdkReady. Pendientes: ejecución real del candidato, pruebas físicas Mac/iPhone, seguridad de transporte para navegador, cancelación real y perfil de memoria/CPU. No se modifica main, producción ni motor independiente.


DAW-06B — Engine Bridge Validation: ejecución de CI sin credenciales de terceros ni acceso a un servidor real. El puente limita trabajos a dos, rechaza IDs duplicados, aborta por tiempo límite y no cancela trabajos ajenos; ignora respuestas tardías. Conversión offline con filtro antialias FIR, WAV PCM16 estéreo 32 kHz, checksum recalculado y verificado con inspector de sesión; conserva hash de origen y no inserta clips. Pruebas de aislamiento de canal, determinismo, corrupción, atenuación sobre Nyquist y cancelación simulada. El laboratorio manual genera ambos WAV en directorio temporal privado. Pendientes: cliente real del commit autorizado, desconexión/cancelación real, perfil de conversión en Mac/iPhone, seguridad física y transporte seguro hacia navegador. No se cambiaron el motor existente ni esquemas, main, producción o BR Audio Engine.


DAW-06C — preparación de Instrument Studio: panel de navegación, catálogo local normalizado obtenido del laboratorio o fixture explícito, selección de pista MIDI/batería, instrumento disponible, revisión de preset y parámetros. La asignación se valida a partir de notas existentes. Los borradores solo se conservan en memoria y se exportan/recuperan explícitamente en JSON v1 para el mismo proyecto y versión de catálogo; no se escriben en la sesión v4. Cambio de proyecto retira borradores en memoria; cambios de pistas revalidan asignaciones. No hay red, token, sonido nuevo, instalación de SDK de navegador, ni modificación del motor existente. Prueba de navegador comprueba hash WAV inalterado, recuperación de borrador y ajuste de pantalla. Persistencia integrada y render habilitado quedan condicionados a aceptación del puente real, compatibilidad y seguridad.
