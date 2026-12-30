# FitApp Dúo — Set de Pruebas (Fase 3)

| Campo | Valor |
|---|---|
| Documento | `docs/03-test-plan.md` |
| Versión | 1.0 (borrador para validación) |
| Fecha | 2026-12-20 |
| Fuentes de verdad | `docs/01-design-doc.md` v1.0 · `docs/02-architecture-and-stack.md` v1.0 |
| Estado | Aprobado por el usuario (2026-12-20) |
| Siguiente fase | Fase 4: Implementación (TDD base → módulos → despliegue) |

> Este plan define **todos los casos de prueba exigibles antes y durante la Fase 4**. Ningún módulo del MVP se considera terminado si sus pruebas asociadas en este documento no existen y pasan en verde. Referencias: `(D §x)` = Diseño, `(A §x)` = Arquitectura.

---

## 0. Índice

1. Estrategia, pirámide y principios de prueba
2. Entornos de prueba, fixtures base y scripts npm
3. Pruebas estáticas, de arquitectura y no-fuga de secretos (`ST-*`)
4. Pruebas unitarias de dominio (`UT-*`)
5. Pruebas de privacidad, RLS, triggers y Storage en Supabase (`RLS-*`)
6. Pruebas de integración: flujos, `/api/sync` y notificaciones (`IT-*`)
7. Criterios de aceptación de UX ("un solo toque") y pruebas E2E móviles (`UX-*` / `E2E-*`)
8. Pruebas de PWA y resiliencia offline del entreno (`PWA-*`)
9. Puertas de calidad (Quality Gates) para la Fase 4
10. Matriz de trazabilidad (Diseño → Arquitectura → Pruebas)

---

## 1. Estrategia, pirámide y principios de prueba

```mermaid
flowchart TB
  E2E["Capa 4 · E2E Móvil & UX '1 toque' (Playwright, iPhone 14 / Pixel 7)\nPresupuesto de toques, objetivos táctiles ≥44/48/56 px, offline en entreno"]
  IT["Capa 3 · Integración & RLS (Vitest contra Supabase fitapp-dev)\nPolíticas P1–P6, switches retroactivos, Storage privado, /api/sync, triggers"]
  UT["Capa 2 · Dominio Puro (Vitest, 0 red / 0 BD / 0 reloj del sistema)\nGenerador, MET, 1RM, volumen, PRs, rachas, comodines, balance, unidades"]
  ST["Capa 1 · Estáticas & Arquitectura (TypeScript strict, ESLint, guardas de imports)\nPureza de src/domain, aislamiento de admin.ts, lista blanca de feed/push"]
  ST --> UT --> IT --> E2E
```

**Reglas innegociables:**
1. **TDD en `src/domain/`:** en la Fase 4 se escriben primero las pruebas `UT-*` y luego las funciones puras hasta ponerlas en verde.
2. **Cero reloj/red implícitos en unidad:** toda función de `src/domain/` recibe `today` (`YYYY-MM-DD`), `now` (`Date`/ISO) y `timezone` (`America/Mexico_City`) por parámetro (A §12).
3. **RLS real, nunca mockeado:** las pruebas `RLS-*` e `IT-*` se ejecutan contra PostgreSQL/Auth/Storage reales en el proyecto `fitapp-dev` (no hay Docker local, A §1, R5) autenticando clientes reales con JWT de cada usuario.
4. **Limpieza determinista:** cada suite de integración crea su propia pareja aislada con sufijo UUID (`test-a+<runId>@fitapp.test`, `test-b+<runId>@fitapp.test`) más un tercer usuario intruso (`intruder+<runId>@fitapp.test` en otra pareja) y los elimina en `afterAll` vía `admin.auth.admin.deleteUser` (`on delete cascade` limpia todo).
5. **Meta de cobertura:** `≥ 95%` de líneas y ramas en `src/domain/`; `100%` de las tablas de `public` y políticas de `storage.objects` cubiertas por `RLS-*`; `100%` de las filas del presupuesto de toques (D §17.1) verificadas en `UX-*`.

---

## 2. Entornos de prueba, fixtures base y scripts npm

### 2.1 Scripts de ejecución (`package.json`)

| Script | Qué ejecuta | Cuándo corre |
|---|---|---|
| `npm run typecheck` | `tsc --noEmit` (strict) | Antes de cada commit |
| `npm run lint` | `eslint .` | Antes de cada commit |
| `npm run test:unit` | `vitest run src/domain tests/unit` (sin red, < 3 s) | En desarrollo continuo y pre-commit |
| `npm run test:rls` | `vitest run tests/integration/rls` (contra `fitapp-dev`) | Al tocar migraciones, políticas o acciones |
| `npm run test:int` | `vitest run tests/integration` (contra `fitapp-dev`) | Al cerrar cada módulo de servidor |
| `npm run test:e2e` | `playwright test` (proyectos `Mobile Safari` y `Mobile Chrome`) | Al cerrar flujos de UI y antes de desplegar |
| `npm test` | `typecheck` + `lint` + `test:unit` + `test:int` | Gate completo de integración |

Sin Supabase se pueden ejecutar `npm run test:unit` y `npx vitest run tests/integration/flows/push-and-cron.test.ts`. Antes de ejecutar las pruebas con BD, verificar que las variables de prueba apunten al proyecto aislado con las migraciones al día. Las pruebas de flujos y RLS limpian datos; no usar la configuración de producción.

### 2.2 Fixtures canónicos reutilizables (`tests/fixtures/`)

- **`COUPLE_TZ`**: `'America/Mexico_City'`, `wildcards_per_month = 2`.
- **`USER_A` (Jorge)**: unidad `kg`, color `coral`, avatar `🦊`, peso corporal registrado `75.000 kg` el `2026-12-14`, privacidad por defecto (`share_body=false`, `share_food=false`, `share_health_notes=false`, `share_wellbeing=true`).
- **`USER_B` (Novia / Sofi)**: unidad `lb`, color `menta`, avatar `🐰`, peso corporal registrado `132.0 lb` (`59.874 kg`) el `2026-12-14`, privacidad por defecto.
- **`USER_INTRUDER`**: miembro de otra pareja (`COUPLE_OTHER`), para validar aislamiento total entre parejas (BOLA/IDOR).
- **`WEEK_W1`**: lunes `2026-12-21` a domingo `2026-12-27`. **`WEEK_W2`**: lunes `2026-12-28` a domingo `2027-01-03` (cruza cambio de mes y de año).

---

## 3. Pruebas estáticas, de arquitectura y no-fuga de secretos (`ST-*`)

Se ejecutan en `tests/unit/architecture.test.ts` inspeccionando el árbol de archivos y compilación:

| ID | Verificación | Resultado esperado |
|---|---|---|
| `ST-01` | Pureza de `src/domain/**`: escaneo de `import` en todos los `.ts` de `src/domain/` | Cero imports de `next`, `@supabase/*`, `react`, `idb-keyval`, `web-push`, `src/server/*`, `src/lib/*`, `src/app/*`, ni uso de `window`/`document`. |
| `ST-02` | Determinismo temporal en `src/domain/**` | Ningún archivo de `src/domain/` invoca `new Date()` sin argumentos ni `Date.now()`. |
| `ST-03` | Aislamiento de `src/server/supabase/admin.ts` (A §3.2.3, §11) | `admin.ts` contiene `import 'server-only'` en la primera línea; los únicos importadores válidos en `src/` son `src/server/push.ts` y `src/app/api/cron/survey-reminder/route.ts` (además de `scripts/*` y `tests/*`). |
| `ST-04` | Sin Edge runtime (A §1 A2) | Ningún archivo en `src/app/**` exporta `runtime = 'edge'`. |
| `ST-05` | Sincronía catálogo TS ↔ semilla SQL (A §5.1) | `npm run gen:seed:check` confirma que el catálogo de ejercicios y deportes produce byte a byte `0008_library_seed_v2.sql`. Las unidades por lado no cambian la semilla. |
| `ST-06` | No-fuga en bundle cliente (A §11) | Tras `next build`, buscar en `.next/static/**` las cadenas `SUPABASE_SECRET_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET` y el valor real de entorno de prueba devuelve `0` coincidencias. |
| `ST-07` | Lista blanca de payloads compartidos (`src/server/feed.ts`, A §11) | El tipo y validador Zod de `buildFeedPayload` y `push.ts` rechazan claves prohibidas (`weight_kg`, `waist_cm`, `hip_cm`, `arm_cm`, `thigh_cm`, `kcal_goal`, `preset`, `zones`, `health_note`). |

---

## 4. Pruebas unitarias de dominio (`UT-*`)

### 4.1 Fechas, semana ISO y horas silenciosas (`src/domain/dates.ts` — D §2, §14.8)

| ID | Entrada | Salida esperada |
|---|---|---|
| `UT-DATE-01` | Instante UTC `2026-12-21T03:30:00Z` con `tz = 'America/Mexico_City'` (UTC−6) | `localDate = '2026-12-20'` (domingo, aún no es lunes en México); `weekStartOf('2026-12-20') = '2026-12-14'`. |
| `UT-DATE-02` | Instante UTC `2026-12-21T06:01:00Z` con `tz = 'America/Mexico_City'` | `localDate = '2026-12-21'` (lunes); `weekStartOf = '2026-12-21'`; `daysOfWeek` devuelve 7 fechas `2026-12-21`..`2026-12-27` con `isodow` `1..7`. |
| `UT-DATE-03` | `isInQuietHours(t, '22:00', '07:00')` (rango que cruza medianoche) | `'21:59' → false`; `'22:00' → true`; `'00:30' → true`; `'06:59' → true`; `'07:00' → false` (extremo final exclusivo). |
| `UT-DATE-04` | `isInQuietHours(t, '01:00', '06:00')` (rango mismo día, sin cruce) | `'00:59' → false`; `'01:00' → true`; `'05:59' → true`; `'06:00' → false`. |
| `UT-DATE-05` | `monthEndISO` para el balance de febrero de 2026 y de 2028, noviembre y diciembre | Último día válido: 28, 29, 30 y 31, respectivamente. |

### 4.2 Conversión y formato de unidades (`src/domain/units.ts` — D §9.1)

| ID | Caso | Entrada | Salida esperada |
|---|---|---|---|
| `UT-UNIT-01` | Guardar `lb → kg` a 3 decimales | `toKg(135, 'lb')` (`135 / 2.20462`) | `61.235` kg. |
| `UT-UNIT-02` | Guardar `kg → kg` exacto | `toKg(62.5, 'kg')` | `62.5` (`62.500` en BD). |
| `UT-UNIT-03` | Sin error de ida y vuelta en misma unidad | `formatWeight(61.235, 'lb', { value: 135, unit: 'lb' })` | `'135 lb'` exacto (usa valor capturado cuando `unit === captured.unit`). |
| `UT-UNIT-04` | Conversión cruzada `lb → vista kg` (redondeo a 0.5 kg) | `formatWeight(61.235, 'kg', { value: 135, unit: 'lb' })` | `'61 kg'` (`61.235` redondeado al múltiplo de `0.5` más cercano = `61.0`). |
| `UT-UNIT-05` | Conversión cruzada `kg → vista lb` (redondeo a 1 lb) | `formatWeight(100, 'lb', { value: 100, unit: 'kg' })` | `'220 lb'` (`100 × 2.20462 = 220.462 → 220`). Con `62.5 kg` → `'138 lb'` (`137.789 → 138`). |
| `UT-UNIT-06` | Medidas `in ↔ cm` | `inToCm(32)` y `cmToIn(81.3)` | `81.3 cm` (1 decimal) y `32.0 in`. |
| `UT-UNIT-07` | Ejercicios unilaterales | Zancada, remo a una mano, plancha lateral y plancha frontal | Cantidades por pierna, brazo, lado y sin sufijo, respectivamente. Sin duplicar series, carga ni repeticiones. |
| `UT-UNIT-08` | Cronómetro de plancha lateral | Primer lado 30 s y segundo 24 s | El primero no completa la serie; el segundo guarda una sola serie de 24 s por lado. Una plancha frontal termina en un intervalo. |

### 4.3 Biblioteca curada (`src/domain/library.ts` — D §8)

| ID | Verificación | Resultado esperado |
|---|---|---|
| `UT-LIB-01` | Integridad del catálogo | 70 ejercicios numerados `1..70` sin huecos, slugs únicos y `2..3` consejos técnicos. |
| `UT-LIB-02` | Orden curado (D §8.2) | Cada candidato respeta el patrón y equipo disponible. En casa, `tiron_v` y `biceps` no tienen candidatos directos; `triceps` incluye el ejercicio 52. |

### 4.4 Generador semanal (`src/domain/generator/*` — D §7)

Convención explícita de rotación cíclica para D §7.6: dada la secuencia base del split `S = [s_0, ..., s_{N-1}]`, la rotación `r` (`0 ≤ r < N`) es `[s_r, s_{(r+1) mod N}, ..., s_{(r+N-1) mod N}]`.

| ID | Regla probada | Entrada resumida | Salida esperada exacta |
|---|---|---|---|
| `UT-GEN-01` | **Determinismo puro** | Cualquier `GeneratorInput` ejecutado 50 veces | `deepEqual` idéntico en las 50 ejecuciones. |
| `UT-GEN-02` | **Caso de referencia D §7.12** (salida exacta fijada en Fase 3) | Disp `{L,M,X,V,S}`, Gym, 60m, `Fut` el `M` (Alto=2), `Hipertrofia` (tope 5), molestias `Ninguna`, sin pareja | `Ddep={M}`, `C={L,X,V,S}`, `N=min(5,4,5)=4`. Split `[TORSO-A, PIERNA-A, TORSO-B, PIERNA-B]`. En `{L,X,V,S}`, las 4 rotaciones cíclicas puntúan `-9` (`-3` por par consecutivo `V-S` y `-6` porque `L` o `X` es adyacente a `M=Fut` y en toda rotación cíclica de `[T,P,T,P]` uno de los dos primeros slots es `PIERNA`). Por desempate `r=0` gana: **L: TORSO-A · M: Fut · X: PIERNA-A · J: Descanso · V: TORSO-B · S: PIERNA-B · D: Descanso**. |
| `UT-GEN-03` | **Evitación efectiva de pierna junto a Fut** | Disp `{L,M,J,S,D}`, Gym, 60m, `Fut` el `L` (Alto=2), `Hipertrofia` | `Ddep={L}`, `C={M,J,S,D}`, `N=4`. `r=0` asigna `M: TORSO-A, J: PIERNA-A, S: TORSO-B, D: PIERNA-B` → `M` es Torso (`0` penalización junto a `L=Fut`, `-3` por `S-D`, total `-3`), superando a `r=1` (`M: PIERNA-A`, total `-9`). |
| `UT-GEN-04` | **Topes por enfoque y 1 descanso mínimo** (D §7.4) | Disp `L..D` (7 días), sin deportes, probando los 4 enfoques; y caso con 2 días de `Clase` (impacto `1+1=2`) + enfoque `Hipertrofia` | Sin deportes: Fuerza→`N=4`, Hipertrofia→`N=5`, Mantenerme→`N=4`, Ligera→`N=3`. Con 2 días de deporte: `N = min(5, 5, 6-2) = 4` (queda 1 día de descanso obligatorio). |
| `UT-GEN-05` | **Reducción por carga deportiva alta** (D §7.4) | Disp `L..D`, `Hipertrofia`: (a) `Fut` M y J (`impacto = 4`); (b) `Fut` M y J + `Volley` S (`impacto = 6`); (c) 6 días con deporte (`|Ddep|=6`) | (a) `impacto ≥ 4 ⇒ N = 3` (split `FB-A, FB-B, FB-C`), además en cualquier plantilla `PIERNA` habría −1 serie; (b) `impacto ≥ 6 ⇒ N = 2` (`FB-A, FB-B`); (c) `N = 0` (solo deportes + 1 descanso, mensaje `"Esta semana tus deportes son tu entreno 💪"`). |
| `UT-GEN-06` | **Deporte en día NO marcado como disponible** (D §6.3.3, §7.2) | Disp `{L,X,V}`, `Fut` en `{J}` | `Ddep={J}` se respeta como día de deporte fijo; `C={L,X,V}`; `J` queda como `deporte (Fut)` y `L,X,V` reciben sesiones según `N`. |
| `UT-GEN-07` | **Puntuación de días consecutivos y coincidencia con pareja** (D §7.6) | Disp `{L,M,X,V,S}`, sin deportes, `Ligera` (`N=3`), pareja `Ep` disponible solo `{S}` sin deporte | Entre combinaciones sin días consecutivos `{L,X,V}` (`0` pts) y `{L,X,S}` (`+2` por coincidir con pareja el `S`), gana **`{L, X, S}`** (`+2` > `0`). Sin `Ep`, entre `{L,X,V}` y `{L,X,S}` (ambas `0` pts), el desempate lexicográfico elige **`{L, X, V}`**. |
| `UT-GEN-08` | **Filtro de equipo y molestias (A excluye, M avisa y sube reps)** (D §7.7, §7.8) | `TORSO-A`, Gym, 60m, `Hipertrofia`, molestias `['espalda_baja', 'hombros']` | Se excluyen `#17 Press militar` (`Hom A`), `#18 Press hombro manc.` (`Hom A`), `#19 Pike` (`Hom A`) y `#20 Remo barra` (`EB A`). Slot `empuje_v` cae por respaldo a `hombro_acc → #29 Face pull` (sin estrés, antes que `#28` con `Hom M`). En `empuje_h★`, `#15 Press pecho máquina` (sin estrés) va antes que `#13` y `#14` (`Hom M`). Si se elige un ejercicio con estrés `M` (ej. molestia `rodillas` en `PIERNA-A` donde `#1,#2,#3,#4` tienen `Rod M`), `reps_min = reps_max = 10` (mitad alta de `8–10`) y `note = '⚠ Rango cómodo, sin dolor'` (sin nombrar la zona). |
| `UT-GEN-09` | **Cadena de respaldo agotada + no repetir en sesión** (D §7.7) | `TORSO-A`, `Casa sin equipo`, 60m, `Mantenerme`, molestias `['munecas']` | `#16 Lagartijas` y `#19 Pike` excluidos por `Muñ A`. Slots resueltos sin duplicados: `[#34 Plancha, #24 Remo invertido, #30 Y-T-W, #35 Dead bug]`; los 2 slots restantes (`hombro_acc`, `biceps`) agotan su cadena (`#24, #30, #34, #35` ya usados en la sesión) y se eliminan limpiamente (quedan 4 ejercicios). |
| `UT-GEN-10` | **Prioridad: Favorito > Continuidad semana previa > Sin estrés M > Curado** (D §7.7) | `TORSO-A`, Gym: `#14 Press mancuernas` es favorito en `empuje_h`; la semana anterior en `TORSO-A` slot 2 (`tiron_h★`) estuvo `#21 Remo mancuerna` | Slot 1 elige `#14` (favorito vence a `#13` curado); slot 2 elige `#21` (continuidad vence a `#22` curado). |
| `UT-GEN-11` | **Recorte por duración (`trimToDuration`) y regla 30 min** (D §7.8) | (a) `TORSO-A`, `45 min` (`K=5`, tope `49.5m`), `Fuerza`; (b) `FB-A`, `30 min` (`K=4`, tope `33.0m`), `Fuerza` | (a) Con 5 slots `57.5m > 49.5` → quita slot 5; con 4 slots `51.5m > 49.5` → quita slot 4; queda en **3 ejercicios** (`43.25m → ~43 min`). (b) En `30 min` principales bajan de 4 a **3 series**; recorta de 4 a **3 ejercicios** y se detiene porque nunca baja de 3. |
| `UT-GEN-12` | **Progresión simple (`suggestLoad`)** (D §7.9) | `#13 Press banca` (`inc = 2.5 kg`), prescripción `4 × 8–10`: (a) sin historial; (b) última vez `4×10 @ 60 kg`; (c) última vez `60 kg × [10,9,8,8]`; (d) última vez `60 kg × [8,7,6,6]` (falló mín. en ≥2 series); (e) `#34 Plancha` todas al tope `45 s` | (a) `suggested=null, hint=null`; (b) `suggested=62.5, hint='+2.5 kg'`; (c) `suggested=60, hint=null`; (d) `suggested=60, hint='mantener'`; (e) `suggested=null, hint='+5 s'`. |
| `UT-GEN-13` | **Cardio automático** (D §7.10) | `auto_cardio = true`: (a) 60m `Hipertrofia` sin molestias; (b) 60m `Ligera` con molestia `rodillas` en Gym; (c) `30 min` cualquier enfoque | (a) añade bloque `10 min · Suave · caminata/trote`; (b) añade `20 min · Moderada · bici` (o `eliptica`, nunca trote); (c) **no** añade bloque en sesiones de 30 min. |
| `UT-GEN-14` | **Sugerencia de Día juntos (`suggestSharedDay`)** (D §7.11) | Hoy = lunes: (a) ambos tienen fuerza en `X` y `S`; (b) ninguno coincide en fuerza, pero ambos están disponibles y sin deporte en `J` y `S`; (c) ningún día común libre | (a) sugiere **`S`** (prefiere fin de semana sobre `X`, sin mover sesiones); (b) sugiere **`S`** indicando movimiento de sesión; (c) devuelve `null`. Nunca muta el plan del otro usuario. |

### 4.5 Fuerza: volumen, e1RM y medallas de PR (`src/domain/strength.ts` — D §9.6–9.8)

| ID | Caso | Entrada | Salida esperada |
|---|---|---|---|
| `UT-STR-01` | Fórmula Epley y bordes de reps | `(100 kg, 1 rep)`, `(60 kg, 5 reps)`, `(50 kg, 12 reps)`, `(50 kg, 13 reps)` | `100.0`, `70.0`, `70.0`, `null` (>12 reps no calcula e1RM). |
| `UT-STR-02` | Exclusión de calentamiento (`is_warmup=true`) | Serie `W: 80 kg × 3` + trabajo `3 × 60 kg × 5` (`ext`) | Volumen ejercicio = `900 kg` (ignora `80×3`); e1RM sesión = `70.0` (ignora `W`). |
| `UT-STR-03` | Volumen según `load_type` | `corp` sin lastre `[12,10,10]`; `corp` con `+10 kg` `[8,8]`; `liga` `[15,15]`; `tiempo` `[45s, 40s]` | Ejercicio: `32 reps`, `160 kg`, `30 reps`, `85 s`. `sessionSummary.volumeKg` suma solo ejercicios `ext` (+ `corp` con peso extra si aplica según tipo). |
| `UT-STR-04` | Primera vez de un ejercicio (D §9.8) | Historial vacío para `#9 Hip thrust`, sesión actual `3 × 60 kg × 10` | `prs = []`, `isFirstMark = true` (`"🆕 Primera marca"`, cero medallas PR). |
| `UT-STR-05` | Deduplicación de PRs en la misma sesión | Historial máx. `#13`: peso `60 kg`, e1RM `70.0`, vol `1200`. Sesión actual: W `70×3`, S1 `62.5×5` (`72.92`), S2 `65×5` (`75.83`), S3 `60×6` (`72.0`, vol trabajo `997.5`) | Exactamente **1** PR `peso` (`65 kg`, S2) y **1** PR `e1rm` (`75.833 kg`, S2). Cero PR de `volumen` (`997.5 < 1200`), W ignorada. |
| `UT-STR-06` | PRs de `corp`/`liga` (`reps` y `volumen`) y `tiempo` | Historial Dominadas: mejor serie `8 reps`, mejor vol `22`. Nueva sesión: `[10, 8, 7]` (vol `25`). Historial Plancha: `45 s`, nueva `60 s` | Dominadas emite PR `reps = 10` y PR `volumen = 25`. Plancha emite PR `tiempo = 60`. |
| `UT-STR-07` | Recálculo al editar/borrar serie | En `UT-STR-05`, el usuario corrige S2 de `65×5` a `60×5` | Al recalcular, el PR `peso` pasa a S1 (`62.5 kg`) y el PR `e1rm` pasa a S1 (`72.917 kg`). |

### 4.6 Calorías MET y categorías (`src/domain/calories.ts` y `stats.ts` — D §10)

| ID | Caso | Entrada | Salida esperada |
|---|---|---|---|
| `UT-CAL-01` | Pesas + descuento de bloque cardio + tope 180m (D §10.2) | Sesión de 52m reales con bloque de cardio de 15m dentro, esfuerzo `normal` (`MET=5.0`), peso `75 kg`; y sesión olvidada de 240m | `active_minutes = 37`; `raw = 5 × 75 × 37/60 = 231.25` → mostrado **`230 kcal`** (múltiplo de 5). El cardio de 15m se calcula aparte. La de 240m se topa a `180 min`. |
| `UT-CAL-02` | Cardio por intensidad vs. velocidad por distancia (D §10.3) | Peso `75 kg`, `30 min`: (a) `Trote` `Suave` sin distancia; (b) `Trote` `Suave` con `5.0 km` (`10.0 km/h`); (c) `Bici` `Moderada` con `15 km` | (a) `MET=7.0 → 262.5 → 265 kcal`; (b) velocidad `9.6≤v<11` impone `MET=9.8 → 367.5 → 370 kcal`; (c) `Bici` ignora tabla de velocidad y usa intensidad `MET=7.0 → 265 kcal`. |
| `UT-CAL-03` | Interpolación de deportes (ejemplo D §10.4 + extremos) | `Fut` (`5.0..10.0`), `60 min`, `75 kg`: `e=1`, `e=6` (Medio), `e=10` | `e=1 → MET 5.0 → 375 kcal`; `e=6 → MET 7.778 → 583.3 → 585 kcal`; `e=10 → MET 10.0 → 750 kcal`. |
| `UT-CAL-04` | Selección histórica de peso corporal (D §10.1) | Pesajes: `80 kg` el `dic 01`, `76 kg` el `dic 18`. Actividad del `dic 15` | Usa **`80 kg`** (último pesaje `≤ fecha de actividad`). Si no hay ninguno ni peso en perfil, devuelve `kcal = null` (`requiresWeight = true`). |
| `UT-CAL-05` | Categorización para estadísticas (D §10.5) | Sesión fuerza + bloque cardio + cardio suelto + check-in deporte `'cardio'` + check-in `'fut'` | Fuerza → `Pesas`; bloque + suelto + deporte `'cardio'` → **`Cardio`**; `'fut'` → `Deportes y clases`. |
| `UT-CAL-06` | Ingesta estimada por preset (D §10.6) | `kcal_goal = 2000`, presets `ligero` / `en_meta` / `extra`, quemadas `350` | `1700` / `2000` / `2400 kcal`; balance con `en_meta` = `1650 kcal`. Con `kcal_goal = null` → `null`. |

### 4.7 Rachas, comodines, mapa de calor, balance, motivación y metas (`streaks`, `balance`, `motivation`, `goals`, `achievements`)

| ID | Módulo | Escenario | Resultado esperado |
|---|---|---|---|
| `UT-STK-01` | `streaks` | Umbral de día `activo` (D §12.1): (a) sesión solo con series `W` (0 de trabajo); (b) deporte de `14 min`; (c) bloque cardio `10 min` + cardio suelto `5 min` el mismo día; (d) actividad en día de `descanso` | (a) NO activo; (b) NO activo; (c) **SÍ activo** (cardio total del día = `15 min ≥ 15`); (d) **`activo`** (bonus). |
| `UT-STK-02` | `streaks` | Racha individual: `L activo, M descanso sin visita, X comodín, J activo, V activo, S pendiente` | **4** días de racha (L, X, J, V) y **3** activos. Si X fuera fallado, la racha sería 2 (J, V). |
| `UT-STK-03` | `streaks` | L, M y X uno descansa sin visita. J: A activo y B falla. V: ambos activos. S: ambos pendientes. | Compartida **1** (V). Si B usa comodín el J, sube a **2** (J y V). Dos comodines en una fecha suman un día compartido, no dos. |
| `UT-STK-04` | `streaks` | Reglas de comodín (D §12.4): tope `2/mes`, `today = 2027-01-01` | Comodines usados en diciembre (`2/2`) **no** descuentan en enero (`restantes = 2`). Permite `today` (`ene 01`) y `yesterday` (`dic 31`, descontando del cupo de diciembre); rechaza `today - 2`, días de `descanso` y días ya `activo`. |
| `UT-STK-05` | `streaks` / visitas | Descanso programado para ambos: entra A dos veces y después B. También probar sin plan y con escritura fallida. | A suma una vez. B y la compartida esperan a B. Sin plan no suma la visita; si la escritura falla, solo vale una visita ya guardada. Ningún descanso es un día activo por sí mismo. |
| `UT-STK-06` | `stats` / `day-status` | Dos sesiones el mismo día; 10 + 5 min de cardio por canales distintos; dos registros de fútbol de 10 y 5 min; fechas futuras y miembros distintos | Una fecha por persona al superar el umbral. El cardio se acumula, los registros cortos de fútbol no. No se mezclan personas ni fechas. Excluir días futuros y fuera del intervalo. |
| `UT-PRIV-01` | Privacidad y vistas | Permisos completos, parciales, sin datos o de otro dueño; fallo al guardar en Ajustes o en el alta | Mostrar valores autorizados en unidades del lector o "Sin registro"; no consultar ni revelar grupos privados. No confirmar un guardado fallido ni registrar peso inicial si fallan los permisos. |
| `UT-REACT-01` | Reacciones | Ambos usan emojis iguales o de menús distintos. Añadir, cambiar, quitar y reaccionar a una publicación propia. | Mostrar el emoji de cada persona con su nombre. Solo notificar al autor cuando su pareja añade o sustituye su reacción. |
| `UT-BAL-01` | `balance` | Series efectivas y avisos (D §15.4): 4 series de `#13 Press banca` (Pecho / Tríceps, Hombros); mes con 7 sesiones desbalanceadas vs. 8 sesiones con 30 series de empuje y 10 de tirón | `#13` suma `pecho=4, triceps=2, hombros=2`. Con 7 sesiones → **`0` avisos**. Con 8 sesiones (`ratio 3.0 > 1.5`) → emite aviso de empuje/tirón. Si pierna `< 25%` → emite `"Las piernas también cuentan 🦵"`. |
| `UT-MOT-01` | `motivation` | Selección determinista y rotación 7 días (D §14.3) | Si la pareja escribió 2 mensajes para `pareja_ya_entreno` y `m1` se mostró hace 3 días (`message_views`), elige `m2`; al recargar el mismo día devuelve el mismo `m2`; si ambos se vieron en los últimos 7 días, usa mensaje `"cualquiera"` no visto o plantilla del sistema con variables `{pareja}`, `{racha}` interpoladas. |
| `UT-HM-01` | `stats` | Niveles del mapa de calor (D §15.3) | Minutos `0 → 0`, `1 → 1`, `29 → 1`, `30 → 2`, `59 → 2`, `60 → 3`, `89 → 3`, `90 → 4`, `140 → 4`. Modo `together`: `0, 1 o 2` según miembros activos ese día. |
| `UT-GOAL-01` | `goals` / `achievements` | Progreso de metas (D §14.6) y logros (D §15.5) | Suma aportes de A y B dentro de `[period_start, period_end]` inclusive (`sesiones_juntos` exige día marcado 💞 + sesión completada por ambos). `achievements` detecta `madrugador` (inicio `< 07:00` local), `semana_perfecta` y `streak_7`. |

---

## 5. Pruebas de privacidad, RLS, triggers y Storage en Supabase (`RLS-*`)

Todas se ejecutan en `tests/integration/rls/*.test.ts` contra `fitapp-dev` usando 4 clientes Supabase reales:
- `anonClient` (publishable key, sin sesión),
- `clientA` (`USER_A` autenticado),
- `clientB` (`USER_B` autenticado, pareja de `USER_A`),
- `intruderClient` (`USER_INTRUDER` autenticado, miembro de otra pareja).

### 5.1 Matriz de aislamiento y políticas P1–P6 (A §6.2–6.3, D §13)

| ID | Alcance / Tablas | Acción probada | Resultado esperado |
|---|---|---|---|
| `RLS-01` | **Bloqueo total a `anon`** (todas las tablas de `public` + RPC `save_week_plan` + bucket `photos`) | `SELECT`, `INSERT`, `UPDATE`, `DELETE` y `rpc('save_week_plan')` con `anonClient` | Error de permisos (`42501`) o `0` filas / rechazo en el 100% de las tablas, funciones y objetos de Storage. |
| `RLS-02` | **Aislamiento entre parejas (`INTRUDER`)** | `USER_INTRUDER` intenta `SELECT`, `UPDATE`, `DELETE` e `INSERT` cruzado sobre todas las tablas con datos de `USER_A` y `COUPLE_AB` (incluso si `USER_A` tiene todos sus switches `share_* = true`) | `SELECT` devuelve `[]` (`0` filas); `UPDATE`/`DELETE` afectan `0` filas; `INSERT` con `couple_id` o padres de `USER_A` falla por RLS. |
| `RLS-03` | **Siempre compartido (P1/P3/P5):** `couples`, `profiles`, `privacy_settings`, `weekly_surveys`, `weekly_plans`, `plan_days`, `plan_exercises`, `plan_cardio_blocks`, `workout_sessions`, `session_exercises`, `sets`, `cardio_logs`, `sport_logs`, `personal_records`, `wildcards`, `reactions`, `motivation_messages`, `nudges`, `team_goals`, `shared_day_proposals`, `feed_events`, `achievements`, `exercises`, `sports` | `clientB` hace `SELECT` de registros creados por `USER_A`; luego `clientB` intenta `INSERT`/`UPDATE`/`DELETE` suplantando `user_id = USER_A` o colgando un `set`/`plan_exercise` de una sesión/día de `USER_A` | `clientB` **sí lee** todos los registros compartidos de `USER_A` (incluidas `kcal` quemadas y personalizados usados). Toda escritura de `clientB` con `user_id = USER_A` o sobre padres de `USER_A` es **rechazada** por `WITH CHECK` (`0` filas modificadas o error RLS). |
| `RLS-04` | **Alcance `body` (`body_weights`, `body_measurements`) — privado por defecto y switch retroactivo** (D §13.2, §13.3.1–3) | 1) `USER_A` registra 3 pesajes y medidas con `share_body = false`. `clientB` consulta ambas tablas.<br>2) `clientA` actualiza `privacy_settings.share_body = true`. `clientB` vuelve a consultar.<br>3) `clientA` vuelve a poner `share_body = false`. `clientB` consulta de nuevo. | 1) `clientB` recibe **`[]`** (`count = 0`, sin filtrar existencia).<br>2) `clientB` recibe **los 3 registros históricos completos** (retroactivo).<br>3) `clientB` vuelve a recibir **`[]`** de inmediato. `clientB` nunca puede editar ni borrar pesajes de `USER_A` ni cambiar `privacy_settings` de `USER_A`. |
| `RLS-05` | **Alcance `food` (`checkin_food`, `nutrition_settings`)** | Mismo ciclo `false → true → false` sobre `share_food` | Con `false`: `clientB` obtiene `[]` en comida y meta calórica. Con `true`: lee historial y meta. Al apagar: `[]` inmediato. |
| `RLS-06` | **Alcance `health` (`health_notes`, `survey_pains`)** (D §13.3.5) | `USER_A` guarda encuesta con molestia `['rodillas']` y nota de salud con `share_health_notes = false`; luego alterna `true → false` | Con `false`: `clientB` **sí ve** `weekly_surveys` y `weekly_plans` (incluyendo nota genérica `'⚠ Rango cómodo, sin dolor'`), pero recibe **`[]`** en `survey_pains` y `health_notes` (no sabe qué zona motivó el ajuste). Con `true`: los lee; al apagar: `[]`. |
| `RLS-07` | **Alcance `wellbeing` (`checkin_wellbeing`) — compartido por defecto** | Con `share_wellbeing = true` (defecto), `clientB` consulta energía/sueño/cuerpo/agua de `USER_A`; luego `USER_A` cambia `share_wellbeing = false` | Por defecto `clientB` lee la fila; al cambiar a `false`, `clientB` recibe `[]` retroactivamente. |
| `RLS-08` | **Solo dueño (P4):** `favorites`, `push_subscriptions`, `message_views` | `USER_A` crea favorito, suscripción Web Push (con llaves `p256dh`/`auth`) y vista de mensaje; `clientB` consulta las 3 tablas | `clientB` recibe **`[]`** siempre, sin importar el estado de los switches de privacidad. |
| `RLS-09` | **Solo servidor (P6):** `push_log` | `clientA` y `clientB` intentan `SELECT` e `INSERT` en `push_log` | Rechazado (`42501` / `0` filas); solo el cliente `admin` escribe y lee `push_log`. |
| `RLS-21` | `feed_events`, `reactions`, `toggle_feed_reaction` | A y B reaccionan a una publicación de A. B cambia su emoji, reacciona a otra publicación con el mismo `ref_id` y retira la primera. | Cada publicación tiene como máximo una reacción por persona. Ambos ven las dos; cada uno modifica solo la suya. Al borrar la publicación se eliminan sus reacciones. |

### 5.2 Grants por columna, inmutabilidad de catálogo y triggers (A §6.4–6.5)

| ID | Regla de BD | Prueba | Resultado esperado |
|---|---|---|---|
| `RLS-10` | Grants por columna en `profiles` y `couples` | `clientA` intenta actualizar `profiles.couple_id` o `profiles.created_at`, o insertar/borrar en `profiles` o `couples` | Error de privilegios SQL (`42501`). Actualizar `display_name` o `couples.name` sí funciona. |
| `RLS-11` | Colores distintos en la pareja y tamaño máximo 2 (`unique (couple_id, accent_color)` + `trg_profiles_couple_size`) | `clientB` intenta cambiar su `accent_color` a `coral` (ya usado por `USER_A`); `admin` intenta insertar un 3er perfil en `COUPLE_AB` | Ambos fallan con error de restricción/trigger. |
| `RLS-12` | Catálogo de fábrica inmutable | `clientA` intenta `UPDATE` o `DELETE` sobre ejercicio `#1` (`owner_id is null`) o deporte `'fut'` | `0` filas afectadas / rechazado por política P5. Sobre un ejercicio propio (`owner_id = USER_A`) sí puede editar y borrar. |
| `RLS-13` | Trigger de empujones `trg_nudges_limit` (D §14.4) | `clientA` inserta 3 filas en `nudges` el mismo día local y envía una 4ª; y prueba auto-empujón (`to_id = USER_A`) | Las 3 primeras pasan; la 4ª falla por trigger (`RATE_LIMITED` en la Server Action); el auto-empujón falla por `check (from_id <> to_id)`. |
| `RLS-14` | Trigger de comodines `trg_wildcards_rules` (D §12.4) | `clientA` intenta insertar comodín con `date = hoy - 2 días`, `date = mañana`, o un 3er comodín en el mismo mes | Todos fallan en BD aunque se invoque saltándose la UI. |
| `RLS-15` | Trigger de metas `trg_goals_active_limit` (D §14.6) | Con 3 metas `status = 'active'` en la pareja, `clientA` intenta crear una 4ª activa | Falla por trigger. Tras archivar una (`status = 'archived'`), crear una nueva activa sí pasa. |
| `RLS-16` | Transacción `save_week_plan(jsonb)` (`SECURITY INVOKER`) | `clientA` invoca `save_week_plan` intentando escribir `user_id = USER_B`; y luego con un JSON con un `exercise_id` inexistente a mitad de semana | Con `user_id = USER_B` falla por RLS. Con `exercise_id` inválido hace rollback total (no borra los `plan_days` previos). |

### 5.3 Storage privado (`photos` — A §7, D §13.3.7, §14.5)

| ID | Prueba | Resultado esperado |
|---|---|---|
| `RLS-17` | Subida válida y lectura por la pareja vía URL firmada | `clientA` sube `{couple_id}/{user_a_id}/2026/{uuid}.jpg` (`120 KB`, `image/jpeg`) → éxito. `clientB` obtiene URL firmada (`createSignedUrl`) y descarga `200 OK`; acceso público sin firma al bucket devuelve error (`400/403`). |
| `RLS-18` | Suplantación de carpeta, borrado cruzado e intruso | `clientB` intenta subir en `{couple_id}/{user_a_id}/...` → rechazado. `clientB` intenta borrar la foto de `USER_A` → rechazado (`0` borrados). `intruderClient` intenta leer o firmar la ruta de `COUPLE_AB` → rechazado. |
| `RLS-19` | Límites de tamaño y MIME | Subir archivo de `2.5 MB` (`> 2 MB`) o `image/svg+xml` / `text/html` → rechazado por configuración del bucket. |
| `RLS-20` | Advisors de Supabase (A §6.5) | Consultar advisors de `security` y `performance` tras aplicar las migraciones hasta `0012` devuelve **`0` errores** (ninguna tabla pública sin RLS, ninguna vista insegura, ninguna función `SECURITY DEFINER` expuesta en `public`). |

---

## 6. Pruebas de integración: flujos, `/api/sync` y notificaciones (`IT-*`)

Se ejecutan en `tests/integration/flows/*.test.ts` invocando la capa de servidor (`actions`, `queries` y Route Handlers) contra `fitapp-dev`:

| ID | Flujo de extremo a extremo en servidor | Verificaciones clave |
|---|---|---|
| `IT-FLOW-01` | **Encuesta → Plan → Entreno → PRs → Estadísticas → Feed** (`USER_A`) | 1) `submitSurvey` para `WEEK_W1` crea `weekly_surveys`, `survey_pains` y 7 `plan_days` vía `save_week_plan`.<br>2) `startSession` crea sesión `in_progress` con ejercicios del día.<br>3) `/api/sync` registra series de trabajo.<br>4) `finishSession({ effort: 'normal' })` cierra la sesión, calcula y persiste `active_minutes`, `volume_kg`, `kcal` (usando peso privado `75 kg`), registra `"Primera marca"` en semana 1 y medallas `personal_records` en semana 2 al superar marcas, inserta `feed_event` sin campos privados y actualiza `getStatsSummary`, `getExerciseProgress`, `getMuscleBalance`, `getHeatmap` y `getStreaks`. |
| `IT-FLOW-02` | **Repetir semana y regeneración a mitad de semana** (D §6.3.2, §6.3.6) | `repeatLastSurvey` copia respuestas previas en 1 llamada. Si el miércoles (con lunes ya `completed` y miércoles con sesión `in_progress`) `USER_A` edita la encuesta, lunes y miércoles **no** se tocan; solo jueves–domingo se regeneran. |
| `IT-FLOW-03` | **Tareas perezosas: auto-plan de lunes y cierre de sesión olvidada** (A §3.2.6, D §6.3.5, §6.5.10) | 1) Sin encuesta en `WEEK_W2`, llamar `getToday()` el lunes genera automáticamente encuesta+plan con `auto_generated = true` y bandera para toast.<br>2) Una sesión `in_progress` cuya última serie fue hace `3 h 05 min` (con 12 series de trabajo) se cierra al leer `getToday()` con `status = 'auto_closed'`, `active_minutes = 30` (`12 × 2.5`), `effort = 'normal'` y `kcal` calculadas. |
| `IT-FLOW-04` | **Editor híbrido de plan** (D §6.4, A §8.2) | `swapExercise`, `addPlanExercise`, `updatePlanExercise`, `reorderPlanExercises`, `addCardioBlock` y `movePlanDay`: mover a día de descanso traslada la sesión; mover a otro día de fuerza futuro las intercambia; intentar mover a día pasado o a día con `deporte` devuelve `VALIDATION`/`CONFLICT`. |
| `IT-FLOW-05` | **Día juntos 💞** (D §6.10, §7.11) | `USER_A` llama `proposeSharedDay` para el sábado → mueve su sesión si hacía falta y crea propuesta `proposed`. `USER_B` llama `respondSharedDay({ accept: true })` → estado `accepted`, ambos planes marcan sábado 💞. Cuando ambos completan sesión ese sábado, `getStreaks().togetherSessions` incrementa en `1` y se otorga logro `first_together_session`. |
| `IT-FLOW-06` | **Comodín y devolución automática** (D §12.4) | Al aplicar un comodín hoy: +1 personal, la compartida espera a B, 0 días activos y queda 1 comodín. Registrar 60 min de fútbol o 10 min de bici y 5 de deporte cardio (en ambos órdenes). Al alcanzar el umbral vuelve el saldo a 2, desaparece la publicación y hay 1 día activo, sin sumar dos veces a la racha. |
| `IT-FLOW-07` | **`POST /api/sync` idempotente, límites y recálculo** (A §8.3) | 1) Enviar el mismo lote `[upsert_session, upsert_session_exercise, upsert_set × 4]` **dos veces** devuelve `ok: true` en todos los índices sin duplicar filas.<br>2) Enviar `upsert_set` modificando peso sobre una sesión ya `completed` ejecuta `recomputeSession` y actualiza `volume_kg` y `personal_records`.<br>3) Sin cookie de sesión → `401`; lote con `201` operaciones → `400`. |
| `IT-FLOW-08` | **Metas en equipo y premios** (D §6.11, §14.6) | `createGoal({ metric: 'sesiones', target: 2, ... })` → `USER_A` termina 1 sesión (`progress = 1/2`, aporte `A:1, B:0`) → `USER_B` termina 1 sesión (`progress = 2/2`, estado pasa a `achieved`, `feed_event` `goal_achieved`, push a ambos) → `redeemGoal` marca `redeemed`. |
| `IT-PRIV-01` | **Consultas cruzadas y conversión de unidades entre la pareja** (D §9.1, §13.3) | `USER_B` (`lb`) consulta `getExerciseProgress` y `getFeed` de `USER_A` (`kg`, que levantó `100 kg` y pesa `75 kg` privado): `USER_B` recibe `'220 lb'` y las `kcal` quemadas, pero en `getToday`/`getSettings` de pareja los bloques privados llegan `{ locked: true, data: null }` (idéntico haya `0` o `10` registros en BD). |
| `IT-PUSH-01` | **Reglas de Web Push y cron semanal** (A §9.3–9.5, D §14.8) | Con `web-push.sendNotification` espiado:<br>1) Terminar sesión a las `14:00` local envía push `partner_done` sin datos privados.<br>2) Cardio de `10 min` (`< 15`) **no** envía push; de `15 min` **sí**.<br>3) A las `23:15` local (dentro de `22:00–07:00`) **no** envía push, pero sí escribe en `feed_events`.<br>4) 3 reacciones al mismo entreno en 2 minutos envían **1 solo push** (deduplicación 10 min en `push_log`).<br>5) Si el servicio push responde `410`, la fila de `push_subscriptions` se borra.<br>6) `POST /api/cron/survey-reminder` sin `Bearer ${CRON_SECRET}` → `401`; con token válido el domingo 19:00 envía solo al miembro sin encuesta de la semana siguiente y una 2ª invocación el mismo domingo envía `0` duplicados. |

---

## 7. Criterios de aceptación de UX ("un solo toque") y pruebas E2E móviles (`UX-*` / `E2E-*`)

Se ejecutan con Playwright en dos perfiles móviles obligatorios: **`iPhone 14`** (`390×844`, WebKit, `hasTouch: true`) y **`Pixel 7`** (`412×915`, Chromium, `hasTouch: true`), instrumentando un contador `tapCount` por flujo.

### 7.1 Verificación automatizada del presupuesto de toques (D §17.1)

| ID | Flujo (estado inicial pre-rellenado) | Toques máx. permitidos | Aserción E2E |
|---|---|---|---|
| `UX-TOUCH-01` | Encuesta con `"↺ Repetir semana pasada"` desde tarjeta en Hoy | **1** | `tapCount === 1` → redirige/muestra plan generado de 7 días. |
| `UX-TOUCH-02` | Encuesta cambiando 2–3 chips (ej. quitar un día, enfoque `Fuerza`) + `"Generar mi semana ✨"` | **≤ 6** | `tapCount <= 6` → plan actualizado visible. |
| `UX-TOUCH-03` | Check-in diario completo en Hoy (Energía, Sueño, Cuerpo, `+500 ml` Agua, Comida) | **5** | `tapCount === 5` → indicador `●●●●●`, persistido tras recargar (0 botones "Guardar"). |
| `UX-TOUCH-04` | Registrar una serie igual a la última vez (campos vacíos con ghost visible) | **1** | `tapCount === 1` sobre `✓` → serie marcada con peso/reps del ghost y descanso corriendo. |
| `UX-TOUCH-05` | Duplicar serie (`⧉ Duplicar serie`) | **1** | `tapCount === 1` → nueva fila añadida con los valores de la última serie completada. |
| `UX-TOUCH-06` | Check-in deportivo desde tarjeta de Hoy (deporte del día ya pre-seleccionado) | **≤ 3** | Elegir duración + esfuerzo + `Guardar` (`tapCount <= 3`; `1` si acepta ambos pre-rellenados y pulsa `Guardar`). |
| `UX-TOUCH-07` | Registrar cardio suelto desde botón central `＋` | **≤ 5** | `＋` → `Cardio` → tipo → tiempo/intensidad → `Guardar` (`tapCount <= 5`). |
| `UX-TOUCH-08` | Pesaje lunes con `"Igual que la última"` en Hoy | **1** | `tapCount === 1` → pesaje del día creado con el último valor y toast con `"Deshacer"`. |
| `UX-TOUCH-09` | Terminar entreno (esfuerzo `"Normal"` pre-seleccionado, sin foto) | **2** | `Terminar` → `Listo` (`tapCount === 2`) → resumen con kcal/volumen/PRs visible. |
| `UX-TOUCH-10` | Reaccionar en Hoy o Pareja, incluida una publicación propia en Pareja | **1** | Un toque añade la reacción, otro emoji la sustituye y repetir el mismo la quita. No cambia la de la otra persona. |
| `UX-TOUCH-11` | Enviar Empujón `👊` | **1** | `tapCount === 1` → toast `"Empujón enviado · Deshacer (5 s)"`. |
| `UX-TOUCH-12` | Usar comodín hoy (`🛋️ Off` desde tarjeta de Hoy) | **≤ 2** | `tapCount <= 2` → tarjeta pasa a `"🛋️ Día off"` + toast con `"Deshacer"`. |

### 7.2 Reglas de oro de UX, geometría táctil, accesibilidad y cero fugas en red (D §16.4, §16.7, §17.2)

| ID | Criterio D §17.2 / §16 | Prueba automatizada en Playwright |
|---|---|---|
| `UX-RULE-01` | **Cero texto libre obligatorio** (D §17.2.1, §17.3) | En `/`, `/encuesta`, `/entreno/[id]`, `/entreno/[id]/resumen`, `/registrar/deporte`, `/registrar/cardio` y `/registrar/peso`: `locator('input[type="text"]:visible, textarea:visible').count()` es **`0`** en el estado inicial de cada pantalla. |
| `UX-RULE-02` | **Notas discretas** (D §17.2.3) | El campo de nota solo se monta/abre al tocar explícitamente el botón icono `✎` (`aria-label="Agregar nota"`). |
| `UX-RULE-03` | **Deshacer en 5 s en vez de modales** (D §1.3, §17.2.5) | Quitar ejercicio del plan, sumar agua, usar comodín, pesaje rápido y empujón no abren diálogo de confirmación; muestran `Toast` con botón `"Deshacer"` durante `5000 ms`, y tocarlo dentro de la ventana revierte el estado en UI y BD. Borrar foto o ejercicio personalizado **sí** exige confirmación. |
| `UX-RULE-04` | **Tamaño mínimo de objetivos táctiles** (D §16.4, §17.2.6) | Medición con `boundingBox()` en viewport `390×844`: todos los `Chip` visibles `height ≥ 44`; `BigButton` y pestañas de navegación inferior `height ≥ 56`; botón `✓` de cada `SetRow` `width ≥ 48` y `height ≥ 48`; sin scroll horizontal (`scrollWidth <= innerWidth`). |
| `UX-RULE-05` | **Cronómetro de descanso persistente** (D §9.4, §17.2.8) | Al marcar `✓` en un principal de `Hipertrofia`, aparece `RestTimerBar` cerca de `2:00`; tocar `−15` y `+15` ajusta el tiempo; recargar la página a los 3 s mantiene la cuenta regresiva exacta sin reiniciarse. |
| `UX-RULE-06` | **Sugerencia automática de versión ligera** (D §6.5.12, §11) | Al marcar en Hoy `Cuerpo = Muy cansado` (o `Energía = Baja` + `Sueño = <6h`), la tarjeta de entreno destaca `"Versión ligera"` y `"🛋️ Usar comodín"`; iniciar versión ligera abre la sesión con `−1` serie por ejercicio (mín. 2) y reps en el tope del rango. |
| `UX-RULE-07` | **Auditoría de red anti-fuga en sesión de pareja** (D §17.2.9) | `USER_A` guarda valores centinela privados (`peso = 77.3 kg`, `cintura = 83.4 cm`, `kcal_goal = 2350`, `nota = "SECRETO_ESPALDA_99"`, molestia `espalda_baja`). En un contexto de navegador limpio logueado como `USER_B`, se interceptan **todas** las respuestas HTTP/RSC al recorrer `/`, `/plan`, `/progreso`, `/pareja`: ninguna carga útil contiene `77.3`, `83.4`, `2350`, `SECRETO_ESPALDA_99` ni `espalda_baja`, y las tarjetas privadas muestran `🔒 Privado`. |
| `UX-A11Y-01` | **Accesibilidad y estado no dependiente solo del color** (D §16.7) | Todo `Chip` seleccionado expone `aria-pressed="true"` (o `role="radio"`/`aria-checked="true"`), cambia `font-weight` e incluye el icono/marca `✓`; botones de icono tienen nombre accesible; contraste de tokens texto/superficie cumple WCAG AA (`≥ 4.5:1`). |

---

## 8. Pruebas de PWA y resiliencia offline del entreno (`PWA-*`)

| ID | Caso | Procedimiento y criterio de éxito |
|---|---|---|
| `PWA-01` | Manifest y metadatos iOS/Android (A §10.1) | `GET /manifest.webmanifest` responde `200` con `name: "FitApp Dúo"`, `short_name: "FitApp"`, `display: "standalone"`, `lang: "es-MX"`, `background_color: "#0F1115"`, `theme_color: "#0F1115"` e iconos PNG `192×192`, `512×512` y `512×512 maskable` existentes (`200 OK`). El HTML de `/` incluye `apple-mobile-web-app-capable` y `apple-touch-icon`. |
| `PWA-02` | Service Worker y reglas de caché (A §10.2) | `GET /sw.js` devuelve `Cache-Control: no-cache, no-store, must-revalidate`. Con SW activo y `context.setOffline(true)`, navegar a una ruta no cacheada sirve `/offline`, mientras que al estar online ninguna petición a `/api/*` ni a `*.supabase.co` se sirve desde `caches`. |
| `PWA-03` | **Entreno completo con corte de red y cierre de pestaña** (D §9.5, A §10.3) | 1) `USER_A` abre `/entreno/[id]` online.<br>2) `context.setOffline(true)`.<br>3) Marca 3 series con `✓` y duplica 1 serie: UI responde en `< 100 ms`, series quedan en IndexedDB (`workout-store` + `outbox`).<br>4) Se cierra la pestaña y se abre de nuevo `/entreno/[id]` (o se restaura sesión): las series marcadas siguen intactas.<br>5) Con red aún cortada, tocar `Terminar` informa `"Sin conexión · se guardará al volver"` sin perder estado.<br>6) `context.setOffline(false)`: la outbox envía `POST /api/sync`, queda vacía y la sesión se finaliza con sus series y PRs persistidos en `fitapp-dev`. |
| `PWA-04` | **Compresión y limpieza EXIF de fotos** (D §13.3.7, A §7) | Prueba sobre `compressWorkoutImage(file)` con una foto JPEG de `3000×4000 px` (`4.2 MB`) que incluye cabecera EXIF GPS: la salida es `image/jpeg`, lado mayor `≤ 1600 px`, tamaño `< 2 MB`, y el buffer binario no contiene marcador APP1 EXIF (`Exif\0\0`). |

---

## 9. Puertas de calidad (Quality Gates) para la Fase 4

La implementación en la Fase 4 avanzará por bloques y **no podrá pasar al siguiente bloque** sin superar su gate:

| Gate | Alcance del bloque en Fase 4 | Condición obligatoria de salida |
|---|---|---|
| **G0 · Infra y Esquema** | Proyectos Supabase (`fitapp-dev`, `fitapp-prod`), migraciones `0001..0012`, tipos generados, scaffold Next.js 16 + Tailwind v4 + Vitest + Playwright | Migraciones aplicadas sin error, `ST-05` verde y `RLS-20` (advisors Supabase = `0` errores). |
| **G1 · Dominio (TDD)** | `src/domain/**` completo | 100% de `ST-01`, `ST-02` y todos los casos `UT-*` en verde; cobertura de `src/domain/` `≥ 95%`. |
| **G2 · Seguridad de Datos** | Políticas RLS, triggers, `save_week_plan`, `toggle_feed_reaction` y Storage `photos` | 100% de `RLS-01..19` y `RLS-21` en verde contra `fitapp-dev`. |
| **G3 · Servidor y Sync** | Server Actions, consultas, `/api/sync`, Web Push y cron semanal | 100% de `ST-03`, `ST-04`, `ST-07`, `IT-FLOW-01..08`, `IT-PRIV-01` e `IT-PUSH-01` en verde. |
| **G4 · UI, UX y PWA** | Pantallas móviles, componentes táctiles, outbox IndexedDB, `sw.js` | 100% de `UX-TOUCH-01..12`, `UX-RULE-01..07`, `UX-A11Y-01` y `PWA-01..04` en verde en WebKit y Chromium móvil. |
| **G5 · Pre-Deploy y Git** | Build de producción, Vercel y repositorio local `JorgeOnti/fitapp` | `next build` limpio, `ST-06` verde, `npm audit --omit=dev` sin vulnerabilidades altas/críticas, identidad Git local (`JorgeOnti` / `ontiverosc.jorge@gmail.com`), llave SSH `id_ed25519_trabajo` y remoto `git@github.com:JorgeOnti/fitapp.git` verificados sin ningún `.env` en stage, listos para el `git push` del usuario. |

---

## 10. Matriz de trazabilidad (Diseño → Arquitectura → Pruebas)

| Módulo / Requisito | Diseño | Arquitectura | Casos de prueba que lo validan |
|---|---|---|---|
| Regla de oro UX (< 10 s, 1 toque, sin texto obligatorio) | D §1, §17 | A §4, §14 | `UX-TOUCH-01..12`, `UX-RULE-01..04`, `UX-A11Y-01` |
| M1 Acceso, onboarding y perfil (colores únicos, kg/lb) | D §6.2, §16.2 | A §5.3, §6.3, §8.2 | `UT-UNIT-01..06`, `RLS-01`, `RLS-10`, `RLS-11` |
| M2 Encuesta semanal y auto-repetición | D §6.3 | A §3.2.6, §5.3, §8.2 | `IT-FLOW-01..03`, `UX-TOUCH-01..02`, `UX-RULE-01` |
| M3 Generador semanal determinista + catálogo de ejercicios | D §7, §8 | A §12 | `ST-01..02`, `ST-05`, `UT-LIB-01..02`, `UT-GEN-01..13` |
| M4 Editor híbrido + favoritos/personalizados + cardio | D §6.4, §7.10, §8.3 | A §6.4, §8.2 | `RLS-08`, `RLS-12`, `RLS-16`, `IT-FLOW-04`, `UX-RULE-03` |
| M5 Día compartido ("Día juntos 💞") | D §6.10, §7.11 | A §5.3, §8.2, §12 | `UT-GEN-14`, `IT-FLOW-05` |
| M6 Registro de entreno, ghost text, descanso, PRs, 1RM | D §6.5, §9 | A §8.3, §10.3, §12 | `UT-STR-01..07`, `UT-UNIT-07..08`, `IT-FLOW-01`, `IT-FLOW-03`, `IT-FLOW-07`, `UX-TOUCH-04..05`, `UX-TOUCH-09`, `UX-RULE-05`, `PWA-03` |
| M7 Check-in deportivo y cardio | D §6.6, §10.3–10.5 | A §5.3, §8.2 | `UT-CAL-02..03`, `UT-CAL-05`, `UX-TOUCH-06..07` |
| M8 Calorías MET e ingesta orientativa | D §10 | A §3.2.4, §12 | `UT-CAL-01..06`, `IT-FLOW-01`, `IT-PRIV-01` |
| M9 Check-in diario y sugerencia de versión ligera | D §6.7, §11 | A §5.3, §8.2 | `RLS-05..07`, `UX-TOUCH-03`, `UX-RULE-06` |
| M10 Peso corporal y medidas | D §6.8, §11 | A §5.3, §8.2 | `UT-UNIT-06`, `UT-CAL-04`, `RLS-04`, `UX-TOUCH-08` |
| M11 Privacidad en servidor entre los 2 usuarios | D §13 | A §5.2, §6, §11 | `ST-03`, `ST-06..07`, `RLS-01..10`, `RLS-17..20`, `UT-PRIV-01`, `IT-PRIV-01`, `UX-RULE-07` |
| M12 Estadísticas (fuerza, kcal/min, heatmap, balance, logros) | D §15 | A §8.4, §12 | `UT-CAL-05`, `UT-DATE-05`, `UT-STK-06`, `UT-BAL-01`, `UT-HM-01`, `UT-GOAL-01`, `IT-FLOW-01` |
| M13 Motivación en pareja (feed, reacciones, mensajes, empujón, foto, metas) | D §14.1–14.7 | A §5.3, §7, §8.2 | `UT-MOT-01`, `UT-REACT-01`, `UT-GOAL-01`, `RLS-13`, `RLS-15`, `RLS-17..19`, `RLS-21`, `IT-FLOW-08`, `UX-TOUCH-10..11`, `PWA-04` |
| M14 Notificaciones Web Push y horas silenciosas | D §14.8 | A §9 | `UT-DATE-03..04`, `RLS-08..09`, `IT-PUSH-01` |
| M15 Rachas (individual/compartida) y comodines | D §12 | A §6.4, §12 | `UT-DATE-01..02`, `UT-STK-01..06`, `RLS-14`, `IT-FLOW-06`, `UX-TOUCH-12` |
| M16 PWA y resiliencia offline | D §3.1, §9.5, §18 | A §10 | `ST-04`, `PWA-01..04` |
