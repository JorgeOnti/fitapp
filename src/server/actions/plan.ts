'use server';

import { getDefaultServerContext } from '../context';
import {
  addCardioBlockService,
  addPlanExerciseService,
  createCustomExerciseService,
  createCustomSportService,
  deleteCustomExerciseService,
  movePlanDayService,
  removeCardioBlockService,
  removePlanExerciseService,
  reorderPlanExercisesService,
  swapExerciseService,
  toggleFavoriteService,
  updatePlanExerciseService,
} from '../services/plan';
import { proposeSharedDayService, respondSharedDayService } from '../services/shared-day';

export async function swapExercise(input: Parameters<typeof swapExerciseService>[1]) {
  return swapExerciseService(await getDefaultServerContext(), input);
}
export async function addPlanExercise(input: Parameters<typeof addPlanExerciseService>[1]) {
  return addPlanExerciseService(await getDefaultServerContext(), input);
}
export async function removePlanExercise(planExerciseId: string) {
  return removePlanExerciseService(await getDefaultServerContext(), planExerciseId);
}
export async function reorderPlanExercises(input: Parameters<typeof reorderPlanExercisesService>[1]) {
  return reorderPlanExercisesService(await getDefaultServerContext(), input);
}
export async function updatePlanExercise(input: Parameters<typeof updatePlanExerciseService>[1]) {
  return updatePlanExerciseService(await getDefaultServerContext(), input);
}
export async function movePlanDay(input: Parameters<typeof movePlanDayService>[1]) {
  return movePlanDayService(await getDefaultServerContext(), input);
}
export async function addCardioBlock(input: Parameters<typeof addCardioBlockService>[1]) {
  return addCardioBlockService(await getDefaultServerContext(), input);
}
export async function removeCardioBlock(id: string) {
  return removeCardioBlockService(await getDefaultServerContext(), id);
}
export async function toggleFavorite(exerciseId: string) {
  return toggleFavoriteService(await getDefaultServerContext(), exerciseId);
}
export async function createCustomExercise(input: Parameters<typeof createCustomExerciseService>[1]) {
  return createCustomExerciseService(await getDefaultServerContext(), input);
}
export async function deleteCustomExercise(exerciseId: string) {
  return deleteCustomExerciseService(await getDefaultServerContext(), exerciseId);
}
export async function createCustomSport(input: Parameters<typeof createCustomSportService>[1]) {
  return createCustomSportService(await getDefaultServerContext(), input);
}
export async function proposeSharedDay(date: string) {
  return proposeSharedDayService(await getDefaultServerContext(), date);
}
export async function respondSharedDay(input: Parameters<typeof respondSharedDayService>[1]) {
  return respondSharedDayService(await getDefaultServerContext(), input);
}
