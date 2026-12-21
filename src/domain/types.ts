export type WeightUnit = 'kg' | 'lb';
export type AccentColor = 'coral' | 'ambar' | 'menta' | 'cielo' | 'lavanda' | 'rosa';
export type ThemeMode = 'dark' | 'light';
export type EquipmentLevel = 'casa' | 'mancuernas_ligas' | 'gym';
export type TrainingFocus = 'fuerza' | 'hipertrofia' | 'mantenerme' | 'ligera';
export type PainZone = 'rodillas' | 'espalda_baja' | 'hombros' | 'munecas';
export type StressLevel = 'A' | 'M';

export type MovementPattern =
  | 'rodilla'
  | 'cadera'
  | 'empuje_h'
  | 'empuje_v'
  | 'tiron_h'
  | 'tiron_v'
  | 'hombro_acc'
  | 'biceps'
  | 'triceps'
  | 'gemelos'
  | 'core';

export type MuscleGroup =
  | 'pecho'
  | 'espalda'
  | 'hombros'
  | 'biceps'
  | 'triceps'
  | 'cuadriceps'
  | 'gluteos_femorales'
  | 'gemelos'
  | 'core';

export type LoadType = 'ext' | 'corp' | 'liga' | 'tiempo';
export type SlotType = 'principal' | 'secundario' | 'accesorio';
export type DayKind = 'fuerza' | 'deporte' | 'descanso';
export type SportImpact = 'alto' | 'moderado' | 'bajo';
export type SportCategory = 'cardio' | 'deporte';
export type CardioType = 'caminata' | 'trote' | 'bici' | 'eliptica' | 'remo' | 'cuerda' | 'hiit';
export type CardioIntensity = 'suave' | 'moderada' | 'intensa';
export type SessionEffort = 'suave' | 'normal' | 'intensa';
export type SessionStatus = 'in_progress' | 'completed' | 'auto_closed';
export type EnergyLevel = 'baja' | 'normal' | 'a_tope';
export type SleepRange = 'menos_6' | 'h6_7' | 'h7_8' | 'mas_8';
export type BodyState = 'fresco' | 'cargado' | 'muy_cansado';
export type FoodPreset = 'ligero' | 'en_meta' | 'extra';
export type PrKind = 'peso' | 'e1rm' | 'volumen' | 'reps' | 'tiempo';
export type ReactionTarget = 'session' | 'sport' | 'cardio' | 'pr' | 'goal';

export type MessageContext =
  | 'cualquiera'
  | 'dia_entreno_pendiente'
  | 'pareja_ya_entreno'
  | 'ambos_entrenaron'
  | 'racha_en_riesgo'
  | 'despues_de_pr'
  | 'regreso'
  | 'dia_descanso'
  | 'comodin_usado'
  | 'meta_cerca';

export type GoalMetric =
  | 'sesiones'
  | 'dias_activos'
  | 'minutos_activos'
  | 'km_cardio'
  | 'sesiones_juntos'
  | 'racha_compartida';

export type GoalStatus = 'active' | 'achieved' | 'redeemed' | 'expired' | 'archived';
export type ProposalStatus = 'proposed' | 'accepted' | 'dismissed';

export type TemplateId =
  | 'FB-A'
  | 'FB-B'
  | 'FB-C'
  | 'TORSO-A'
  | 'TORSO-B'
  | 'PIERNA-A'
  | 'PIERNA-B'
  | 'EMPUJE'
  | 'TIRON';

export type IsoDow = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type SurveyDuration = 30 | 45 | 60 | 75;

export interface Exercise {
  id: string;
  ownerId: string | null;
  libraryNumber: number | null;
  name: string;
  pattern: MovementPattern;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  minEquipment: EquipmentLevel;
  loadType: LoadType;
  stress: Partial<Record<PainZone, StressLevel>>;
  incrementKg: number | null;
  incrementLb: number | null;
  techniqueTips: string[];
}

export interface Sport {
  id: string;
  ownerId: string | null;
  name: string;
  emoji: string;
  impact: SportImpact;
  category: SportCategory;
  metMin: number;
  metMax: number;
}

export interface SetRecord {
  id?: string;
  setIndex: number;
  weightKg: number | null;
  reps: number | null;
  seconds: number | null;
  isWarmup: boolean;
}

export interface Prescription {
  sets: number;
  repsMin: number;
  repsMax: number;
  restSeconds: number;
  note: string | null;
}

export interface CardioBlock {
  cardioType: CardioType;
  minutes: number;
  intensity: CardioIntensity;
  distanceKm: number | null;
  autoAdded: boolean;
}

export interface PlannedExercise {
  position: number;
  exerciseId: string;
  slotPattern: MovementPattern;
  slotType: SlotType;
  sets: number;
  repsMin: number;
  repsMax: number;
  restSeconds: number;
  suggestedWeightKg: number | null;
  progressionHint: string | null;
  note: string | null;
}

export interface PlannedDay {
  date: string;
  dow: IsoDow;
  kind: DayKind;
  template: TemplateId | null;
  title: string | null;
  sportId: string | null;
  estimatedMinutes: number | null;
  exercises: PlannedExercise[];
  cardioBlocks: CardioBlock[];
}

export interface SurveySportEntry {
  sportId: string;
  days: IsoDow[];
}

export interface WeeklySurveyInput {
  weekStart: string;
  availableDays: IsoDow[];
  equipment: EquipmentLevel;
  durationMin: SurveyDuration;
  sports: SurveySportEntry[];
  focus: TrainingFocus;
  pains: PainZone[];
}

export interface PartnerAvailability {
  availableDays: IsoDow[];
  sportDays: IsoDow[];
}

export interface LastPerformanceEntry {
  exerciseId: string;
  sets: SetRecord[];
}
