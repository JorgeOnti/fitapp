# FitApp Dúo — Arquitectura y Stack (Fase 2)

| Campo | Valor |
|---|---|
| Documento | `docs/02-architecture-and-stack.md` |
| Versión | 1.0 (borrador para validación) |
| Fecha | 2026-12-20 |
| Fuente de verdad de producto | `docs/01-design-doc.md` v1.0 (aprobado) |
| Estado | Aprobado por el usuario (2026-12-20) |
| Siguiente fase | `docs/03-test-plan.md` |

> Este documento traduce el Documento de Diseño a decisiones técnicas. No añade funcionalidades: si algo no está en el diseño, no se construye. Las referencias "(D §x)" apuntan a secciones del Documento de Diseño.

---

## 0. Índice

1. Resumen de decisiones
2. Stack técnico y versiones
3. Arquitectura general, flujo de datos y entornos
4. Estructura de carpetas
5. Esquema de base de datos (DDL)
6. Políticas RLS y modelo de privacidad
7. Storage de fotos
8. Contratos: Server Actions, Route Handlers y consultas
9. Notificaciones Web Push
10. PWA, offline y resiliencia del entreno
11. Seguridad
12. Módulos de dominio (funciones puras)
13. Entornos, variables, despliegue en Vercel y Git/GitHub
14. Rendimiento, costos y límites
15. Riesgos y decisiones abiertas
16. Trazabilidad diseño → arquitectura

---

## 1. Resumen de decisiones

| # | Decisión | Elección | Motivo |
|---|---|---|---|
| A1 | Framework | **Next.js 16 (App Router) + React 19 + TypeScript estricto** | Despliegue nativo en Vercel, Server Components + Server Actions, sin backend aparte. |
| A2 | Runtime | Node.js por defecto en Vercel (Fluid Compute). **Nada de Edge runtime.** | El Edge runtime está deprecado; `web-push` necesita APIs de Node. |
| A3 | Base de datos | **Supabase Postgres** con **RLS en todas las tablas** | Privacidad aplicada en servidor (D §13.3). |
| A4 | Autenticación | **Supabase Auth email + contraseña**, registro público deshabilitado, cuentas sembradas por script | D §2, D §19.7. |
| A5 | Integración Supabase–Next | `@supabase/ssr` con cookies; `proxy.ts` (antes `middleware.ts`) refresca la sesión con `getClaims()` | Patrón oficial actual para Next.js 16. |
| A6 | Llaves Supabase | **Publishable key** en cliente; **secret key** solo en servidor (módulo `server-only`) y únicamente para push, cron y siembra | Mínimo privilegio. |
| A7 | Lógica de negocio | **Funciones puras en `src/domain/`** (generador, MET, 1RM, PRs, rachas, balance, unidades) | Determinismo y pruebas unitarias (D §18). |
| A8 | Lecturas | Server Components que consultan Supabase con la sesión del usuario (RLS aplica) | Sin API intermedia. |
| A9 | Escrituras | **Server Actions** (validadas con Zod) + **un Route Handler `/api/sync`** para la cola offline del entreno | Server Actions para UX; `/api/sync` idempotente para reintentos. |
| A10 | Operaciones atómicas | Función SQL `save_week_plan(jsonb)` con `SECURITY INVOKER` (respeta RLS) | Guardar un plan completo en una sola transacción. |
| A11 | UI | **Tailwind CSS v4** + componentes propios + primitivas Radix (Dialog, Switch, Slider) + `lucide-react` | Control total del diseño cálido (D §16), bundle pequeño. |
| A12 | Gráficas | **Recharts** para líneas/barras; mapa de calor con CSS grid propio | Simple y suficiente. |
| A13 | Fechas/zona horaria | `date-fns` + `@date-fns/tz`; toda fecha "de día" se calcula en la zona de la pareja | D §2, D §12.1. |
| A14 | Offline del entreno | Estado de sesión + **outbox en IndexedDB** (`idb-keyval`), reenviado a `/api/sync` | D §9.5. |
| A15 | PWA | `app/manifest.ts` + **service worker escrito a mano** (`public/sw.js`) para push y caché básica | Evita plugins incompatibles con Turbopack; patrón de la guía PWA oficial de Next.js. |
| A16 | Push | Estándar **Web Push con VAPID** + librería `web-push` en Server Actions | D §14.8. Funciona en Android y en iOS 16.4+ instalado. |
| A17 | Tareas programadas | **Vercel Schedules** (domingo 19:00 America/Mexico_City) → ruta protegida con `CRON_SECRET` | Recordatorio de encuesta (D §14.8). El resto (auto-generar plan, cerrar sesiones olvidadas) es **perezoso** al leer. |
| A18 | Fotos | **Supabase Storage**, bucket privado, URLs firmadas; compresión y borrado de EXIF en el cliente | D §13.3.7. |
| A19 | Pruebas | **Vitest** (unidad + integración contra un proyecto Supabase de pruebas) + **Playwright** (E2E con viewport móvil) | No hay Docker en la máquina de desarrollo → no se usa Supabase local. |
| A20 | Entornos | 2 proyectos Supabase gratis: **`fitapp-dev`** (desarrollo, preview y pruebas) y **`fitapp-prod`** | Aislar datos reales de las pruebas. |
| A21 | Realtime | **No en el MVP.** `AppShell` refresca al volver al primer plano, recuperar el foco o reconectarse. Las acciones propias revalidan las vistas afectadas. | Evita suscripciones persistentes. |

---

## 2. Stack técnico y versiones

Versiones `latest` observadas en npm el 2026-12-20. En la Fase 4 se fijan las versiones exactas al instalar (sin `^`) y se sube el lockfile.

| Capa | Paquete | Versión observada |
|---|---|---|
| Runtime local | Node.js | 26.x (instalado 26.13.1; Vercel usa Node 26 LTS por defecto) |
| Gestor | npm | 11.x |
| Framework | `next` | 16.5.3 |
| UI | `react`, `react-dom` | 19.x (la que exija `next`) |
| Lenguaje | `typescript` | 5.x (la compatible con Next 16.5) |
| Estilos | `tailwindcss` (+ `@tailwindcss/postcss`) | 4.3.5 |
| Supabase cliente | `@supabase/supabase-js` | 2.120.1 |
| Supabase SSR | `@supabase/ssr` | 0.12.7 |
| Supabase CLI (dev) | `supabase` | 3.7.0 (vía `npx`, solo para `db push`, `gen types`, migraciones) |
| Validación | `zod` | 4.6.7 |
| Fechas | `date-fns`, `@date-fns/tz` | latest |
| Push | `web-push` | 4.0.0 |
| Programación | Vercel Schedules (config en `vercel.json`) | — |
| Gráficas | `recharts` | 3.11.3 |
| Iconos | `lucide-react` | latest |
| Primitivas UI | `@radix-ui/react-dialog`, `@radix-ui/react-switch`, `@radix-ui/react-slider` | latest |
| IndexedDB | `idb-keyval` | latest |
| Server-only guard | `server-only` | latest |
| Pruebas unidad/integración | `vitest` | 5.1.2 |
| Pruebas E2E | `@playwright/test` | 1.66.1 |
| Calidad | `eslint` (config de Next), `prettier` | latest |

**Fuentes:** `next/font/google` con *Inter* y *Plus Jakarta Sans* (autoalojadas por Next en build, sin peticiones a Google en runtime).

**Descartados (y por qué):** Edge runtime (deprecado); Prisma/Drizzle (RLS de Supabase exige consultar con la sesión del usuario; un ORM con conexión directa saltaría RLS); NextAuth/Clerk (Supabase Auth ya está integrado con RLS); Firebase Cloud Messaging (Web Push estándar basta y no añade otro proveedor); `next-pwa`/Serwist (dependen de webpack; Next 16 compila con Turbopack).

---

## 3. Arquitectura general, flujo de datos y entornos

### 3.1 Diagrama de componentes

```mermaid
flowchart LR
  subgraph Phone["Celular (PWA instalada)"]
    UI["Next.js UI (React 19)"]
    SW["Service Worker sw.js (push + caché)"]
    IDB["IndexedDB (sesión en curso + outbox)"]
  end
  subgraph Vercel["Vercel (Node.js, Fluid Compute)"]
    RSC["Server Components (lecturas)"]
    SA["Server Actions (escrituras)"]
    SYNC["/api/sync (cola offline)"]
    CRON["/api/cron/survey-reminder"]
    DOM["src/domain (funciones puras)"]
    PUSH["src/server/push.ts (web-push)"]
  end
  subgraph Supabase["Supabase (fitapp-prod)"]
    AUTH["Auth (email+password)"]
    PG["Postgres + RLS"]
    ST["Storage (bucket privado)"]
  end
  SCHED["Vercel Schedules (dom 19:00)"]
  PS["Servicios push (FCM / Apple / Mozilla)"]

  UI --> RSC
  UI --> SA
  IDB --> SYNC
  RSC --> PG
  SA --> DOM
  SA --> PG
  SA --> PUSH
  SYNC --> PG
  UI --> ST
  RSC --> AUTH
  SCHED --> CRON --> PUSH
  PUSH --> PS --> SW
```

### 3.2 Principios de flujo de datos

1. **Lecturas:** Server Components crean un cliente Supabase con las cookies del usuario (`src/server/supabase/server.ts`). Toda consulta pasa por RLS; el servidor nunca usa la secret key para leer datos de usuario en páginas.
2. **Escrituras:** Server Actions validan entrada con Zod, obtienen el usuario con `supabase.auth.getClaims()` (rechazan si no hay sesión), ejecutan la lógica pura de `src/domain/` y escriben con el cliente del usuario (RLS aplica también a escrituras).
3. **Secret key (admin):** solo en `src/server/supabase/admin.ts` (importa `server-only`). Usos permitidos y únicos: (a) leer suscripciones push y preferencias de la pareja para enviar push, (b) escribir `push_log`, (c) la ruta del recordatorio semanal, (d) scripts de siembra locales. Una prueba de Fase 3 verifica que ningún archivo fuera de esas rutas importa `admin.ts`.
4. **Cálculos derivados:** kcal, volumen, e1RM y PRs se calculan en el servidor al terminar la actividad (con el peso corporal del dueño, que el dueño sí puede leer) y se **guardan** en la fila de la actividad. Así la pareja ve las kcal sin poder leer el peso (D §10.1, D §13.4).
5. **Rachas, estadísticas y mapa de calor:** `buildMemberDayMap` agrupa por persona y fecha local los planes, sesiones cerradas con indicador de serie de trabajo, deportes, cardio, comodines y visitas. `streakTotals` calcula la racha actual y la mejor. La compartida exige que ambos sumen en la misma fecha. Solo el estado `activo` cuenta para los días activos de Progreso, metas y resumen semanal (D §12, §15.1).
   - `recordDailyVisit` registra la entrada del usuario autenticado en `daily_visits` sin duplicar `(user_id, date)`. Las consultas de rachas esperan la escritura y comparten el resultado en la misma petición. Si falla, solo cuentan visitas ya almacenadas. Una visita solo suma por sí misma cuando el plan indica descanso.
6. **Tareas perezosas** (en vez de cron):
   - `ensureWeekPlan(userId, weekStart)`: al abrir Hoy/Plan, si no hay plan para la semana actual y existe una encuesta anterior, se genera con las respuestas de la semana pasada (`auto_generated = true`) (D §6.3.5).
   - Una fecha sin plan ni actividad suficiente se considera neutra; no se infieren descansos visitados ni fallos (D §12.1).
   - `autoCloseStaleSessions(userId)`: al leer Hoy o una sesión, cierra sesiones `in_progress` cuya última serie (o inicio) tenga más de 3 h (D §6.5.10).

### 3.3 Secuencia: terminar un entreno

```mermaid
sequenceDiagram
  participant U as Usuario (PWA)
  participant I as IndexedDB outbox
  participant S as /api/sync
  participant A as Server Action finishSession
  participant D as src/domain
  participant P as Postgres (RLS)
  participant W as push.ts
  U->>I: Cada serie ✓ se guarda local
  I->>S: Lote de operaciones idempotentes
  S->>P: upsert sessions / session_exercises / sets
  U->>A: Terminar (esfuerzo, nota)
  A->>I: (cliente) vacía outbox antes de llamar
  A->>P: Lee series de la sesión + historial + peso corporal propio
  A->>D: computeSessionSummary(): minutos, volumen, kcal, PRs
  A->>P: Actualiza sesión, inserta PRs, feed_event, borra comodín del día
  A-->>U: Resumen (minutos, volumen, kcal, PRs)
  A->>W: after(): notifyPartner('partner_done')
  W->>P: (admin) prefs + suscripciones de la pareja
  W-->>U: Push a la pareja vía servicio push
```

### 3.4 Entornos

| Entorno | Next.js | Supabase | Uso |
|---|---|---|---|
| Local | `npm run dev` | `fitapp-dev` | Desarrollo diario. |
| Pruebas | `vitest`, `playwright` | `fitapp-dev` (usuarios de prueba `test-a@…`, `test-b@…`, pareja de prueba aparte) | Integración, RLS y E2E. Los datos de prueba se crean y limpian por suite. |
| Preview (Vercel) | ramas/PR | `fitapp-dev` | Revisar cambios desde el celular. |
| Producción (Vercel) | rama `main` | `fitapp-prod` | Uso real de la pareja. |

---

## 4. Estructura de carpetas

```
fitapp/
├─ docs/
│  ├─ 01-design-doc.md
│  ├─ 02-architecture-and-stack.md
│  └─ 03-test-plan.md
├─ public/
│  ├─ sw.js                       # service worker (push, notificationclick, caché)
│  ├─ icons/                      # icon-192.png, icon-512.png, maskable-512.png, apple-touch-icon.png
│  └─ sounds/rest-done.mp3
├─ scripts/
│  ├─ seed-couple.ts              # crea pareja + 2 usuarios + perfiles (usa secret key, solo local)
│  ├─ gen-exercise-seed.ts        # genera supabase/seed/library.sql desde src/domain/library.ts
│  └─ gen-vapid-keys.ts           # genera par de llaves VAPID
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/
│  │  ├─ 0001_enums_and_tables.sql
│  │  ├─ 0002_private_helpers.sql
│  │  ├─ 0003_rls_policies.sql
│  │  ├─ 0004_functions.sql       # save_week_plan, triggers
│  │  ├─ 0005_storage.sql
│  │  ├─ 0006_library_seed.sql
│  │  ├─ 0007_personalization_live_workout.sql
│  │  ├─ 0008_library_seed_v2.sql
│  │  ├─ 0009_cardio_escalera_enum.sql
│  │  ├─ 0010_weekly_features_profile_avatar.sql  # incluye daily_visits
│  │  ├─ 0011_streak_reminder_push_type.sql
│  │  └─ 0012_post_reactions.sql                  # reacciones por publicación
│  └─ snippets/                   # SQL de verificación manual (advisors, conteos)
├─ src/
│  ├─ proxy.ts                    # refresco de sesión + redirección a /login
│  ├─ app/
│  │  ├─ layout.tsx               # fuentes, tema, metadata PWA, registro del SW
│  │  ├─ manifest.ts
│  │  ├─ offline/page.tsx
│  │  ├─ (auth)/login/page.tsx
│  │  ├─ (app)/layout.tsx         # barra inferior, hoja "＋", toasts
│  │  ├─ (app)/page.tsx           # Hoy
│  │  ├─ (app)/onboarding/page.tsx
│  │  ├─ (app)/encuesta/page.tsx
│  │  ├─ (app)/plan/page.tsx
│  │  ├─ (app)/plan/[semana]/page.tsx
│  │  ├─ (app)/plan/[semana]/[fecha]/editar/page.tsx
│  │  ├─ (app)/entreno/[sesionId]/page.tsx
│  │  ├─ (app)/entreno/[sesionId]/resumen/page.tsx
│  │  ├─ (app)/registrar/{deporte,cardio,peso}/page.tsx
│  │  ├─ (app)/progreso/page.tsx (+ fuerza, fuerza/[ejercicioId], calendario, balance, medallas)
│  │  ├─ (app)/pareja/page.tsx (+ metas, metas/nueva)
│  │  ├─ (app)/ajustes/page.tsx (+ perfil, privacidad, notificaciones, reacciones-y-mensajes, ejercicios, equipo)
│  │  └─ api/
│  │     ├─ sync/route.ts
│  │     └─ cron/survey-reminder/route.ts
│  ├─ components/
│  │  ├─ ui/                      # Chip, ChipGroup, BigButton, Stepper, SegmentedControl, EffortSlider,
│  │  │                           # BottomSheet, Toast, ProgressRing, EmptyState, Confetti, PrivacyLock
│  │  ├─ today/ plan/ survey/ workout/ stats/ couple/ settings/
│  ├─ domain/                     # TypeScript puro: sin imports de Next, Supabase ni DOM
│  │  ├─ types.ts
│  │  ├─ library.ts               # 35 ejercicios + orden curado (D §8)
│  │  ├─ sports.ts                # deportes de fábrica + rangos MET (D §10.4)
│  │  ├─ dates.ts                 # semana ISO, día local, zona horaria
│  │  ├─ units.ts                 # kg/lb, redondeos (D §9.1)
│  │  ├─ generator/               # index.ts, days.ts, slots.ts, prescription.ts, progression.ts, shared-day.ts
│  │  ├─ calories.ts              # MET (D §10)
│  │  ├─ strength.ts              # volumen, e1RM, PRs (D §9.6–9.8)
│  │  ├─ streaks.ts               # estados de día, rachas, comodines (D §12)
│  │  ├─ stats.ts                 # resúmenes, heatmap, categorías (D §15)
│  │  ├─ balance.ts               # balance muscular (D §15.4)
│  │  ├─ motivation.ts            # contexto y selección de mensaje (D §14.3)
│  │  ├─ goals.ts                 # progreso de metas (D §14.6)
│  │  └─ achievements.ts          # logros (D §15.5)
│  ├─ server/
│  │  ├─ supabase/server.ts       # cliente con cookies (usuario)
│  │  ├─ supabase/admin.ts        # cliente secret key (server-only, usos acotados)
│  │  ├─ auth.ts                  # requireUser(): claims + perfil + pareja
│  │  ├─ actions/                 # profile.ts, survey.ts, plan.ts, workout.ts, logs.ts, checkin.ts,
│  │  │                           # body.ts, wildcard.ts, social.ts, goals.ts, push.ts, shared-day.ts
│  │  ├─ queries/                 # today.ts, plan.ts, workout.ts, stats.ts, feed.ts, goals.ts, settings.ts
│  │  ├─ push.ts                  # notifyPartner(), sendToUser(), reglas de envío
│  │  └─ feed.ts                  # buildFeedPayload() con lista blanca de campos compartidos
│  ├─ lib/
│  │  ├─ supabase/browser.ts      # cliente navegador (solo Storage upload y signOut)
│  │  ├─ outbox.ts                # cola IndexedDB + flush a /api/sync
│  │  ├─ workout-store.ts         # estado de la sesión en curso (IndexedDB)
│  │  ├─ rest-timer.ts            # cronómetro basado en timestamp
│  │  ├─ haptics.ts               # vibración + sonido
│  │  ├─ image.ts                 # compresión a 1600 px JPEG sin EXIF
│  │  └─ push-client.ts           # suscribir/desuscribir, detectar iOS instalado
│  └─ types/database.ts           # generado con `supabase gen types`
├─ tests/
│  ├─ unit/                       # (o *.test.ts junto a src/domain)
│  ├─ integration/                # flujos y RLS contra fitapp-dev
│  └─ e2e/                        # Playwright (viewport iPhone/Pixel)
├─ .env.example
├─ vercel.json                    # schedules
├─ next.config.ts                 # headers de seguridad (CSP, etc.)
├─ vitest.config.ts
├─ playwright.config.ts
└─ package.json
```

**Regla de dependencias:** `domain` no importa nada de `server`, `lib`, `app` ni librerías de infraestructura. `server` puede importar `domain`. Componentes cliente nunca importan `server/supabase/admin.ts`.

---

## 5. Esquema de base de datos (DDL)

### 5.1 Convenciones

- Todo en el esquema `public` (expuesto por la Data API) **con RLS habilitado en todas las tablas**. Helpers de autorización en el esquema `private` (no expuesto).
- `user_id` siempre referencia `public.profiles(id)` con `on delete cascade`.
- Fechas "de día" (`date`) en la zona horaria de la pareja; instantes en `timestamptz`.
- Días de la semana: `smallint` 1–7 (1 = lunes … 7 = domingo).
- Pesos siempre en **kg** `numeric(8,3)` + valor y unidad capturados (D §9.1).
- Ids de sesiones, ejercicios de sesión y series los genera el **cliente** (UUID v4) para que la cola offline sea idempotente.
- Ejercicios y deportes de fábrica usan ids de texto estables (slugs) en `src/domain/library.ts` / `sports.ts`. `exercise-units.ts` usa el id del catálogo (no el de la sesión) para indicar pierna, brazo o lado sin duplicar series ni modificar el historial. La semilla se verifica con `npm run gen:seed:check`.
- Datos con privacidad distinta van en **tablas distintas** (RLS es por fila, no por columna): bienestar, comida, notas de salud y molestias están separadas.

### 5.2 Mapa de privacidad por tabla

| Alcance (D §13) | Tablas | Visible para la pareja |
|---|---|---|
| Siempre compartido | `couples`, `profiles`, `privacy_settings`, `weekly_surveys`, `weekly_plans`, `plan_days`, `plan_exercises`, `plan_cardio_blocks`, `workout_sessions`, `session_exercises`, `sets`, `cardio_logs`, `sport_logs`, `personal_records`, `wildcards`, `daily_visits`, `reactions`, `motivation_messages`, `nudges`, `team_goals`, `shared_day_proposals`, `feed_events`, `achievements`, `exercises`, `sports` | Sí |
| `body` (Peso y medidas) | `body_weights`, `body_measurements` | Solo si `share_body` |
| `food` (Alimentación) | `checkin_food`, `nutrition_settings` | Solo si `share_food` |
| `health` (Notas de salud y molestias) | `health_notes`, `survey_pains` | Solo si `share_health_notes` |
| `wellbeing` (Bienestar diario) | `checkin_wellbeing` | Solo si `share_wellbeing` |
| Solo el dueño | `favorites`, `push_subscriptions`, `message_views` | Nunca |
| Solo servidor (sin políticas) | `push_log` | Nunca (solo secret key) |

### 5.3 DDL

Referencia de esquema. La fuente ejecutable es `supabase/migrations/`, en orden. `0012` vincula las reacciones anteriores a la publicación correspondiente por pareja, autor, tipo, referencia y fecha; si no hay coincidencia, conserva la fila histórica sin `event_id`. Los nuevos registros usan solo `event_id`, no `ref_id`: dos publicaciones de una meta son independientes y los logros sin referencia también admiten reacciones.

```sql
-- =========================================================
-- Esquema de referencia con visitas (0010) y reacciones (0012)
-- =========================================================
create extension if not exists pgcrypto;

create type public.weight_unit      as enum ('kg','lb');
create type public.accent_color     as enum ('coral','ambar','menta','cielo','lavanda','rosa');
create type public.theme_mode       as enum ('dark','light');
create type public.equipment_level  as enum ('casa','mancuernas_ligas','gym');
create type public.training_focus   as enum ('fuerza','hipertrofia','mantenerme','ligera');
create type public.pain_zone        as enum ('rodillas','espalda_baja','hombros','munecas');
create type public.movement_pattern as enum ('rodilla','cadera','empuje_h','empuje_v','tiron_h','tiron_v',
                                             'hombro_acc','biceps','triceps','gemelos','core');
create type public.muscle_group     as enum ('pecho','espalda','hombros','biceps','triceps','cuadriceps',
                                             'gluteos_femorales','gemelos','core');
create type public.load_type        as enum ('ext','corp','liga','tiempo');
create type public.slot_type        as enum ('principal','secundario','accesorio');
create type public.day_kind         as enum ('fuerza','deporte','descanso');
create type public.sport_impact     as enum ('alto','moderado','bajo');
create type public.sport_category   as enum ('cardio','deporte');
create type public.cardio_type      as enum ('caminata','trote','bici','eliptica','remo','cuerda','hiit');
create type public.cardio_intensity as enum ('suave','moderada','intensa');
create type public.session_effort   as enum ('suave','normal','intensa');
create type public.session_status   as enum ('in_progress','completed','auto_closed');
create type public.energy_level     as enum ('baja','normal','a_tope');
create type public.sleep_range      as enum ('menos_6','h6_7','h7_8','mas_8');
create type public.body_state       as enum ('fresco','cargado','muy_cansado');
create type public.food_preset      as enum ('ligero','en_meta','extra');
create type public.pr_kind          as enum ('peso','e1rm','volumen','reps','tiempo');
create type public.reaction_target  as enum ('session','sport','cardio','pr','goal');
create type public.message_context  as enum ('cualquiera','dia_entreno_pendiente','pareja_ya_entreno',
                                             'ambos_entrenaron','racha_en_riesgo','despues_de_pr','regreso',
                                             'dia_descanso','comodin_usado','meta_cerca');
create type public.goal_metric      as enum ('sesiones','dias_activos','minutos_activos','km_cardio',
                                             'sesiones_juntos','racha_compartida');
create type public.goal_status      as enum ('active','achieved','redeemed','expired','archived');
create type public.proposal_status  as enum ('proposed','accepted','dismissed');
create type public.feed_type        as enum ('session_completed','sport_logged','cardio_logged','pr',
                                             'wildcard_used','goal_created','goal_achieved','achievement');
create type public.push_type        as enum ('partner_done','reaction','nudge','goal_achieved','survey_reminder');

-- ---------- Pareja y perfiles ----------
create table public.couples (
  id                   uuid primary key default gen_random_uuid(),
  name                 text not null default 'Nuestro equipo' check (char_length(name) between 1 and 40),
  timezone             text not null default 'America/Mexico_City',
  wildcards_per_month  smallint not null default 2 check (wildcards_per_month between 0 and 4),
  created_at           timestamptz not null default now()
);

create table public.profiles (
  id                     uuid primary key references auth.users(id) on delete cascade,
  couple_id              uuid not null references public.couples(id) on delete cascade,
  display_name           text not null check (char_length(display_name) between 1 and 30),
  avatar_emoji           text not null default '🦊',
  accent_color           public.accent_color not null,
  weight_unit            public.weight_unit not null default 'kg',
  theme                  public.theme_mode not null default 'dark',
  water_goal_ml          integer not null default 2000 check (water_goal_ml between 1000 and 4000),
  auto_cardio            boolean not null default false,
  reactions              jsonb not null default
    '[{"emoji":"🔥","label":""},{"emoji":"💪","label":""},{"emoji":"😍","label":""},
      {"emoji":"👏","label":""},{"emoji":"🫶","label":""},{"emoji":"🐐","label":""}]'::jsonb,
  notify_partner_done    boolean not null default true,
  notify_reactions       boolean not null default true,
  notify_nudges          boolean not null default true,
  notify_goals           boolean not null default true,
  notify_survey          boolean not null default true,
  quiet_start            time not null default '22:00',
  quiet_end              time not null default '07:00',
  onboarded_at           timestamptz,
  created_at             timestamptz not null default now(),
  unique (couple_id, accent_color)                 -- colores distintos dentro de la pareja (D §6.2.5)
);
create index on public.profiles (couple_id);

create table public.privacy_settings (
  user_id             uuid primary key references public.profiles(id) on delete cascade,
  share_body          boolean not null default false,
  share_food          boolean not null default false,
  share_health_notes  boolean not null default false,
  share_wellbeing     boolean not null default true,
  updated_at          timestamptz not null default now()
);

-- ---------- Catálogos ----------
create table public.exercises (
  id                 text primary key,                       -- slug de fábrica o uuid::text si es personalizado
  owner_id           uuid references public.profiles(id) on delete cascade,  -- null = biblioteca
  library_number     smallint unique,                        -- 1..35 (D §8.1); null en personalizados
  name               text not null check (char_length(name) between 1 and 60),
  pattern            public.movement_pattern not null,
  primary_muscle     public.muscle_group not null,
  secondary_muscles  public.muscle_group[] not null default '{}',
  min_equipment      public.equipment_level not null,
  load_type          public.load_type not null,
  stress             jsonb not null default '{}'::jsonb,     -- {"rodillas":"M","espalda_baja":"A"}
  increment_kg       numeric(5,2),                           -- null = progresión por reps/tiempo
  increment_lb       numeric(5,2),
  technique_tips     text[] not null default '{}',
  created_at         timestamptz not null default now(),
  check ((owner_id is null) = (library_number is not null))
);
create index on public.exercises (owner_id);

create table public.favorites (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  exercise_id  text not null references public.exercises(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (user_id, exercise_id)
);

create table public.sports (
  id          text primary key,                              -- 'fut','volley','cardio','clase' o uuid::text
  owner_id    uuid references public.profiles(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 30),
  emoji       text not null default '🏅',
  impact      public.sport_impact not null,
  category    public.sport_category not null default 'deporte',
  met_min     numeric(4,2) not null,
  met_max     numeric(4,2) not null,
  created_at  timestamptz not null default now(),
  check (met_min > 0 and met_max >= met_min)
);
create index on public.sports (owner_id);

-- ---------- Encuesta y plan ----------
create table public.weekly_surveys (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles(id) on delete cascade,
  week_start       date not null check (extract(isodow from week_start) = 1),
  available_days   smallint[] not null check (cardinality(available_days) between 1 and 7
                                              and available_days <@ array[1,2,3,4,5,6,7]::smallint[]),
  equipment        public.equipment_level not null,
  duration_min     smallint not null check (duration_min in (30,45,60,75)),   -- 75 = "+60"
  sports           jsonb not null default '[]'::jsonb,   -- [{"sport_id":"fut","days":[2]}]
  focus            public.training_focus not null,
  auto_generated   boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (user_id, week_start)
);

create table public.survey_pains (                        -- alcance 'health'
  user_id     uuid not null references public.profiles(id) on delete cascade,
  week_start  date not null,
  zones       public.pain_zone[] not null default '{}',  -- vacío = "Ninguna"
  primary key (user_id, week_start)
);

create table public.weekly_plans (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles(id) on delete cascade,
  week_start         date not null check (extract(isodow from week_start) = 1),
  survey_id          uuid references public.weekly_surveys(id) on delete set null,
  generator_version  text not null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (user_id, week_start)
);

create table public.plan_days (
  id                 uuid primary key default gen_random_uuid(),
  plan_id            uuid not null references public.weekly_plans(id) on delete cascade,
  user_id            uuid not null references public.profiles(id) on delete cascade,
  date               date not null,
  kind               public.day_kind not null,
  template           text check (template in ('FB-A','FB-B','FB-C','TORSO-A','TORSO-B','PIERNA-A',
                                              'PIERNA-B','EMPUJE','TIRON')),
  title              text,
  sport_id           text references public.sports(id),
  estimated_minutes  smallint,
  manually_edited    boolean not null default false,
  unique (plan_id, date),
  unique (user_id, date),
  check ((kind = 'fuerza') = (template is not null)),
  check ((kind = 'deporte') = (sport_id is not null))
);
create index on public.plan_days (user_id, date);

create table public.plan_exercises (
  id                   uuid primary key default gen_random_uuid(),
  plan_day_id          uuid not null references public.plan_days(id) on delete cascade,
  user_id              uuid not null references public.profiles(id) on delete cascade,
  position             smallint not null,
  exercise_id          text not null references public.exercises(id),
  slot_pattern         public.movement_pattern,              -- patrón original del slot (null si se agregó a mano)
  slot_type            public.slot_type not null,
  sets                 smallint not null check (sets between 1 and 10),
  reps_min             smallint not null check (reps_min > 0),   -- segundos si load_type = 'tiempo'
  reps_max             smallint not null check (reps_max >= reps_min),
  rest_seconds         smallint not null check (rest_seconds between 15 and 600),
  suggested_weight_kg  numeric(8,3),
  progression_hint     text,                                 -- '+2.5 kg', '+1–2 reps', '+5 s', 'mantener'
  note                 text,                                 -- '⚠ Rango cómodo, sin dolor' (sin mencionar la zona)
  unique (plan_day_id, position) deferrable initially deferred
);
create index on public.plan_exercises (plan_day_id);

create table public.plan_cardio_blocks (
  id           uuid primary key default gen_random_uuid(),
  plan_day_id  uuid not null references public.plan_days(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  cardio_type  public.cardio_type not null,
  minutes      smallint not null check (minutes between 5 and 180),
  intensity    public.cardio_intensity not null,
  distance_km  numeric(6,2) check (distance_km > 0),
  auto_added   boolean not null default false
);

create table public.shared_day_proposals (
  id             uuid primary key default gen_random_uuid(),
  couple_id      uuid not null references public.couples(id) on delete cascade,
  week_start     date not null,
  date           date not null,
  proposed_by    uuid not null references public.profiles(id) on delete cascade,
  status         public.proposal_status not null default 'proposed',
  responded_by   uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (couple_id, date)
);

-- ---------- Entrenos y actividades ----------
create table public.workout_sessions (
  id              uuid primary key,                          -- generado por el cliente
  user_id         uuid not null references public.profiles(id) on delete cascade,
  plan_day_id     uuid references public.plan_days(id) on delete set null,
  date            date not null,
  title           text not null,
  template        text,
  is_light        boolean not null default false,
  status          public.session_status not null default 'in_progress',
  started_at      timestamptz not null,
  ended_at        timestamptz,
  active_minutes  smallint,                                  -- pesas sin cardio (D §10.2)
  effort          public.session_effort,
  met             numeric(4,2),
  kcal            numeric(7,1),                              -- guardado redondeado a 5 al mostrar
  volume_kg       numeric(10,2),
  note            text check (char_length(note) <= 500),
  photo_path      text,
  created_at      timestamptz not null default now()
);
create index on public.workout_sessions (user_id, date);
create unique index one_open_session_per_day on public.workout_sessions (user_id, date)
  where status = 'in_progress';

create table public.session_exercises (
  id            uuid primary key,                            -- generado por el cliente
  session_id    uuid not null references public.workout_sessions(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  exercise_id   text not null references public.exercises(id),
  position      smallint not null,
  planned_sets  smallint not null default 3,
  reps_min      smallint not null,
  reps_max      smallint not null,
  rest_seconds  smallint not null,
  created_at    timestamptz not null default now()
);
create index on public.session_exercises (user_id, exercise_id, created_at desc);
create index on public.session_exercises (session_id);

create table public.sets (
  id                   uuid primary key,                     -- generado por el cliente
  session_exercise_id  uuid not null references public.session_exercises(id) on delete cascade,
  session_id           uuid not null references public.workout_sessions(id) on delete cascade,
  user_id              uuid not null references public.profiles(id) on delete cascade,
  set_index            smallint not null check (set_index >= 1),
  weight_kg            numeric(8,3) check (weight_kg >= 0),  -- null en corp/liga sin peso extra y tiempo
  input_value          numeric(8,3),
  input_unit           public.weight_unit,
  reps                 smallint check (reps between 0 and 200),
  seconds              smallint check (seconds between 0 and 3600),
  is_warmup            boolean not null default false,
  completed_at         timestamptz not null default now(),
  unique (session_exercise_id, set_index)
);
create index on public.sets (session_id);

create table public.cardio_logs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  session_id   uuid references public.workout_sessions(id) on delete cascade,  -- null = cardio suelto
  date         date not null,
  cardio_type  public.cardio_type not null,
  minutes      smallint not null check (minutes between 1 and 300),
  intensity    public.cardio_intensity not null,
  distance_km  numeric(6,2) check (distance_km > 0),
  met          numeric(4,2) not null,
  kcal         numeric(7,1),
  note         text check (char_length(note) <= 500),
  photo_path   text,
  created_at   timestamptz not null default now()
);
create index on public.cardio_logs (user_id, date);

create table public.sport_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  sport_id    text not null references public.sports(id),
  date        date not null,
  minutes     smallint not null check (minutes between 5 and 300),
  effort      smallint not null check (effort between 1 and 10),
  met         numeric(4,2) not null,
  kcal        numeric(7,1),
  note        text check (char_length(note) <= 500),
  photo_path  text,
  created_at  timestamptz not null default now()
);
create index on public.sport_logs (user_id, date);

create table public.personal_records (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  exercise_id  text not null references public.exercises(id),
  session_id   uuid not null references public.workout_sessions(id) on delete cascade,
  set_id       uuid references public.sets(id) on delete set null,
  kind         public.pr_kind not null,
  value        numeric(10,3) not null,                      -- kg, reps o segundos según kind
  achieved_at  timestamptz not null,
  unique (session_id, exercise_id, kind)
);
create index on public.personal_records (user_id, exercise_id, kind);

-- ---------- Check-in, cuerpo y comida ----------
create table public.checkin_wellbeing (                    -- alcance 'wellbeing'
  user_id     uuid not null references public.profiles(id) on delete cascade,
  date        date not null,
  energy      public.energy_level,
  sleep       public.sleep_range,
  body        public.body_state,
  water_ml    integer not null default 0 check (water_ml between 0 and 10000),
  updated_at  timestamptz not null default now(),
  primary key (user_id, date)
);

create table public.checkin_food (                         -- alcance 'food'
  user_id     uuid not null references public.profiles(id) on delete cascade,
  date        date not null,
  preset      public.food_preset not null,
  updated_at  timestamptz not null default now(),
  primary key (user_id, date)
);

create table public.nutrition_settings (                   -- alcance 'food'
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  kcal_goal  integer check (kcal_goal between 1200 and 4000)
);

create table public.health_notes (                         -- alcance 'health'
  user_id     uuid not null references public.profiles(id) on delete cascade,
  date        date not null,
  note        text not null check (char_length(note) between 1 and 500),
  updated_at  timestamptz not null default now(),
  primary key (user_id, date)
);

create table public.body_weights (                         -- alcance 'body'
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  date         date not null,
  weight_kg    numeric(6,3) not null check (weight_kg between 25 and 300),
  input_value  numeric(6,3) not null,
  input_unit   public.weight_unit not null,
  created_at   timestamptz not null default now(),
  unique (user_id, date)
);

create table public.body_measurements (                    -- alcance 'body'
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references public.profiles(id) on delete cascade,
  date      date not null,
  waist_cm  numeric(5,1), hip_cm numeric(5,1), arm_cm numeric(5,1), thigh_cm numeric(5,1),
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

-- ---------- Rachas, pareja y motivación ----------
create table public.wildcards (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  date        date not null,
  created_at  timestamptz not null default now(),
  unique (user_id, date)
);

create table public.daily_visits (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  date        date not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, date)
);

create table public.reactions (
  id           uuid primary key default gen_random_uuid(),
  couple_id    uuid not null references public.couples(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  event_id     uuid,
  target_type  public.reaction_target,                    -- histórico
  target_id    uuid,                                      -- histórico
  target_owner uuid not null references public.profiles(id) on delete cascade,
  emoji        text not null check (char_length(emoji) between 1 and 16),
  created_at   timestamptz not null default now(),
  unique (user_id, target_type, target_id),
  check (event_id is not null or (target_type is not null and target_id is not null))
);
create index on public.reactions (target_type, target_id);
create unique index reactions_event_user_unique on public.reactions (event_id, user_id);

create table public.motivation_messages (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null references public.couples(id) on delete cascade,
  author_id   uuid not null references public.profiles(id) on delete cascade,
  context     public.message_context not null default 'cualquiera',
  body        text not null check (char_length(body) between 1 and 140),
  created_at  timestamptz not null default now()
);

create table public.message_views (                        -- solo el destinatario
  recipient_id  uuid not null references public.profiles(id) on delete cascade,
  message_id    uuid not null references public.motivation_messages(id) on delete cascade,
  shown_on      date not null,
  primary key (recipient_id, message_id, shown_on)
);

create table public.nudges (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null references public.couples(id) on delete cascade,
  from_id     uuid not null references public.profiles(id) on delete cascade,
  to_id       uuid not null references public.profiles(id) on delete cascade,
  body        text not null,
  created_at  timestamptz not null default now(),
  check (from_id <> to_id)
);
create index on public.nudges (from_id, created_at desc);

create table public.team_goals (
  id            uuid primary key default gen_random_uuid(),
  couple_id     uuid not null references public.couples(id) on delete cascade,
  created_by    uuid not null references public.profiles(id) on delete cascade,
  metric        public.goal_metric not null,
  target        numeric(10,2) not null check (target > 0),
  period_start  date not null,
  period_end    date not null check (period_end >= period_start),
  reward        text not null check (char_length(reward) between 1 and 60),
  status        public.goal_status not null default 'active',
  achieved_at   timestamptz,
  redeemed_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index on public.team_goals (couple_id, status);

create table public.feed_events (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null references public.couples(id) on delete cascade,
  actor_id    uuid not null references public.profiles(id) on delete cascade,
  type        public.feed_type not null,
  ref_id      uuid,                                          -- sesión, log, PR, meta…
  payload     jsonb not null default '{}'::jsonb,            -- SOLO campos compartidos (lista blanca en src/server/feed.ts)
  created_at  timestamptz not null default now()
);
create index on public.feed_events (couple_id, created_at desc);
alter table public.reactions add foreign key (event_id) references public.feed_events(id) on delete cascade;

create table public.achievements (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  code         text not null,                                -- 'first_workout','sessions_10','streak_7',…
  achieved_at  timestamptz not null default now(),
  primary key (user_id, code)
);

-- ---------- Push ----------
create table public.push_subscriptions (                   -- solo el dueño
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  endpoint      text not null unique,
  p256dh        text not null,
  auth          text not null,
  user_agent    text,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);

create table public.push_log (                             -- solo servidor (secret key); RLS sin políticas
  id         bigint generated always as identity primary key,
  to_user    uuid not null references public.profiles(id) on delete cascade,
  type       public.push_type not null,
  ref_id     uuid,
  sent_at    timestamptz not null default now(),
  delivered  boolean not null default true
);
create index on public.push_log (to_user, type, ref_id, sent_at desc);

-- FIN DEL DDL DE TABLAS (las políticas RLS están en la sección 6)
```

---

## 6. Políticas RLS y modelo de privacidad

### 6.1 Helpers de autorización (esquema `private`, no expuesto)

```sql
-- =========================================================
-- 0002_private_helpers.sql
-- =========================================================
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- Pareja del usuario actual
create or replace function private.my_couple_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.couple_id from public.profiles p where p.id = (select auth.uid())
$$;

-- Id de la pareja (el otro miembro)
create or replace function private.partner_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.profiles p
  where p.couple_id = private.my_couple_id() and p.id <> (select auth.uid())
$$;

-- ¿target soy yo o mi pareja?
create or replace function private.is_couple_member(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select target = (select auth.uid()) or target = private.partner_id()
$$;

-- ¿Puedo leer datos de 'owner' en el alcance indicado? (D §13)
create or replace function private.can_read_scoped(owner uuid, scope text) returns boolean
language sql stable security definer set search_path = '' as $$
  select owner = (select auth.uid())
      or (owner = private.partner_id() and coalesce((
            select case scope
                     when 'body'      then s.share_body
                     when 'food'      then s.share_food
                     when 'health'    then s.share_health_notes
                     when 'wellbeing' then s.share_wellbeing
                   end
            from public.privacy_settings s where s.user_id = owner), false))
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;
```

Justificación de `SECURITY DEFINER`: evitar recursión de RLS al leer `profiles`/`privacy_settings` dentro de políticas. Las funciones viven en un esquema no expuesto, tienen `search_path` vacío y solo responden sobre el contexto de `auth.uid()`.

### 6.2 Plantillas de políticas

Todas las tablas: `alter table … enable row level security;` y políticas `to authenticated` (nunca `anon`).

| Plantilla | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| **P1 Compartida con dueño** | `private.is_couple_member(user_id)` | `user_id = (select auth.uid())` + chequeo de padre (6.3) | USING y WITH CHECK `user_id = (select auth.uid())` | `user_id = (select auth.uid())` |
| **P2 Con alcance** | `private.can_read_scoped(user_id, '<scope>')` | igual que P1 | igual que P1 | igual que P1 |
| **P3 De pareja** | `couple_id = (select private.my_couple_id())` | `couple_id = my_couple_id()` y columna actor `= auth.uid()` | según tabla (6.3) | según tabla (6.3) |
| **P4 Solo dueño** | `user_id = (select auth.uid())` | igual | igual | igual |
| **P5 Catálogo** | `owner_id is null or private.is_couple_member(owner_id)` | `owner_id = (select auth.uid())` | USING/WITH CHECK `owner_id = auth.uid()` | `owner_id = auth.uid()` |
| **P6 Solo servidor** | sin políticas (RLS activo ⇒ todo denegado) | — | — | — |

Ejemplo P2:

```sql
alter table public.body_weights enable row level security;
create policy bw_select on public.body_weights for select to authenticated
  using ( private.can_read_scoped(user_id, 'body') );
create policy bw_insert on public.body_weights for insert to authenticated
  with check ( user_id = (select auth.uid()) );
create policy bw_update on public.body_weights for update to authenticated
  using ( user_id = (select auth.uid()) ) with check ( user_id = (select auth.uid()) );
create policy bw_delete on public.body_weights for delete to authenticated
  using ( user_id = (select auth.uid()) );
```

### 6.3 Matriz por tabla (0003_rls_policies.sql)

| Tabla | Plantilla | Reglas adicionales |
|---|---|---|
| `couples` | P3 (`id = my_couple_id()`) | Sin INSERT/DELETE; UPDATE por miembros solo en columnas `name`, `timezone`, `wildcards_per_month` (grants por columna). |
| `profiles` | P3 (`couple_id = my_couple_id()`) | Sin INSERT/DELETE (solo siembra). UPDATE `id = auth.uid()` y solo columnas permitidas (6.5). |
| `privacy_settings` | SELECT P1; UPDATE P4 | Sin INSERT/DELETE (fila creada por trigger al crear perfil). |
| `exercises`, `sports` | P5 | Filas de fábrica (`owner_id is null`) inmutables. |
| `favorites`, `push_subscriptions`, `message_views`(`recipient_id`) | P4 | — |
| `weekly_surveys`, `weekly_plans`, `wildcards`, `achievements`, `sport_logs` | P1 | — |
| `daily_visits` | P1 | La pareja puede leer. Solo el dueño puede insertar o eliminar su visita. Sin UPDATE. |
| `plan_days` | P1 | WITH CHECK: `exists (select 1 from weekly_plans w where w.id = plan_id and w.user_id = auth.uid())`. |
| `plan_exercises`, `plan_cardio_blocks` | P1 | WITH CHECK: el `plan_day_id` pertenece a `auth.uid()`. |
| `workout_sessions` | P1 | `plan_day_id` (si no es null) pertenece a `auth.uid()`. |
| `session_exercises`, `sets` | P1 | La sesión (y el `session_exercise`) pertenecen a `auth.uid()`. |
| `cardio_logs`, `personal_records` | P1 | `session_id` (si no es null) pertenece a `auth.uid()`. |
| `survey_pains`, `health_notes` | P2 `'health'` | — |
| `body_weights`, `body_measurements` | P2 `'body'` | — |
| `checkin_food`, `nutrition_settings` | P2 `'food'` | — |
| `checkin_wellbeing` | P2 `'wellbeing'` | — |
| `reactions` | P3 | INSERT propio sobre una publicación de la pareja (incluidas las propias), con `target_owner = feed_events.actor_id` y campos históricos nulos. UPDATE solo del `emoji` propio en una publicación de la pareja. DELETE solo de la reacción propia. |
| `motivation_messages` | P3 | INSERT/UPDATE/DELETE: `author_id = auth.uid()`. |
| `nudges` | P3 | INSERT: `from_id = auth.uid()` y `to_id = private.partner_id()`. Sin UPDATE/DELETE. |
| `team_goals` | P3 | INSERT: `created_by = auth.uid()`. UPDATE: cualquier miembro (USING y WITH CHECK `couple_id = my_couple_id()`). Sin DELETE (se archiva). |
| `shared_day_proposals` | P3 | INSERT: `proposed_by = auth.uid()`. UPDATE: miembros de la pareja. Sin DELETE. |
| `feed_events` | P3 | INSERT: `actor_id = auth.uid()`. DELETE: `actor_id = auth.uid()` (al borrar el registro origen). Sin UPDATE. |
| `push_log` | P6 | Solo secret key. |

**Regla de oro de privacidad:** como las tablas con alcance filtran filas completas, cualquier agregado que la pareja calcule (conteos, sumas, gráficas) excluye automáticamente lo privado, y cambiar un switch es retroactivo e inmediato (D §13.3.1–3).

### 6.4 Funciones y triggers (0004, 0012)

| Objeto | Tipo | Comportamiento |
|---|---|---|
| `public.toggle_feed_reaction(p_event_id uuid, p_emoji text)` | `SECURITY INVOKER`, `search_path = ''` | Identifica al autor de la publicación y escribe con RLS en una transacción. `ON CONFLICT (event_id, user_id)` sustituye un emoji distinto; repetir el mismo elimina la reacción. Devuelve `owner_id, active` o ninguna fila si la publicación no está disponible. |
| `public.save_week_plan(p jsonb) returns uuid` | `SECURITY INVOKER`, `search_path = ''` | En una transacción: upsert de `weekly_plans` (por `user_id, week_start`), borra `plan_days` con `date >= p.from_date` sin sesión iniciada, inserta días, ejercicios y bloques de cardio del JSON. RLS del llamante aplica. |
| `trg_profiles_couple_size` | BEFORE INSERT en `profiles` | Error si la pareja ya tiene 2 perfiles. |
| `trg_profiles_privacy_default` | AFTER INSERT en `profiles` | Inserta `privacy_settings` con valores por defecto (D §13.2). |
| `trg_touch_updated_at` | BEFORE UPDATE | En tablas con `updated_at`. |
| `trg_nudges_limit` | BEFORE INSERT en `nudges` | Error si `from_id` ya envió 3 hoy (día en la zona de la pareja) (D §14.4). |
| `trg_wildcards_rules` | BEFORE INSERT en `wildcards` | Error si `date` no es hoy/ayer (zona de la pareja) o si ya usó `wildcards_per_month` en ese mes (D §12.4). Que el día esté planificado y sin actividad lo valida la Server Action con el dominio. |
| `trg_goals_active_limit` | BEFORE INSERT/UPDATE en `team_goals` | Error si quedarían más de 3 metas `active` en la pareja. |

### 6.5 Grants de la Data API

```sql
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on public.push_log from authenticated;
revoke insert, delete on public.couples, public.profiles, public.privacy_settings from authenticated;
revoke update on public.couples, public.profiles from authenticated;
grant update (name, timezone, wildcards_per_month) on public.couples to authenticated;
grant update (display_name, avatar_emoji, accent_color, weight_unit, theme, water_goal_ml, auto_cardio,
              reactions, notify_partner_done, notify_reactions, notify_nudges, notify_goals,
              notify_survey, quiet_start, quiet_end, onboarded_at) on public.profiles to authenticated;
grant execute on function public.save_week_plan(jsonb) to authenticated;
revoke execute on function public.save_week_plan(jsonb) from anon, public;
revoke update on public.daily_visits, public.reactions from authenticated;
grant update (emoji) on public.reactions to authenticated;
revoke execute on function public.toggle_feed_reaction(uuid, text) from anon, public;
grant execute on function public.toggle_feed_reaction(uuid, text) to authenticated;
```

Tras cada migración se ejecutan los **advisors de seguridad y rendimiento** de Supabase; el resultado aceptable es **0 errores** y advertencias justificadas por escrito.

---

## 7. Storage de fotos

```sql
-- 0005_storage.sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 2097152, array['image/jpeg','image/webp']);

create policy photos_select_couple on storage.objects for select to authenticated
  using ( bucket_id = 'photos'
          and (storage.foldername(name))[1] = (select private.my_couple_id())::text );

create policy photos_insert_own on storage.objects for insert to authenticated
  with check ( bucket_id = 'photos'
               and (storage.foldername(name))[1] = (select private.my_couple_id())::text
               and (storage.foldername(name))[2] = (select auth.uid())::text );

create policy photos_delete_own on storage.objects for delete to authenticated
  using ( bucket_id = 'photos'
          and (storage.foldername(name))[2] = (select auth.uid())::text );
```

- Ruta: `{couple_id}/{user_id}/{yyyy}/{uuid}.jpg`. Sin UPDATE/upsert: cada foto tiene nombre nuevo.
- Flujo: el cliente comprime (`src/lib/image.ts`: máx. 1600 px, JPEG calidad 0.8, re-codificado por canvas ⇒ sin EXIF) → sube directo a Storage con el cliente navegador (evita el límite de 4.5 MB de las funciones de Vercel) → llama a `attachPhoto({ target, id, path })`, que valida el prefijo de la ruta y guarda `photo_path`.
- Lectura: el servidor genera **URLs firmadas** de 1 h en lote (`createSignedUrls`) al renderizar feed y detalles.
- Borrar foto: `deletePhoto()` borra el objeto y limpia `photo_path` (con confirmación en UI, D §14.5).

---

## 8. Contratos: Server Actions, Route Handlers y consultas

### 8.1 Convenciones

```ts
type ActionResult<T> = { ok: true; data: T } | { ok: false; error: { code: ErrorCode; message: string } };
type ErrorCode = 'UNAUTHENTICATED' | 'VALIDATION' | 'NOT_FOUND' | 'FORBIDDEN' | 'CONFLICT' | 'RATE_LIMITED' | 'INTERNAL';
```

- Cada acción: `'use server'` → `requireUser()` (claims + perfil + pareja) → `schema.parse(input)` (Zod) → dominio → escritura con cliente del usuario → `revalidatePath()` de las rutas afectadas → `ActionResult`.
- El `user_id` **nunca** viene del cliente: siempre `claims.sub`.
- Fechas de entrada como `YYYY-MM-DD` (día local); el servidor valida que estén en las ventanas permitidas.
- Mensajes de error en español, listos para toast.

### 8.2 Server Actions

| Módulo | Acción | Entrada | Salida / efecto |
|---|---|---|---|
| auth | `signIn` | `{ email, password }` | Sesión en cookies; redirige a `/` u `/onboarding`. |
| auth | `signOut` | — | Borra sesión. |
| profile | `completeOnboarding` | `{ displayName, avatarEmoji, accentColor, weightUnit, weightValue?, privacy }` | Perfil, `privacy_settings`, pesaje inicial opcional; `onboarded_at`. |
| profile | `updateProfile` | parcial de columnas permitidas | Perfil actualizado. |
| profile | `updatePrivacy` | `{ shareBody, shareFood, shareHealthNotes, shareWellbeing }` | Confirma la fila del dueño antes de revalidar la app. El registro inicial también confirma los permisos antes de guardar el peso. |
| profile | `updateNutritionGoal` | `{ kcalGoal: number \| null }` | — |
| profile | `updateReactions` | `{ items: {emoji,label}[6] }` | — |
| profile | `updateCoupleSettings` | `{ name?, timezone?, wildcardsPerMonth? }` | — |
| push | `savePushSubscription` | `{ endpoint, keys: { p256dh, auth }, userAgent }` | Upsert por `endpoint`. |
| push | `deletePushSubscription` | `{ endpoint }` | — |
| social | `sendNudge` | — | Inserta `nudges` + push. `RATE_LIMITED` si > 3/día. |
| survey | `submitSurvey` | `{ weekStart, availableDays, equipment, durationMin, sports, focus, pains }` | Guarda encuesta + molestias, genera con `generateWeek()` y guarda con `save_week_plan` (desde hoy si es la semana en curso). Devuelve `{ planId }`. |
| survey | `repeatLastSurvey` | `{ weekStart }` | Copia la última encuesta y genera. |
| plan | `swapExercise` | `{ planExerciseId, exerciseId }` | Valida mismo dueño; marca `manually_edited`. |
| plan | `addPlanExercise` | `{ planDayId, exerciseId }` | Prescripción del tipo "secundario" del enfoque. |
| plan | `removePlanExercise` | `{ planExerciseId }` | — |
| plan | `reorderPlanExercises` | `{ planDayId, orderedIds }` | — |
| plan | `updatePlanExercise` | `{ id, sets?, repsMin?, repsMax?, restSeconds? }` | — |
| plan | `movePlanDay` | `{ planDayId, targetDate }` | Mueve o intercambia (D §6.4.7). |
| plan | `addCardioBlock` / `removeCardioBlock` | bloque / `{ id }` | — |
| plan | `toggleFavorite` | `{ exerciseId }` | — |
| plan | `createCustomExercise` | `{ name, pattern, minEquipment, primaryMuscle, secondaryMuscles, loadType, incrementKg?, stressZones? }` | `{ exerciseId }` |
| plan | `createCustomSport` | `{ name, emoji, impact }` | MET según impacto (D §10.4). |
| shared-day | `proposeSharedDay` | `{ date }` | Mueve sesión propia si hace falta; crea propuesta. |
| shared-day | `respondSharedDay` | `{ proposalId, accept }` | Si acepta, mueve su sesión si hace falta; estado `accepted`/`dismissed`. |
| workout | `startSession` | `{ sessionId (uuid cliente), planDayId \| null, light: boolean }` | Crea sesión + ejercicios desde el plan; devuelve ejercicios, ghost values y descansos. |
| workout | `finishSession` | `{ sessionId, effort, note? }` | Calcula resumen (dominio), guarda kcal/volumen/minutos, PRs, logros, `feed_event`, devuelve comodín si lo había; push a la pareja con `after()`. Devuelve `{ minutes, volumeKg, kcal, prs[] }`. |
| workout | `attachPhoto` / `deletePhoto` | `{ target: 'session'\|'sport'\|'cardio', id, path }` | — |
| logs | `logSport` | `{ sportId, date, minutes, effort, note? }` | kcal, feed y push si corresponde. Devuelve el comodín si la fecha pasa a `activo`. |
| logs | `logCardio` | `{ date, cardioType, minutes, intensity, distanceKm?, note? }` | Mismo criterio de devolución: el cardio diario incluye bloques, registros sueltos y deportes de categoría cardio. |
| logs | `deleteLog` | `{ kind, id }` | Borra log y su feed_event. |
| checkin | `setWellbeing` | `{ date, field: 'energy'\|'sleep'\|'body', value }` | Upsert. |
| checkin | `addWater` | `{ date, deltaMl: 250\|500\|-250\|-500 }` | Nunca baja de 0. |
| checkin | `setFood` | `{ date, preset }` | — |
| checkin | `setHealthNote` | `{ date, note \| null }` | — |
| body | `logBodyWeight` | `{ date, value, unit }` | Convierte a kg. |
| body | `logMeasurements` | `{ date, waist?, hip?, arm?, thigh?, unit: 'cm'\|'in' }` | Convierte a cm. |
| wildcard | `useWildcard` / `undoWildcard` | `date` | Valida con `canUseWildcard()`. Deshacer o devolver retira también la publicación `wildcard_used`. |
| social | `toggleReaction` | `{ eventId, emoji }` | Usa `toggle_feed_reaction` y revalida Hoy y Pareja. Solo notifica al otro autor si se añade o cambia la reacción (§9.4). |
| social | `saveMotivationMessage` / `deleteMotivationMessage` | `{ id?, context, body }` / `{ id }` | Máx. 20 por autor. |
| social | `markMessageShown` | `{ messageId, date }` | `message_views`. |
| goals | `createGoal` | `{ metric, target, periodStart, periodEnd, reward }` | Feed `goal_created`. |
| goals | `archiveGoal` / `redeemGoal` | `{ goalId }` | — |

`evaluateGoalsAndAchievements` se ejecuta al finalizar un entreno y al registrar deporte o cardio. Las consultas de rachas y progreso de metas se recalculan con los comodines y visitas guardados, sin esperar a otro entreno.

### 8.3 Route Handlers

**`POST /api/sync`** — cola offline del entreno (idempotente).

```ts
type SyncRequest = { ops: SyncOp[] };             // máx. 200 ops, cuerpo < 1 MB
type SyncOp =
  | { op: 'upsert_session'; id: string; planDayId: string | null; date: string; title: string;
      template: string | null; isLight: boolean; startedAt: string }
  | { op: 'upsert_session_exercise'; id: string; sessionId: string; exerciseId: string; position: number;
      plannedSets: number; repsMin: number; repsMax: number; restSeconds: number }
  | { op: 'upsert_set'; id: string; sessionExerciseId: string; sessionId: string; setIndex: number;
      weightInput: number | null; unit: 'kg' | 'lb' | null; reps: number | null; seconds: number | null;
      isWarmup: boolean; completedAt: string }
  | { op: 'delete_set'; id: string }
  | { op: 'delete_session_exercise'; id: string };
type SyncResponse = { results: { index: number; ok: boolean; error?: ErrorCode }[] };
```

- 401 sin sesión; 400 si Zod falla. Ops en orden; `upsert` por `id` (repetir es seguro). El cliente borra de la outbox solo las ops con `ok: true`.
- Si un lote toca una sesión ya `completed` (edición posterior), al final se ejecuta `recomputeSession(sessionId)`: recalcula volumen, kcal y PRs (D §9.8).

**`POST /api/cron/survey-reminder`** — invocado por Vercel Schedules. Requiere `Authorization: Bearer ${CRON_SECRET}` (si no, 401). Con el cliente admin: para cada usuario con `notify_survey = true` sin encuesta para la semana siguiente, envía el push "Tu semana en 10 segundos ⏱️". Idempotente por `push_log` (un envío por usuario y semana).

### 8.4 Consultas (Server Components, `src/server/queries/`)

| Consulta | Devuelve |
|---|---|
| `getToday()` | Perfil, plan de hoy, estado (pendiente/hecho/comodín), check-in de hoy, mensaje motivacional, sugerencia de versión ligera, estado de la pareja de hoy, rachas, sugerencia de día juntos. Ejecuta `ensureWeekPlan` y `autoCloseStaleSessions`. |
| `getWeekPlan(weekStart, userId?)` | Días con ejercicios/cardio, propuestas de día juntos. |
| `getSessionForLogging(sessionId)` | Ejercicios, series hechas, ghost values (`lastPerformance`), sugerencias. |
| `getLastPerformance(exerciseIds)` | Última sesión completada por ejercicio con sus series de trabajo. |
| `getStatsSummary(range, userId)` | Fechas activas únicas y fechas planificadas por separado. Ventana móvil de 7, 30, 90 o 365 días hasta hoy; minutos, kcal y barras de 8 semanas. |
| `getExerciseProgress(exerciseId, userId)` | Serie temporal de peso máx., e1RM, volumen; PRs. |
| `getHeatmap(year, mode: 'me'\|'partner'\|'together')` | Intensidad por minutos (0–4) o número de miembros activos (0–2) en Juntos. |
| `getMuscleBalance(month, userId)` | Series efectivas por grupo del primero al último día real del mes + avisos. |
| `getStreaks()` | Rachas individuales y compartida, actuales y máximas, con visitas confirmadas y saldo de comodines. |
| `getFeed(cursor?)` | 20 publicaciones con `reactions(user_id, emoji)` por evento y URL firmada cuando hay foto. |
| `loadPartnerData(ctx, auth, today, view)` | Check-in de la pareja para Hoy. En Pareja añade peso, medidas, meta calórica y molestias, siempre según los permisos del dueño. |
| `getGoals()` | Metas activas e históricas con progreso y aporte por usuario. |
| `getSettings()` | Perfil, privacidad, notificaciones, reacciones, mensajes propios, favoritos, personalizados. |

Los permisos del dueño y RLS protegen cada grupo. Si falta permiso, no se consulta el grupo y `ScopedBlock` devuelve `{ locked: true, data: null }` ("🔒 Privado"). Con permiso y sin datos, `locked: false` permite mostrar "Sin registro". Los valores con permisos opcionales no se incluyen en el feed ni en push (D §13.3).

---

## 9. Notificaciones Web Push

### 9.1 Componentes

| Pieza | Detalle |
|---|---|
| Llaves | Par **VAPID** generado con `scripts/gen-vapid-keys.ts`. Pública en `NEXT_PUBLIC_VAPID_PUBLIC_KEY`; privada en `VAPID_PRIVATE_KEY`; `VAPID_SUBJECT = mailto:…`. |
| Suscripción (cliente) | `src/lib/push-client.ts`: comprueba soporte (`serviceWorker`, `PushManager`), en iOS exige modo standalone; `Notification.requestPermission()` tras un toque del usuario; `registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`; llama `savePushSubscription`. Re-sincroniza al abrir la app. |
| Almacenamiento | `push_subscriptions` (varias por usuario: un registro por dispositivo). |
| Envío (servidor) | `src/server/push.ts` con `web-push`: `sendToUser(userId, payload, type, refId)`. Se llama dentro de `after()` para no bloquear la respuesta. Un fallo de push nunca hace fallar la acción. |
| Service worker | `public/sw.js`: eventos `push` (muestra la notificación) y `notificationclick` (enfoca una ventana abierta o abre `data.url`). |

### 9.2 Payload

```json
{ "title": "💪 Sofi terminó Pierna A", "body": "48 min · 1 PR", "url": "/pareja",
  "tag": "partner_done:<sessionId>", "icon": "/icons/icon-192.png", "badge": "/icons/badge-72.png" }
```

Opciones de envío: `TTL` 12 h, `urgency: 'normal'` (`'high'` para empujones). El texto se construye solo con campos compartidos (D §13.3.6).

### 9.3 Disparadores

| Tipo (`push_type`) | Origen | Destinatario | Preferencia |
|---|---|---|---|
| `partner_done` | `finishSession`, `logSport`, `logCardio` (≥ 15 min) | Pareja | `notify_partner_done` |
| `reaction` | `toggleReaction` al añadir o sustituir en una publicación ajena | Autor de la publicación | `notify_reactions` |
| `nudge` | `sendNudge` | Pareja | `notify_nudges` |
| `goal_achieved` | Evaluación de metas | Ambos | `notify_goals` |
| `survey_reminder` | `/api/cron/survey-reminder` | Cada usuario sin encuesta | `notify_survey` |

### 9.4 Reglas de envío (`push.ts`)

1. Leer (admin) preferencias, `quiet_start/quiet_end` del destinatario y zona horaria de la pareja.
2. **Horas silenciosas:** si la hora local está en el rango (con cruce de medianoche, ej. 22:00–07:00), no se envía (D §14.8); el evento sigue en el feed.
3. **Deduplicación de reacciones:** máximo 1 push por (destinatario, `event_id`) cada 10 min, consultando `push_log`. Nunca por reacciones propias ni al retirarlas.
4. **Recordatorio semanal:** máximo 1 por usuario y semana.
5. Enviar a todas las suscripciones del usuario; si el servicio responde **404/410**, borrar la suscripción; registrar en `push_log`.
6. Nunca registrar en logs el contenido de datos privados.

### 9.5 Programación (Vercel Schedules)

```json
{
  "schedules": {
    "survey-reminder": {
      "schedule": "0 19 * * 0",
      "timezone": "America/Mexico_City",
      "path": "/api/cron/survey-reminder",
      "requestMethod": "POST"
    }
  }
}
```

- En el plan Hobby el *jitter* es de 15 min ⇒ llega entre 19:00 y 19:15 (aceptable).
- Se usa destino `path` (ruta del App Router) protegido con `CRON_SECRET`, porque las rutas de Next.js no se publican como función independiente estable para el destino `function`. En la Fase 4 se verifica contra la documentación vigente de Vercel Schedules cómo se envía el encabezado de autorización; si difiere, se ajusta la verificación (riesgo R3).

### 9.6 Plataformas

- **Android (Chrome):** funciona instalada o no.
- **iOS 16.4+:** solo con la app **instalada en la pantalla de inicio**; el permiso debe pedirse tras un toque. La UI detecta `display-mode: standalone` y, si no, muestra instrucciones de instalación (D §6.2.9).

---

## 10. PWA, offline y resiliencia del entreno

### 10.1 Manifest (`src/app/manifest.ts`)

| Campo | Valor |
|---|---|
| `name` / `short_name` | "FitApp Dúo" / "FitApp" |
| `start_url` / `scope` | `/` / `/` |
| `display` | `standalone` |
| `orientation` | `portrait` |
| `background_color` / `theme_color` | `#0F1115` / `#0F1115` |
| `icons` | 192, 512, 512 `maskable` (PNG) |
| `lang` | `es-MX` |

En `layout.tsx`: `metadata.appleWebApp = { capable: true, statusBarStyle: 'black-translucent', title: 'FitApp' }`, `apple-touch-icon` 180 px y `viewport` con `viewportFit: 'cover'` (zonas seguras del notch).

### 10.2 Service worker (`public/sw.js`)

- Registro en un componente cliente con `navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })`.
- `next.config.ts` sirve `/sw.js` con `Cache-Control: no-cache, no-store, must-revalidate` y `Content-Type: application/javascript`.
- Estrategias:
  - Precaché al instalar: `/offline`, iconos, sonido de descanso.
  - `/_next/static/*`: cache-first (archivos con hash).
  - Navegaciones: network-first con respaldo `/offline`.
  - **Nunca** se cachean `/api/*`, Server Actions ni respuestas de Supabase (datos personales).
- `push` y `notificationclick` según §9.

### 10.3 Entreno resistente a cierres y sin conexión (D §9.5)

```mermaid
flowchart LR
  A["✓ serie (UI optimista)"] --> B["workout-store (IndexedDB): estado de la sesión"]
  A --> C["outbox (IndexedDB): op upsert_set"]
  C -->|"flush: debounce 1 s, evento online, al volver a primer plano, antes de Terminar"| D["POST /api/sync"]
  D -->|"ok"| E["borrar op de la outbox"]
  D -->|"error / sin red"| F["reintento con backoff (1 s, 2 s, 4 s… máx. 60 s)"]
```

- Al abrir `/entreno/[id]`, si hay estado local más nuevo que el del servidor, se usa el local y se reenvía la outbox.
- `startSession` genera el `sessionId` en el cliente; si no hay red al empezar, la sesión se crea localmente (con el plan de hoy guardado en IndexedDB al cargar Hoy) y `upsert_session` va en la outbox.
- `finishSession` requiere conexión: si no hay, el botón muestra "Sin conexión · se guardará al volver" y se reintenta solo al recuperar red.
- Cronómetro de descanso: guarda `restEndsAt` (timestamp) en IndexedDB; sobrevive a recargas y bloqueo de pantalla.
- **Instalación:** Android usa `beforeinstallprompt` para un botón "Instalar"; iOS muestra instrucciones.

---

## 11. Seguridad

| Área | Medida |
|---|---|
| Registro | "Allow new users to sign up" **desactivado** en Supabase Auth; solo `scripts/seed-couple.ts` crea cuentas. Contraseña mínima de 10 caracteres. |
| Sesión | Cookies `HttpOnly`, `Secure`, `SameSite=Lax` gestionadas por `@supabase/ssr`; `proxy.ts` refresca con `getClaims()` y redirige a `/login` salvo rutas públicas (`/login`, `/offline`, `/manifest.webmanifest`, `/sw.js`, `/icons/*`, `/api/cron/*` con su propio secreto). |
| Autorización | RLS en todas las tablas + grants mínimos (§6); `anon` sin acceso; Server Actions usan siempre `claims.sub`. |
| Llaves | Secret key solo en `admin.ts` (`import 'server-only'`) y variables sin prefijo `NEXT_PUBLIC_`. Prueba automática: ningún archivo cliente importa `admin.ts` y el bundle cliente no contiene la secret key. |
| Validación | Zod en toda entrada (acciones y `/api/sync`); límites de longitud alineados con los `check` de la BD. |
| CSRF | Protección de origen integrada de Server Actions; `/api/sync` exige sesión por cookie y `Content-Type: application/json`. |
| Encabezados (`next.config.ts`) | `Content-Security-Policy`: `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.supabase.co; connect-src 'self' https://*.supabase.co; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`. Además `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`. HSTS lo pone Vercel. |
| Fotos | Bucket privado, 2 MB, solo JPEG/WebP, re-codificadas sin EXIF, URLs firmadas de 1 h. |
| Abuso | Empujones 3/día (trigger), deduplicación de push, `/api/sync` máx. 200 ops y 1 MB. |
| Privacidad en derivados | `src/server/feed.ts` usa lista blanca de campos para `payload`; push construidos con la misma lista. Prueba: ningún payload contiene claves de tablas privadas. |
| Dependencias | Versiones fijadas + lockfile; `npm audit --omit=dev` antes de cada despliegue a producción. |
| Base de datos | Advisors de Supabase sin errores tras cada migración; funciones `SECURITY DEFINER` solo en `private` con `search_path` vacío. |
| Logs | Sin datos privados ni tokens en `console.*`. |

---

## 12. Módulos de dominio (funciones puras)

Todas deterministas: sin `Date.now()` interno (la fecha "hoy" y la zona horaria se pasan como argumento), sin acceso a red ni a BD.

| Archivo | Funciones principales | Referencia |
|---|---|---|
| `generator/index.ts` | `generateWeek(input: GeneratorInput): GeneratedWeek`; `GENERATOR_VERSION = '1.0.0'` | D §7 |
| `generator/days.ts` | `sportDays()`, `candidateDays()`, `strengthSessionCount()`, `weeklyImpact()`, `assignDays()` (combinaciones × rotaciones + puntuación + desempate) | D §7.2–7.6 |
| `generator/slots.ts` | `fillSlots(template, ctx)`, `candidatesFor(pattern, ctx)`, `fallbackChain(pattern)` | D §7.7, §8.2 |
| `generator/prescription.ts` | `prescribe(slotType, focus, loadType, ctx)`, `estimateMinutes()`, `trimToDuration()` | D §7.8 |
| `generator/progression.ts` | `suggestLoad(lastPerformance, prescription, exercise)` | D §7.9 |
| `generator/shared-day.ts` | `suggestSharedDay(planA, planB, availA, availB, today)` | D §7.11 |
| `calories.ts` | `kcal(met, weightKg, minutes)`, `roundKcal()`, `metStrength(effort)`, `metCardio(type, intensity, distanceKm?, minutes?)`, `metSport(sport, effort)`, `estimatedIntake(goal, preset)` | D §10 |
| `strength.ts` | `e1rm(weightKg, reps)`, `setVolume()`, `exerciseVolume(sets, loadType)`, `detectPRs(history, sessionSets)`, `sessionSummary()` | D §9.6–9.8 |
| `units.ts` | `toKg(value, unit)`, `fromKg(kg, unit)`, `formatWeight(kg, unit, captured?)`, `cmToIn`, `inToCm` | D §9.1 |
| `exercise-units.ts` | `sideSuffix(exerciseId)`, `formatExerciseTarget(...)`, `formatPersonalRecord(...)` | D §9.1 |
| `dates.ts` | `localDate(instant, tz)`, `weekStartOf(date)`, `monthEndISO(month)`, `isoWeekLabel()`, `daysOfWeek(weekStart)`, `isInQuietHours(time, start, end)` | D §2 |
| `streaks.ts` | `dayStatus(day, today)`, `streakTotals(days, today?, partnerDays?)`, `canUseWildcard(...)`, `wildcardsRemaining(...)` | D §12 |
| `stats.ts` | `activeDatesInRange(...)`, `activityCategory()`, `periodSummary()`, `heatmapLevel(minutes)`, `togetherHeatmapLevel()` | D §15.1–15.3 |
| `balance.ts` | `effectiveSetsByMuscle()`, `balanceWarnings()` | D §15.4 |
| `motivation.ts` | `resolveContext(state)`, `pickMessage(context, partnerMessages, views, templates, date)`, `renderTemplate()` | D §14.3 |
| `goals.ts` | `goalProgress(goal, activities)`, `isAchieved()` | D §14.6 |
| `achievements.ts` | `evaluateAchievements(history)` | D §15.5 |

---

## 13. Entornos, variables, despliegue en Vercel y Git/GitHub

### 13.1 Variables de entorno

| Variable | Pública | Dónde | Uso |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Sí | Vercel (por entorno), `.env.local` | URL del proyecto Supabase. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Sí | ídem | Llave publishable. |
| `SUPABASE_SECRET_KEY` | **No** | ídem | Solo `admin.ts` y scripts. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Sí | ídem | Suscripción push. |
| `VAPID_PRIVATE_KEY` | **No** | ídem | Envío push. |
| `VAPID_SUBJECT` | No | ídem | `mailto:` de contacto. |
| `CRON_SECRET` | **No** | Vercel Production | Protege `/api/cron/*`. |
| `TEST_SUPABASE_URL`, `TEST_SUPABASE_PUBLISHABLE_KEY`, `TEST_SUPABASE_SECRET_KEY` | No | `.env.test.local` (nunca en repo) | Pruebas de integración/RLS contra `fitapp-dev`. |

`.env.example` documenta todas sin valores. `.gitignore` excluye `.env*` salvo `.env.example`.

### 13.2 Supabase (una vez por proyecto)

1. Crear `fitapp-dev` y `fitapp-prod` (región más cercana a México, p. ej. `us-east-1`/`us-west-1`).
2. Auth: desactivar registro; proveedor email con contraseña; confirmación de email desactivada (las cuentas se crean confirmadas por el script).
3. Aplicar las migraciones pendientes de `supabase/migrations/` en orden hasta `0012_post_reactions.sql` **antes de desplegar** la versión que consulta reacciones por evento. No repetir las ya aplicadas. Si `main` despliega automáticamente, coordinar la migración con el push: el nuevo contrato sustituye las escrituras por referencia.
4. Ejecutar advisors (seguridad y rendimiento) → 0 errores.
5. `npx tsx scripts/seed-couple.ts` (pide correos, nombres y contraseñas por consola; no se guardan en el repo).
6. `npx supabase gen types typescript` → `src/types/database.ts`.

### 13.3 Vercel

1. Importar el repo `JorgeOnti/fitapp` en Vercel (framework Next.js detectado; Node 26 por defecto).
2. Variables: Production → `fitapp-prod`; Preview y Development → `fitapp-dev`.
3. `vercel.json` con `schedules` (§9.5).
4. Cada push a `main` despliega producción; ramas generan previews.
5. Dominio inicial `*.vercel.app` (personalizado opcional en fase 2).

### 13.4 Git y GitHub (obligatorio, Fase 4)

Configuración **local al repo** (no global) para no mezclar cuentas:

```powershell
git init -b main
git config user.name "JorgeOnti"
git config user.email "ontiverosc.jorge@gmail.com"
git config core.sshCommand "ssh -i C:/Users/E2827886/.ssh/id_ed25519_trabajo -o IdentitiesOnly=yes"
git remote add origin git@github.com:JorgeOnti/fitapp.git
```

Verificación **antes de cada push** (si algo no coincide, no se hace push):

1. `ssh -i C:/Users/E2827886/.ssh/id_ed25519_trabajo -o IdentitiesOnly=yes -T git@github.com` → debe responder `Hi JorgeOnti! …`.
2. `git remote -v` → solo `origin  git@github.com:JorgeOnti/fitapp.git`.
3. `git config --local --get core.sshCommand` → la llave `id_ed25519_trabajo`.
4. `git config --local user.name` / `user.email` → los acordados.
5. `git status` limpio y `git diff --cached --name-only` sin archivos `.env`.

Commits pequeños por módulo con prefijos convencionales (`feat:`, `test:`, `docs:`, `chore:`).

---

## 14. Rendimiento, costos y límites

| Tema | Decisión |
|---|---|
| Planes gratuitos | Supabase Free (500 MB BD, 1 GB Storage, pausa tras 7 días sin actividad — el uso diario lo evita); Vercel Hobby (uso personal no comercial). |
| Fotos | ~300 KB por foto ⇒ ~3.000 fotos en 1 GB. Suficiente para años. |
| Consultas | Cada página carga sus datos con `Promise.all` en el Server Component; objetivo ≤ 6 consultas por página. |
| Índices | Definidos en el DDL para `(user_id, date)`, `(user_id, exercise_id, created_at desc)`, `(couple_id, created_at desc)` y búsquedas de PR/push. |
| Caché | Datos de usuario siempre dinámicos (sin caché compartida); assets estáticos con hash cacheados por Vercel y el SW. |
| UI optimista | Series, check-in, agua, reacciones y comodines se reflejan al instante y se reconcilian con la respuesta (objetivo < 100 ms, D §18). |
| Bundle | Recharts solo en rutas de `/progreso` (import dinámico); fuentes autoalojadas. |
| Funciones | Node.js en Fluid Compute; tiempo máximo por defecto 300 s (las acciones duran < 1 s). |

---

## 15. Riesgos y decisiones abiertas

### 15.1 Riesgos

| # | Riesgo | Mitigación |
|---|---|---|
| R1 | Push en iOS solo con la app instalada (16.4+) | Onboarding guía la instalación antes de pedir permiso; el feed siempre refleja los eventos. |
| R2 | Pausa del proyecto Supabase Free por inactividad | Uso diario; si se pausa, se reactiva desde el panel. |
| R3 | Vercel Schedules está en beta y el mecanismo de autorización del destino `path` puede cambiar | Verificar documentación en Fase 4; el recordatorio es la única tarea programada y no es crítica. |
| R4 | APIs de Next.js 16 / `@supabase/ssr` distintas a lo recordado | En Fase 4, leer la documentación incluida en `node_modules/next/dist/docs/` y la de Supabase antes de escribir código. |
| R5 | Sin Docker ⇒ sin Supabase local | Pruebas de integración/RLS contra `fitapp-dev` con usuarios y pareja de prueba dedicados y limpieza por suite. |
| R6 | Safari puede borrar IndexedDB de PWAs poco usadas | La outbox se vacía en segundos con conexión; el riesgo solo afecta datos no sincronizados de días sin abrir la app. |
| R7 | Inferir el peso a partir de kcal | Aceptado (D §13.4). |

### 15.2 Decisiones abiertas para el usuario

> ✅ Confirmado por el usuario el 2026-12-20: (1) email de commits: ontiverosc.jorge@gmail.com; (2) proyectos Supabase/Vercel creados vía integraciones con autorización del usuario en Fase 4; (3) repo JorgeOnti/fitapp ya existe en GitHub, y como la llave SSH tiene frase secreta, se deja git/remoto/commits listos para que el usuario ejecute git push; (4) credenciales de la pareja solo por consola al sembrar.

1. **Correo para los commits** (`git config user.email`): el correo de GitHub de JorgeOnti o su dirección `noreply` de GitHub.
2. **Creación de infraestructura:** ¿el usuario crea los proyectos Supabase `fitapp-dev`/`fitapp-prod` y conecta el repo en Vercel, o se hace con las integraciones disponibles (Supabase MCP / Vercel) con su autorización?
3. **Repositorio:** confirmar que `JorgeOnti/fitapp` existe (vacío) en GitHub o que el usuario lo creará (no hay `gh` CLI instalado).
4. **Cuentas de la pareja:** correos y contraseñas se capturan por consola al ejecutar `seed-couple.ts`; no se guardan en el repo.

---

## 16. Trazabilidad diseño → arquitectura

| Módulo MVP (D §3.1) | Arquitectura | Piezas principales |
|---|---|---|
| M1 Acceso y perfil | §6, §8.2, §11, §13.2 | `proxy.ts`, `actions/profile.ts`, `profiles`, `privacy_settings`, `seed-couple.ts` |
| M2 Encuesta semanal | §5.3, §8.2 | `weekly_surveys`, `survey_pains`, `actions/survey.ts`, `ensureWeekPlan` |
| M3 Generador | §12, §6.4 | `src/domain/generator/*`, `library.ts`, `save_week_plan` |
| M4 Editor de plan | §8.2 | `actions/plan.ts`, `plan_exercises`, `plan_cardio_blocks`, `favorites`, `exercises` |
| M5 Día compartido | §8.2, §12 | `shared_day_proposals`, `generator/shared-day.ts`, `actions/shared-day.ts` |
| M6 Registro de entreno | §8.3, §10.3 | `workout_sessions`, `session_exercises`, `sets`, `/api/sync`, `outbox.ts`, `rest-timer.ts` |
| M7 Deporte y cardio | §8.2 | `sport_logs`, `cardio_logs`, `sports`, `actions/logs.ts` |
| M8 Calorías MET | §3.2.4, §12 | `calories.ts`, columnas `met`/`kcal` |
| M9 Check-in diario | §5.2, §8.2 | `checkin_wellbeing`, `checkin_food`, `health_notes`, `actions/checkin.ts` |
| M10 Peso y medidas | §5.3, §8.2 | `body_weights`, `body_measurements`, `actions/body.ts` |
| M11 Privacidad | §5.2, §6 | `private.can_read_scoped`, políticas P2, `feed.ts` (lista blanca) |
| M12 Estadísticas | §8.4, §12 | `queries/stats.ts`, `strength.ts`, `stats.ts`, `balance.ts`, `personal_records`, `achievements` |
| M13 Motivación en pareja | §7, §8.2 | `reactions`, `motivation_messages`, `message_views`, `nudges`, `team_goals`, `feed_events`, Storage `photos` |
| M14 Notificaciones push | §9 | `push.ts`, `sw.js`, `push_subscriptions`, `push_log`, Vercel Schedules |
| M15 Rachas y comodines | §6.4, §12 | `streaks.ts`, `day-status.ts`, `daily_visits`, `wildcards`, `trg_wildcards_rules` |
| M16 PWA | §10 | `manifest.ts`, `sw.js`, iconos, metadata Apple |
