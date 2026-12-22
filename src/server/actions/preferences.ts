'use server';

import { getDefaultServerContext } from '../context';
import { setExercisePreferenceService } from '../services/preferences';

export async function setExercisePreference(input: Parameters<typeof setExercisePreferenceService>[1]) {
  return setExercisePreferenceService(await getDefaultServerContext(), input);
}