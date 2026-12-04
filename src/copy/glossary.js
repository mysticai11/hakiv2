/**
 * Plain-language fitness & metric glossary for HAKI.
 * Shared across screens so terms stay consistent, clear, and beginner-friendly.
 */

export const HAKI_GLOSSARY = {
  e1rm: {
    term: 'Estimated 1-Rep Max',
    short: 'Estimated 1RM',
    explanation:
      'An estimate of the heaviest weight you could lift for 1 clean rep, calculated from your best working set (excluding warm-ups).',
  },
  rir: {
    term: 'Reps Left (RIR)',
    short: 'Reps left',
    explanation:
      'How many good reps you felt you still had left when you racked the weight. 0 means max effort; 2–3 means controlled working effort.',
  },
  volume: {
    term: 'Working Volume',
    short: 'Volume',
    explanation:
      'Total load lifted across working sets (weight × reps). Warm-up sets are left out so prep sets never skew your numbers.',
  },
  doubleProgression: {
    term: 'Double Progression',
    short: 'Next target',
    explanation:
      'First add reps until you hit the top of your target rep range across working sets, then bump the weight on your next session.',
  },
  weeklySets: {
    term: 'Weekly Working Sets',
    short: 'Weekly sets',
    explanation:
      'Completed non-warm-up sets per muscle over the past 7 days compared against your program target.',
  },
  weightAverage: {
    term: '7-Day Average',
    short: '7-day trend',
    explanation:
      'Rolling 7-day body-weight average that smooths out daily water and meal swings to show your real direction.',
  },
  warmupSets: {
    term: 'Warm-Up Sets',
    short: 'W sets',
    explanation:
      'Lighter prep sets marked W. They stay visible in your log without counting toward PRs, e1RM, or weekly working volume.',
  },
  consistency: {
    term: 'Weekly Consistency',
    short: 'Consistency',
    explanation:
      'Tracks active training weeks where you hit your planned sessions without punishing gaps for travel or rest.',
  },
};

export function getGlossaryEntry(key) {
  return HAKI_GLOSSARY[key] || null;
}
