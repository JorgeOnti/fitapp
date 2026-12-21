'use server';

import { getDefaultServerContext } from '../context';
import {
  addWaterService,
  logBodyWeightService,
  logMeasurementsService,
  setFoodService,
  setHealthNoteService,
  setWellbeingService,
  undoWildcardService,
  applyWildcardService,
} from '../services/checkin-body-wildcard';
import {
  deleteMotivationMessageService,
  markMessageShownService,
  saveMotivationMessageService,
  sendNudgeService,
  toggleReactionService,
} from '../services/social';
import { archiveGoalService, createGoalService, redeemGoalService } from '../services/goals';

export async function setWellbeing(input: Parameters<typeof setWellbeingService>[1]) {
  return setWellbeingService(await getDefaultServerContext(), input);
}
export async function addWater(input: Parameters<typeof addWaterService>[1]) {
  return addWaterService(await getDefaultServerContext(), input);
}
export async function setFood(input: Parameters<typeof setFoodService>[1]) {
  return setFoodService(await getDefaultServerContext(), input);
}
export async function setHealthNote(input: Parameters<typeof setHealthNoteService>[1]) {
  return setHealthNoteService(await getDefaultServerContext(), input);
}
export async function logBodyWeight(input: Parameters<typeof logBodyWeightService>[1]) {
  return logBodyWeightService(await getDefaultServerContext(), input);
}
export async function logMeasurements(input: Parameters<typeof logMeasurementsService>[1]) {
  return logMeasurementsService(await getDefaultServerContext(), input);
}
export async function useWildcard(date: string) {
  return applyWildcardService(await getDefaultServerContext(), date);
}
export async function undoWildcard(date: string) {
  return undoWildcardService(await getDefaultServerContext(), date);
}
export async function toggleReaction(input: Parameters<typeof toggleReactionService>[1]) {
  return toggleReactionService(await getDefaultServerContext(), input);
}
export async function sendNudge() {
  return sendNudgeService(await getDefaultServerContext());
}
export async function saveMotivationMessage(input: Parameters<typeof saveMotivationMessageService>[1]) {
  return saveMotivationMessageService(await getDefaultServerContext(), input);
}
export async function deleteMotivationMessage(id: string) {
  return deleteMotivationMessageService(await getDefaultServerContext(), id);
}
export async function markMessageShown(input: Parameters<typeof markMessageShownService>[1]) {
  return markMessageShownService(await getDefaultServerContext(), input);
}
export async function createGoal(input: Parameters<typeof createGoalService>[1]) {
  return createGoalService(await getDefaultServerContext(), input);
}
export async function archiveGoal(goalId: string) {
  return archiveGoalService(await getDefaultServerContext(), goalId);
}
export async function redeemGoal(goalId: string) {
  return redeemGoalService(await getDefaultServerContext(), goalId);
}
