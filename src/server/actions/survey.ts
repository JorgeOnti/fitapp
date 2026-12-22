'use server';

import { getDefaultServerContext } from '../context';
import {
  regenerateWeekService,
  repeatLastSurveyService,
  submitSurveyService,
  type SubmitSurveyInput,
} from '../services/survey';

export async function submitSurvey(input: SubmitSurveyInput) {
  return submitSurveyService(await getDefaultServerContext(), input);
}
export async function repeatLastSurvey(weekStart: string) {
  return repeatLastSurveyService(await getDefaultServerContext(), weekStart);
}
export async function regenerateWeek(weekStart: string) {
  return regenerateWeekService(await getDefaultServerContext(), weekStart);
}