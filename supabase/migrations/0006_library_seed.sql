-- =========================================================
-- 0006_library_seed.sql (GENERADO por scripts/gen-exercise-seed.ts)
-- NO EDITAR A MANO. Editar src/domain/library.ts o sports.ts y regenerar.
-- =========================================================

insert into public.exercises (
  id, owner_id, library_number, name, pattern, primary_muscle, secondary_muscles,
  min_equipment, load_type, stress, increment_kg, increment_lb, technique_tips
) values
  ('sentadilla-barra', null, 1, 'Sentadilla con barra', 'rodilla', 'cuadriceps', array['gluteos_femorales', 'core']::public.muscle_group[], 'gym', 'ext', '{"rodillas":"M","espalda_baja":"A"}'::jsonb, 2.5, 5, array['Pecho alto y espalda firme.', 'Baja controlando hasta romper el paralelo.', 'Empuja con todo el pie.']::text[]),
  ('sentadilla-goblet', null, 2, 'Sentadilla goblet', 'rodilla', 'cuadriceps', array['gluteos_femorales']::public.muscle_group[], 'mancuernas_ligas', 'ext', '{"rodillas":"M"}'::jsonb, 2, 5, array['Mancuerna pegada al pecho.', 'Codos por dentro de las rodillas.', 'Talones firmes en el suelo.']::text[]),
  ('prensa-pierna', null, 3, 'Prensa de pierna', 'rodilla', 'cuadriceps', array['gluteos_femorales']::public.muscle_group[], 'gym', 'ext', '{"rodillas":"M","espalda_baja":"M"}'::jsonb, 5, 10, array['Lumbar pegada al respaldo.', 'No bloquees rodillas arriba.', 'Bajada lenta y profunda sin despegar cadera.']::text[]),
  ('sentadilla-peso-corporal', null, 4, 'Sentadilla con peso corporal', 'rodilla', 'cuadriceps', array['gluteos_femorales']::public.muscle_group[], 'casa', 'corp', '{"rodillas":"M"}'::jsonb, null, null, array['Pies al ancho de hombros.', 'Rodillas siguen la línea de las puntas.', 'Sube apretando glúteos.']::text[]),
  ('zancada', null, 5, 'Zancada (desplante)', 'rodilla', 'cuadriceps', array['gluteos_femorales']::public.muscle_group[], 'casa', 'corp', '{"rodillas":"A"}'::jsonb, 2, null, array['Torso erguido y abdomen firme.', 'Paso amplio para cuidar la rodilla.', 'Alterna piernas de forma controlada.']::text[]),
  ('sentadilla-bulgara', null, 6, 'Sentadilla búlgara', 'rodilla', 'cuadriceps', array['gluteos_femorales']::public.muscle_group[], 'casa', 'corp', '{"rodillas":"A"}'::jsonb, 2, null, array['Empeine trasero apoyado sin cargar peso.', 'Inclina ligeramente el torso adelante.', 'Empuja con el talón delantero.']::text[]),
  ('peso-muerto-convencional', null, 7, 'Peso muerto convencional', 'cadera', 'gluteos_femorales', array['espalda', 'core']::public.muscle_group[], 'gym', 'ext', '{"espalda_baja":"A"}'::jsonb, 2.5, 5, array['Barra pegada a las espinillas.', 'Aprieta abdomen y dorsales antes de despegar.', 'Cierra cadera sin arquear espalda.']::text[]),
  ('peso-muerto-rumano', null, 8, 'Peso muerto rumano', 'cadera', 'gluteos_femorales', array['espalda']::public.muscle_group[], 'mancuernas_ligas', 'ext', '{"espalda_baja":"M"}'::jsonb, 2.5, 5, array['Cadera atrás con rodillas semiflexionadas.', 'Espalda neutra durante todo el recorrido.', 'Baja hasta sentir estiramiento en femorales.']::text[]),
  ('hip-thrust', null, 9, 'Hip thrust', 'cadera', 'gluteos_femorales', '{}'::public.muscle_group[], 'mancuernas_ligas', 'ext', '{}'::jsonb, 2.5, 5, array['Escápulas apoyadas en el borde del banco.', 'Barbilla ligeramente recogida.', 'Pausa de 1 s apretando glúteos arriba.']::text[]),
  ('puente-gluteo', null, 10, 'Puente de glúteo', 'cadera', 'gluteos_femorales', '{}'::public.muscle_group[], 'casa', 'corp', '{}'::jsonb, null, null, array['Talones cerca de los glúteos.', 'Sube empujando la cadera sin hiperextender.', 'Mantén 1 s arriba antes de bajar.']::text[]),
  ('curl-femoral-maquina', null, 11, 'Curl femoral en máquina', 'cadera', 'gluteos_femorales', '{}'::public.muscle_group[], 'gym', 'ext', '{}'::jsonb, 2.5, 5, array['Cadera firme contra el asiento.', 'Flexiona completo buscando máxima contracción.', 'Regresa en 2–3 segundos.']::text[]),
  ('peso-muerto-rumano-una-pierna', null, 12, 'Peso muerto rumano a una pierna', 'cadera', 'gluteos_femorales', array['core']::public.muscle_group[], 'casa', 'corp', '{"espalda_baja":"M"}'::jsonb, 2, null, array['Cadera cuadrada apuntando al piso.', 'Extiende la pierna libre atrás.', 'Baja solo hasta donde mantengas control.']::text[]),
  ('press-banca-barra', null, 13, 'Press de banca con barra', 'empuje_h', 'pecho', array['triceps', 'hombros']::public.muscle_group[], 'gym', 'ext', '{"hombros":"M","munecas":"M"}'::jsonb, 2.5, 5, array['Escápulas juntas y abajo.', 'Codos a unos 45° del torso.', 'Toca el pecho con control y empuja firme.']::text[]),
  ('press-mancuernas', null, 14, 'Press con mancuernas (banco o suelo)', 'empuje_h', 'pecho', array['triceps', 'hombros']::public.muscle_group[], 'mancuernas_ligas', 'ext', '{"hombros":"M"}'::jsonb, 2, 5, array['Muñecas neutras sobre los codos.', 'Controla la bajada sin rebotar.', 'Empuja acercando las mancuernas sin chocarlas.']::text[]),
  ('press-pecho-maquina', null, 15, 'Press de pecho en máquina', 'empuje_h', 'pecho', array['triceps']::public.muscle_group[], 'gym', 'ext', '{}'::jsonb, 2.5, 5, array['Ajusta el asiento a la altura media del pecho.', 'Mantén hombros atrás.', 'No dejes caer el peso al volver.']::text[]),
  ('lagartijas', null, 16, 'Lagartijas (con variante inclinada)', 'empuje_h', 'pecho', array['triceps', 'hombros', 'core']::public.muscle_group[], 'casa', 'corp', '{"munecas":"A","hombros":"M"}'::jsonb, null, null, array['Cuerpo en línea recta de cabeza a talones.', 'Codos a 45° del torso.', 'Usa apoyo elevado si necesitas bajar dificultad.']::text[]),
  ('press-militar-barra', null, 17, 'Press militar con barra', 'empuje_v', 'hombros', array['triceps', 'core']::public.muscle_group[], 'gym', 'ext', '{"hombros":"A","espalda_baja":"M"}'::jsonb, 2.5, 5, array['Glúteos y abdomen bien apretados.', 'Empuja en línea recta pegado a la cara.', 'No arquees la zona lumbar.']::text[]),
  ('press-hombro-mancuernas', null, 18, 'Press de hombro con mancuernas', 'empuje_v', 'hombros', array['triceps']::public.muscle_group[], 'mancuernas_ligas', 'ext', '{"hombros":"A"}'::jsonb, 2, 5, array['Codos ligeramente al frente.', 'Sube sin encoger los hombros.', 'Baja hasta la altura de las orejas.']::text[]),
  ('pike-push-up', null, 19, 'Pike push-up', 'empuje_v', 'hombros', array['triceps']::public.muscle_group[], 'casa', 'corp', '{"hombros":"A","munecas":"A"}'::jsonb, null, null, array['Cadera alta formando una V invertida.', 'Lleva la cabeza adelante de las manos.', 'Empuja hasta extender codos.']::text[]),
  ('remo-barra', null, 20, 'Remo con barra', 'tiron_h', 'espalda', array['biceps']::public.muscle_group[], 'gym', 'ext', '{"espalda_baja":"A"}'::jsonb, 2.5, 5, array['Espalda firme a ~45°.', 'Lleva la barra hacia el ombligo.', 'Evita dar jalones con la cadera.']::text[]),
  ('remo-mancuerna', null, 21, 'Remo con mancuerna a una mano', 'tiron_h', 'espalda', array['biceps']::public.muscle_group[], 'mancuernas_ligas', 'ext', '{}'::jsonb, 2, 5, array['Apoya mano y rodilla con espalda plana.', 'Jala el codo hacia la cadera.', 'Estira completo la escápula abajo.']::text[]),
  ('remo-polea', null, 22, 'Remo sentado en polea', 'tiron_h', 'espalda', array['biceps']::public.muscle_group[], 'gym', 'ext', '{}'::jsonb, 2.5, 5, array['Pecho alto y torso estable.', 'Junta las escápulas al final del jalón.', 'Controla el regreso.']::text[]),
  ('remo-liga', null, 23, 'Remo con liga', 'tiron_h', 'espalda', array['biceps']::public.muscle_group[], 'mancuernas_ligas', 'liga', '{}'::jsonb, null, null, array['Fija la liga a la altura del pecho.', 'Mantén hombros lejos de las orejas.', 'Pausa 1 s al jalar atrás.']::text[]),
  ('remo-invertido', null, 24, 'Remo invertido (barra baja o mesa firme)', 'tiron_h', 'espalda', array['biceps', 'core']::public.muscle_group[], 'casa', 'corp', '{}'::jsonb, null, null, array['Cuerpo recto y glúteos firmes.', 'Lleva el pecho hacia la barra.', 'Flexiona rodillas si quieres menos carga.']::text[]),
  ('dominadas', null, 25, 'Dominadas (o asistidas)', 'tiron_v', 'espalda', array['biceps']::public.muscle_group[], 'gym', 'corp', '{"hombros":"M"}'::jsonb, null, null, array['Inicia bajando las escápulas.', 'Sube hasta que la barbilla pase la barra.', 'Baja con control sin balancearte.']::text[]),
  ('jalon-pecho', null, 26, 'Jalón al pecho en polea', 'tiron_v', 'espalda', array['biceps']::public.muscle_group[], 'gym', 'ext', '{}'::jsonb, 2.5, 5, array['Muslos asegurados en los rodillos.', 'Lleva la barra a la clavícula.', 'Codos apuntan hacia abajo.']::text[]),
  ('jalon-liga', null, 27, 'Jalón con liga', 'tiron_v', 'espalda', array['biceps']::public.muscle_group[], 'mancuernas_ligas', 'liga', '{}'::jsonb, null, null, array['Ancla la liga en un punto alto.', 'Jala codos hacia las costillas.', 'Controla la subida de brazos.']::text[]),
  ('elevaciones-laterales', null, 28, 'Elevaciones laterales', 'hombro_acc', 'hombros', '{}'::public.muscle_group[], 'mancuernas_ligas', 'ext', '{"hombros":"M"}'::jsonb, 1, 2.5, array['Sube hasta la altura de los hombros.', 'Codos suaves, sin impulso de cadera.', 'Baja lento en 2 segundos.']::text[]),
  ('face-pull', null, 29, 'Face pull (polea o liga)', 'hombro_acc', 'hombros', array['espalda']::public.muscle_group[], 'mancuernas_ligas', 'ext', '{}'::jsonb, 2.5, 5, array['Jala hacia la frente abriendo las manos.', 'Codos altos y hombros abajo.', 'Excelente para postura y salud del hombro.']::text[]),
  ('ytw-suelo', null, 30, 'Y-T-W boca abajo en el suelo', 'hombro_acc', 'hombros', array['espalda']::public.muscle_group[], 'casa', 'corp', '{}'::jsonb, null, null, array['Frente apoyada en una toalla.', 'Pulgares apuntan hacia el techo.', 'Sostén 2 s cada posición.']::text[]),
  ('curl-biceps', null, 31, 'Curl de bíceps (barra o mancuernas)', 'biceps', 'biceps', '{}'::public.muscle_group[], 'mancuernas_ligas', 'ext', '{"munecas":"M"}'::jsonb, 1, 2.5, array['Codos pegados a los costados.', 'Sin balancear la espalda baja.', 'Extiende completo abajo.']::text[]),
  ('extension-triceps', null, 32, 'Extensión de tríceps (polea, mancuerna o liga)', 'triceps', 'triceps', '{}'::public.muscle_group[], 'mancuernas_ligas', 'ext', '{}'::jsonb, 1, 2.5, array['Mantén los codos fijos en su lugar.', 'Extiende completo apretando tríceps.', 'Regresa controlando el estiramiento.']::text[]),
  ('elevacion-talones', null, 33, 'Elevación de talones', 'gemelos', 'gemelos', '{}'::public.muscle_group[], 'casa', 'corp', '{}'::jsonb, null, null, array['Rango completo de estiramiento y contracción.', 'Pausa 1 s arriba en la punta.', 'Sube recto sin girar tobillos.']::text[]),
  ('plancha', null, 34, 'Plancha', 'core', 'core', array['hombros']::public.muscle_group[], 'casa', 'tiempo', '{}'::jsonb, null, null, array['Aprieta glúteos y abdomen fuerte.', 'Cadera neutra, sin dejarla caer.', 'Respira constante y corto.']::text[]),
  ('dead-bug', null, 35, 'Dead bug', 'core', 'core', '{}'::public.muscle_group[], 'casa', 'corp', '{}'::jsonb, null, null, array['Espalda baja pegada al piso todo el tiempo.', 'Extiende brazo y pierna contrarios lento.', 'Exhala al extender.']::text[])
on conflict (id) do update set
  library_number = excluded.library_number,
  name = excluded.name,
  pattern = excluded.pattern,
  primary_muscle = excluded.primary_muscle,
  secondary_muscles = excluded.secondary_muscles,
  min_equipment = excluded.min_equipment,
  load_type = excluded.load_type,
  stress = excluded.stress,
  increment_kg = excluded.increment_kg,
  increment_lb = excluded.increment_lb,
  technique_tips = excluded.technique_tips;

insert into public.sports (
  id, owner_id, name, emoji, impact, category, met_min, met_max
) values
  ('fut', null, 'Fut', '⚽', 'alto', 'deporte', 5.00, 10.00),
  ('volley', null, 'Volley', '🏐', 'alto', 'deporte', 3.00, 8.00),
  ('cardio', null, 'Cardio', '🏃', 'moderado', 'cardio', 4.00, 10.00),
  ('clase', null, 'Clase', '🧘', 'moderado', 'deporte', 3.00, 8.50)
on conflict (id) do update set
  name = excluded.name,
  emoji = excluded.emoji,
  impact = excluded.impact,
  category = excluded.category,
  met_min = excluded.met_min,
  met_max = excluded.met_max;
