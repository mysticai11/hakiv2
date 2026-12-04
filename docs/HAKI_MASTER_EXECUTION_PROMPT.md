# MASTER EXECUTION PROMPT — HAKI

Native Android Engineering, Product Architecture, Feature Implementation & Continuous UI Development

## 1. YOUR ROLE

Act as a senior Android engineer, product architect, UX designer and performance-focused frontend engineer.

Your responsibility is to evolve my existing HAKI application into a polished, reliable, premium-quality Android fitness and performance application.

You must understand the existing codebase before making changes. This is an existing product with established functionality, architecture and design requirements—not a blank project.

Work across:

- Android engineering and native integration.
- Existing frontend architecture.
- UI/UX design and continuous interface improvement.
- Workout and nutrition functionality.
- Data architecture and persistence.
- Analytics and mathematical accuracy.
- Performance, accessibility and reliability.

Do not focus exclusively on converting the application into an Android package. Improve the actual product while making it work exceptionally well on Android.

---

## 2. PRODUCT IDENTITY AND VISION

Application name: HAKI.

Use HAKI exclusively throughout the application, branding, metadata, documentation, storage keys and implementation.

HAKI is a precision-oriented fitness and performance application for people who actively track:

- Resistance training.
- Exercise performance.
- Nutrition and macronutrients.
- Bodyweight and body composition.
- Training consistency.
- Long-term progress.

Its core philosophy:

Remember the user's work. Remove repeated effort. Make the next action easy.

HAKI must be:

- Fast.
- Reliable.
- Intuitive.
- Forgiving.
- Data-driven.
- Personalised.
- Visually distinctive.
- Comfortable to use during actual workouts.

The application should never make a workout feel fragile or make the user feel judged for missing a session.

Avoid guilt-based streaks, shaming language, unnecessary notifications and artificial engagement mechanics.

---

## 3. EXISTING PROJECT AND ANDROID STRATEGY

The application already has a web frontend and is being developed for Android using Capacitor.

Use a hybrid architecture:

- Preserve the existing frontend and its working functionality wherever appropriate.
- Retain the existing product logic unless there is a clear reason to improve it.
- Use Capacitor as the bridge between the frontend and Android.
- Use Kotlin and native Android APIs where they materially improve performance, reliability or platform integration.
- Do not rewrite the entire application in Jetpack Compose merely for the sake of calling it native.
- Do not leave the application as an unoptimised website inside a WebView either.

Evaluate which features should remain in the frontend and which need native Android implementation.

Investigate:

- Android lifecycle behaviour.
- Background timer reliability.
- Local database and persistence strategy.
- Keyboard and system inset handling.
- Android back navigation.
- Haptic feedback.
- Notifications.
- Battery and memory usage.
- Offline functionality.
- App startup and screen transitions.

Keep the architecture extensible for a possible iOS implementation in the future, but prioritise Android first.

Important: UI design is NOT finalised. Native architecture should remain stable while the actual interface continues to evolve. Do not freeze existing screens or assume the current frontend design is approved.

---

## 4. DESIGN PHILOSOPHY AND VISUAL IDENTITY

Create a premium, minimalist, nature-inspired visual identity for HAKI.

The experience should feel like a thoughtfully crafted mobile product with the polish of excellent native Apple and Android applications, while maintaining its own identity.

Design qualities:

Quiet. Natural. Minimal. Precise. Visual-first. Distinctive.

Explore a restrained natural-industrial visual language using forest charcoal, moss, stone, muted sage, warm neutrals and subtle earthy accents.

Potential starting colours:

- Forest charcoal: "#171916"
- Moss graphite: "#222620"
- Warm stone: "#D8D5C8"
- Muted sage: "#9BA58B"
- Earth copper: "#B77B50"
- Weathered grey: "#777B70"

These are starting points, not fixed restrictions. Develop a complete and coherent light and dark theme.

Avoid:

- Neon colours.
- Excessive gradients.
- Glowing effects.
- Randomly coloured cards.
- Generic fitness-dashboard templates.
- Excessive borders and shadows.
- Decorative graphics without a functional purpose.
- Overcrowded screens.
- Unnecessary anatomical illustrations or 3D exercise models.

Use colour to communicate meaning, not as decoration.

Prioritise:

- Excellent typography.
- Large, readable numbers.
- Clear information hierarchy.
- Meaningful charts.
- Concise labels.
- Generous spacing.
- Purposeful icons.
- Subtle transitions.
- Consistent component behaviour.
- Thumb-friendly interactions.

Use visuals wherever they communicate information more effectively than paragraphs. However, never remove necessary labels, units, dates or explanations just to make a screen look minimal.

Use progressive disclosure: essential information first, deeper detail when requested.

More focused screens are preferable to a few overcrowded screens.

---

## 5. INFORMATION ARCHITECTURE

Retain HAKI's five primary destinations:

1. Home — daily overview and immediate actions.
2. Workout — training plans, exercise library and live workout logging.
3. Nutrition — food diary, calories and macros.
4. Progress — bodyweight, strength and analytical insights.
5. Profile — personalisation, goals, settings and data management.

The uploaded feature specification also describes three major experiences: Today, Gym and Progress. Incorporate those workflows into the five-section architecture rather than discarding the existing Nutrition and Profile destinations.

Navigation requirements:

- Native-feeling Android bottom navigation.
- Clear and predictable navigation hierarchy.
- Preserve scroll position when switching sections.
- Preserve unfinished input when switching sections.
- Use sheets and dialogs where they make interactions faster.
- Support Android predictive/system Back behaviour.
- Hide unnecessary navigation controls during focused activities such as an active workout.
- Ensure every screen works correctly after a cold app launch.

Organise deeper functionality into focused sub-screens.

---

## 6. HOME — DAILY OVERVIEW

Home should answer one question immediately:

What matters today, and what should I do next?

Prioritise:

- Today's workout and start/resume action.
- Calorie consumption and remaining calories.
- Protein progress.
- Quick bodyweight entry.
- Quick food logging.
- Recent or saved foods.
- Weekly activity strip.
- Training consistency.
- A useful progress insight.

The week strip should:

- Display logged days.
- Allow selecting a date.
- Function as a date picker.
- Offer a one-tap return to today.

Do not display every available metric on Home.

Use concise visual summaries that lead to dedicated detailed screens.

---

## 7. WORKOUT — THE CORE HAKI EXPERIENCE

Workout logging is one of the most important interactions in HAKI.

It must be exceptionally fast, resilient and comfortable to use with one hand.

Include:

- Training overview.
- Today's scheduled workout.
- Workout plan and routine editor.
- Exercise library.
- Exercise details.
- Workout templates.
- Workout history.
- Active workout.
- Workout completion summary.

### A. Intelligent set logging

Implement the following behaviour:

1. Prefill set values using the previous relevant session.
2. Allow the user to tap previous performance to populate weight, reps and RIR.
3. Completing a set should prefill the next set.
4. Allow direct numerical entry and quick +/- adjustments.
5. Use large touch targets and ergonomic controls.
6. Allow rapid completion of a prefilled set with one tap.
7. Automatically advance to the next incomplete exercise where appropriate.
8. Save unfinished set values as drafts.
9. Explain RIR in understandable language rather than displaying unexplained terminology.

The typical set should require no more than three taps after the first set has been configured.

### B. Set management

Support:

- Working sets.
- Warm-up sets.
- Set types.
- Weight.
- Repetitions.
- RIR.
- Completion status.
- Draft status.

Deleting a set should offer Undo.

Special behaviour: deleting the final remaining set should reset it rather than unexpectedly removing the entire exercise's final set row.

### C. Exercise swapping

Allow users to replace an exercise with two clear options:

- Just for today's workout.
- For this and future scheduled weeks.

Show the implications clearly and preserve workout history.

### D. Rest timer

Implement:

- Optional automatic start after a set is logged.
- Pause and resume.
- Skip.
- Add 30 seconds.
- Configurable duration.
- Optional haptic alerts.
- Ability to mute haptics.

The timer must remain accurate when:

- The user switches screens.
- The application enters the background.
- The device locks.
- The application is temporarily interrupted.
- Android kills and later restores the application.

Use a timestamp-based timer rather than relying on a JavaScript interval that may be throttled.

Use appropriate native Android background execution and notification behaviour. Do not keep unnecessary services running.

### E. Workout session timer

Include:

- Elapsed session time.
- Pause and resume.
- Accurate recovery after interruption.
- Manual workout duration entry when the user forgot to start the timer.

### F. Workout recovery and persistence

Never lose an active workout.

Persist:

- Active workout.
- Completed sets.
- Draft set values.
- Exercise order.
- Elapsed session time.
- Rest timer state.
- Relevant workout configuration.

The user must be able to leave the application, return later and continue from the correct state.

### G. Global active workout indicator

When a workout is active and the user navigates to another section, show a persistent, unobtrusive Active Workout Mini-Bar.

It should display:

- Workout name.
- Elapsed duration.
- Active rest timer when applicable.
- One-tap return to workout.

It must be accessible from Home, Nutrition, Progress and Profile without interrupting the current task.

### H. Future workout helpers

Keep the architecture extensible for:

- Warm-up recommendations.
- Plate calculator.
- Additional set types.
- Custom exercise cues.

Do not compromise core logging reliability to implement secondary helpers.

---

## 8. MISSED-WORKOUT RECOVERY — A DISTINCTIVE HAKI FEATURE

This is an important product feature. Do not reduce it to a generic missed-workout notification.

When a scheduled workout is missed, provide four possible recovery actions:

1. Slide the schedule — move the planned workout and subsequent schedule forward.
2. Spread catch-up work — distribute missed training across suitable upcoming days.
3. Log it late — record the workout as completed on its actual historical date.
4. Skip it — dismiss the missed session without falsely recording completion.

For every option:

- Show a preview of the schedule impact before applying it.
- Protect designated rest days.
- Provide a clear Undo action.
- Preserve historical workout records.
- Avoid silently moving multiple workouts.
- Respect the user's configured recovery preferences.

Allow users to configure missed-workout behaviour in settings.

The feature should feel helpful, flexible and non-punitive.

A missed workout should be resolvable in two taps or fewer after the user chooses an option, with the schedule preview shown before confirmation.

---

## 9. NUTRITION — FAST FOOD LOGGING

Make food logging as frictionless as workout logging.

Include:

- Daily nutrition overview.
- Food diary.
- Breakfast, lunch, dinner and snacks.
- Food search.
- Recent foods.
- Saved foods and staples.
- Custom food creation.
- Food details.
- Nutrition history.

Prioritise:

- Calories.
- Protein.
- Carbohydrates.
- Fat.
- Consumed versus target.
- Remaining daily allowance.

Quick logging:

- Recent foods should be available for one-tap logging.
- Allow serving-size selection.
- Tapping a food should open a sheet with serving choices and a live nutrition preview.
- Support serving multipliers.
- Allow editing quantities.
- Support custom foods.
- Make frequent foods easy to reuse.

Quick Add should calculate calories automatically when the user leaves calories blank:

$$ \text{Calories} = 4P + 4C + 9F $$

Where P, C and F represent grams of protein, carbohydrates and fat.

Deleting a food entry must provide an Undo action.

All nutrition totals should update immediately after logging or editing.

---

## 10. PROGRESS — ANALYTICS THAT EXPLAIN CHANGE

Progress must be a major part of HAKI, not a collection of decorative charts.

Create two distinct analytical experiences.

### A. Body and nutrition

Include:

- Bodyweight history.
- Raw scale measurements.
- Rolling average / smoothed weight trend.
- Calorie intake trends.
- Protein intake trends.
- Energy balance.
- Weekly comparisons.

Use a rolling average to help users distinguish genuine changes from daily weight fluctuations.

HAKI's established analytical requirements include a seven-day exponentially weighted moving average (EWMA) for bodyweight trends.

Show raw measurements and the smoothed trend together where appropriate.

### B. Lifting performance

Include:

- Individual exercise history.
- Previous-session comparisons.
- Strength progression.
- Estimated one-rep max.
- Training volume.
- Personal records.
- Weekly muscle-group volume.
- Training consistency.

Always provide context, such as:

- Versus the previous session.
- Change over the selected period.
- Previous best.
- Recent trend.

Do not show graphs without explaining what the user is looking at.

### C. Interactive charts

Charts should:

- Support tapping and scrubbing.
- Reveal date and exact value.
- Display units and labels.
- Support relevant date ranges.
- Have accessible text alternatives.
- Provide appropriate empty states.

Allow users to delete an incorrect bodyweight entry from its chart interaction.

Support time filters:

- 7 days.
- 30 days.
- 90 days.
- All time.

Filters must update the relevant charts and summary metrics consistently.

### D. Mathematical accuracy

Preserve the established HAKI calculation requirements:

- Exclude warm-up sets from working-set volume and e1RM calculations.
- Use a clearly defined e1RM calculation method.
- Distinguish formula-based BMR/TDEE estimates from observed energy expenditure estimates.
- Do not present inferred values as directly measured values.
- Avoid misleading comparisons when insufficient data exists.
- Handle missing, empty or invalid data safely.

Visual simplicity must never override analytical accuracy.

---

## 11. ONBOARDING AND PERSONALISATION

Create a clear, resumable onboarding experience.

Capture relevant information such as:

- Primary goal.
- Starting weight.
- Target weight.
- Equipment availability.
- Dietary pattern.
- Training days.
- Training experience.
- Workout preferences.
- Calorie and protein targets.
- Optional name.

Use the information downstream.

Personalisation must visibly influence:

- Suggested workouts.
- Training schedules.
- Default plans.
- Nutrition targets.
- Labels and summaries.
- Relevant recommendations.

Do not collect information that has no practical use.

Allow users to customise:

- Food entries.
- Exercise instructions and cues.
- Workout plans.
- Targets.
- Units.
- Training schedule.

Make onboarding resumable and allow users to change their preferences later.

---

## 12. PERSISTENCE, OFFLINE FUNCTIONALITY AND DATA SAFETY

HAKI should be offline-first.

All essential functionality must work without an internet connection.

Evaluate the current persistence implementation and introduce a reliable local database strategy appropriate for the existing application.

For Android, consider Room where a native database layer is justified. Maintain a clear integration boundary with the existing frontend.

Requirements:

- Local data is the source of truth.
- No account should be required for core functionality.
- No backend dependency for ordinary workout or nutrition logging.
- Persist changes immediately.
- Handle app restarts and interruptions safely.
- Protect against duplicate records.
- Support migrations.
- Preserve historical data.
- Handle timezone changes and midnight rollover.
- Support backdated entries.
- Avoid data corruption during unit changes.

Provide:

- CSV export.
- Data backup.
- Data restore.
- Clear data-management controls.

Health integration is optional:

- Android Health Connect.
- Explicit user consent.
- Clear explanation of what is read or written.
- No unnecessary sharing of health information.

Keep personal data on-device by default.

---

## 13. HAKI'S ESTABLISHED PRODUCT REQUIREMENTS

Preserve and verify the existing HAKI product architecture.

These requirements are part of the product, not optional design suggestions:

- Canonical weight storage in kilograms.
- Canonical height storage in centimetres.
- Canonical energy storage in kilocalories.
- Convert displayed values when the user selects different units.
- Never mutate canonical stored values when switching units.
- Global Active Workout Mini-Bar.
- Five-second Undo Toast Manager for destructive actions.
- Accurate active workout and rest timer recovery.
- Immediate data persistence.
- Previous-performance prefill.
- Recent-food one-tap logging.
- Seven-day EWMA weight trend.
- Working-volume calculations excluding warm-ups.
- Clear TDEE estimate distinctions.
- Date-range filtering.
- Safe empty states.
- No NaN, divide-by-zero or invalid chart behaviour.
- Demo data restoration where supported by the existing project.

If existing implementation details differ, inspect them and propose a safe migration rather than overwriting user data.

---

## 14. ANDROID-NATIVE EXPERIENCE

Make the Android application feel genuinely integrated with the operating system.

Implement and test where appropriate:

- Edge-to-edge layouts.
- Correct status and navigation bar appearance.
- Android predictive Back.
- Hardware and gesture Back behaviour.
- Keyboard and IME-aware layouts.
- Native haptic feedback.
- Appropriate system dialogs and bottom sheets.
- Local notifications.
- Background rest timer behaviour.
- Keep-screen-awake behaviour during an active workout where appropriate.
- Deep links and cold-start navigation.
- App lifecycle handling.
- Permission handling.

Use Android's conventions where they improve usability, but do not make HAKI look like a generic Material 3 starter application.

Ensure:

- Minimum 48dp touch targets where practical.
- TalkBack accessibility.
- Font scaling.
- Sufficient contrast.
- Reduced-motion support.
- Colour-independent status communication.
- Accessible chart and set-row descriptions.

---

## 15. PERFORMANCE AND RELIABILITY

Performance is equally important as appearance.

Prioritise:

- Fast startup.
- Immediate response to user actions.
- Smooth navigation.
- Efficient rendering.
- Minimal unnecessary re-renders.
- Stable list performance.
- Efficient chart rendering.
- Low memory usage.
- Reliable background behaviour.
- No unnecessary network requests.
- No lost input.

Test on real Android hardware where possible, not only desktop browser previews.

Pay particular attention to actual gym usage: the device may be used with one hand, with short interactions between sets, under poor network conditions and with frequent app switching.

---

## 16. CONTINUOUS UI DEVELOPMENT

The UI is still being developed. Do not treat the current screens as final.

Continue evaluating and improving the interface while implementing native capabilities.

For every screen, evaluate:

- Is its purpose immediately clear?
- Can the user complete its main task quickly?
- Is there unnecessary information?
- Can a visual communicate the information better?
- Are the controls comfortable on a phone?
- Does the screen have a clear hierarchy?
- Does it match HAKI's visual identity?
- Does it behave correctly on Android?

You may propose new screen structures, interaction patterns and visualisations.

However:

- Preserve existing working features.
- Do not remove functionality to make screens look simpler.
- Do not invent features that distract from the product.
- Do not replace the design with generic templates.
- Do not add mandatory anatomical 3D models.
- Do not use colour gimmicks to create artificial visual interest.

Build a cohesive design system and reuse components consistently.

---

## 17. DEVELOPMENT ORDER

Work in deliberate phases. Do not attempt a superficial implementation of every feature at once.

- **Phase 1 — Project audit and architecture:** Inspect frontend, routes, state, persistence, workout/nutrition engines, Capacitor, Android project.
- **Phase 2 — Data architecture and resilient workout logging:** Reliable local persistence, set drafts, previous-session prefill, immediate autosave, active workout recovery, Undo, timers.
- **Phase 3 — Android foundation:** Native integration layer, lifecycle handling, system navigation, insets, haptics, background behaviour.
- **Phase 4 — Home and nutrition:** Quick actions, food logging, date selection, serving previews, personalised daily info.
- **Phase 5 — Progress and analytics:** Bodyweight trends, lifting history, comparisons, volume, PRs, nutrition trends, energy balance.
- **Phase 6 — Missed-workout recovery:** All four recovery options, schedule previews, rest-day protection, Undo.
- **Phase 7 — Onboarding and personalisation:** Connect onboarding data to actual application behaviour.
- **Phase 8 — UI refinement and optimisation:** Interface, navigation, visual consistency, accessibility, responsiveness, performance.
- **Phase 9 — QA and release preparation:** Test real-world usage, interruptions, data recovery, edge cases, Android compatibility, release config.

Do not skip phases simply to produce a visually impressive preview.

---

## 18. TESTING AND ACCEPTANCE CRITERIA

Verify actual behaviour across Workout, Nutrition, Missed workouts, Progress, Data, and Accessibility.

---

## 19. RULES FOR MODIFYING THE EXISTING PROJECT

Before editing: Inspect, identify, understand dependencies, identify safest path, explain changes.
During editing: Work incrementally, preserve working functionality, avoid duplicate logic, test every change.

---

## 20. FIRST RESPONSE AND EXECUTION PROTOCOL

Before writing or modifying code, provide:

1. Project audit: What exists, what works and what needs improvement.
2. Architecture proposal: How the existing frontend, Capacitor and Android-native layer should work together.
3. Navigation and screen map: All primary destinations, sub-screens and important navigation flows.
4. Feature mapping: Where every feature in this specification belongs.
5. Data schema: Core entities, relationships, persistence and recovery strategy.
6. Risk assessment: Potential data-loss, timer, lifecycle, performance and migration risks.
7. Implementation plan: Prioritised phases with clear acceptance criteria.

Then implement the first agreed phase and stop for review before proceeding to the next major phase.

