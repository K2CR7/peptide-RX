/*
What someone is actually trying to get out of a protocol.

These are not invented for onboarding — they are the exact vocabulary every
entry in PEPTIDE_REFERENCE is already tagged with, so a goal picked here is
what decides which peptides are relevant.

IT USED TO REACH THE FUEL SCREEN TOO, through a nutrientKey that chose which
nutrients to tell you to prioritise, and through deriveNutritionGoal below,
which read a cut/maintain/bulk axis off these answers and handed it to a
calorie calculator. Both of those were the app giving dietary advice, and
both are gone with the calculator -- see NutritionScreen for why.
*/

export interface GoalOption {
  /** Matches the strings in PEPTIDE_REFERENCE[].goals exactly. */
  id: string;
  blurb: string;
}

export const GOAL_OPTIONS: GoalOption[] = [
  { id: "Recovery & Healing", blurb: "Soft tissue, joints, training recovery" },
  { id: "Muscle / Bulk", blurb: "Lean mass and strength" },
  { id: "Fat Loss / Lean Out", blurb: "Body composition and appetite" },
  { id: "Sleep & GH Optimization", blurb: "Sleep quality and growth hormone" },
  { id: "Skin & Anti-Aging", blurb: "Skin, hair and collagen" },
  { id: "Longevity", blurb: "Healthspan and cellular ageing" },
  { id: "Cognitive / Nootropic", blurb: "Focus, memory and mood" },
  { id: "Immune Support", blurb: "Immune resilience" },
  { id: "Gut Health", blurb: "Digestion and gut lining" },
  { id: "Libido & Hormones", blurb: "Libido and hormonal balance" },
];
