# FitApp Dúo — Documento de Diseño (Fase 1)

| Campo | Valor |
|---|---|
| Documento | `docs/01-design-doc.md` |
| Versión | 1.0 (borrador para validación) |
| Fecha | 2026-12-20 |
| Estado | Aprobado por el usuario (2026-12-20) |
| Siguiente fase | `docs/02-architecture-and-stack.md` (solo tras aprobar este documento) |

> Este documento es la **única fuente de verdad** de producto para las fases 2, 3 y 4. Cualquier cosa que no esté aquí no se construye sin actualizar este documento primero.

---

## 0. Índice

1. Visión y principios
2. Usuarios, contexto y supuestos base
3. Alcance: MVP vs. Fase 2 vs. Fuera de alcance
4. Glosario
5. Arquitectura de pantallas (navegación, rutas y wireframes)
6. Flujos de usuario paso a paso
7. Reglas de negocio del generador semanal
8. Biblioteca curada de ejercicios
9. Reglas de registro de entrenos (unidades, ghost text, descanso, PR, 1RM, volumen)
10. Cálculo de calorías (MET)
11. Check-in diario, peso corporal y medidas
12. Rachas y comodines
13. Lógica de privacidad
14. Motivación en pareja
15. Estadísticas
16. Sistema de diseño visual
17. Criterios de aceptación de UX (regla de un solo toque)
18. Requisitos no funcionales
19. Supuestos y decisiones por confirmar
20. Trazabilidad requisito → sección

---

## 1. Visión y principios

**Visión:** una app privada, cálida y rapidísima para que una pareja entrene, se acompañe y celebre su progreso. Se instala como PWA en el celular y se usa en segundos, no en minutos.

**Principios (en orden de prioridad):**

1. **Regla de oro — un solo toque.** Ninguna pregunta abierta es obligatoria en el flujo diario o semanal. Todo se responde con chips, botones grandes, sliders o steppers. Meta: cualquier interacción diaria/semanal en **< 10 segundos**.
2. **Pre-rellenar siempre.** Cada formulario abre con la respuesta más probable (la de la vez anterior). Confirmar = 1 toque.
3. **Deshacer en lugar de confirmar.** Las acciones se aplican al instante y muestran un toast con "Deshacer" (5 s). Solo hay diálogo de confirmación para acciones destructivas irreversibles (borrar foto, borrar ejercicio personalizado).
4. **Texto libre solo como opción secundaria y discreta** (icono de nota pequeño, nunca un campo vacío que "pida" ser llenado).
5. **Calidez y personalización:** racha compartida, reacciones propias, mensajes del uno para el otro, colores por usuario, comodines de "día off". Nada de tono de tienda o de app genérica.
6. **Privacidad real:** lo privado se protege en el servidor, no solo se oculta en la interfaz.
7. **Ejercicios clásicos y efectivos:** nada de movimientos raros.

---

## 2. Usuarios, contexto y supuestos base

- **Exactamente 2 usuarios** (Jorge y su novia) que forman una **pareja** (entidad "equipo"). No existe registro público.
- Las 2 cuentas se crean y vinculan de antemano (alta manual / semilla). No hay flujo de invitación en el MVP.
- Idioma de la interfaz: **español (México)**. Formatos de fecha `es-MX`.
- Zona horaria de la pareja: **America/Mexico_City** (configurable a nivel pareja). Todos los cortes de "día" y "semana" usan esta zona.
- **Semana = lunes a domingo.**
- Uso principal: celular (PWA instalada). Escritorio funciona pero no es prioridad de diseño.
- Cada usuario tiene su propia unidad de peso (`kg` o `lb`); la app convierte al mostrar datos del otro.
- En los wireframes, los nombres "Jorge" y "Sofi" son solo ejemplos.

---

## 3. Alcance: MVP vs. Fase 2 vs. Fuera de alcance

### 3.1 MVP (lo que se construye en la Fase 4)

| # | Módulo | Incluye en MVP |
|---|---|---|
| M1 | Acceso y perfil | Login email + contraseña (sesión persistente), onboarding por chips, avatar emoji, color de acento, unidad kg/lb, peso inicial, meta de agua, meta calórica opcional, nombre de equipo. |
| M2 | Encuesta semanal | 6 preguntas 100% chips, pre-rellenada, botón "Repetir semana pasada", auto-repetición si no se contesta. |
| M3 | Generador de planes | Generador determinista (sección 7), biblioteca de 35 ejercicios, filtros por equipo y molestias, ajuste por deportes, sugerencia de peso/progresión simple. |
| M4 | Editor de plan (modo híbrido) | Cambiar ejercicio por alternativa, agregar (biblioteca/favoritos/personalizado), quitar, reordenar, ajustar series/reps con steppers, mover sesión de día, bloque de cardio opcional, ejercicios favoritos y personalizados. |
| M5 | Día compartido | Detección y sugerencia automática de "Día juntos 💞", aceptación con 1 toque. |
| M6 | Registro de entreno | Series con peso/reps, ghost text de la última vez, ✓ acepta ghost, duplicar serie, series de calentamiento, cronómetro de descanso automático, entreno libre, guardado resistente a cierres/sin conexión durante la sesión. |
| M7 | Check-in deportivo y cardio | Deporte/clase: duración + esfuerzo (sin series). Cardio: tipo, tiempo, intensidad, distancia opcional. |
| M8 | Calorías MET | Estimación orientativa por sesión, cardio y deporte (sección 10). |
| M9 | Check-in diario | Energía, sueño, estado del cuerpo, agua acumulable, comida por presets, nota opcional, sugerencia de "versión ligera". |
| M10 | Peso corporal y medidas | Pesaje con stepper pre-rellenado ("Igual que la última"), medidas opcionales (cintura, cadera, brazo, muslo). |
| M11 | Privacidad | Switches por usuario (sección 13), aplicados en servidor. |
| M12 | Estadísticas | Fuerza por ejercicio (máximo, volumen, 1RM estimado), medallas de PR, minutos y kcal por tipo, rachas, mapa de calor anual, balance muscular mensual, logros básicos. |
| M13 | Motivación en pareja | Feed de actividad, reacciones personalizadas, mensajes motivacionales dinámicos, "empujón", foto opcional al terminar, metas en equipo con premios reales. |
| M14 | Notificaciones push | Pareja terminó sesión (con PRs), reacción recibida, empujón, meta lograda, recordatorio semanal de encuesta. Ajustes por tipo y horas silenciosas. |
| M15 | Rachas y comodines | Racha individual y compartida, 2 comodines de "día off" por mes por usuario. |
| M16 | PWA | Instalable, pantalla completa, icono, splash, instrucciones de instalación iOS/Android. |

### 3.2 Fase 2 (después del MVP, no se construye ahora)

- Modo offline completo (navegar historial y planes sin conexión). *El MVP solo garantiza no perder un entreno en curso.*
- Notificación local de fin de descanso con la app en segundo plano.
- Recordatorios programables personalizados (ej. "avísame a las 7:00 si hoy toca").
- Modo viaje/enfermedad (pausa de racha por varios días).
- Periodización automática y semanas de descarga (deload).
- Superseries y circuitos; plantillas de rutinas guardadas.
- Calculadora de discos.
- Cálculo de meta calórica (Mifflin-St Jeor) y seguimiento de macros.
- Fotos de progreso comparativas (antes/después).
- Integración con Apple Health / Health Connect / wearables.
- Exportar datos (CSV).
- Desafíos automáticos semanales y chat entre ambos.
- Widgets de pantalla de inicio.

### 3.3 Fuera de alcance (no se hará)

- Más de 2 usuarios, perfiles públicos o red social.
- Conteo detallado de comida (código de barras, base de alimentos).
- Coach con IA o generación de rutinas por LLM.
- Pagos, suscripciones, anuncios o analítica de terceros.
- Multi-idioma.

---

## 4. Glosario

| Término | Definición |
|---|---|
| Pareja / equipo | Entidad que agrupa a los 2 usuarios. Tiene nombre de equipo, zona horaria y regla de comodines. |
| Encuesta semanal | Las 6 respuestas por chips que alimentan el generador para una semana (lunes–domingo). |
| Plan semanal | Resultado del generador: por día, una sesión de fuerza, un deporte/clase, o descanso. |
| Sesión de fuerza | Entreno con ejercicios y series registradas. |
| Plantilla de sesión | Lista ordenada de *slots* (patrones de movimiento) ej. "Torso A". |
| Slot | Posición dentro de una plantilla que pide un patrón (ej. `empuje_h`). |
| Patrón | Categoría de movimiento: `rodilla`, `cadera`, `empuje_h`, `empuje_v`, `tiron_h`, `tiron_v`, `hombro_acc`, `biceps`, `triceps`, `gemelos`, `core`. |
| Principal / secundario / accesorio | Tipo de slot que define series, reps y descanso (sección 7.8). |
| Deporte / clase fija | Actividad recurrente declarada en la encuesta (Fut, Volley, Cardio, Clase o personalizada). Se registra con check-in deportivo. |
| Check-in deportivo | Registro de deporte/clase: duración + esfuerzo, sin series. |
| Bloque de cardio | Cardio opcional añadido a una sesión o registrado solo (tipo, tiempo, intensidad, distancia opcional). |
| Ghost text | Texto gris dentro del campo con el peso/reps de la última vez. |
| PR | Récord personal (peso, 1RM estimado, volumen, reps o tiempo). |
| e1RM | 1RM estimado con fórmula de Epley. |
| Día activo | Fecha con actividad suficiente según la sección 12.1. Cuenta una vez, aunque haya varios entrenos. |
| Comodín | Día libre que suma a la racha en una fecha de fuerza o deporte, sin sumar un día activo. |
| Día juntos 💞 | Día en que ambos tienen sesión de fuerza planificada y aceptada como compartida. |
| Empujón 👊 | Notificación de ánimo predefinida enviada con 1 toque a la pareja. |

---

## 5. Arquitectura de pantallas

### 5.1 Navegación principal

Barra inferior fija con 5 elementos (botones de al menos 56 px de alto):

| Pestaña | Icono | Contenido |
|---|---|---|
| **Hoy** | casa | Mensaje dinámico, entreno de hoy, check-in diario, estado de la pareja. |
| **Plan** | calendario | Plan de la semana, encuesta, editor. |
| **＋** (central, destacado) | más | Hoja rápida: Entreno libre · Deporte/clase · Cardio · Pesaje · Usar comodín. |
| **Progreso** | gráfica | Estadísticas, rachas, calendario, medallas. |
| **Pareja** | corazones | Feed, metas en equipo, empujón. |

**Ajustes:** desde el avatar en la cabecera de "Hoy".

### 5.2 Mapa de rutas (conceptual; la Fase 2 decide la implementación)

| Ruta | Pantalla |
|---|---|
| `/login` | Inicio de sesión (email + contraseña). |
| `/onboarding` | Asistente inicial por pasos (chips). |
| `/` | Hoy. |
| `/encuesta` | Encuesta de la semana actual o siguiente. Parámetro `?semana=AAAA-Www`. |
| `/plan` | Plan de la semana actual. |
| `/plan/[semana]` | Plan de una semana concreta. |
| `/plan/[semana]/[fecha]/editar` | Editor de la sesión de ese día. |
| `/entreno/[sesionId]` | Entreno activo. |
| `/entreno/[sesionId]/resumen` | Resumen al terminar. |
| `/registrar/deporte` | Check-in deportivo. |
| `/registrar/cardio` | Registro de cardio suelto. |
| `/registrar/peso` | Pesaje y medidas. |
| `/progreso` | Resumen de estadísticas. |
| `/progreso/fuerza` | Lista de ejercicios con progreso. |
| `/progreso/fuerza/[ejercicioId]` | Detalle de un ejercicio. |
| `/progreso/calendario` | Rachas y mapa de calor anual. |
| `/progreso/balance` | Balance muscular mensual. |
| `/progreso/medallas` | PRs y logros. |
| `/pareja` | Feed de actividad + estado de la pareja + empujón. |
| `/pareja/metas` | Metas en equipo. |
| `/pareja/metas/nueva` | Crear meta. |
| `/ajustes` | Índice de ajustes. |
| `/ajustes/perfil` | Nombre, avatar, color, unidad, metas de agua/kcal, cardio automático. |
| `/ajustes/privacidad` | Switches de privacidad. |
| `/ajustes/notificaciones` | Tipos de push y horas silenciosas. |
| `/ajustes/reacciones-y-mensajes` | Mis 6 reacciones y mis mensajes para la pareja. |
| `/ajustes/ejercicios` | Favoritos y ejercicios personalizados. |
| `/ajustes/equipo` | Nombre de equipo, comodines por mes, zona horaria. |

### 5.3 Wireframes en texto

**Hoy (`/`)**
```
┌──────────────────────────────────────┐
│ 🦊 Hola, Jorge          🔥 12   (⚙️)  │
│ "Sofi ya entrenó hoy. ¿Te sumas? 💪"  │  ← mensaje dinámico
├──────────────────────────────────────┤
│ HOY · lun 21 dic                      │
│ ┌──────────────────────────────────┐ │
│ │ Torso A · 6 ejercicios · ~55 min │ │
│ │ 💞 Día juntos                     │ │
│ │ [        ▶  EMPEZAR        ]      │ │
│ │ Versión ligera · Mover · 🛋️ Off   │ │
│ └──────────────────────────────────┘ │
│ CHECK-IN DE HOY  ●●●○○               │
│ Energía  (Baja) (Normal) (A tope)    │
│ Sueño    (<6h) (6-7h) (7-8h) (+8h)   │
│ Cuerpo   (Fresco) (Cargado) (Muy c.) │
│ Agua     750/2000 ml [+250] [+500]   │
│ Comida   (Ligero) (En meta) (Extra)  │
│                               ✎ nota │
├──────────────────────────────────────┤
│ 🐰 Sofi · ✅ Pierna A · 48 min · 1 PR │
│ [🔥] [💪] [😍] [👏] [🫶] [🐐]  [👊]    │
├──────────────────────────────────────┤
│  Hoy    Plan    (＋)   Progreso Pareja│
└──────────────────────────────────────┘
```
Estados alternativos de la tarjeta "HOY": *Deporte* (`⚽ Fut · [Registrar]`), *Descanso* (`😌 Descanso · Entreno libre`), *Sin encuesta* (`Tu semana en 10 s · [Repetir semana pasada] [Cambiar]`), *Completado* (`✅ Hecho · 52 min · 310 kcal`), *Comodín usado* (`🛋️ Día off`).

**Encuesta semanal (`/encuesta`)** — una sola pantalla con scroll, todo pre-rellenado:
```
┌──────────────────────────────────────┐
│ Semana 22–28 dic       [↺ Repetir]    │
│ Días disponibles                      │
│ (L) (M) (X) (J) (V) (S) (D)           │
│ Equipo / lugar                        │
│ (Gym completo) (Mancuernas/ligas)     │
│ (Casa sin equipo)                     │
│ Duración por sesión                   │
│ (30) (45) (60) (+60) min              │
│ Deportes o clases fijas               │
│ (Fut) (Volley) (Cardio) (Clase) (＋)   │
│   ⚽ Fut →  (L)(M)(X)(J)(V)(S)(D)       │  ← aparece al elegir un deporte
│ Enfoque de la semana                  │
│ (Fuerza) (Hipertrofia) (Mantenerme)   │
│ (Ligera)                              │
│ Zonas a evitar / molestias            │
│ (Ninguna) (Rodillas) (Espalda baja)   │
│ (Hombros) (Muñecas)                   │
│ [      GENERAR MI SEMANA  ✨      ]    │
└──────────────────────────────────────┘
```

**Plan (`/plan`)**
```
┌──────────────────────────────────────┐
│ ‹ Semana 22–28 dic ›    [Encuesta ✎]  │
│ 💞 Ambos pueden el sábado.            │
│    [Entrenar juntos]  [Ahora no]      │
│ L 22  Torso A   6 ej · ~55m     ›     │
│ M 23  ⚽ Fut (fijo)                    │
│ X 24  Pierna A  6 ej · ~55m     ›     │
│ J 25  😌 Descanso                      │
│ V 26  Torso B   6 ej · ~55m     ›     │
│ S 27  Pierna B 💞  + 🏃 15m      ›     │
│ D 28  😌 Descanso                      │
└──────────────────────────────────────┘
```

**Editor de sesión (`/plan/[semana]/[fecha]/editar`)**
```
┌──────────────────────────────────────┐
│ Torso A · lun 22          [Mover día] │
│ ≡ Press banca barra   4×4-6  [⇄][✕]   │
│ ≡ Remo en polea       4×4-6  [⇄][✕]   │
│ ≡ Press hombro manc.  3×6-8  [⇄][✕]   │
│ ...                                   │
│ [＋ Ejercicio]  [＋ Bloque cardio]     │
└──────────────────────────────────────┘
⇄ abre hoja con alternativas del mismo patrón (filtradas por equipo y molestias).
Tocar un ejercicio abre steppers: series (−/＋), reps mín–máx (−/＋), descanso (chips 45/60/90/120/180 s).
```

**Entreno activo (`/entreno/[sesionId]`)**
```
┌──────────────────────────────────────┐
│ Torso A        ⏱ 23:41     [Terminar] │
│ Press banca barra   4×4-6   💡 +2.5kg │
│  #   kg        reps                   │
│  1  [ 60  ]   [ 6 ]   ✓ 🏅            │  ← hecho
│  2  [ 60  ]   [ 5 ]   ✓               │
│  3  [ 60̶ ]   [ 5̶ ]   ( )             │  ← ghost gris: última vez
│  4  [ 57.5̶]  [ 6̶ ]   ( )             │
│  [⧉ Duplicar serie]   [W calentamiento]│
│ Remo en polea ...                     │
├──────────────────────────────────────┤
│ Descanso  1:12  [−15] [+15] [Saltar]  │  ← barra fija
└──────────────────────────────────────┘
```

**Check-in deportivo (`/registrar/deporte`)**
```
┌──────────────────────────────────────┐
│ ¿Qué jugaste?                         │
│ (⚽ Fut✓) (🏐 Volley) (🏃 Cardio) (🧘 Clase)│
│ Duración                              │
│ (30) (45) (60✓) (90) (120)  [− 60 ＋]  │
│ Esfuerzo                              │
│ (Suave) (Medio✓) (Duro)               │
│ 1 ──────●──── 10   (slider opcional)  │
│ ≈ 480 kcal                            │
│ [           GUARDAR           ]       │
└──────────────────────────────────────┘
```

**Resumen al terminar (`/entreno/[sesionId]/resumen`)**
```
┌──────────────────────────────────────┐
│ ¡Listo! 🎉   Torso A                  │
│ ¿Cómo estuvo?  (Suave) (Normal) (Intensa)│
│ 52 min · 6.240 kg · ≈310 kcal         │
│ 🏅 PR Press banca: 62.5 kg × 5        │
│ [📷 Agregar foto]          ✎ nota     │
│ [         LISTO          ]            │
└──────────────────────────────────────┘
```

**Progreso (`/progreso`)**
```
┌──────────────────────────────────────┐
│ (Semana) (Mes) (Año)                  │
│ 4 días activos · 5 planificados       │
│ 210 min · 1.480 kcal                  │
│ ▇▇▇ Pesas  ▇▇ Cardio  ▇ Deportes      │  ← barras apiladas 8 semanas
│ 🔥 Racha 12 · 💞 Racha juntos 9 · 🛋️ 1/2│
│ [Fuerza ›] [Calendario ›] [Balance ›] │
│ [Medallas ›]                          │
└──────────────────────────────────────┘
```

**Pareja (`/pareja`)**
```
┌──────────────────────────────────────┐
│ Equipo "Los Imparables"   💞 9 días   │
│ 🐰 Sofi: hoy ✅  · semana 3/4          │
│ [👊 Empujón]                          │
│ METAS  🏆 16 sesiones en dic → 🍣 Cena │
│        ██████████░░░  11/16           │
│ FEED                                  │
│ 🐰 Sofi terminó Pierna A · 48 min 📷   │
│    🏅 PR Hip thrust 80 kg             │
│    [🔥][💪][😍][👏][🫶][🐐]            │
│ 🦊 Jorge registró ⚽ Fut · 60 min       │
└──────────────────────────────────────┘
```

---

## 6. Flujos de usuario paso a paso

### 6.1 Ciclo semanal (visión general)

```mermaid
flowchart LR
  A["Domingo 19:00: push 'Tu semana en 10 s'"] --> B["Encuesta pre-rellenada"]
  B -->|"Repetir semana pasada (1 toque)"| C["Generador"]
  B -->|"Ajustar chips + Generar"| C
  C --> D["Plan semanal"]
  D --> E["Editar opcional / Día juntos"]
  E --> F["Cada día: Hoy → Empezar / Registrar deporte / Check-in"]
  F --> G["Resumen + push a la pareja"]
  G --> H["Estadísticas, rachas, metas"]
  H --> A
```

### 6.2 Onboarding (una vez por usuario)
1. Login con email + contraseña (cuenta ya creada).
2. Bienvenida con el nombre de equipo.
3. **Nombre visible** (pre-rellenado desde la cuenta; editable — único texto del onboarding).
4. **Avatar:** cuadrícula de 12 emojis (🦊 🐰 🐻 🐼 🐯 🦁 🐨 🐸 🦄 🐧 🐙 🐝).
5. **Color de acento:** 6 muestras (sección 16). No puede elegir el mismo color que su pareja (se muestra deshabilitado).
6. **Unidad:** `kg` / `lb`.
7. **Peso actual:** stepper/rueda (puede saltarse; se pedirá al calcular calorías la primera vez).
8. **Privacidad:** 4 switches con valores por defecto (sección 13). Botón "Así está bien".
9. **Notificaciones:** botón "Activar avisos" (pide permiso del navegador). En iOS, si la app no está instalada, muestra primero las instrucciones de instalación.
10. **Instalar app:** instrucciones visuales (iOS: Compartir → "Agregar a inicio"; Android: "Instalar app").
11. Va directo a la **primera encuesta** (sin pre-relleno: valores por defecto L-X-V, Gym completo, 60, sin deportes, Mantenerme, Ninguna).

### 6.3 Encuesta semanal
1. Disponible desde el **viernes 00:00** para la semana siguiente; se puede editar la semana en curso en cualquier momento.
2. Abre pre-rellenada con la encuesta anterior. Botón **"↺ Repetir semana pasada"** = genera con 1 toque.
3. Reglas de selección:
   - Días: multi-selección, mínimo 1.
   - Equipo: selección única.
   - Duración: selección única (`+60` = objetivo de 75 min).
   - Deportes: multi-selección; al elegir uno aparece su fila de días (multi, mínimo 1). Un deporte puede caer en un día no marcado como disponible (se respeta: es fijo). Chip `＋` crea un deporte personalizado (nombre + impacto `Alto/Moderado/Bajo` + emoji) que queda guardado como chip.
   - Enfoque: selección única.
   - Molestias: multi; `Ninguna` es exclusivo (al tocarlo desmarca el resto, y viceversa).
4. "Generar mi semana ✨" → generador (sección 7) → pantalla Plan con animación breve.
5. **Si el lunes no hay encuesta** para la semana: al abrir la app (o al calcular rachas) se genera automáticamente con las respuestas de la semana anterior y se muestra el toast "Usamos tu semana pasada · Cambiar".
6. **Editar la encuesta a mitad de semana:** regenera solo los días **desde hoy** (hoy solo si no hay sesión iniciada). Días pasados y sesiones registradas no cambian. Las ediciones manuales de días futuros se reemplazan (toast con "Deshacer").

### 6.4 Ver y editar el plan (modo híbrido)
1. Plan → tocar un día → Editor.
2. **⇄ Cambiar:** hoja con alternativas del mismo patrón (respetando equipo y molestias; las de estrés medio muestran ⚠). Además pestaña "Favoritos" y "Todos".
3. **✕ Quitar** (con deshacer). **≡ Reordenar** arrastrando.
4. **＋ Ejercicio:** buscador de la biblioteca + favoritos + "Crear personalizado" (nombre, patrón por chip, equipo por chip, músculo principal por chip, tipo de carga por chip).
5. **☆ Favorito:** marcar un ejercicio como favorito le da prioridad en futuras semanas para su patrón.
6. **＋ Bloque cardio:** tipo (Caminata, Trote, Bici, Elíptica, Remo, Cuerda, HIIT) · tiempo (10/15/20/30/45 min) · intensidad (Suave/Moderada/Intensa) · distancia opcional (stepper km). Se puede quitar.
7. **Mover día:** chips con los días de la semana a partir de hoy; si el destino tiene descanso se mueve, si tiene sesión se intercambian. No se puede mover a un día pasado ni a uno con deporte.
8. Todo cambio se guarda al instante.

### 6.5 Entreno de fuerza
```mermaid
flowchart TD
  A["Hoy → EMPEZAR"] --> B["Sesión activa: cronómetro total corre"]
  B --> C{"Serie"}
  C -->|"✓ con campos vacíos"| D["Acepta valores ghost"]
  C -->|"Editar con steppers y ✓"| D
  D --> E["Inicia descanso automático"]
  E --> F{"¿PR?"}
  F -->|"Sí"| G["Medalla 🏅 + vibración"]
  F -->|"No"| C
  G --> C
  B --> H["Terminar"]
  H --> I["¿Cómo estuvo? Suave/Normal/Intensa"]
  I --> J["Foto y nota opcionales"]
  J --> K["Resumen → push a la pareja"]
```
1. Hoy → **EMPEZAR** crea la sesión (o la retoma si ya existe una sin terminar del mismo día).
2. Cada ejercicio muestra filas = series planificadas. Campos con ghost text de la última vez.
3. **✓** con campos vacíos acepta el ghost (1 toque). Si no hay historial, usa el peso sugerido o pide el valor (stepper).
4. **⧉ Duplicar serie** añade una fila copiando la serie anterior ya hecha.
5. **W** marca la serie como calentamiento (no cuenta para volumen ni PR).
6. Al marcar ✓ arranca el **descanso** con el tiempo prescrito del ejercicio (sección 9.4).
7. Se pueden agregar/cambiar ejercicios desde la sesión (mismo selector que el editor).
8. **Terminar** → selector "¿Cómo estuvo?" (pre-seleccionado "Normal") → foto y nota opcionales → resumen.
9. Si hay ejercicios sin completar, "Terminar" muestra "Te faltan N series · Terminar igual / Seguir" (único diálogo del flujo).
10. **Sesión olvidada abierta:** a las 3 h de inactividad se cierra sola; duración = `series completadas × 2.5 min` (tope 150 min), esfuerzo "Normal".
11. **Entreno libre** (desde ＋): sesión vacía donde se agregan ejercicios.
12. **Versión ligera** (botón en Hoy): misma sesión con −1 serie en cada ejercicio (mínimo 2) y reps en el rango alto. Se sugiere cuando el check-in de hoy tiene `Cuerpo = Muy cansado` o (`Energía = Baja` y `Sueño = <6h`).

### 6.6 Check-in deportivo y cardio
- **Deporte/clase:** desde la tarjeta de Hoy (deporte pre-seleccionado) o desde ＋. Duración (chips 30/45/60/90/120 o stepper de 5 min; pre-seleccionada la última del mismo deporte) → esfuerzo (chips Suave=3, Medio=6, Duro=9, o slider 1–10) → Guardar. Muestra kcal estimadas en vivo.
- **Cardio suelto:** tipo → tiempo → intensidad → distancia opcional → Guardar.
- Ambos admiten nota opcional y aparecen en el feed de la pareja.

### 6.7 Check-in diario
- Tarjeta en Hoy, cada fila se guarda al tocar (sin botón "guardar"). Indicador de progreso ●●●○○.
- Agua: cada toque suma; mantener pulsado o "Deshacer" resta el último.
- Editable el día de hoy y el de ayer. Nota opcional detrás del icono ✎.

### 6.8 Pesaje y medidas
- Recordatorio en Hoy los **lunes** si no hay pesaje en los últimos 7 días: tarjeta "¿Pesaje semanal?" con [Igual que la última] [Registrar].
- Stepper pre-rellenado con el último valor (±0.1 kg / ±0.2 lb; mantener pulsado acelera).
- "＋ Medidas" (opcional, recordatorio mensual): cintura, cadera, brazo, muslo; steppers pre-rellenados (cm si usa kg, in si usa lb).

### 6.9 Usar comodín
1. Desde la tarjeta de Hoy (🛋️ Off) o ＋ → "Usar comodín".
2. Elegir día: `Hoy` o `Ayer` (solo días planificados sin actividad).
3. Al guardarlo, la racha personal incluye la fecha de inmediato. Se muestran el saldo y la opción de deshacer. Aparece en el feed sin enviar una notificación.

### 6.10 Día juntos
1. Al generarse/actualizarse cualquiera de los dos planes se recalcula la sugerencia (sección 7.10).
2. Tarjeta en Plan y en Hoy: "💞 Ambos pueden el sábado. [Entrenar juntos] [Ahora no]".
3. Quien acepta primero mueve (si hace falta) su sesión a ese día; la pareja recibe la tarjeta "Sofi quiere entrenar contigo el sábado 💞 [¡Va!] [Ahora no]".
4. Con ambos aceptados, el día queda marcado 💞 en los dos planes. "Ahora no" oculta la sugerencia esa semana.

### 6.11 Metas en equipo
1. Pareja → Metas → ＋.
2. Métrica (chips, sección 14.6) → objetivo (stepper) → período (`Esta semana` / `Este mes` / `Fechas`) → premio (chips de sugerencias o texto opcional) → Crear.
3. Activa al instante para ambos (máximo 3 activas). Cualquiera puede archivarla.
4. Al completarse: confeti + push a ambos + "Premio desbloqueado". Botón "Marcar premio como canjeado ✅".

### 6.12 Notificaciones al terminar
- Al guardar resumen de sesión, check-in deportivo o cardio ≥ 15 min, la pareja recibe push (si lo tiene activado y no está en horas silenciosas) y el evento entra al feed.

---

## 7. Reglas de negocio del generador semanal

El generador es una **función pura y determinista**: mismas entradas → mismo plan. Esto es obligatorio para poder probarlo (Fase 3).

### 7.1 Entradas
- Encuesta del usuario `E` (días, equipo, duración, deportes con sus días, enfoque, molestias).
- Disponibilidad de la pareja `Ep` (días disponibles y días con deporte), si ya existe para esa semana.
- Biblioteca de ejercicios + ejercicios personalizados del usuario.
- Favoritos del usuario por patrón.
- Plan de la semana anterior (para continuidad de ejercicios).
- Historial de series (para peso sugerido).
- Preferencia "Agregar cardio a mis planes" (por defecto: apagada).

### 7.2 Paso 1 — Días de deporte
`Ddep` = todos los días con algún deporte/clase asignado (estén o no en "disponibles"). Esos días se marcan como **deporte** y nunca llevan sesión de fuerza.

### 7.3 Paso 2 — Candidatos
`C = Disponibles − Ddep`.

### 7.4 Paso 3 — Número de sesiones de fuerza `N`

Tope por enfoque:

| Enfoque | Tope |
|---|---|
| Fuerza | 4 |
| Hipertrofia | 5 |
| Mantenerme | 4 |
| Ligera | 3 |

`N = min(tope_enfoque, |C|, 6 − |Ddep|)`, con `N ≥ 0` (siempre queda al menos 1 día sin actividad planificada en la semana).

**Ajuste por carga deportiva.** Impacto por ocurrencia de deporte: `Alto = 2`, `Moderado = 1`, `Bajo = 0.5`. Valores de fábrica: Fut = Alto, Volley = Alto, Cardio = Moderado, Clase = Moderado. `impacto_semanal = Σ impacto de cada día de deporte`.
- Si `impacto_semanal ≥ 4` → `N = min(N, 3)`.
- Si `impacto_semanal ≥ 6` → `N = min(N, 2)`.

Si `N = 0`, el plan solo contiene deportes y descansos, con el mensaje "Esta semana tus deportes son tu entreno 💪".

### 7.5 Paso 4 — Split según `N`

| N | Secuencia de plantillas |
|---|---|
| 1 | FB-A |
| 2 | FB-A, FB-B |
| 3 | FB-A, FB-B, FB-C |
| 4 | TORSO-A, PIERNA-A, TORSO-B, PIERNA-B |
| 5 | TORSO-A, PIERNA-A, EMPUJE, TIRÓN, PIERNA-B |

Carga de pierna por plantilla: PIERNA-A/B = **alta**; FB-A/B/C = **media**; TORSO, EMPUJE, TIRÓN = **ninguna**.

### 7.6 Paso 5 — Asignación de días

1. Enumerar todas las combinaciones de `N` días dentro de `C` (máximo C(7,5) = 21).
2. Para cada combinación, probar cada **rotación cíclica** de la secuencia del split (N rotaciones), asignando plantillas a los días en orden cronológico.
3. Puntuar (mayor es mejor):

| Regla | Puntos |
|---|---|
| Cada par de días de fuerza consecutivos | −3 |
| Cada tramo de 3 o más días de fuerza seguidos (adicional) | −4 |
| Sesión de pierna **alta** el día anterior o posterior a un deporte de impacto Alto | −6 |
| Sesión de pierna **media** el día anterior o posterior a un deporte de impacto Alto | −2 |
| Sesión de pierna alta adyacente a otra sesión con carga de pierna (alta o media) | −2 |
| Día de fuerza que coincide con un día disponible de la pareja sin deporte (solo si existe `Ep`) | +2 |

4. Desempate: (a) combinación con días más tempranos en la semana (comparación lexicográfica L<M<X<J<V<S<D), (b) rotación con índice menor.
5. Días de `C` no elegidos y días no disponibles → **descanso**.

### 7.7 Paso 6 — Llenado de slots

**Número de ejercicios `K` por duración:**

| Duración | K inicial | Minutos objetivo |
|---|---|---|
| 30 | 4 | 30 |
| 45 | 5 | 45 |
| 60 | 6 | 60 |
| +60 | 7 | 75 |

Se toman los primeros `K` slots de la plantilla:

| Plantilla | Slots en orden (★ = principal) |
|---|---|
| FB-A | rodilla★, empuje_h★, tiron_h, cadera, empuje_v, core, biceps |
| FB-B | cadera★, empuje_v★, tiron_v, rodilla, empuje_h, core, triceps |
| FB-C | rodilla★, tiron_v★, empuje_h, cadera, hombro_acc, core, gemelos |
| TORSO-A | empuje_h★, tiron_h★, empuje_v, tiron_v, hombro_acc, biceps, triceps |
| TORSO-B | tiron_v★, empuje_v★, tiron_h, empuje_h, hombro_acc, triceps, biceps |
| PIERNA-A | rodilla★, cadera★, rodilla, cadera, gemelos, core, core |
| PIERNA-B | cadera★, rodilla★, cadera, rodilla, core, gemelos, core |
| EMPUJE | empuje_h★, empuje_v★, empuje_h, hombro_acc, triceps, core, hombro_acc |
| TIRÓN | tiron_v★, tiron_h★, tiron_v, hombro_acc, biceps, core, tiron_h |

**Tipo de slot:** ★ = *principal*; slots de `rodilla`, `cadera`, `empuje_h`, `empuje_v`, `tiron_h`, `tiron_v` sin ★ = *secundario*; `hombro_acc`, `biceps`, `triceps`, `gemelos`, `core` = *accesorio*.

**Candidatos de un slot:** ejercicios del patrón que cumplan:
1. **Equipo:** nivel del ejercicio ≤ nivel del usuario, con orden `Casa sin equipo < Mancuernas/ligas < Gym completo`.
2. **Molestias:** se **excluyen** los ejercicios con estrés **Alto (A)** en cualquier zona marcada.
3. **No repetir** un ejercicio dentro de la misma sesión (regla dura) ni dentro de la misma semana (regla blanda: solo se repite si no hay otra opción).

**Orden de prioridad de candidatos:**
1. Favorito del usuario para ese patrón (incluye personalizados marcados como favoritos).
2. El ejercicio que ocupó la **misma plantilla y el mismo slot** la semana anterior (continuidad para progresar).
3. Ejercicios sin estrés **Medio (M)** en zonas marcadas antes que los que sí lo tienen.
4. Orden curado por nivel de equipo (sección 8.2).

**Respaldo si no hay candidatos** (se sigue la cadena hasta encontrar uno; si se agota, se usa `core`; si tampoco, el slot se elimina):

| Patrón | Cadena de respaldo |
|---|---|
| rodilla | cadera → core |
| cadera | rodilla → core |
| empuje_h | empuje_v → triceps → core |
| empuje_v | hombro_acc → empuje_h → core |
| tiron_h | tiron_v → hombro_acc → core |
| tiron_v | tiron_h → hombro_acc → core |
| hombro_acc | tiron_h → core |
| biceps | tiron_h → core |
| triceps | empuje_h → core |
| gemelos | core |
| core | (el otro ejercicio de core) |

Un ejercicio tomado por respaldo hereda el tipo de slot original.

### 7.8 Paso 7 — Prescripción (series × reps / descanso)

| Enfoque | Principal | Secundario | Accesorio | Esfuerzo guía |
|---|---|---|---|---|
| Fuerza | 4 × 4–6 / 180 s | 3 × 6–8 / 120 s | 3 × 8–12 / 75 s | Dejar 1–2 reps en reserva |
| Hipertrofia | 4 × 8–10 / 120 s | 3 × 10–12 / 90 s | 3 × 12–15 / 60 s | 1–2 reps en reserva |
| Mantenerme | 3 × 6–10 / 120 s | 3 × 8–12 / 90 s | 2 × 12–15 / 60 s | 2–3 reps en reserva |
| Ligera | 2 × 10–12 / 90 s | 2 × 12–15 / 60 s | 2 × 12–15 / 45 s | 3–4 reps en reserva |

- Ejercicios de **tiempo** (plancha): 3 × 30–45 s (Ligera: 2 × 20–30 s), descanso del tipo de slot.
- Ejercicios de **peso corporal o liga**: mismo esquema de series; reps = rango indicado (se registra solo reps).
- **Duración 30 min:** −1 serie en principales (mínimo 2).
- **impacto_semanal ≥ 4:** −1 serie en todos los ejercicios de `rodilla`, `cadera` y `gemelos` de plantillas PIERNA-A/B (mínimo 2).
- **Ejercicio con estrés Medio en una zona marcada:** usa la mitad alta del rango de reps (ej. 8–10 → 10) y muestra la nota "⚠ Rango cómodo, sin dolor".

**Ajuste por tiempo estimado:** `minutos_estimados = 5 (calentamiento) + Σ series × (45 s + descanso) / 60`. Mientras `minutos_estimados > minutos_objetivo × 1.1` y queden más de 3 ejercicios, se elimina el último slot. (El tiempo estimado se muestra como "~X min".)

### 7.9 Paso 8 — Peso sugerido y progresión simple
- Sin historial del ejercicio → sin peso sugerido (el usuario lo escribe la primera vez).
- Con historial → peso sugerido = peso de trabajo más alto de la última sesión de ese ejercicio.
- Si en la última sesión **todas** las series de trabajo alcanzaron el **tope** del rango de reps → sugerir `+incremento` del ejercicio (sección 8) y mostrar 💡 `+2.5 kg`. Para peso corporal/liga: 💡 `+1–2 reps`. Para tiempo: 💡 `+5 s`.
- Si falla el **mínimo** del rango en 2 o más series → sugerir mantener el peso (sin bajar automáticamente en el MVP).
- El peso sugerido es solo una pista: nunca se registra sin que el usuario toque ✓.

### 7.10 Paso 9 — Cardio automático (opcional)
Solo si el usuario activó "Agregar cardio a mis planes" y la duración no es 30:

| Enfoque | Bloque añadido al final |
|---|---|
| Fuerza / Hipertrofia | 10 min · Suave |
| Mantenerme | 15 min · Moderada |
| Ligera | 20 min · Moderada |

Tipo por defecto: Caminata inclinada / Trote → si hay molestia de **Rodillas**, se usa **Bici** (o Elíptica en Gym).

### 7.11 Paso 10 — Día juntos
Se calcula cuando existen ambos planes de la semana (o se actualiza alguno):
1. `coinciden` = días futuros (≥ hoy) donde ambos tienen sesión de fuerza → si no está vacío, se sugiere el primero que sea sábado o domingo; si no hay, el más cercano.
2. Si `coinciden` está vacío: `posibles` = días futuros que están en los disponibles de ambos y sin deporte para ninguno → se sugiere uno (mismo criterio), y aceptar **mueve** la sesión más cercana del usuario que acepta a ese día (intercambiando con el descanso).
3. Si ambos aceptan, el día queda marcado 💞. Una **"sesión juntos"** cuenta cuando ambos completan una sesión en un día marcado 💞.
4. Que la pareja conteste o cambie su encuesta **nunca** modifica el plan del otro sin su aceptación.

### 7.12 Ejemplo de referencia (sirve como caso de prueba)
Encuesta: disponibles L, M, X, V, S · Gym completo · 60 min · Fut el M · Hipertrofia · Ninguna. Sin pareja.
- `Ddep = {M}`; `C = {L, X, V, S}`; tope 5; `6 − 1 = 5`; `impacto = 2` → `N = 4`.
- Split: TORSO-A, PIERNA-A, TORSO-B, PIERNA-B.
- La única combinación posible es {L, X, V, S}; las rotaciones evitan pierna alta en L o X (adyacentes al Fut del M). Resultado esperado: **L TORSO-A · M Fut · X TORSO-B · V PIERNA-A · S PIERNA-B** con desempate determinista según la tabla de puntos (la Fase 3 fijará la salida exacta calculada).

---

## 8. Biblioteca curada de ejercicios

### 8.1 Catálogo (35 ejercicios clásicos)

Leyenda — **Nivel de equipo mínimo:** `Casa` (sin equipo), `ML` (mancuernas/ligas), `Gym`. **Carga:** `ext` (peso externo), `corp` (peso corporal, se registran reps; peso extra opcional), `liga` (solo reps), `tiempo` (segundos). **Estrés:** zona y nivel `A` (alto → se excluye) o `M` (medio → se permite con aviso). Zonas: Rod = rodillas, EB = espalda baja, Hom = hombros, Muñ = muñecas.

| # | Ejercicio | Patrón | Músculo principal / secundarios | Equipo mín. | Carga | Estrés | Incremento |
|---|---|---|---|---|---|---|---|
| 1 | Sentadilla con barra | rodilla | Cuádriceps / Glúteos, Core | Gym | ext | Rod M, EB A | 2.5 kg / 5 lb |
| 2 | Sentadilla goblet | rodilla | Cuádriceps / Glúteos | ML | ext | Rod M | 2 kg / 5 lb |
| 3 | Prensa de pierna | rodilla | Cuádriceps / Glúteos | Gym | ext | Rod M, EB M | 5 kg / 10 lb |
| 4 | Sentadilla con peso corporal | rodilla | Cuádriceps / Glúteos | Casa | corp | Rod M | +reps |
| 5 | Zancada (desplante) | rodilla | Cuádriceps / Glúteos | Casa | corp | Rod A | 2 kg / +reps |
| 6 | Sentadilla búlgara | rodilla | Cuádriceps / Glúteos | Casa | corp | Rod A | 2 kg / +reps |
| 7 | Peso muerto convencional | cadera | Glúteos y femorales / Espalda, Core | Gym | ext | EB A | 2.5 kg / 5 lb |
| 8 | Peso muerto rumano | cadera | Glúteos y femorales / Espalda | ML | ext | EB M | 2.5 kg / 5 lb |
| 9 | Hip thrust | cadera | Glúteos y femorales | ML | ext | — | 2.5 kg / 5 lb |
| 10 | Puente de glúteo | cadera | Glúteos y femorales | Casa | corp | — | +reps |
| 11 | Curl femoral en máquina | cadera | Glúteos y femorales | Gym | ext | — | 2.5 kg / 5 lb |
| 12 | Peso muerto rumano a una pierna | cadera | Glúteos y femorales / Core | Casa | corp | EB M | 2 kg / +reps |
| 13 | Press de banca con barra | empuje_h | Pecho / Tríceps, Hombros | Gym | ext | Hom M, Muñ M | 2.5 kg / 5 lb |
| 14 | Press con mancuernas (banco o suelo) | empuje_h | Pecho / Tríceps, Hombros | ML | ext | Hom M | 2 kg / 5 lb |
| 15 | Press de pecho en máquina | empuje_h | Pecho / Tríceps | Gym | ext | — | 2.5 kg / 5 lb |
| 16 | Lagartijas (con variante inclinada) | empuje_h | Pecho / Tríceps, Hombros, Core | Casa | corp | Muñ A, Hom M | +reps |
| 17 | Press militar con barra | empuje_v | Hombros / Tríceps, Core | Gym | ext | Hom A, EB M | 2.5 kg / 5 lb |
| 18 | Press de hombro con mancuernas | empuje_v | Hombros / Tríceps | ML | ext | Hom A | 2 kg / 5 lb |
| 19 | Pike push-up | empuje_v | Hombros / Tríceps | Casa | corp | Hom A, Muñ A | +reps |
| 20 | Remo con barra | tiron_h | Espalda / Bíceps | Gym | ext | EB A | 2.5 kg / 5 lb |
| 21 | Remo con mancuerna a una mano | tiron_h | Espalda / Bíceps | ML | ext | — | 2 kg / 5 lb |
| 22 | Remo sentado en polea | tiron_h | Espalda / Bíceps | Gym | ext | — | 2.5 kg / 5 lb |
| 23 | Remo con liga | tiron_h | Espalda / Bíceps | ML | liga | — | +reps |
| 24 | Remo invertido (barra baja o mesa firme) | tiron_h | Espalda / Bíceps, Core | Casa | corp | — | +reps |
| 25 | Dominadas (o asistidas) | tiron_v | Espalda / Bíceps | Gym | corp | Hom M | +reps |
| 26 | Jalón al pecho en polea | tiron_v | Espalda / Bíceps | Gym | ext | — | 2.5 kg / 5 lb |
| 27 | Jalón con liga | tiron_v | Espalda / Bíceps | ML | liga | — | +reps |
| 28 | Elevaciones laterales | hombro_acc | Hombros | ML | ext | Hom M | 1 kg / 2.5 lb |
| 29 | Face pull (polea o liga) | hombro_acc | Hombros / Espalda | ML | ext | — | 2.5 kg / 5 lb |
| 30 | Y-T-W boca abajo en el suelo | hombro_acc | Hombros / Espalda | Casa | corp | — | +reps |
| 31 | Curl de bíceps (barra o mancuernas) | biceps | Bíceps | ML | ext | Muñ M | 1 kg / 2.5 lb |
| 32 | Extensión de tríceps (polea, mancuerna o liga) | triceps | Tríceps | ML | ext | — | 1 kg / 2.5 lb |
| 33 | Elevación de talones | gemelos | Gemelos | Casa | corp | — | +reps |
| 34 | Plancha | core | Core / Hombros | Casa | tiempo | — | +5 s |
| 35 | Dead bug | core | Core | Casa | corp | — | +reps |

Grupos musculares usados en estadísticas: **Pecho, Espalda, Hombros, Bíceps, Tríceps, Cuádriceps, Glúteos y femorales, Gemelos, Core.**

Cada ejercicio incluye en la app: nombre, 2–3 claves técnicas cortas (texto fijo) y, en Fase 2, un GIF/ilustración.

### 8.2 Orden curado por patrón y nivel de equipo
(Se usa como último criterio de prioridad; solo se listan los ejercicios disponibles en ese nivel.)

| Patrón | Gym completo | Mancuernas/ligas | Casa sin equipo |
|---|---|---|---|
| rodilla | 1, 3, 2, 6, 5, 4 | 2, 6, 5, 4 | 4, 6, 5 |
| cadera | 8, 9, 7, 11, 12, 10 | 8, 9, 12, 10 | 10, 12 |
| empuje_h | 13, 14, 15, 16 | 14, 16 | 16 |
| empuje_v | 18, 17, 19 | 18, 19 | 19 |
| tiron_h | 22, 21, 20, 23, 24 | 21, 23, 24 | 24 |
| tiron_v | 26, 25, 27 | 27 | — (respaldo) |
| hombro_acc | 28, 29, 30 | 28, 29, 30 | 30 |
| biceps | 31 | 31 | — (respaldo) |
| triceps | 32 | 32 | — (respaldo) |
| gemelos | 33 | 33 | 33 |
| core | 34, 35 | 34, 35 | 34, 35 |

### 8.3 Ejercicios personalizados y favoritos
- Personalizado = nombre (texto) + patrón + equipo mínimo + músculo principal (+ secundarios opcionales) + tipo de carga + incremento (chips 1 / 2 / 2.5 / 5 kg o lb). Sin estrés por defecto; opcionalmente chips de zonas a evitar.
- Los personalizados son del usuario que los crea (la pareja los ve en el feed cuando se usan, pero no aparecen en su biblioteca).
- Favorito: por ejercicio; tiene prioridad 1 en su patrón.

---

## 9. Reglas de registro de entrenos

### 9.1 Unidades
- Se guarda siempre en **kg** con 3 decimales, más la unidad en que se capturó.
- Conversión: `lb = kg × 2.20462`.
- Redondeo al mostrar: kg a 0.5; lb a 1. Si el valor capturado y la unidad de visualización coinciden, se muestra el valor capturado exacto (sin errores de ida y vuelta).
- Steppers: ±2.5 kg o ±5 lb por defecto (o el incremento del ejercicio).
- Cada usuario ve los pesos de su pareja convertidos a **su propia** unidad.
- En ejercicios unilaterales, la cantidad es **por pierna**, **por brazo** o **por lado**. Para `3 × 10 por pierna`, haz 10 con cada pierna y marca una sola serie con 10, no 20. Repite hasta completar las 3 series. No se duplican series, volumen ni récords.
- En la plancha lateral el cronómetro guía dos intervalos con una pausa para cambiar de lado. Solo al terminar el segundo guarda una serie e inicia el descanso. Si haces 30 s y 24 s, registra 24 s por lado, el tiempo que mantuviste en ambos.

### 9.2 Ghost text
- Para la serie *i* del ejercicio *E*: valores de la serie *i* de trabajo de la **última sesión completada** en la que se hizo *E*. Si esa sesión tuvo menos series, se usa su última serie.
- Si hay peso sugerido por progresión (7.9), el ghost muestra el peso sugerido y las reps de la última vez.
- ✓ con campos vacíos = registra exactamente los valores ghost.
- Sin historial y sin sugerencia → campo vacío; ✓ deshabilitado hasta capturar valores.

### 9.3 Duplicar serie
Añade una fila al final del ejercicio con los valores de la última serie marcada ✓ (no se marca como hecha; requiere ✓).

### 9.4 Cronómetro de descanso
- Arranca al marcar ✓ una serie de trabajo con el descanso prescrito del ejercicio (sección 7.8; ejercicios añadidos manualmente usan el descanso del tipo de slot "secundario" del enfoque).
- Barra fija inferior: tiempo restante, `−15 s`, `+15 s`, `Saltar`.
- Basado en marca de tiempo (sobrevive a bloquear pantalla o recargar).
- Al terminar: vibración (si el dispositivo lo permite) + sonido corto + barra parpadea.
- Marcar la siguiente serie reinicia el cronómetro.

### 9.5 Resistencia durante el entreno
- Cada serie marcada se guarda localmente al instante y se sincroniza con el servidor; si no hay conexión, queda en cola y se reintenta.
- Cerrar la app y volver retoma la sesión exactamente donde estaba.

### 9.6 Volumen
`volumen_ejercicio_sesión = Σ (peso × reps)` de series de trabajo completadas (sin calentamiento). Para `corp` y `liga`: volumen = Σ reps (si hay peso extra en `corp`, se usa peso extra × reps). `tiempo`: volumen = Σ segundos. Volumen de sesión = suma de los ejercicios con carga `ext`.

### 9.7 1RM estimado (Epley)
- `e1RM = peso × (1 + reps / 30)` para `2 ≤ reps ≤ 12`.
- `reps = 1` → `e1RM = peso`.
- `reps > 12` → no se calcula (no confiable).
- Solo para ejercicios `ext` y series de trabajo.
- e1RM del ejercicio en una sesión = máximo e1RM de sus series.

### 9.8 Medallas de PR
Se evalúan al marcar cada serie (medalla en vivo) y se confirman al terminar la sesión:

| PR | Aplica a | Condición |
|---|---|---|
| 🏋️ Peso máximo | ext | peso de la serie > mayor peso histórico del ejercicio (cualquier número de reps ≥ 1) |
| 📈 1RM estimado | ext | e1RM de la serie > mejor e1RM histórico |
| 📦 Volumen | ext, corp, liga | volumen del ejercicio en la sesión > mejor volumen histórico en una sesión |
| 🔁 Reps | corp, liga | reps de la serie > máximo histórico de reps en una serie |
| ⏱️ Tiempo | tiempo | segundos de la serie > máximo histórico |

- Máximo **una medalla por tipo, por ejercicio, por sesión** (la mejor).
- La **primera vez** que se hace un ejercicio no hay PR: se muestra "🆕 Primera marca".
- Series de calentamiento nunca generan PR.
- Si el usuario edita o borra una serie, los PRs de esa sesión se recalculan.

---

## 10. Cálculo de calorías (MET)

> Todas las calorías son **estimaciones orientativas**, se muestran con "≈" y redondeadas a múltiplos de 5. Texto fijo en la pantalla de ayuda: "Estimación basada en valores MET; no es una medición médica".

### 10.1 Fórmula
`kcal = MET × peso_corporal_kg × (minutos / 60)`

- `peso_corporal_kg` = último pesaje registrado **en o antes** de la fecha de la actividad; si no hay, el peso del perfil; si tampoco, se pide una vez con un stepper (no se calcula hasta tenerlo).
- El cálculo usa el peso aunque esté marcado como privado: las **kcal quemadas** se comparten (son parte del entreno), pero el peso nunca se expone. *(Ver sección 13.4 sobre inferencia.)*

### 10.2 Pesas
- `minutos` = duración real de la sesión (inicio → terminar, sin pausas), tope 180, **menos** los minutos de bloques de cardio de esa sesión (que se calculan aparte).
- MET según "¿Cómo estuvo?":

| Respuesta | MET |
|---|---|
| Suave | 3.5 |
| Normal | 5.0 |
| Intensa | 6.0 |

### 10.3 Cardio
MET por tipo e intensidad:

| Tipo | Suave | Moderada | Intensa |
|---|---|---|---|
| Caminata | 3.0 | 3.5 | 5.0 |
| Trote / correr | 7.0 | 8.3 | 10.5 |
| Bici (fija o exterior) | 5.5 | 7.0 | 10.0 |
| Elíptica | 4.5 | 5.0 | 7.0 |
| Remo (máquina) | 4.8 | 7.0 | 8.5 |
| Cuerda | 8.8 | 11.8 | 12.3 |
| HIIT | 6.0 | 8.0 | 10.0 |

**Si hay distancia y tiempo en Caminata o Trote**, se usa la velocidad `v = km / horas` en lugar de la intensidad:

| Caminata | MET | Trote / correr | MET |
|---|---|---|---|
| v < 4 km/h | 2.8 | v < 8 km/h | 7.0 |
| 4 ≤ v < 5.5 | 3.5 | 8 ≤ v < 9.6 | 8.3 |
| 5.5 ≤ v < 6.5 | 4.3 | 9.6 ≤ v < 11 | 9.8 |
| v ≥ 6.5 | 5.0 | 11 ≤ v < 12.8 | 11.0 |
| | | v ≥ 12.8 | 11.8 |

### 10.4 Deportes y clases
MET interpolado según esfuerzo `e` (1–10):
`MET = MET_min + (MET_max − MET_min) × (e − 1) / 9`

| Deporte | MET_min (e=1) | MET_max (e=10) |
|---|---|---|
| Fut | 5.0 | 10.0 |
| Volley | 3.0 | 8.0 |
| Cardio (clase/actividad fija) | 4.0 | 10.0 |
| Clase (spinning, funcional, baile, yoga…) | 3.0 | 8.5 |
| Personalizado impacto Alto | 5.0 | 10.0 |
| Personalizado impacto Moderado | 4.0 | 8.0 |
| Personalizado impacto Bajo | 2.5 | 5.0 |

Chips rápidos: Suave = 3, Medio = 6, Duro = 9.

**Ejemplo:** Fut 60 min, esfuerzo Medio (6), 75 kg → `MET = 5 + 5 × 5/9 = 7.78` → `7.78 × 75 × 1 = 583` → **≈ 585 kcal**.

### 10.5 Categorías para estadísticas
- **Pesas:** sesiones de fuerza (sin sus bloques de cardio).
- **Cardio:** bloques de cardio + cardio suelto + check-ins del deporte "Cardio".
- **Deportes y clases:** Fut, Volley, Clase y personalizados.

### 10.6 Calorías consumidas (orientativo, opcional)
- Solo si el usuario configuró una **meta calórica** (stepper 1.200–4.000, paso 50).
- Preset diario de comida → `kcal_consumidas ≈ meta × factor`: Ligero = 0.85, En meta = 1.00, Extra = 1.20.
- Balance diario mostrado (solo al dueño o según privacidad): `consumidas − (quemadas por actividad)`, con la etiqueta "orientativo".

---

## 11. Check-in diario, peso corporal y medidas

| Campo | Opciones | Tipo |
|---|---|---|
| Energía | Baja / Normal / A tope | única |
| Sueño | <6h / 6-7h / 7-8h / +8h | única |
| Estado del cuerpo | Fresco / Cargado / Muy cansado | única |
| Agua | +250 ml / +500 ml (acumulable, deshacer) | contador |
| Comida | Ligero / En meta / Extra | única |
| Nota | texto libre opcional | secundaria |

- Un registro por usuario por día; editable hoy y ayer.
- Meta de agua por defecto 2.000 ml (stepper 1.000–4.000, paso 250). Al llegar a la meta: animación 💧.
- **Sugerencia de versión ligera** (6.5 punto 12) si `Cuerpo = Muy cansado`, o `Energía = Baja` y `Sueño = <6h`. Además ofrece "🛋️ Usar comodín".
- **Peso corporal:** registros con fecha; uno por día (el último del día prevalece). Gráfica de tendencia con media móvil de 7 registros.
- **Medidas** (opcionales): cintura, cadera, brazo, muslo.

---

## 12. Rachas y comodines

### 12.1 Estado de cada día por usuario
Se calcula al consultar (no requiere tareas programadas), con la zona horaria de la pareja:

| Estado | Condición | Efecto en racha |
|---|---|---|
| **activo** | Sesión de fuerza cerrada con ≥ 1 serie de trabajo, un registro deportivo ≥ 15 min o cardio acumulado en la fecha ≥ 15 min | +1 |
| **comodín** | Día de fuerza o deporte cubierto con un comodín | +1 al usarlo |
| **descanso visitado** | El plan indica descanso y la persona abre la app ese día | +1 al entrar |
| **descanso** | Descanso sin visita o fecha sin plan, sin actividad suficiente | neutro |
| **pendiente** | Hoy, planificado, aún sin actividad | neutro (todavía no rompe) |
| **fallado** | Día planificado ya terminado, sin actividad y sin comodín | rompe la racha |

- La actividad suficiente cuenta incluso fuera del plan. Se suman los minutos de cardio en bloques, registros sueltos y deportes de categoría cardio. En los demás deportes se exige un registro de al menos 15 minutos, no la suma de varios cortos.
- "Planificado" = el plan vigente de ese día tenía sesión de fuerza o deporte. Mover una sesión antes de que llegue el día cambia lo planificado (no consume comodín).
- Un plan autogenerado también cuenta (6.3 punto 5). Si no hay plan, abrir la app no equivale a visitar un descanso programado.

### 12.2 Racha individual
Cada fecha suma como máximo una vez: por actividad, comodín o descanso visitado. Cualquiera puede iniciar la racha desde cero. Los días neutros no suman ni rompen la racha; un día fallado la reinicia. La mejor racha es el máximo histórico, aunque la actual sea menor.

### 12.3 Racha compartida 💞
Suma una vez cuando **ambos** han sumado en su racha personal para la **misma fecha**. Pueden cumplir de formas distintas. Si alguien sigue pendiente o no ha visitado su descanso, la compartida espera. Un día fallado por cualquiera la reinicia.

- Si usas un comodín y a tu pareja le toca entrenar, tu racha sube de inmediato. La compartida sube cuando tu pareja entrena o usa su comodín.
- Si ambos descansan, al entrar la primera persona solo sube su racha. Al entrar la segunda suben la suya y la compartida. Abrir la app otra vez no suma más.

Estadísticas adicionales: **días juntos** (ambos activos el mismo día) y **sesiones juntos** (7.11).

### 12.4 Comodines
- **2 comodines por mes calendario** por usuario (configurable 0–4 a nivel pareja, igual para ambos). No se acumulan; se reinician el día 1.
- Se pueden usar en un día **planificado** sin actividad: **hoy** o **ayer** (ventana hasta las 23:59 del día siguiente).
- No se puede usar en un día ya activo ni en un descanso. Si la fecha pasa a ser activa (p. ej., 10 min de bici y luego 5 min de deporte de categoría cardio), se **devuelve** el comodín. La racha sigue contando esa fecha una sola vez y ahora suma un día activo.
- Tanto al devolverlo como al deshacerlo se retira la publicación del comodín.

### 12.5 Logros de racha
Medallas al alcanzar 7, 30, 100 y 365 (individual y compartida).

---

## 13. Lógica de privacidad

### 13.1 Siempre compartido (sin switch)
- Planes semanales, sesiones de fuerza (ejercicios, series, pesos levantados), notas de sesión, fotos de check-in, PRs y medallas.
- Deportes, cardio, minutos activos y **kcal quemadas**.
- Rachas, comodines usados, metas en equipo, reacciones, mensajes, empujones.
- Datos de perfil: nombre, avatar, color, unidad.

### 13.2 Switches por usuario

| Switch | Qué protege | Por defecto |
|---|---|---|
| Peso corporal y medidas | Pesajes, medidas, peso del perfil | **Privado** |
| Alimentación | Presets de comida, meta calórica, kcal consumidas, balance | **Privado** |
| Notas de salud y molestias | Nota del check-in diario y molestias de la encuesta | **Privado** |
| Bienestar diario | Energía, sueño, estado del cuerpo, agua | **Compartido** |

### 13.3 Reglas
1. Lo privado **no se envía al dispositivo de la pareja** en ninguna forma: ni valores, ni agregados, ni conteos. La protección debe aplicarse en el servidor/base de datos (la Fase 2 la implementa con RLS); ocultarlo solo en la interfaz no es aceptable.
2. Cada persona decide qué comparte. Si el permiso está desactivado, la pareja solo ve "🔒 Privado", sin saber si hay registros. Si está activado, ve el valor o "Sin registro". Hoy muestra el check-in diario; Pareja añade el último peso, medidas, meta calórica y molestias de la semana según los permisos.
3. Cambiar un switch es **retroactivo**: compartir expone también el historial; volver a privado lo oculta todo de nuevo, al instante.
4. Las **metas en equipo solo pueden usar métricas siempre compartidas** (14.6), para que ninguna meta filtre datos privados.
5. Las molestias de la encuesta, si son privadas, siguen afectando al plan del dueño (el plan es visible, pero sin indicar la causa: la pareja ve los ejercicios, no la etiqueta "por molestia de rodillas").
6. El texto de las notificaciones push nunca incluye datos privados.
7. Las fotos se guardan en almacenamiento privado accesible solo por los 2 miembros de la pareja; al subirlas se recomprimen en el dispositivo (máx. 1600 px, JPEG) eliminando metadatos EXIF (ubicación).

### 13.4 Inferencia conocida y aceptada
Las kcal quemadas dependen del peso corporal, por lo que alguien muy motivado podría estimar el peso de su pareja. Se acepta en el MVP (las kcal son orientativas y redondeadas a 5). *Se pide confirmación en la sección 19.*

---

## 14. Motivación en pareja

### 14.1 Colores y avatar por usuario
Cada usuario tiene color de acento y avatar emoji. La interfaz se tiñe con el color del usuario que la usa; todo lo de la pareja aparece con el color de la pareja. La racha compartida usa un degradado de ambos colores.

### 14.2 Reacciones personalizadas
- Cada usuario configura **6 reacciones** (emoji + etiqueta opcional de hasta 12 caracteres). Por defecto: 🔥 💪 😍 👏 🫶 🐐.
- Cada persona puede tener **una reacción por publicación**, propia o de su pareja. Tocar otro emoji sustituye el anterior; repetirlo elimina la reacción propia.
- Ambos ven quién reaccionó y con qué emoji, aunque tengan menús distintos. Dos publicaciones sobre la misma meta tienen reacciones independientes.
- Solo se notifica al autor cuando su pareja añade o cambia una reacción (máximo 1 push por publicación cada 10 min). Reaccionar a una publicación propia o quitar una reacción no envía push.

### 14.3 Mensajes motivacionales dinámicos
En la cabecera de Hoy se muestra un mensaje según el **contexto** actual:

| Contexto | Cuándo |
|---|---|
| `dia_entreno_pendiente` | Hoy toca entrenar y aún no se ha hecho |
| `pareja_ya_entreno` | La pareja ya está activa hoy y yo no |
| `ambos_entrenaron` | Los dos activos hoy |
| `racha_en_riesgo` | Hoy planificado, sin actividad, después de las 18:00 |
| `despues_de_pr` | Tuve un PR en las últimas 24 h |
| `regreso` | 3 o más días sin actividad |
| `dia_descanso` | Hoy es descanso |
| `comodin_usado` | Usé comodín hoy |
| `meta_cerca` | Una meta en equipo está al ≥ 80% |

**Prioridad de selección:** (1) mensaje escrito por la pareja para ese contexto (o para "Cualquiera") que no se haya mostrado en los últimos 7 días; (2) plantilla del sistema del contexto. Se elige uno por día y contexto (estable al recargar).

**Mensajes propios:** en Ajustes, cada usuario escribe hasta 20 mensajes para su pareja, cada uno con un chip de contexto (por defecto "Cualquiera"). Variables disponibles: `{pareja}`, `{yo}`, `{racha}`, `{racha_juntos}`.

**Plantillas del sistema (mínimo):**
- `dia_entreno_pendiente`: "Hoy toca {sesion}. {pareja} cree en ti 💪"
- `pareja_ya_entreno`: "{pareja} ya entrenó hoy. ¿Te sumas?"
- `ambos_entrenaron`: "Los dos cumplieron hoy. Equipo imparable 💞"
- `racha_en_riesgo`: "Tu racha de {racha} días te está esperando 🔥"
- `despues_de_pr`: "Nuevo récord. {pareja} ya lo vio 👀"
- `regreso`: "Volver también cuenta. Un entreno corto y listo."
- `dia_descanso`: "Descansar también es entrenar 😌"
- `comodin_usado`: "Día off merecido 🛋️ Mañana con todo."
- `meta_cerca`: "¡Ya casi! El premio está a nada 🏆"

### 14.4 Empujón 👊
- Botón en Hoy y en Pareja. Envía push con un texto aleatorio de una lista fija ("¡Vamos, hoy te toca! 💥", "Te estoy echando porras 📣", "Entrena y luego te apapacho 🫶").
- Límite: 3 por día por usuario. Deshacer disponible 5 s antes de enviar.

### 14.5 Foto al terminar
Opcional en el resumen: cámara o galería, una foto por sesión (o por deporte/cardio). Aparece en el feed y en el detalle de la sesión. El dueño puede borrarla (con confirmación).

### 14.6 Metas en equipo
- **Métricas permitidas (todas compartidas):** sesiones de fuerza completadas (suma de ambos), días activos (suma), minutos activos (suma), km de cardio (suma), sesiones juntos, alcanzar una racha compartida de X días.
- **Período:** esta semana, este mes o rango de fechas.
- **Premio:** chips de sugerencia ("Cena fuera 🍣", "Masaje 💆", "Peli y palomitas 🍿", "Escapada ✈️", "Ropa deportiva 👟", "Postre 🍰") o texto opcional.
- Barra de progreso combinada + aporte de cada uno con su color.
- Máximo 3 metas activas. Estados: activa → lograda → premio canjeado; o activa → vencida / archivada.

### 14.7 Feed de actividad
Lista cronológica en Pareja con: sesiones terminadas (nombre, duración, kcal, PRs, foto), deportes, cardio, PRs, comodines, metas creadas/logradas, logros. Nada privado aparece. Cada elemento admite reacciones.

### 14.8 Notificaciones push

| Tipo | Disparador | Ejemplo | Por defecto |
|---|---|---|---|
| Pareja terminó | Sesión terminada / deporte / cardio ≥ 15 min | "💪 Sofi terminó Pierna A · 48 min · 1 PR" | Activo |
| Reacción | Reacción a algo mío | "Sofi reaccionó 🔥 a tu Torso A" | Activo |
| Empujón | Empujón recibido | "Sofi: ¡Vamos, hoy te toca! 💥" | Activo |
| Meta lograda | Meta completada | "🏆 ¡Meta lograda! Premio: Cena fuera 🍣" | Activo |
| Encuesta semanal | Domingo 19:00 si no hay encuesta de la semana siguiente | "Tu semana en 10 segundos ⏱️" | Activo |

- Cada tipo se puede desactivar. **Horas silenciosas** por defecto 22:00–07:00: no se envía push (el evento queda en el feed).
- iOS requiere iOS 16.4+ y la app instalada en la pantalla de inicio; la app lo explica si no se cumple.

---

## 15. Estadísticas

### 15.1 Resumen (`/progreso`)
- Semana / Mes / Año muestran los últimos **7 / 30 / 365 días**, incluido hoy. Se indican las fechas exactas.
- **Días activos**: fechas distintas que cumplen la regla de 12.1. Ni un comodín ni una visita en descanso cuentan como actividad. Los minutos y las kcal sí incluyen registros cortos aunque no alcancen el umbral de día activo.
- **Planificados**: fechas con fuerza o deporte previstos dentro del mismo intervalo. No es una meta ni el denominador de una fracción: puedes entrenar fuera del plan y tener más días activos que planificados.
- Barras apiladas de las últimas 8 semanas por categoría: **Pesas / Cardio / Deportes y clases**.
- Racha individual actual y mejor, racha compartida, comodines restantes del mes.
- Comparativa con la pareja (solo métricas compartidas): días activos y minutos de la semana.

### 15.2 Fuerza (`/progreso/fuerza`)
- Lista de ejercicios hechos, ordenada por uso reciente, con mini-gráfica del e1RM (o reps/tiempo para corp/liga/tiempo).
- Detalle por ejercicio: gráficas por sesión de **peso máximo**, **e1RM** y **volumen**; mejor serie; historial de sesiones; lista de PRs con fecha.
- Se puede ver el progreso de la pareja en el mismo ejercicio (convertido a mi unidad).

### 15.3 Calendario y mapa de calor (`/progreso/calendario`)
- Cuadrícula anual tipo contribuciones (53 columnas × 7 filas, lunes arriba).
- Intensidad por minutos activos del día: 0 → vacío; 1–29 → nivel 1; 30–59 → 2; 60–89 → 3; ≥ 90 → 4.
- Días con comodín: contorno con 🛋️ al tocar. Días fallados: punto tenue.
- Selector **Yo / Pareja / Juntos**. En "Juntos", la intensidad = número de miembros activos ese día (0, 1, 2) con el degradado de ambos colores.
- Tocar un día muestra el detalle de actividades.

### 15.4 Balance muscular mensual (`/progreso/balance`)
- Series efectivas por grupo muscular en el mes: músculo principal = 1 serie; cada secundario = 0.5. Solo series de trabajo completadas.
- Barras horizontales por grupo, comparadas con el mes anterior.
- **Avisos de desbalance** (solo si hubo ≥ 8 sesiones en el mes):
  - Empuje (`empuje_h + empuje_v`) / Tirón (`tiron_h + tiron_v`) fuera de 0.67–1.5 → "Tu empuje y tirón están desbalanceados; agrega un remo extra".
  - Rodilla / Cadera fuera de 0.5–2.0 → aviso equivalente.
  - Series de pierna (`rodilla + cadera + gemelos`) < 25% del total → "Las piernas también cuentan 🦵".

### 15.5 Medallas y logros (`/progreso/medallas`)
- PRs agrupados por ejercicio.
- Logros fijos: Primer entreno, 10/50/100 sesiones, Primera sesión juntos 💞, Rachas 7/30/100/365, Primera meta en equipo lograda, Semana perfecta (todos los días planificados activos), Madrugador (sesión antes de las 7:00).

---

## 16. Sistema de diseño visual

### 16.1 Tono y personalidad
Cálido, juguetón y directo. Frases cortas, tuteo, emojis con moderación (1 por mensaje). Celebrar en grande (PRs, metas), nunca regañar.

### 16.2 Tema
**Oscuro por defecto** (cómodo en el gym), con tema claro opcional.

| Token | Oscuro | Claro |
|---|---|---|
| `bg` | `#0F1115` | `#F7F7F9` |
| `surface` | `#181B22` | `#FFFFFF` |
| `surface-2` | `#222631` | `#EFF0F4` |
| `border` | `#2E3340` | `#DADDE5` |
| `text` | `#F3F4F6` | `#111318` |
| `text-muted` | `#9CA3AF` | `#5B6270` |
| `ghost` | `#6B7280` | `#A0A6B1` |
| `success` | `#22C55E` | `#16A34A` |
| `warning` | `#F59E0B` | `#D97706` |
| `danger` | `#EF4444` | `#DC2626` |
| `pr-gold` | `#FFD166` | `#E0A800` |

**Colores de acento por usuario** (cada uno elige uno distinto):

| Nombre | Hex |
|---|---|
| Coral | `#FF6B6B` |
| Ámbar | `#FFB020` |
| Menta | `#2ED3A0` |
| Cielo | `#4DA3FF` |
| Lavanda | `#A78BFA` |
| Rosa | `#FF5FA2` |

### 16.3 Tipografía
- Títulos: **Plus Jakarta Sans** (600–800).
- Texto y UI: **Inter** (400–600).
- Números (pesos, reps, cronómetros): Inter con `tabular-nums`.
- Escala: 12 / 14 / 16 (base) / 20 / 24 / 32 / 40 px.

### 16.4 Espaciado, forma y tamaño táctil
- Rejilla de 4 px; espaciados habituales 8 / 12 / 16 / 24.
- Radios: chips = píldora completa; tarjetas = 20 px; botones = 16 px; hojas inferiores = 24 px arriba.
- **Objetivos táctiles:** chips ≥ 44 px de alto; botones primarios 56 px; botón ✓ de serie 48 × 48 px.
- Acciones principales en la mitad inferior de la pantalla (alcance del pulgar).

### 16.5 Componentes base
`Chip` (único/múltiple, estados normal/seleccionado/deshabilitado), `ChipGroup`, `BigButton`, `Stepper` (pulsación larga acelera), `SegmentedControl`, `EffortSlider`, `SetRow`, `GhostInput`, `RestTimerBar`, `StreakFlame`, `HeatmapGrid`, `ProgressRing`, `ReactionBar`, `PartnerAvatar`, `PrivacyLock`, `BottomSheet`, `Toast` con deshacer, `EmptyState`, `Confetti`.

### 16.6 Iconos y movimiento
- Iconos: Lucide (trazo 2 px).
- Microanimaciones de 150–250 ms; confeti para PR y metas; llama de racha que "late" al sumar un día.
- Vibración corta al marcar serie, PR y fin de descanso (donde se soporte).
- Respetar `prefers-reduced-motion`.

### 16.7 Accesibilidad
- Contraste mínimo WCAG AA.
- Nunca depender solo del color: los chips seleccionados llevan ✓ y cambio de peso de fuente.
- Etiquetas accesibles en todos los botones de icono.

---

## 17. Criterios de aceptación de UX (regla de un solo toque)

### 17.1 Presupuesto de toques

| Flujo | Toques máximos | Tiempo objetivo |
|---|---|---|
| Encuesta con "Repetir semana pasada" (desde Hoy) | 1 | < 5 s |
| Encuesta ajustando 2–3 respuestas + Generar | 6 | < 10 s |
| Check-in diario completo (5 filas, agua 1 vez) | 5 | < 10 s |
| Registrar una serie igual a la última vez | 1 | < 2 s |
| Duplicar serie | 1 | < 2 s |
| Check-in deportivo desde la tarjeta de Hoy (deporte pre-seleccionado) | 3 (duración, esfuerzo, guardar) | < 10 s |
| Registrar cardio desde ＋ | 5 | < 10 s |
| Pesaje "Igual que la última" | 1 | < 3 s |
| Terminar entreno (esfuerzo pre-seleccionado, sin foto) | 2 | < 5 s |
| Reaccionar | 1 | < 2 s |
| Empujón | 1 | < 2 s |
| Usar comodín hoy | 2 | < 5 s |

### 17.2 Criterios verificables
1. Ningún flujo diario o semanal contiene un campo de texto obligatorio.
2. Todos los formularios recurrentes abren pre-rellenados con la respuesta anterior (o el valor por defecto documentado).
3. Las notas de texto aparecen solo como icono ✎ discreto; nunca como campo abierto por defecto.
4. Todas las acciones de registro se guardan sin botón "Guardar" adicional, excepto check-in deportivo, cardio y encuesta (un único botón grande).
5. Las acciones reversibles muestran "Deshacer" durante 5 s en lugar de diálogos de confirmación.
6. Todos los elementos táctiles cumplen los tamaños de 16.4.
7. Una serie con ghost se registra con un único toque en ✓.
8. El cronómetro de descanso arranca solo al marcar una serie.
9. Los datos privados de un usuario nunca aparecen en la sesión de la pareja (ni en red ni en pantalla).

### 17.3 Ubicaciones permitidas de texto libre (todas opcionales)
Nombre visible, nombre de equipo, nombre de ejercicio/deporte personalizado (solo al crearlos), notas (sesión, check-in, deporte, cardio), mensajes motivacionales propios, etiquetas de reacciones, premio personalizado.

---

## 18. Requisitos no funcionales

| Área | Requisito |
|---|---|
| Plataforma | PWA instalable (manifest, iconos, modo `standalone`, splash). Soporte: iOS Safari 16.4+ y Android Chrome recientes. |
| Despliegue | Vercel (frontend/servidor) + Supabase (BD, auth, storage). Se detalla en Fase 2. |
| Rendimiento | Pantalla Hoy usable en < 2 s en 4G; registrar una serie responde en < 100 ms en la interfaz (actualización optimista). |
| Resiliencia | No perder datos de un entreno en curso por cierre de app o pérdida de conexión. |
| Seguridad | Registro público deshabilitado; solo los 2 miembros acceden a los datos de la pareja; privacidad aplicada en servidor; fotos en almacenamiento privado. |
| Privacidad | Sin analítica ni rastreadores de terceros. |
| Tiempo | Toda la lógica de "día" y "semana" usa la zona horaria de la pareja. |
| Determinismo | Generador, rachas, PRs y calorías son funciones puras testeables. |
| Costo | Debe caber en planes gratuitos (Vercel Hobby + Supabase Free) para 2 usuarios. |
| Idioma | Español (México). |

---

## 19. Supuestos y decisiones por confirmar

> ✅ Confirmado por el usuario el 2026-12-20 sin cambios.

Por favor confirma o corrige cada punto (si no hay comentarios, se toman como aprobados):

1. **Nombre de la app:** "FitApp Dúo" (repositorio `fitapp`). Nombre de equipo editable.
2. **Zona horaria:** America/Mexico_City; semana de lunes a domingo.
3. **Comodines:** 2 por mes por usuario, usables hoy o ayer, no acumulables.
4. **Privacidad por defecto:** Peso/medidas, Alimentación y Notas de salud = privado; Bienestar diario = compartido. Las kcal quemadas siempre se comparten (con la inferencia de 13.4 aceptada).
5. **Topes de sesiones de fuerza por enfoque:** Fuerza 4, Hipertrofia 5, Mantenerme 4, Ligera 3; siempre al menos 1 día sin actividad planificada.
6. **Medidas corporales** incluidas en el MVP (opcionales); fotos de progreso comparativas en Fase 2.
7. **Login** con email + contraseña (no enlace mágico, porque en iOS abre Safari fuera de la PWA).
8. **Umbral de día activo:** sesión con ≥ 1 serie, deporte ≥ 15 min o cardio ≥ 15 min.
9. **Recordatorio de encuesta:** domingo 19:00; horas silenciosas 22:00–07:00.
10. **Sugerencia de progresión** simple (+incremento al alcanzar el tope del rango) incluida en el MVP.
11. **Biblioteca:** los 35 ejercicios de la sección 8 (¿quitar o cambiar alguno?).
12. **Deportes de fábrica:** Fut (impacto Alto), Volley (Alto), Cardio (Moderado), Clase (Moderado).

---

## 20. Trazabilidad requisito → sección

| Requisito original | Secciones |
|---|---|
| Regla de oro (un toque, < 10 s, notas secundarias) | 1, 6, 17 |
| Calidez: racha compartida, reacciones, mensajes, temas, comodines | 12, 14, 16 |
| 1. Encuesta semanal (6 preguntas por chips) | 5.3, 6.3 |
| 2. Generador + biblioteca 25–35 ejercicios | 7, 8 |
| 2. Editar plan, personalizados/favoritos, bloque de cardio | 6.4, 7.10, 8.3 |
| 2. Día compartido | 6.10, 7.11 |
| 3. Registro por serie kg/lb, ghost text, duplicar | 6.5, 9.1–9.3 |
| 3. Cronómetro de descanso | 9.4 |
| 3. Check-in deportivo | 6.6, 10.4 |
| 4. Calorías MET | 10 |
| 4. Check-in diario (energía, sueño, cuerpo, agua, comida) | 6.7, 11 |
| 4. Peso corporal / medidas | 6.8, 11 |
| 4. Switch de privacidad | 13 |
| 5. Fuerza: máximo, volumen, 1RM, medallas PR | 9.6–9.8, 15.2 |
| 5. Minutos y kcal por tipo | 10.5, 15.1 |
| 5. Rachas y mapa de calor | 12, 15.3 |
| 5. Balance muscular mensual | 15.4 |
| 6. Foto al terminar | 14.5 |
| 6. Metas en equipo con premios | 6.11, 14.6 |
| 6. Push cuando el otro termina | 14.8 |
| PWA + Vercel | 3.1 (M16), 18 |
