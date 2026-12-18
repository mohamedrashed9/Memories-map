// js/plan-store.js
// Where the plans on the map are kept. Today they live in this phone's storage; every other file reads and writes
// plans only through these functions, and cloud-sync.js keeps them in step with Firebase.

import { readSaved, writeSaved } from "./ui.js?v=c0efbc8f";

const PLANS_KEY = "plans";
export const PLAN_TEXT_MAX_LENGTH = 140;

const readList = (key) => {
  const plans = readSaved(key, []);
  return Array.isArray(plans) ? plans : [];
};

/** Every saved plan. A plan is { id, text, date, kind, at }: `date` is "YYYY-MM-DD" once it happened, or "" while it is
 * still a plan; `kind` is one of the kinds in plan-map.js (missing on plans saved before kinds existed); `at` is when it was
 * last saved, so the newest edit wins when two phones changed it. */
export const loadPlans = () => readList(PLANS_KEY);

/** Saves a new plan, or changes the one with the same id, and returns the saved plan. */
export function savePlan({ id, text, date, kind }) {
  const plan = { id: id ?? Date.now().toString(36), text: text.trim().slice(0, PLAN_TEXT_MAX_LENGTH), date: date || "", kind: kind || "", at: Date.now() };
  const plans = readList(PLANS_KEY);
  const index = plans.findIndex((saved) => saved.id === plan.id);
  if (index === -1) plans.push(plan);
  else plans[index] = plan;
  writeSaved(PLANS_KEY, plans);
  return plan;
}

/** Takes a plan off (the trash keeps a copy of it, see trash-store.js). */
export function deletePlan(id) {
  // cloud-sync.js sends the deletion: Firebase had this plan and the phone no longer does
  const plans = readList(PLANS_KEY);
  if (plans.some((plan) => plan.id === id))
    writeSaved(
      PLANS_KEY,
      plans.filter((plan) => plan.id !== id),
    );
}
