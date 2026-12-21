'use server';

import { getDefaultServerContext } from '../context';
import {
  attachPhotoService,
  deletePhotoService,
  finishSessionService,
  startSessionService,
} from '../services/workout';
import { deleteLogService, logCardioService, logSportService } from '../services/logs';

export async function startSession(input: Parameters<typeof startSessionService>[1]) {
  return startSessionService(await getDefaultServerContext(), input);
}
export async function finishSession(input: Parameters<typeof finishSessionService>[1]) {
  return finishSessionService(await getDefaultServerContext(), input);
}
export async function attachPhoto(input: Parameters<typeof attachPhotoService>[1]) {
  return attachPhotoService(await getDefaultServerContext(), input);
}
export async function deletePhoto(input: Parameters<typeof deletePhotoService>[1]) {
  return deletePhotoService(await getDefaultServerContext(), input);
}
export async function logSport(input: Parameters<typeof logSportService>[1]) {
  return logSportService(await getDefaultServerContext(), input);
}
export async function logCardio(input: Parameters<typeof logCardioService>[1]) {
  return logCardioService(await getDefaultServerContext(), input);
}
export async function deleteLog(input: Parameters<typeof deleteLogService>[1]) {
  return deleteLogService(await getDefaultServerContext(), input);
}
