import { diffDaysISO } from './dates';
import type { MessageContext } from './types';

export const SYSTEM_TEMPLATES: Record<Exclude<MessageContext, 'cualquiera'>, string> = {
  dia_entreno_pendiente: 'Hoy toca {sesion}. {pareja} cree en ti 💪',
  pareja_ya_entreno: '{pareja} ya entrenó hoy. ¿Te sumas?',
  ambos_entrenaron: 'Los dos cumplieron hoy. Equipo imparable 💞',
  racha_en_riesgo: 'Tu racha de {racha} días te está esperando 🔥',
  despues_de_pr: 'Nuevo récord. {pareja} ya lo vio 👀',
  regreso: 'Volver también cuenta. Un entreno corto y listo.',
  dia_descanso: 'Descansar también es entrenar 😌',
  comodin_usado: 'Día off merecido 🛋️ Mañana con todo.',
  meta_cerca: '¡Ya casi! El premio está a nada 🏆',
};

export const NUDGE_TEXTS: readonly string[] = [
  '¡Vamos, hoy te toca! 💥',
  'Te estoy echando porras 📣',
  'Entrena y luego te apapacho 🫶',
];

export interface MotivationState {
  myActiveToday: boolean;
  partnerActiveToday: boolean;
  plannedToday: boolean;
  wildcardUsedToday: boolean;
  hourLocal: number; // 0..23
  hadPrLast24h: boolean;
  daysSinceLastActive: number | null;
  goalCloseToComplete: boolean; // >= 80%
}

export function resolveContext(state: MotivationState): Exclude<MessageContext, 'cualquiera'> {
  if (state.myActiveToday && state.partnerActiveToday) return 'ambos_entrenaron';
  if (state.hadPrLast24h) return 'despues_de_pr';
  if (state.wildcardUsedToday) return 'comodin_usado';
  if (state.goalCloseToComplete) return 'meta_cerca';
  if (state.plannedToday && !state.myActiveToday && state.hourLocal >= 18) return 'racha_en_riesgo';
  if (state.partnerActiveToday && !state.myActiveToday) return 'pareja_ya_entreno';
  if (state.daysSinceLastActive !== null && state.daysSinceLastActive >= 3 && !state.myActiveToday) {
    return 'regreso';
  }
  if (state.plannedToday && !state.myActiveToday) return 'dia_entreno_pendiente';
  return 'dia_descanso';
}

export interface PartnerMessage {
  id: string;
  context: MessageContext;
  body: string;
}

export interface MessageView {
  messageId: string;
  shownOn: string;
}

export interface TemplateVars {
  pareja: string;
  yo: string;
  racha: number;
  racha_juntos: number;
  sesion?: string;
}

export function renderTemplate(template: string, vars: TemplateVars): string {
  return template
    .replaceAll('{pareja}', vars.pareja)
    .replaceAll('{yo}', vars.yo)
    .replaceAll('{racha}', String(vars.racha))
    .replaceAll('{racha_juntos}', String(vars.racha_juntos))
    .replaceAll('{sesion}', vars.sesion ?? 'tu sesión');
}

function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function pickMessage(
  context: Exclude<MessageContext, 'cualquiera'>,
  partnerMessages: readonly PartnerMessage[],
  views: readonly MessageView[],
  date: string,
  vars: TemplateVars
): { text: string; messageId: string | null } {
  const recentlyShown = new Set(
    views
      .filter((v) => {
        const daysAgo = diffDaysISO(v.shownOn, date);
        return daysAgo >= 0 && daysAgo < 7;
      })
      .map((v) => v.messageId)
  );

  // Si ya se mostró un mensaje hoy para este contexto, devolverlo (estable al recargar).
  const shownTodayIds = new Set(views.filter((v) => v.shownOn === date).map((v) => v.messageId));
  const alreadyShown = partnerMessages.find(
    (m) => (m.context === context || m.context === 'cualquiera') && shownTodayIds.has(m.id)
  );
  if (alreadyShown) {
    return { text: renderTemplate(alreadyShown.body, vars), messageId: alreadyShown.id };
  }

  const exactUnseen = partnerMessages.filter(
    (m) => m.context === context && !recentlyShown.has(m.id)
  );
  if (exactUnseen.length > 0) {
    const picked = exactUnseen[stableHash(`${date}:${context}:exact`) % exactUnseen.length]!;
    return { text: renderTemplate(picked.body, vars), messageId: picked.id };
  }

  const anyUnseen = partnerMessages.filter(
    (m) => m.context === 'cualquiera' && !recentlyShown.has(m.id)
  );
  if (anyUnseen.length > 0) {
    const picked = anyUnseen[stableHash(`${date}:${context}:any`) % anyUnseen.length]!;
    return { text: renderTemplate(picked.body, vars), messageId: picked.id };
  }

  return { text: renderTemplate(SYSTEM_TEMPLATES[context], vars), messageId: null };
}
