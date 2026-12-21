export interface AchievementHistory {
  completedSessionsCount: number;
  togetherSessionsCount: number;
  bestIndividualStreak: number;
  bestSharedStreak: number;
  achievedTeamGoalsCount: number;
  hasPerfectWeek: boolean;
  hasEarlyMorningSession: boolean; // inicio < 07:00 local
}

export const ACHIEVEMENT_META: Record<string, { label: string; emoji: string }> = {
  first_workout: { label: 'Primer entreno', emoji: '🌱' },
  sessions_10: { label: '10 sesiones', emoji: '🔥' },
  sessions_50: { label: '50 sesiones', emoji: '💎' },
  sessions_100: { label: '100 sesiones', emoji: '👑' },
  first_together_session: { label: 'Primera sesión juntos', emoji: '💞' },
  streak_7: { label: 'Racha de 7 días', emoji: '⚡' },
  streak_30: { label: 'Racha de 30 días', emoji: '🏆' },
  streak_100: { label: 'Racha de 100 días', emoji: '🌟' },
  streak_365: { label: 'Racha de 365 días', emoji: '🐐' },
  shared_streak_7: { label: 'Racha juntos 7 días', emoji: '💗' },
  shared_streak_30: { label: 'Racha juntos 30 días', emoji: '💖' },
  shared_streak_100: { label: 'Racha juntos 100 días', emoji: '❤️‍🔥' },
  shared_streak_365: { label: 'Racha juntos 365 días', emoji: '💍' },
  first_team_goal: { label: 'Primera meta en equipo', emoji: '🎯' },
  semana_perfecta: { label: 'Semana perfecta', emoji: '✨' },
  madrugador: { label: 'Madrugador', emoji: '🌅' },
};

export function evaluateAchievements(history: AchievementHistory): string[] {
  const earned: string[] = [];
  if (history.completedSessionsCount >= 1) earned.push('first_workout');
  if (history.completedSessionsCount >= 10) earned.push('sessions_10');
  if (history.completedSessionsCount >= 50) earned.push('sessions_50');
  if (history.completedSessionsCount >= 100) earned.push('sessions_100');
  if (history.togetherSessionsCount >= 1) earned.push('first_together_session');
  if (history.bestIndividualStreak >= 7) earned.push('streak_7');
  if (history.bestIndividualStreak >= 30) earned.push('streak_30');
  if (history.bestIndividualStreak >= 100) earned.push('streak_100');
  if (history.bestIndividualStreak >= 365) earned.push('streak_365');
  if (history.bestSharedStreak >= 7) earned.push('shared_streak_7');
  if (history.bestSharedStreak >= 30) earned.push('shared_streak_30');
  if (history.bestSharedStreak >= 100) earned.push('shared_streak_100');
  if (history.bestSharedStreak >= 365) earned.push('shared_streak_365');
  if (history.achievedTeamGoalsCount >= 1) earned.push('first_team_goal');
  if (history.hasPerfectWeek) earned.push('semana_perfecta');
  if (history.hasEarlyMorningSession) earned.push('madrugador');
  return earned;
}
