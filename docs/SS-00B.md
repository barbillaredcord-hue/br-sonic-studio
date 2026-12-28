# SS-00B — Project Foundation (Native-first)
27/12/2026. Base SS-00A 8f31607c57a7863c8ae84080d759fadb42040d47. Implementación en rama aislada; no cambio de main, producción, secretos, proveedores o proyectos externos.
 
## Entregables
- project/native-engine.mjs: BR Native v0.4 extraído del DOM, adaptador con parámetros acotados (4 estilos, 15/30/60 s, 60–160 BPM, prompt <= 2000 caracteres), síntesis y codificador WAV conservados. No modelo neuronal; no llamadas externas.
- project/session.mjs: sesión v1, revisión, tempo fijo 60–160 BPM, compás 4/4, PPQ 960, 32 kHz, pistas, clips, assets con metadatos, referencias, procedencia original y SHA-256. Descriptores JSON separados de Blob. Versión desconocida rechazada explícitamente; no inventar migraciones de esquemas inexistentes.
- project/store.mjs: IndexedDB, registro atómico por proyecto (sesión + blobs), control optimista de revisión, hasta cinco revisiones anteriores, lectura histórica programática, verificación de bytes antes de guardado/lectura, retención de assets referenciados. Datos locales; no servidor, backup remoto ni colaboración. El UI abre la última revisión; la recuperación histórica aún no tiene UI.
- sonic-engine.js/index.html: interfaz de generación anterior + sección de nombre, guardado, nuevo y apertura de proyectos. Restituye WAV y configuración musical. Un resultado estéreo equivale a una pista, no stems ni MIDI editables.
- api/music.js: el servidor rechaza submit/status/result sin opt-in explícito BR_EXTERNAL_AI_ENABLED=true, aun con clave/PIN configurados. No fallback automático ni llamadas al proveedor. No se configuró la variable. El adaptador sigue experimental; no activar hasta resolver riesgos de SS-00A (identidad, cuotas, presupuesto y aislamiento).
- api/health.js: estado de motor y bandera externa, no expone si hay claves/PIN ni sus valores. Cache no-store.

## Evidencia ejecutada
Node v24.24.0: node --test tests/* → 37/37 PASS (15 regresiones API/WAV, 16 sesiones y persistencia lógica, 6 paridad de scheduling). Las llamadas de proveedor se simulan. La matriz de scheduling compara hashes del grafo y automatización contra el código SS-00A en contexto Web Audio simulado (4 estilos a 15 s + 60 s a 60/160 BPM); no es paridad PCM real. El codificador usa fixtures sintéticos. Se verifican integridad, referencias, revisión conflictiva, snapshots, retención y rechazo de blobs ajenos. La lógica de guardado está cubierta, pero no se ejecutó una transacción real de IndexedDB en este entorno ni se revalidó la interfaz con Safari/Mac/iPhone. El browser local no tiene el binario disponible.
 
## Límites y gates
- Local-only: depende de almacenamiento del navegador, cuotas y eliminación de sus datos; descarga WAV como respaldo. No maneja importación de audio arbitrario ni identificación de terceros. La generación de audio no requiere persistencia.
- No DAW-01 implementado: siguiente transporte/reloj, seek y loop; timeline, MIDI, stems, efectos editables y mezcla multipista siguen pendientes. El esquema v1 deliberadamente admite un tempo constante y 4/4.
- No entrenamiento ni extracción física de BR Audio Engine. Roadmap Native-first: AE-00/01 inventario/contrato; composición e instrumentos propios; modelos abiertos solo con licencia y evaluación; entrenamiento especializado posterior con material autorizado.
- Para cierre integral: validar en navegador real la generación original, export WAV y guardado/apertura tras recargar, conflicto entre pestañas, recuperabilidad ante cuota, 15/30/60 s, BPM extremos y memoria. Validación física SS-00A permanece pendiente.
