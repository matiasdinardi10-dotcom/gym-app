# CLAUDE.md — MD Pro Training

Guía para trabajar en este repo sin romper nada. **La app la usan alumnos reales.**
Todo lo de acá está verificado leyendo el código, salvo lo marcado como **(no verificado)**.
Los números de línea son aproximados (referencia al momento de escribir esto); buscá por nombre de función.

---

## 1. Qué es la app

PWA de entrenamiento personal, en español (Uruguay). Un único archivo `app.html` con HTML + CSS + JS inline, sin build, sin frameworks, sin dependencias npm. Backend: Supabase (REST + Auth). Hosting: Vercel.

**Login** (`doLogin`): autentica contra Supabase Auth (email + contraseña). Si el email es igual a la constante `PROFE_EMAIL` → panel profe (`initProfe`). Si no, busca el email en la tabla `clientes`; si existe → panel alumno (`initAlumno`); si no existe, muestra "No encontramos tu cuenta".
La sesión se guarda en el teléfono con `authStore` (`localStorage`; si no se puede, `sessionStorage`): claves `AUTH_KEYS` = `auth_token`, `auth_refresh`, `auth_exp`, `auth_email`, `rol`, `cliente_id`. `window.onload` la restaura, así el alumno no ingresa cada vez que abre la app; si el pase venció se renueva solo y sin internet entra igual con la copia guardada. `doLogout` → `authStore.clear()` borra solo esas claves. (Antes estaba en `sessionStorage` y se perdía al cerrar la app; una sesión vieja se pasa sola a `localStorage`.)
**Registro** (`doRegister`): crea el usuario en Supabase Auth (con `nombre/edad/objetivo` en metadata) y la fila en `clientes` (`estado:'nuevo'`); con la seguridad activa la crea el trigger `app_alta_cliente`.

### Seguridad (claves y permisos)
- `SB_KEY` es la clave **pública** (publishable/anon). Puede estar en el código: sola no da acceso a datos.
- Cada consulta va con el **token del usuario logueado** (`sbFetch` → `authHeaders` → `authToken`), que dura 1 h y se renueva solo con el refresh token (`authRefresh`). Si no se puede renovar → `sessionExpired()` vuelve al login.
- Los permisos los aplica Supabase con RLS: **`supabase/configurar.sql`** (profe = email `PROFE_EMAIL` → todo; alumno → solo lo suyo; el alumno solo puede cambiar `completado`/`devolucion` de sus ejercicios y su `avatar`). **Ya está corrido y verificado (nov. 2026):** sin login no se lee nada; el alumno de prueba solo ve lo suyo; el profe confirmó que ve todo. Si se cambia el SQL, volver a correrlo entero (es idempotente) y revisar que no se pegue texto extra al final (la extensión "Merlin" del navegador del dueño agrega "✕Merlin" al copiar).
- La clave **secreta** (service_role) nunca va en el repo ni en la app.
- `PROFE_EMAIL` en el JS solo decide qué panel mostrar; la protección real es RLS. Si cambia el email del profe, cambiarlo también en `configurar.sql` (`es_profe()` y `app_alta_cliente`).

### Panel profe (admin) — `#panel-profe`
Navegación inferior con 4 pantallas (`pSwitchScreen`):
- **Clientes** (`#p-screen-clientes`): **cumplimiento semanal** (semana lunes–domingo con flechas, resumen días hechos / % / bajo el 50%, y en cada alumno 7 cuadraditos: entrenó / tenía rutina y no la hizo / planificado / sin rutina, más `hechos/total`), orden "Por cumplimiento" o "Por nombre", buscador; tocar un alumno abre el detalle (no completados, último comentario, "Ver ficha"); alta/edición/baja de clientes.
- **Rutinas** (`#p-screen-rutinas`): selector de alumno + 3 sub-pestañas (`rutSwitchTab`):
  - *Rutina*: calendario/tira de días y la rutina día a día de ese alumno (agregar ejercicio, biserie o circuito; editar; borrar; reordenar). Muestra historial de cargas por ejercicio.
  - *Sesiones*: lo que el alumno registró, agrupado por fecha (`rutLoadSesionesAlumno`).
  - *Feedback*: comentarios (`devolucion`) que dejó el alumno (`rutRenderFeedback`).
- **Biblioteca** (`#p-screen-biblioteca`): ejercicios guardados con link de YouTube; se usan para autocompletar.
- **Plantillas** (`#p-screen-plantillas`): rutinas fijas (lista de ejercicios con series/reps y video) asignables a varios alumnos.

### Panel alumno — `#panel-alumno`
Navegación inferior con 4 pestañas (`aSwitchTab`): **Inicio**, **Timer**, **Progreso**, **Perfil**.
- **Inicio**: semana en un recuadro (`.a-week`: mes y rango en `#a-week-lbl`, flechas, 7 días sin deslizar), **tarjeta "Hoy"** (`.hoy-card`: "te toca" + `aResumenTipos` —"2 circuitos y 4 ejercicios", cada biserie cuenta como 2 ejercicios— con barra de avance, racha y botón "Empezar/Seguir entrenamiento"; "Sesión hecha" con récords del día; "Descansás/Sin rutina" con la próxima sesión), link "Mis rutinas" (plantillas) al lado del título de la lista, y los ejercicios del día seleccionado. El alumno abre cada ejercicio, carga series (kg / reps / RPE-RIR), marca "Completado" / "No completado", deja comentario y guarda la sesión. Un día con logs queda "cerrado" (se puede "Corregir" cada ejercicio).
- **Timer**: intervalos (trabajo/descanso/rondas/ciclos), cronómetro y cuenta regresiva, con beeps y vibración.
- **Progreso**: récord de peso máximo, gráfico (canvas) por ejercicio de peso / reps / 1RM estimado, con filtro 1m/3m/6m/todo.
- **Perfil**: avatar (foto o preset), racha, días completados, datos, cerrar sesión (el calendario de "Actividad reciente" se sacó a pedido del dueño).

---

## 2. Archivos y despliegue

| Archivo | Qué es |
|---|---|
| `app.html` | Toda la app (≈3580 líneas). |
| `sw.js` | Service worker. `CACHE_NAME` (hoy `md-pro-training-v13`). Maneja el toque en la notificación de descanso (`notificationclick`). Precachea `ASSETS` (app, manifest, íconos) y guarda al vuelo archivos propios y Google Fonts. Network-first. **Nunca** cachea Supabase. |
| `manifest.json` | Manifest PWA. `start_url: /app.html`, íconos `icon-md-192.png` / `icon-md-512.png`. |
| `vercel.json` | Un solo rewrite: `/` → `/app.html`. |
| `beep-corto.mp3`, `beep-inicio.mp3` | Pitidos del timer, recortados del efecto "Clock countdown bleeps" de Mixkit (licencia libre de Mixkit, sin atribución obligatoria). `beep-corto` = cada pitido del "3, 2, 1"; `beep-inicio` = el último, subido de tono (×1,335) para que se distinga, suena al arrancar cada fase. Están en `ASSETS` del SW. |
| `og-md.jpg` | Imagen de vista previa al compartir el link (1200×630). Se referencia con dirección completa en las etiquetas `og:` / `twitter:` del `<head>` (dominio de producción `gym-app-five-khaki.vercel.app`; si cambia el dominio, actualizarlas). |
| `fondo-md.jpg` | Foto de fondo (atleta empujando trineo) que eligió el dueño, ya difuminada (720 px, ~20 KB). Se pone en `body::before` (capa fija) con un degradado negro suave encima y `filter:brightness(1.5)` porque la foto es oscura (bloque `FONDO CON FOTO + TRANSICIONES RÁPIDAS` al final del `<style>`). Está en `ASSETS` del SW. |
| `logo-md.jpg` | Logo "MD" dorado (pantalla de ingreso, `.login-logo-img`). Está en `ASSETS` del SW. |
| `icon-md-192.png`, `icon-md-512.png`, `apple-touch-icon-md.png` | Íconos de la PWA, favicon e ícono de iPhone (180 px). Si se cambia el ícono, **cambiar también el nombre del archivo** (así Android detecta el cambio y actualiza el acceso directo): el logo MD centrado sobre negro (zona segura para íconos *maskable*). |
| `supabase/configurar.sql` | SQL a correr en el SQL Editor de Supabase (idempotente): RLS de todas las tablas, trigger de alta de alumnos, trigger que limita cambios del alumno, columnas `ejercicios.orden`, `clientes.avatar` y `biblioteca_ejercicios.grupo`, bucket privado `sesion-archivos` y sus permisos. |
| `README.md` | Solo dice `# gym-app`. |

**Despliegue:** push a `main` → Vercel despliega automáticamente (según el dueño del repo; la config de Vercel no está en el repo, así que el auto-deploy en sí es **(no verificado)** desde el código). No hay paso de build ni tests automáticos.

`sw.js` se registra al final de `app.html` (`navigator.serviceWorker.register('/sw.js')`).

---

## 3. Mapa de `app.html`

| Líneas aprox. | Sección |
|---|---|
| 1–16 | `<head>`: metas PWA, manifest, Google Fonts (Anton + Inter + JetBrains Mono). |
| 15–608 | `<style>`: variables en `:root`, LOGIN, SHARED, PANEL ALUMNO (circuitos, sesión, resumen, progreso), PANEL PROFE, TIMER, BISERIE, REORDEN. |
| 612–656 | HTML login/registro (`#login-screen`). |
| 658–833 | HTML panel alumno: `#a-view-home`, `#a-view-session`, `#a-view-summary`, `#a-view-progress`, `#a-view-plantillas`, `#a-view-timer`, `#a-view-perfil`, nav `#a-bottom-nav`. |
| 835–1072 | HTML panel profe: pantallas `#p-screen-*`, modales (`#cl-modal`, `#ex-modal`, `#edit-ex-modal`, `#edit-circuit-modal`, `#circuit-modal`) y nav. |
| 1074–1075 | `#file-input` (adjuntos alumno) y `#toast`. |
| 1077–3579 | `<script>` (todo el JS). |

### JS — Config y helpers (≈1078–1200)
- Constantes: `SB_URL`, `SB_KEY`, `SBH` (headers), `PROFE_EMAIL`, `TODAY = localDateStr()` (es `let`: `aRevisarCambioDeDia` lo actualiza al volver a la app, con `focus` y cada minuto; si pasó la medianoche, la tira del alumno salta al día nuevo —salvo en medio de una sesión— y la del profe también), `DAYS`, `QUOTES`.
- `localDateStr(date)`: fecha local `YYYY-MM-DD`.
- Sesión/seguridad: `authStore`, `authSave`, `authRefresh`, `authToken`, `authHeaders`, `sbFetch`, `sessionExpired`.
- Sin conexión: `offlineSave`/`offlineLoad` (copia en `localStorage` `off_<tabla>?<query>` solo para el alumno y tablas `OFFLINE_TABLES`), `setOfflineBanner`.
- Helpers DB: `dbGet`, `dbPost`, `dbPatch`, `dbDelete`, `dbGetAll` (ver sección 4).
- Íconos: clases CSS `<span class="i i-<nombre>"></span>` (Lucide, ISC, como máscara). No usar emojis en la UI.
- `formatSeries`, `showToast`, `togglePwd`, `hideLogin`.
- **Circuitos y biseries se guardan en la tabla `ejercicios` codificados en texto**:
  - Circuito: `nombre = '__CIRCUIT__' + nombre`; `nota = modalidad + '\n---\n' + 'item|||yt'` por línea. Helpers: `isCircuit`, `parseCircuit`, `serializeCircuit`.
  - Biserie: `nombre = '__BISERIE__' + nombreA + '|||' + nombreB`; `nota = 'series|||peso|||tiempo|||nota|||yt' (A) + '\n---\n' + (B)`. Helpers: `isBiserie`, `parseBiserie`, `serializeBiserie`.
  - No cambiar estos formatos: hay datos reales guardados así.

### JS — Auth (≈1201–1280)
`switchAuthTab`, `initRegisterAvatars` (botón "Foto" de la galería + iniciales + 10 avatares), `regUploadFoto`, `regSelectAvatar` (valor en `#reg-avatar-id`), `doLogin`, `doRegister`, `doLogout`. Registro e ingreso: botones `#btn-register` / `#btn-login` con estado "Creando cuenta…"/"Ingresando…" y bloqueo de doble toque (`_authOcupado`, `authBoton`); errores de Supabase traducidos (`authErrorTexto`) y mostrados también como aviso flotante (`authMostrarError`), porque el texto bajo el botón quedaba tapado por el teclado. Supabase tiene `mailer_autoconfirm` activo: el registro devuelve sesión y el alumno **entra directo** (sin volver a escribir la contraseña). `asegurarFichaAlumno` crea la fila de `clientes` si la cuenta existe pero quedó sin ficha; `entrarComoAlumno` la usa en el login. El avatar/foto elegido al registrarse se guarda en `clientes.avatar`. Foto de perfil: `fotoPerfilDesdeArchivo` (240×240 JPEG), compartida con `aUploadAvatar`.

### JS — Panel alumno (≈1281–2248)
- Estado: `aCurrentCliente`, `aEjercicios`, `aLogs`, `aSelectedDate`, `aSessionExs`, `aSessionIdx`, `aSessionState`, `aSessionStateCache` (guarda lo escrito por fecha al cambiar de día).
- Carga: `initAlumno` → `aRefreshData` (rutinas + logs del alumno con `dbGetAll`, luego ejercicios). Después sincroniza avatar elegido y sesiones pendientes. `aDoRefresh` = botón ↻.
- Navegación: `aSwitchTab(tab)` (`'inicio' | 'timer' | 'progreso' | 'perfil'`), `aHideAllViews` (lista de vistas; si agregás una vista nueva, sumala ahí), `aShowHome`.
- Inicio: `aBuildDayStrip`, `aWeekShift`, `aSelectDay`, `aRenderHome` (tarjeta "Hoy": `aNombreCorto`, `aProximaSesion` —no pasa del domingo de la semana que viene, `aLimiteVisible`—, `aIrAFecha`, `aRecordsDelDia`, `aEmpezar`, `aRachaHtml`, `aSecHtml`), `aIsDayClosed`, `aCalcStreak`, `aRenderCircuitPreview`, `aRenderDoneCircuit`.
- Sesión: `aOpenExercise`, `aRenderCard` (normal / biserie / circuito; "Última vez" e historial de la tarjeta salen de `aLogsPrevios(nombre, antesDe)`, que busca por **nombre** —incluye las veces que fue parte de una biserie— y `aUltimaVezHtml`), `aSetStatus`, `aSaveCurrentCard`, `aNavSession`, `aSaveCardAndNext`, `aExitSession`. **Deslizar** la tarjeta (`#session-body`, `aSwipeIr`): izquierda = siguiente (usa `aSaveCardAndNext`), derecha = anterior; la tarjeta sigue al dedo (`touch-action: pan-y`, `requestAnimationFrame`), pasa si se arrastra más de 1/4 del ancho o con un movimiento rápido; al pasar sale hacia el costado y la nueva entra del otro (`aSwipeIr`); en los extremos hace resistencia y vuelve. No actúa si arranca en un campo, video o la fila de descanso; en el último ejercicio no finaliza (para eso está el botón). Respeta `prefers-reduced-motion`.
- **Videos de YouTube dentro de la app** (alumno: tarjeta del ejercicio, cada parte de la biserie, ítems del circuito en la sesión, día cerrado y "Mis rutinas"): `ytId` (acepta watch, youtu.be, shorts, embed, live), `ytFilaHtml` (fila con portada chica `i.ytimg.com/vi/<id>/mqdefault.jpg` + "Ver video"), `ytMiniHtml` (botón chico, circuitos), `ytAbrir` (recién ahí carga el reproductor `youtube-nocookie.com/embed`, uno abierto a la vez; sin internet avisa), `ytCerrar`. Siempre queda "Abrir en YouTube" porque algunos dueños bloquean verlos dentro de otras apps (los videos no son del profe). Links que no son de YouTube: link común (`ytLinkHtml`, solo http/https, escapado). Las vistas previas del inicio (`aRenderCircuitPreview`) y el panel profe siguen con link común.
- **Fotos y videos adjuntos** (solo en ejercicios normales): `aOpenFileInput`, `aHandleFileUpload` (fotos: `compressImage` → data URL; videos: `uploadVideo` al bucket `ARCH_BUCKET` con progreso; guarda al instante en `sesion_archivos`), `aLoadArchivos` (caché `aArchivosCache` por fecha), `aFillAttachBoxes` (llena los `[data-attach-ex]` de la tarjeta y del día cerrado), `aDeleteArchivo` (borra la fila y, si es video, el archivo de Storage), `openMediaViewer` (foto/video a pantalla completa). Helpers compartidos: `archivoSrcOk` (solo data URL de imagen o links del bucket propio), `archivosThumbsHtml`.
- Resumen y guardado: `aShowSummary`, `aSummaryGoTo`, **`aSaveFinalSession(silent)`** (escribe en `logs_entrenamiento` y hace PATCH de `ejercicios.completado` / `devolucion`; `silent` = sin tocar la pantalla, lo usa la sincronización).
- Sin conexión al guardar: `aGuardarPendiente` (queda en `localStorage` `pend_ses_<cliente>`), `aSincronizarPendientes` (al iniciar y con el evento `online`).
- Récords: `aMejoresPorEjercicio` (mejor peso histórico por nombre de ejercicio), `aDetectarRecords`, `aMostrarRecords`.
- Descanso entre series y entre ejercicios: `restStart(seg,label)` arranca solo al cargar reps (`'serie'`) y en `aSaveCardAndNext` si el ejercicio quedó Completado (`'ejercicio'`). Cuenta con hora real (`restState.end`, `restLeft`), mantiene la pantalla encendida (`restWakeLock`, Wake Lock API) y al terminar `restAlarm` (3 dobles tonos + vibración) y, si la app no está visible, `restNotify` (notificación vía service worker; permiso con `restAskNotif`). Al volver a la app (`visibilitychange`) avisa si terminó. Duración en `localStorage` `rest_secs`. Mientras hay descanso, `body.rest-on` agrega espacio abajo para que el recuadro no tape "Siguiente/Finalizar"; tocando el tiempo se achica a un círculo (`restToggleMini`, `#rest-pill.mini`). Limitación: con la pantalla bloqueada o la app cerrada el navegador puede pausar el JS; por eso se mantiene la pantalla encendida.
- Corregir día cerrado: `aEditExercise`, `aEditBiserie`, `aEditCircuit` (borran el log de ese día y resetean `completado`).
- **"Mis rutinas"**: `aShowPlantillas()` (≈1558) lee `plantillas` filtrando `cliente_ids` que contenga el id del alumno (`cs.{id}`) y las muestra como `<details>` de solo lectura (nombre, series, link de video). Escape con `aPlEsc`.
- Progreso: **se agrupa por NOMBRE del ejercicio** (cada día el profe crea otra fila en `ejercicios`, así que por id solo había 1 punto). `aProgresoPorEjercicio` (clave `_pgKey`; un punto por fecha con peso máx., reps máx. y 1RM estimado Epley `kg×(1+reps/30)`, leído de `series_realizadas`; biseries por parte A-/B-; circuitos no) → `aProgressData`. `aBuildProgressView`, `aPgLista`/`aPgChips`, `aSelectProgressEx(i)`, `aFilterProgressChips`, `aPeriod` (1m/3m/6m/todo), `aMetric` + `aPgAutoMetric` (Peso / Reps / 1RM est.; si el ejercicio no tiene kg pasa a Reps), `aRenderProgressChart` (récord de siempre `#pg-record` con fecha, 3 stats, tabla con series y comentario), `aDrawLineChart(puntos,unidad)` (eje X por fecha real). `aExtractWeight` queda para los récords.
- Perfil/avatar: `aRenderPerfil`, `aRenderAvatar`, `aRenderHeaderAvatar`, `openAvatarModal`, `aChooseAvatar`, `aUploadAvatar`, `aMiAvatar`, `avatarInner`, `avatarValido`, `escHtml`. `AVATARS` = 10 ilustraciones Notionists de DiceBear (CC0) con ids `n1`..`n10`; `AVATAR_EMOJIS`. Valor: `nX`, `e:<emoji>`, foto (`data:image/...;base64`, validada con `AVATAR_FOTO_RE`, máx. ~150 KB; se guarda a 240×240 px) o `''` (iniciales). Se guarda en `localStorage` `avatar_<email>` y **también en `clientes.avatar`** (`aGuardarAvatarEnFicha`, si existe la columna) para que el profe la vea. Decisión del dueño: el profe sí puede ver la foto; con RLS activa solo la ven el alumno y el profe.

### JS — Panel profe (≈2250–3140)
- Estado: `pClientes`, `pAllEjercicios` (cada uno con `_clientId` agregado en memoria), `pAllLogs`, `pAllSesiones`, `pBiblioteca`.
- **`initProfe()`** (≈2256): carga en paralelo `clientes` y `biblioteca_ejercicios` con `dbGet`, y `sesiones`, `rutinas`, `ejercicios`, `logs_entrenamiento` con `dbGetAll`. Mapea `rutina_id → cliente_id` para poner `_clientId` en cada ejercicio. Llena los `<select>` de cliente y llama `clRenderList`, `rutBuildCalStrip`, `rutRenderDay`, `rutRenderBiblioteca`.
- **`pSwitchScreen(name)`**: `'clientes' | 'rutinas' | 'biblioteca' | 'plantillas'`. Al entrar a biblioteca llama `rutRenderBiblioteca`; a plantillas, `plRender`.
- Selector de alumno en Rutinas con foto: botón `#rut-cli-btn` + hoja `#cli-modal` (`openClientPicker`, `renderClientPickerList` con buscador, `pickClient`, `rutRenderClientBtn`, `cliAvatarHtml`). El `<select id="rut-sel-cliente">` sigue existiendo (oculto) porque otras funciones lo usan.
- Cumplimiento semanal (solo lectura, con lo ya cargado en `pAllEjercicios`/`pAllLogs`): `cuSemana` (7 fechas según `cuSemanaOffset`), `cuIndices`, `cuAlumno` (día con logs = entrenó; con ejercicios sin logs y fecha < hoy = no la hizo; hoy o futuro = planificado; ejercicio con log y `completado:false` = no completado), `cuRenderResumen`, `cuCambiarSemana`, `cuOrden`, `cuToggle` (`cuAbierto`). Lo dibuja `clRenderFiltered`.
- Clientes: `clRenderList`, `clRenderFiltered`, `filterClients`, `clShowDetail`, `showClientList`, `openClientModal`, `openEditClientModal`, `saveClient`, `deleteClient`, `pGetActivityToday`, `activityDot`.
- Historial de cargas **y comentarios del alumno**: `pGetLoadHistory` (por nombre de ejercicio), `pComentarioDe` (nota del log o `devolucion`), `pComentarioHtml`, `pRenderLoadHistoryBlock` (rutina del día), `pRenderModalLoadHistory` (últimas 3 cargas + comentarios anteriores), `pMostrarHistorialEn` (al escribir el nombre en Agregar ejercicio y al abrir Editar ejercicio).
- **Calendario de rutinas del profe**: `rutBuildCalStrip` (tira de 14 días alrededor de hoy + `rutStripOffset`), `rutSelectDate`, `rutShiftStrip(±14)`, `rutPickDate` (input date + botón "Hoy"), `rutOnClientChange`, `rutSwitchTab`.
- **Rutinas día a día**: `rutRenderDay` (lista los `ejercicios` del alumno con `fecha_sesion === rutSelectedDate`; si hay logs ese día oculta los botones de agregar y muestra "El alumno ya completó esta sesión"), `rutToggleDetail`, `rutRemoveEx`, `rutBorrarTodosDelDia` (botón `#rut-del-all`, visible solo si el día tiene ejercicios: borra todos los del día en una sola consulta `id=in.(…)` con confirmación; avisa si el alumno ya registró ese día y si Supabase no borró nada).
  - Agregar: `openExModal` / `addExercise` (ejercicio o biserie con `toggleBiserieField`; arriba tiene chips de grupos musculares `#ex-grp-chips` con la lista `#ex-grp-lista` —`exGrupo`, `exGrpRender`, `exGrpPick`—: un toque elige el ejercicio de la biblioteca con su video y cierra la lista; con biserie abierta y el A elegido, completa el B), `openCircuitModal` / `saveCircuit`. En Agregar circuito hay chips de grupos musculares (`#circ-grp-chips`, `circGrupo`, `circGrpRender`): al tocar un grupo aparece su lista de la biblioteca y cada toque suma/saca el ejercicio (con su video) en los campos del circuito (`circGrpToggle`). Ambos buscan la primera fila de `rutinas` del alumno (`limit=1`) y si no existe la crean ("Rutina de …"); el ejercicio se inserta con `rutina_id` y `fecha_sesion`.
  - Editar: `openEditExModal` / `saveEditExercise`, `openEditCircuitModal` / `saveEditCircuit`.
  - Autocompletado desde biblioteca: `onNameInput`, `rutSelectExercise`, `onNameInputB`, `rutSelectExerciseB`, `onCircuitItemInput`, `selectCircuitItem`, `onEditCircuitItemInput`, `selectEditCircuitItem`.
  - **Orden de ejercicios**: columna `ejercicios.orden` (la crea el SQL de `supabase/`). Helpers globales `exOrderKey` / `sortExs` (con `orden` si existe; si no, por `id`), usados por el alumno (`aRenderHome`) y el profe (`rutApplyOrder`). `rutMoveEx` guarda con `rutPersistOrder`; `rutNextOrden` pone los ejercicios nuevos al final. `ordenColExists()` detecta si la columna existe: si no existe, se usa el orden viejo en `localStorage` del profe (`ex_order_<cliente>_<fecha>`) y el alumno ve el orden de carga. Si existe, un orden que solo estaba en `localStorage` se pasa a la base una vez.
- Fotos del alumno en la rutina del día: `pFillAttachBoxes` (llena los `[data-p-attach-ex]`, caché `pArchivosCache` por `cliente_fecha`; `rutSelectDate` la refresca).
- **Copiar y pegar un día** (lo más usado): botón `#rut-copy-day` → `rutCopiarAlPortapapeles` guarda los ejercicios del día (sin lo registrado) en `rutPortapapeles` (+ `localStorage` `rut_portapapeles`); barra `#rut-clip` (`rutRenderPortapapeles`, se redibuja en `rutRenderDay`) con "Pegar acá" (alumno y día elegidos) y "Pegar +7 días"; `rutPegar(fecha)` usa `rutInsertarCopias` y salta al día pegado. Lo copiado queda hasta tocar la ✕ (`rutVaciarPortapapeles`), así se puede pegar en varios alumnos.
- Copiar/planificar: `openCopySheet` → `rutCopiarDia`, `rutCopiarSemana` (lunes a domingo), `rutCargarPlantilla`; usan `rutInsertarCopias` y `rutGetOrCreateRutina`. Copian sin lo registrado por el alumno.
- Novedades (Clientes, últimos 7 días): `pCargarNovedades` (logs + comentarios + `sesion_archivos`), `pRenderNovedades`, `pMarcarNovedadesVistas` (`localStorage` `nov_vistas`), `pIrANovedad`; punto dorado en la pestaña Clientes (`.has-badge`).
- Sesiones/feedback: `rutLoadSesionesAlumno`, `rutRenderFeedback`.
- **Dictado por voz** (micrófono en campos del profe): `DICTAR_CAMPOS` (nombre e indicaciones de Agregar/Editar ejercicio y de la parte B, nombre y modalidad de Agregar/Editar circuito, `pl-nombre`). `dictarInit` envuelve cada campo en `.dictar-wrap` con un botón `.dictar-btn` (ícono `i-mic`) y el aviso `#dictar-est-<id>`; `dictarToggle(id)` usa `SpeechRecognition`/`webkitSpeechRecognition` (`es-UY`, continuo, con resultados parciales), **suma** lo dictado a lo ya escrito y dispara `input` (así el nombre busca en la biblioteca); para solo si se cierra la ventana. Sin soporte (Firefox) el botón no aparece. Necesita internet y permiso de micrófono.
- Biblioteca: `rutRenderBiblioteca` (chips por grupo `#bib-chips`, filtro `bibFiltro`, selector de grupo por ejercicio), `addToBiblioteca` (con `#bib-grupo`), `bibCambiarGrupo`, `deleteBib`.
  - **Grupos musculares**: `GRUPOS` (Pecho, Espalda, Hombros, Bíceps, Tríceps, Piernas, Core, Aceleraciones y desaceleraciones, Pliometría, Coordinación, Aeróbicos, Otros — los eligió el dueño). `grupoDe(b)` = `b.grupo` (columna `biblioteca_ejercicios.grupo`) → si no, override local `localStorage` `bib_grupos` → si no, `grupoAuto(nombre)` (regex `GRUPO_REGLAS`, el orden importa). `bibColExists()` detecta la columna; `bibMigrarGrupos` sube los overrides locales una vez que existe.
  - Sugeridos: `BIB_SUGERIDOS` (78 ejercicios por grupo), `openSugeridos` / `sumarSugeridos` (inserta solo los que faltan, en una sola consulta).
- **Armado rápido** (botón "Rápido" en la rutina del día): `openArmadoRapido` → hoja `#quick-modal` con chips por grupo (`qrRenderChips`, con contador de elegidos), buscador global, selección múltiple numerada en orden (`qrToggle`, `qrSel`), y `qrAgregar` (usa `rutInsertarCopias`). Cada ejercicio se precarga con lo que hizo ese alumno la última vez (`qrUltimaCarga`: series x reps desde `series_realizadas` —`3x10` o `3x10-9-8`—, si no las series indicadas; y el peso); `#qr-series` ("Si no hay registro") solo se usa para ejercicios sin historial. La lista muestra "Última: …" (`qrInfo`).
- **Plantillas (funciones `pl*`)** (≈3037–3126): estado `plData`, `plEjs`, `plClientes`, `plEditingId`. `plRender` (entrada a la pantalla), `plLoad`, `plRenderEx`, `plSetEx`, `plAc` / `plPick` (autocompletado desde biblioteca), `plAddEx`, `plDelEx`, `plRenderClientes`, `plToggleCli`, `plRenderList`, `plReset`, `plEdit`, `plSave`, `plDelete`, `plEsc` (escape HTML).

### JS — Init, Timer y SW (≈3140–3578)
- `window.onload`: restaura sesión desde `sessionStorage` o muestra el login.
- Timer: `timerState` (`phaseEnd`, `remainingMs`), `TIMER_PHASES`, `timerMode`, `timerSetMode`, `timerRender`, `timerDOMUpdate`, `timerStart/Pause/Resume/Reset/Skip`, `timerTick`, `timerNextPhase(desdeAhora)`; cronómetro `swStart/swTick/swPause/swReset` + `swElapsed` (`accMs`, `startedAt`); cuenta regresiva `cdStart/cdTick/cdPause/cdReset` (`end`).
  - **Regla:** un solo reloj a la vez. Todo arranque llama antes a `timerClearAll()`; `timerStop()` frena todo. Los tres modos cuentan con la **hora real** (timestamps), no restando 1 por tick: así no saltean segundos ni se atrasan en segundo plano. (Bug viejo: "Saltar" y volver a la pestaña Timer dejaban dos `setInterval` → contaba de a 2 y la pausa no frenaba.)
  - Al volver a la pestaña Timer con algo corriendo o en pausa, se muestra tal cual (no se reinicia). Pantalla encendida mientras corre (`timerWake`).
- Sonido: `getAudioCtx` (en iPhone pone `navigator.audioSession.type='ambient'` para que los pitidos se mezclen con la música del alumno sin pararla; con `'transient'` la música se pausaba. Con el teléfono en silencio no suenan), `playBeep(freq Hz, dur s, vol, delay ms)` = **campana** (senoidales: fundamental + armónicos 2×, 3×, 4,16× con caída exponencial, ataque 5 ms; programado con el reloj de audio) que pasa por `audioMaster` (limitador suave compartido). El dueño pidió que NO sea un pitido áspero (antes: onda cuadrada 2–3 kHz, sonaba "chillido afónico"). Notas: tic A5 880 Hz; Entrenar C6→G6 (sube); Descansar E6→A5 (baja); fin del circuito (`done`): solo la voz "Entrenamiento terminado" (sin voz: una nota C6); `sonidoFin` (arpegio C6-E6-G6-C7) queda para la cuenta regresiva y el descanso sin voz. `sonidoFase(phase)`, `sonidoFin()` (también `restAlarm`), `timerCountdownBeep`, `timerVibrate` (compatibilidad).
- **Pitidos grabados** (pedido del dueño, no le gustaban los sintetizados): `sfxCargar` baja y decodifica `beep-corto.mp3` / `beep-inicio.mp3` una vez (se llama en `unlockAudio`, al primer toque) y `sfx(nombre,vol,delayMs)` los toca por `audioMaster`; devuelve `false` si todavía no cargaron y entonces se usa la campana `playBeep` de respaldo. `timerCountdownBeep` (3, 2, 1 del timer, la cuenta regresiva y el descanso entre series) = `corto`; `pitidoInicio(vol)` (arranque de Entrenar/Descansar y fin del descanso en `restAlarm`) = `inicio`, y la voz entra enseguida (280 ms). Antes de "Descansar" el pitido va a 0,6 para que la voz se oiga más fuerte en comparación, y "Descansar" se dice más lento (`decir(texto,delay,lento)` → `rate` 0,85; el resto 1,05).
- **Audio al volver a la app** (se trababa después de minimizar): al ocultarse queda `_audioReiniciar=true`; al volver se intenta `resume()` y se cancela la voz colgada (`speechSynthesis.cancel()`); en el primer toque siguiente `unlockAudio` llama a `audioReiniciar` (cierra el `AudioContext`, crea uno nuevo, toca un sonido mudo para habilitarlo y vuelve a preparar la voz). Los pitidos ya bajados (`SFX`) se reusan.
- Voz (Web Speech API): `decir(texto,delayMs)`, `vozActiva`/`vozToggle` (`localStorage` `timer_voz`, activada por defecto; botón `.voz-btn` en el encabezado del timer y en la fila de descanso), `vozPreparar` (en iPhone la voz necesita un toque del usuario: se llama en `timerStart`/`timerResume`/`cdStart`/`restStart`), `vozElegir` (prefiere voces es-UY/es-AR/es-419…). Dice "Preparate", "Entrenar", "Descansar", "Entrenamiento terminado", "Tiempo" (cuenta regresiva) y "¡A entrenar!" (fin del descanso entre series). Con voz activa, en cada cambio de fase suena un pitido corto y después la palabra.
- Zoom en iPhone: todos los campos a 16 px y `touch-action: manipulation` en botones/campos (evita el zoom al tocar y el doble toque).
- Registro del service worker.

---

## 4. Base de datos (Supabase REST)

### Helpers (≈1106–1120)
- `dbGet(tabla, query)` → GET `/rest/v1/<tabla>?<query>`. **Máximo 1000 filas.**
- `dbGetAll(tabla, query)` → igual pero pagina con header `Range` de a 1000 hasta traer todo.
- `dbPost(tabla, body)` → POST con `Prefer: return=representation` (devuelve array con la fila creada, usar `res[0]`).
- `dbPatch(tabla, id, body)` → PATCH `?id=eq.<id>`.
- `dbDelete(tabla, id)` → DELETE `?id=eq.<id>`.
- Todos tiran `Error` si la respuesta no es ok. Los filtros usan sintaxis PostgREST (`eq.`, `in.(…)`, `cs.{…}`, `order=`).

### Tablas y campos usados en el código
Tipos exactos y restricciones en Supabase: **(no verificado)**. Todas usan `id` como clave.

- **`clientes`**: `id`, `nombre`, `email`, `edad`, `contacto`, `objetivo`, `estado` (`'activo'` | `'nuevo'`), `fecha_alta`, `avatar` (texto: ilustración, emoji o foto en data URL).
- **`biblioteca_ejercicios`**: `id`, `nombre`, `link_youtube`.
- **`rutinas`**: `id`, `cliente_id`, `nombre`, `fecha`. En la práctica funciona como contenedor por alumno (se usa la primera).
- **`ejercicios`** (la rutina día a día): `id`, `rutina_id`, `nombre`, `series`, `reps` (sin uso en el código), `peso`, `tiempo`, `nota`, `link_youtube`, `completado` (bool), `devolucion` (comentario del alumno), `fecha_sesion` (`YYYY-MM-DD`), `orden` (int, opcional). Circuitos y biseries viven acá con los prefijos `__CIRCUIT__` / `__BISERIE__`.
- **`logs_entrenamiento`**: `id`, `cliente_id`, `ejercicio_id`, `fecha`, `series_realizadas` (texto, ej. `S1: 60kg 8 reps | S2: …`; biserie `A-S1: … || B-S1: …`), `peso_usado`, `rpe`, `nota`.
- **`sesiones`**: el profe la carga con `dbGetAll('sesiones','order=fecha.asc,id.asc')` en `pAllSesiones`, pero **ninguna otra parte del código la usa**. Campos: solo se ve que tiene `fecha` e `id` **(resto no verificado)**.
- **`plantillas`**: `id`, `nombre`, `ejercicios` (array JSON de `{nombre, series, link}`), `cliente_ids` (array de ids de clientes; se filtra con `cs.{id}`).
- **`sesion_archivos`** (fotos adjuntas del alumno): `id`, `created_at`, `cliente_id`, `ejercicio_id`, `fecha`, `url`, `tipo`. Columnas confirmadas consultando la API; puede tener otras **(no verificado)**. Fotos: se comprimen en el navegador (máx. 1280 px, JPEG) y se guardan como data URL en `url`, `tipo:'imagen'`. Videos: se suben al bucket **privado** `sesion-archivos` (ruta `<cliente_id>/<fecha>/<archivo>`, máx. 50 MB); en `url` queda `sb://sesion-archivos/<ruta>` y para mostrarlos se piden links firmados de 1 h (`archSign`, `archWithSrc` → `r._src`). El bucket lo crea `supabase/configurar.sql`; si no existe, la app avisa.

### Datos que NO están en la base
- Copia local del avatar/foto del alumno: `localStorage` (`avatar_<email>`); la versión que ve el profe está en `clientes.avatar`.
- Copia sin conexión (`off_*`), sesiones pendientes (`pend_ses_*`), duración de descanso (`rest_secs`), novedades vistas (`nov_vistas`).
- Orden de ejercicios del profe: `localStorage` (`ex_order_<cliente>_<fecha>`), por dispositivo.

---

## 4b. Diseño (identidad visual)

- **Paleta** (tokens en `:root`): Negro hierro `#0B0B0B` (`--bg`, ~60%), Grafito `#26262A` (`--surface-2`; tarjetas `--surface`), Oro `#C9A227` (`--gold`, acento/CTA/datos clave, ~10%), Hueso `#EDE6D6` (`--text`). Error `--red` `#E0524A`. Circuitos en hueso, biseries en `--biserie` `#DEC478`.
- Ojo: la variable **`--green` es el acento y hoy vale oro** (se dejó el nombre porque la usan cientos de estilos). Para color nuevo usar `--gold`.
- **Tipografías**: Anton (`--font-display`) para títulos en MAYÚSCULAS e interlineado ~0.95; Inter (`--font-body`) para texto y UI; JetBrains Mono (`--font-mono`) para datos (series, kilos, tiempos) y etiquetas. Máximo esas 3 familias.
- Estilo: plano y serio. **Sin brillos/neón** (`box-shadow`/`text-shadow` de color), sin degradados en botones. Botón principal = oro sólido con texto negro en mayúsculas.
- La capa de marca está al final del `<style>` (bloque `MARCA`). Para retocar el look, preferir esa capa antes que tocar estilos sueltos.
- UX: inputs de series con `inputmode="decimal"` (teclado numérico), campos a 16px (evita zoom en iPhone), botones de al menos 48px, `env(safe-area-inset-bottom)` en la barra inferior, `:focus-visible` dorado, `prefers-reduced-motion`.
- No usar el logo ni contenidos del manual de referencia: solo paleta y tipografías.
- **Fondo y movimiento**: foto `fondo-md.jpg` difuminada detrás de todo (las tarjetas siguen opacas). Transiciones cortas: pantallas aparecen con fundido de 0,16 s (`mdIn`, solo opacidad en contenedores para no romper lo `position:fixed`), tarjetas/contenido suben 10 px (`mdUp`, 0,2 s), hojas y modales suben desde abajo (`mdSheet`), botones se hunden al tocarlos (`scale(0.96)`). `prefers-reduced-motion` las apaga.

---

## 5. Reglas que no se pueden romper

1. **El archivo principal se llama exactamente `app.html`.** `vercel.json`, `manifest.json` (`start_url`) y `sw.js` lo referencian. Si se renombra, la web deja de existir.
2. **Fechas locales: usar siempre `localDateStr()`; nunca `toISOString()`.** `toISOString()` da UTC y en Uruguay (UTC-3) a la noche cambia de día. Hoy el código no usa `toISOString()` en ningún lado: mantenerlo así. Para parsear una fecha `YYYY-MM-DD` el código usa `new Date(fecha + 'T00:00:00')` (hora local).
3. **Supabase corta cada consulta en 1000 filas.** Para tablas grandes (`ejercicios`, `logs_entrenamiento`, `sesiones`, `rutinas`) usar `dbGetAll`, que pagina.
      - El panel alumno ya usa `dbGetAll` para rutinas, logs y ejercicios.
4. **Solo la clave pública de Supabase puede estar en el código** (la constante `SB_KEY`, que es una clave `sb_publishable_…` / anon). **Nunca** poner una `service_role` ni ninguna clave secreta. No copiar claves ni la URL del proyecto en docs, commits o mensajes.
   - Toda consulta nueva a Supabase tiene que pasar por `sbFetch`/`db*` (llevan el token del usuario). Nunca usar `fetch` directo con la clave pública como `Authorization`.
   - Todo texto que venga de la base y se meta en `innerHTML` nuevo: escaparlo con `escHtml`.
5. **`sw.js` cachea con un nombre de versión (`CACHE_NAME`).** Si se agregan o separan archivos (CSS/JS aparte, íconos, etc.), agregarlos a `ASSETS` y subir la versión (`md-pro-training-v4` → `v5`…), así los teléfonos de los alumnos dejan la caché vieja.
6. **La sección Cobros fue eliminada de la interfaz.** No dejar referencias a sus elementos HTML: `getElementById` de algo que no existe da `null` y rompe en silencio. Los restos que quedaban (`cob-client`, `cob-t-client`, `cobCalMonth`, `cobCalYear`) ya se borraron: no volver a agregar nada de Cobros.
7. **Plantillas = solo lectura para el alumno** (ejercicio, series/reps, video). No tienen seguimiento, ni logs, ni "completado". **Las rutinas día a día (`ejercicios` con `fecha_sesion`) sí tienen seguimiento** (`logs_entrenamiento`, `completado`, `devolucion`). No mezclar los dos.
8. **No cambiar los formatos de texto codificado** (`__CIRCUIT__`, `__BISERIE__`, separadores `|||`, `\n---\n`, ` | `, ` || `): hay datos reales guardados así y varias funciones los parsean.

### Otras cosas a tener en cuenta (verificadas)
- Código muerto ya borrado (no reintroducir): `pRenderDashboard`, `pGoToClient`, `plPickBib`, `rutLoadHistorial` + `#rut-historial`, y las versiones duplicadas de `aShowProgress` / `aShowTimer`. La navegación usa `aSwitchTab` / `pSwitchScreen`.
- Seguridad: RLS activa (ver sección 1). Las columnas `ejercicios.orden` y `clientes.avatar` y el bucket privado `sesion-archivos` ya existen.
- Mucho HTML viejo se arma con template strings e `innerHTML` sin escapar (las partes nuevas usan `escHtml`, plantillas usan `plEsc` / `aPlEsc`).
- Logo: `logo-md.jpg` (MD dorado) en el ingreso y en los íconos. El título debajo dice "PRO TRAINING".

---

## 6. Forma de trabajo

- El dueño escribe en **español informal (rioplatense)**. Responder en español, con **pasos claros y numerados**.
- **Todo cambio va en una rama**, nunca directo a `main` (push a `main` = deploy a producción para los alumnos).
- **Las pruebas escriben en la base real de Supabase.** Usar siempre un **alumno de prueba**, nunca datos de alumnos reales.
- No hay tests ni linter. Para probar: abrir `app.html` en el navegador (por ejemplo con un servidor estático local) y loguearse con el alumno de prueba.
- Cambios chicos y puntuales; `app.html` es un archivo único y grande, editar con cuidado y buscar por nombre de función.
