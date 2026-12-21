'use server';

import { getDefaultServerContext } from '../context';
import {
  completeOnboardingService,
  deletePushSubscriptionService,
  savePushSubscriptionService,
  sendTestPushService,
  updateCoupleSettingsService,
  updateNotificationSettingsService,
  updateNutritionGoalService,
  updatePrivacyService,
  updateProfileService,
  updateReactionsService,
} from '../services/profile';

export async function completeOnboarding(input: Parameters<typeof completeOnboardingService>[1]) {
  return completeOnboardingService(await getDefaultServerContext(), input);
}
export async function updateProfile(input: Parameters<typeof updateProfileService>[1]) {
  return updateProfileService(await getDefaultServerContext(), input);
}
export async function updatePrivacy(input: Parameters<typeof updatePrivacyService>[1]) {
  return updatePrivacyService(await getDefaultServerContext(), input);
}
export async function updateNutritionGoal(kcalGoal: number | null) {
  return updateNutritionGoalService(await getDefaultServerContext(), kcalGoal);
}
export async function updateReactions(input: Parameters<typeof updateReactionsService>[1]) {
  return updateReactionsService(await getDefaultServerContext(), input);
}
export async function updateNotificationSettings(
  input: Parameters<typeof updateNotificationSettingsService>[1]
) {
  return updateNotificationSettingsService(await getDefaultServerContext(), input);
}
export async function updateCoupleSettings(input: Parameters<typeof updateCoupleSettingsService>[1]) {
  return updateCoupleSettingsService(await getDefaultServerContext(), input);
}
export async function savePushSubscription(input: Parameters<typeof savePushSubscriptionService>[1]) {
  return savePushSubscriptionService(await getDefaultServerContext(), input);
}
export async function deletePushSubscription(endpoint: string) {
  return deletePushSubscriptionService(await getDefaultServerContext(), endpoint);
}
export async function sendTestPush() {
  return sendTestPushService(await getDefaultServerContext());
}
