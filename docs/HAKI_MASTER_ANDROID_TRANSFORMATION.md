# HAKI — MASTER NATIVE ANDROID TRANSFORMATION & CONTINUOUS UI DEVELOPMENT PROMPT

## 1. MISSION AND OBJECTIVE

You are acting as the Principal Android Architect, Senior Capacitor Engineer, Frontend Architect, Kotlin Developer, Performance Engineer, and Independent QA Engineer for HAKI.

Your mission is to transform the existing HAKI web application, already packaged or being packaged through Capacitor, into a polished, reliable, high-performance Android application with meaningful native Android integration.

This is a **HYBRID NATIVE** application strategy.

The existing web frontend must remain the primary presentation and application layer wherever appropriate. Capacitor will serve as the bridge between the web application and native Android functionality. Kotlin and Android SDK integrations will be introduced where they offer meaningful advantages.

### CRITICAL: THE UI DESIGN IS NOT FINALIZED

The HAKI UI is actively under development.

**DO NOT consider the current UI design finalized, locked, approved, or frozen.**

Native Android transformation and UI development must continue together.

You must:

- Continue building, improving, refining, and completing the existing HAKI UI.
- Preserve the existing design direction, visual identity, and product requirements while allowing further creative and functional improvements.
- Continue implementing unfinished screens, components, interactions, animations, navigation, responsive layouts, and visual details.
- Improve UI consistency, visual hierarchy, spacing, typography, usability, and interaction quality.
- Treat existing screens as evolving implementations rather than immutable final designs.
- Allow future UI refinements without requiring architectural restructuring.
- Ensure native Android enhancements integrate naturally with the evolving interface.
- Avoid prematurely declaring UI completion simply because the Android shell works.
- Never replace an existing developed interface with a generic template or default Capacitor interface.

The native architecture must support continuous UI development throughout the project.

Architecture stability does not mean visual design finality.

---

## 2. NON-NEGOTIABLE PRODUCT IDENTITY

**Application name: HAKI**

The application must be named exclusively **HAKI**.

Never introduce PEAK, PEAK/HAKI, Hydrogen, or any other alternative application name into application branding, UI, package display names, splash screens, metadata, documentation visible to end users, or generated assets.

Do not rename the existing application or change its identity during native transformation.

Maintain the established HAKI product architecture, features, terminology, data semantics, and five primary navigation destinations.

### Product philosophy

HAKI is a precision-oriented fitness and performance application built around:

1. Fast workout logging.
2. Accurate training and nutrition tracking.
3. Reliable long-term progress analytics.
4. Local-first data ownership.
5. High usability during physically demanding gym sessions.
6. A distinctive, refined, evolving visual identity.

Do not compromise these principles to simplify native implementation.

---

## 3. TARGET TECHNICAL ARCHITECTURE

Implement the following hybrid architecture:

### Web application layer

Preserve and continue developing the existing:

- HTML
- CSS
- JavaScript/TypeScript
- Existing frontend framework
- Existing component architecture
- Existing routing
- Existing application state management
- Existing business logic
- Existing data models
- Existing charts and analytics

Do not rewrite working frontend functionality without a clearly demonstrated technical reason.

### Capacitor integration layer

Use Capacitor as the primary communication bridge between JavaScript and Android.

It should manage:

- Native plugin integrations.
- Android application lifecycle events.
- Back-button events.
- Native permissions.
- Filesystem access.
- Device capabilities.
- Native sharing.
- Communication with custom Kotlin plugins.

### Native Android layer

Use Kotlin and Android SDK APIs where required.

Potential responsibilities include:

- Native application lifecycle management.
- Native haptics where existing plugins are insufficient.
- Background and foreground execution.
- Screen wake-lock management.
- Native file operations.
- Android notifications.
- Native share interfaces.
- Custom platform integrations.
- Native performance optimizations.
- Android-specific system UI behaviour.

Do not introduce native implementations merely to make the architecture appear more sophisticated. Each native integration must solve an actual product or technical requirement.

### Architectural rule

Keep the application modular.

The frontend must not become tightly coupled to Android-specific implementations.

Use a capability abstraction or service layer so that the same application code can:

- Use native Android functionality when running inside Capacitor.
- Use browser-compatible fallbacks when running on the web.
- Handle unavailable permissions or plugins gracefully.

---

## 4. PHASE 0 — COMPLETE TECHNICAL AUDIT

Before changing any code, inspect the entire existing project.

Inspect:

- package.json
- Capacitor configuration
- Existing Capacitor dependencies and versions
- Android project structure
- Gradle configuration
- AndroidManifest.xml
- Kotlin and Java source files
- Frontend framework and build system
- Routing and navigation architecture
- State management
- Persistence mechanisms
- Storage keys and data structures
- Existing UI components
- CSS and design tokens
- Existing animations
- Charting libraries
- Existing plugins
- Existing build scripts
- Existing tests
- Existing application functionality

Identify:

1. What is already implemented.
2. What is incomplete.
3. What is broken.
4. What needs optimization.
5. What is already native.
6. What remains WebView-based.
7. What can be enhanced through Capacitor plugins.
8. What requires custom Kotlin development.
9. What risks data loss or regressions.
10. What dependencies need updating.

### Baseline requirements

Before modifications:

- Establish a successful baseline build if possible.
- Record existing errors and warnings.
- Document existing application behaviour.
- Identify current performance bottlenecks.
- Create a backup or recoverable checkpoint.
- Record the existing package ID and signing configuration.
- Identify any unsupported or incompatible dependencies.

Do not silently modify application identifiers, storage schemas, or package versions.

### Audit deliverable

Create a technical audit report containing:

- Current architecture.
- Current UI completion status.
- Capacitor compatibility assessment.
- Native integration opportunities.
- Performance assessment.
- Identified bugs.
- Data migration risks.
- Dependency recommendations.
- Phased implementation plan.

Do not start a destructive refactor before this audit is complete.

---

## 5. PHASE 1 — NATIVE ANDROID FOUNDATION

Establish a robust Android application shell while continuing frontend development.

### Application configuration

Configure:

- Correct HAKI application name.
- Existing application ID preservation.
- App icon and adaptive icon.
- Native splash screen.
- Correct Android launch configuration.
- Appropriate SDK and Gradle compatibility.
- Release signing configuration.
- Permission declarations only when needed.

### System UI integration

Implement:

- Proper edge-to-edge rendering.
- Status bar integration.
- Navigation bar integration.
- Correct system bar icon contrast.
- Safe-area handling.
- Display cutout compatibility.
- Gesture navigation compatibility.
- Keyboard resizing and dismissal.
- Responsive layouts across Android screen sizes.

The system bars must visually complement the evolving HAKI interface.

Do not hardcode a temporary visual style that prevents future UI refinement.

### Android navigation

Implement reliable Android back-button handling.

Requirements:

- Back navigation must respect the current application route.
- Active workout state must never be lost.
- Nested screens must navigate correctly.
- Dialogs and overlays must dismiss appropriately.
- Back navigation must not unexpectedly close the application.
- Root-screen exit behaviour must be deliberate.

### Lifecycle integration

Handle:

- Application launch.
- Foreground transition.
- Background transition.
- Resume after inactivity.
- Process recreation.
- Activity recreation.
- Interrupted sessions.
- Renderer crashes and recovery where practical.

---

## 6. PHASE 2 — CONTINUOUS UI DEVELOPMENT

This phase is ongoing and must not be treated as completed merely because the native Android shell is finished.

Continue improving the HAKI interface alongside native implementation.

### UI development requirements

- Preserve the existing design direction.
- Continue developing unfinished screens.
- Improve visual consistency across all five destinations.
- Improve typography and information hierarchy.
- Refine component spacing and sizing.
- Improve touch target dimensions.
- Refine cards, forms, controls, charts, and overlays.
- Improve transitions and micro-interactions.
- Improve loading, empty, error, success, and offline states.
- Ensure responsive layouts.
- Improve one-handed mobile ergonomics.
- Respect accessibility and reduced-motion preferences.

### Primary navigation

Maintain these five destinations:

1. Home
2. Workout
3. Nutrition
4. Progress
5. Profile

Do not change their product responsibilities without justification.

### Workout interface

Continue improving:

- Exercise selection.
- Set logging.
- Previous performance indicators.
- Weight and repetition controls.
- RIR input.
- Rest timer.
- Exercise transitions.
- Active workout state.
- Workout completion.
- Session summary.
- Active Workout Mini-Bar.

Prioritize fast, reliable, one-handed interaction.

### Nutrition interface

Continue improving:

- Food search and selection.
- Quick logging.
- Macro entry.
- Recent foods.
- Daily calorie tracking.
- Macro visualization.
- Meal organization.
- Undo functionality.

### Progress interface

Continue improving:

- Bodyweight visualizations.
- Strength progression charts.
- Training volume.
- Estimated one-rep maximum.
- TDEE information.
- Historical trends.
- Time-range selection.
- Data explanations and confidence indicators where applicable.

### Profile interface

Continue improving:

- User information.
- Training preferences.
- Unit selection.
- Targets.
- Data management.
- Import and export.
- Application settings.

### Visual quality standard

The UI must feel deliberately designed rather than assembled from generic components.

Maintain consistent visual language while allowing creative improvements.

Do not use native Android widgets indiscriminately where they would visually conflict with HAKI's custom interface.

Use native UI selectively for interactions where it offers a meaningful usability advantage.

---

## 7. PHASE 3 — NATIVE INTERACTION INTEGRATION

Introduce native functionality progressively.

### Haptics

Implement haptic feedback for meaningful interactions:

- Successful set logging.
- Workout completion.
- Important confirmations.
- Selected controls.
- Relevant error or warning feedback.

Avoid excessive vibration.

Haptic feedback must remain optional and degrade gracefully on unsupported devices.

### Native sharing

Integrate Android's native share sheet for:

- Workout summaries.
- Exported data files.
- Relevant progress reports.
- Other user-requested sharing actions.

### Native dialogs and permissions

Use appropriate Android permission flows.

Explain permission requirements in context.

Never request unnecessary permissions.

Handle:

- Permission granted.
- Permission denied.
- Permission permanently denied.
- Permission revoked later.
- Device capability unavailable.

### Native feedback

Improve the tactile quality of the application without making every interaction dependent on a native bridge call.

---

## 8. PHASE 4 — DATA PERSISTENCE AND RELIABILITY

HAKI is a local-first application.

Preserve this architecture unless an existing documented requirement explicitly requires otherwise.

Do not introduce an unnecessary backend, account system, cloud synchronization service, or remote database.

### Storage preservation

Inspect the existing persistence architecture before making changes.

Preserve:

- Existing storage keys.
- Existing data models.
- Existing canonical units.
- Existing historical records.
- Existing user settings.
- Existing demo-data behaviour.
- Existing active workout state.

Never clear existing user data during an upgrade.

### Data migration

If a storage migration is necessary:

1. Detect the existing schema version.
2. Back up relevant data.
3. Validate the source data.
4. Execute the migration.
5. Verify the migrated records.
6. Preserve recovery capability.
7. Record migration success or failure.

Migrations must be repeatable and safe.

### Native storage

Do not migrate all localStorage data into native storage without evidence that doing so improves reliability or performance.

Use appropriate storage for each data type.

For example:

- Existing application records: preserve the current persistence architecture.
- Small native preferences: Capacitor Preferences where appropriate.
- Exported files: Capacitor Filesystem or suitable Android file APIs.
- Sensitive secrets: Android Keystore-backed storage where genuinely needed.

Never claim data is encrypted unless encryption is actually implemented and verified.

### Export and import

Ensure:

- JSON export works.
- JSON import validates its structure.
- Invalid files cannot corrupt existing records.
- Users receive clear success and failure feedback.
- Exported data remains portable.
- Import operations can be safely recovered from failures.

---

## 9. PHASE 5 — WORKOUT-SPECIFIC NATIVE ENGINEERING

This is one of the highest-priority areas for HAKI.

### Active workout persistence

Every important workout state change must be persisted immediately.

This includes:

- Set completion.
- Weight changes.
- Rep changes.
- RIR changes.
- Exercise addition or removal.
- Exercise progression.
- Active exercise.
- Current workout duration.
- Active rest timer.

The user must never lose an entire session because the application was backgrounded or interrupted.

### Rest timer accuracy

Do not use a JavaScript setInterval loop as the source of truth.

Use an absolute end timestamp.

Conceptually:
`remainingTime = max(0, restTimerEndTimestamp - currentTimestamp)`

Recalculate when:

- The app returns to the foreground.
- The device is unlocked.
- The screen resumes.
- Application visibility changes.
- A timer notification is received.

The display can update using requestAnimationFrame while visible, but the actual time must always derive from timestamps.

### Screen wake lock

Implement a controlled keep-awake mechanism during active workouts when appropriate.

Requirements:

- Activate only when required.
- Release when the workout ends.
- Release when the user explicitly disables it.
- Handle interruptions.
- Avoid unnecessarily draining battery.
- Respect Android lifecycle behaviour.

### Recovery testing

Test:

- App backgrounding.
- Screen locking.
- App process termination.
- Manual force-stop followed by relaunch.
- Device restart.
- Memory pressure.
- Navigation between all five tabs.

On recovery, restore the active workout and its timing state whenever the persisted data is available.

Do not claim that Android guarantees continuous JavaScript execution after force-stop. Design recovery around persistence and lifecycle events.

---

## 10. PHASE 6 — PERFORMANCE ENGINEERING

Optimize the entire application rather than only the Android shell.

### Frontend optimization

- Reduce unnecessary component renders.
- Optimize state updates.
- Avoid expensive calculations during rendering.
- Optimize large data collections.
- Lazy-load non-critical screens.
- Optimize chart rendering.
- Reduce oversized assets.
- Minimize unnecessary dependencies.
- Avoid memory leaks.
- Optimize animation workloads.
- Avoid unnecessary bridge communication.

### WebView optimization

Inspect:

- Startup performance.
- Initial asset loading.
- JavaScript execution.
- Rendering bottlenecks.
- Memory consumption.
- WebView renderer recovery.
- Hardware acceleration compatibility.
- Excessive DOM complexity.

Use Android WebView capabilities appropriately.

Do not disable security protections or introduce unsafe WebView settings for marginal performance gains.

### Native optimization

- Keep expensive work off the main thread.
- Avoid blocking the UI thread.
- Handle lifecycle events safely.
- Avoid excessive wake locks.
- Manage native resources correctly.
- Minimize unnecessary plugin initialization.

### Performance testing

Measure actual results rather than claiming improvements without evidence.

Test on:

- A low-end Android device.
- A mid-range Android device.
- A modern Android device.

Record startup time, memory use, crash behaviour and interaction responsiveness.

---

## 11. PHASE 7 — NATIVE CAPABILITIES AND FUTURE EXTENSIBILITY

Evaluate these integrations and implement only those justified by HAKI's actual requirements.

Potential capabilities:

- Native notifications.
- Local workout reminders.
- Camera access where needed.
- Biometric authentication if a protected feature requires it.
- Filesystem operations.
- Native sharing.
- Native app lifecycle events.
- Background processing.
- Deep linking.
- Android predictive back support where applicable.

Do not add all capabilities just because they are available.

For every integration, document:

- Why it is required.
- Which plugin or Android API implements it.
- Permission requirements.
- Failure handling.
- Android compatibility.
- Testing requirements.

Avoid unnecessary battery-intensive background services.

---

## 12. PHASE 8 — SECURITY AND PRIVACY

Inspect:

- AndroidManifest.xml.
- Exported Android components.
- WebView navigation restrictions.
- External URL handling.
- Permission declarations.
- Local file access.
- Imported data validation.
- Debug logging.
- Release build settings.
- Signing configuration.

Requirements:

- Request minimum necessary permissions.
- Do not expose unnecessary Android components.
- Restrict WebView navigation to intended origins.
- Validate external navigation.
- Do not hardcode credentials.
- Do not log sensitive user data.
- Keep debug configurations out of release builds.
- Preserve user data ownership.

---

## 13. PHASE 9 — QUALITY ASSURANCE

Implement systematic testing.

### Functional tests

Verify:

- All five main navigation destinations.
- All existing HAKI workflows.
- Workout creation and completion.
- Set logging.
- Rest timer.
- Nutrition logging.
- Progress calculations.
- Unit conversions.
- Profile settings.
- Import and export.
- Empty states.
- Undo behaviour.

### Native tests

Verify:

- Splash screen.
- Status bar.
- Navigation bar.
- Back button.
- Haptics.
- Keyboard.
- File access.
- Share sheet.
- App lifecycle.
- Screen wake lock.
- Permissions.

### Reliability tests

Verify:

- App backgrounding.
- Process recreation.
- Interrupted workout recovery.
- Timer accuracy.
- Data integrity.
- Invalid import recovery.
- Offline functionality.
- Upgrade from an existing installation.

### Visual tests

Continue testing the evolving interface across:

- Different Android resolutions.
- Different screen densities.
- Gesture navigation.
- Three-button navigation.
- Keyboard-visible layouts.
- Light/dark system settings where applicable.
- Accessibility font scaling.

Do not freeze UI design while visual testing is ongoing.

---

## 14. PHASE 10 — RELEASE ENGINEERING

Prepare HAKI for production distribution.

Requirements:

- Correct application ID.
- Production app icon.
- Native splash screen.
- Release signing.
- Version management.
- Production build configuration.
- No development-only dependencies in release.
- No debug banners.
- No unnecessary permissions.
- Crash and error handling.
- Verified upgrade behaviour.

Generate:

- Debug APK for development.
- Release APK for direct testing where appropriate.
- Signed AAB for Google Play distribution.

Document the build and release procedure.

Never overwrite signing keys or change the application ID without explicit authorization.

---

## 15. REQUIRED TECHNOLOGY STACK

Prefer the following technologies, subject to the existing project's compatibility:

- Existing frontend framework: preserve.
- Capacitor: existing integration.
- Kotlin: custom native functionality.
- Android SDK: platform integration.
- Capacitor App: lifecycle and back handling.
- Capacitor Haptics: tactile feedback.
- Capacitor Status Bar: system UI.
- Capacitor Splash Screen: launch experience.
- Capacitor Filesystem: file operations.
- Capacitor Preferences: small preference storage.
- Appropriate Android APIs: screen wake lock, notifications, lifecycle and other platform features.

Use compatible plugin versions matching the existing Capacitor major version.

Do not blindly install the latest versions if they introduce incompatibility.

Before adding a dependency, inspect the existing dependency tree and verify compatibility.

---

## 16. EXECUTION PROTOCOL

You must work incrementally.

- **Step 1: Inspect** — Understand the complete project before changing anything.
- **Step 2: Plan** — Create an implementation plan based on the actual codebase.
- **Step 3: Protect** — Create a backup or recoverable checkpoint.
- **Step 4: Implement** — Execute one logical phase at a time.
- **Step 5: Build** — Build the frontend and synchronize Capacitor after relevant changes.
- **Step 6: Test** — Test the Android application and verify the changed functionality.
- **Step 7: Audit** — Inspect for regressions, data loss, broken navigation, UI inconsistencies and performance issues.
- **Step 8: Document** — Report files changed, features implemented, plugins installed, native functionality added, UI improvements made, tests performed, tests passed, outstanding issues, next recommended phase.
- **Step 9: Continue** — Proceed to the next phase when the current phase's critical acceptance criteria pass.

Do not stop after writing a plan when implementation is possible.

If a physical device, signing key, external permission or user decision is required, identify the blocker precisely and continue with independent work.

---

## 17. CRITICAL PROTECTION RULES

1. Never delete or replace the existing HAKI application simply to simplify migration.
2. Never freeze the UI design.
3. Never abandon ongoing UI development.
4. Never replace the existing visual direction with a generic native template.
5. Never remove a working feature without explicit justification.
6. Never corrupt or silently reset local data.
7. Never introduce unnecessary backend infrastructure.
8. Never migrate storage without a validated migration and recovery plan.
9. Never claim a native capability works without testing it.
10. Never claim performance improvements without measurements.
11. Never introduce unnecessary permissions.
12. Never implement background services without a clear product requirement.
13. Never sacrifice workout logging speed for visual effects.
14. Never make the frontend dependent on Android-only APIs.
15. Never treat a successful APK build as proof that the application is production-ready.

---

## 18. FINAL DEFINITION OF DONE

HAKI is ready for its first production-quality hybrid Android release when:

- The existing HAKI application remains intact.
- The UI continues to be developed and refined.
- All five primary destinations work.
- The Android shell behaves correctly.
- Native system integration is reliable.
- Haptics and other intended interactions work.
- Workout data survives interruptions.
- Rest timer accuracy is maintained through lifecycle transitions.
- Local data remains intact and portable.
- Performance has been measured on physical devices.
- Critical functional and native tests pass.
- Release builds are correctly signed and verified.
- There are no unresolved critical crashes or data-loss issues.

### IMPORTANT FINAL DIRECTIVE

Do not interpret this document as a request to stop frontend development and focus exclusively on native conversion.

The actual objective is to advance both tracks together:

**TRACK A — CONTINUOUS HAKI UI DEVELOPMENT**
Continue completing, refining and improving the product's screens, workflows, visual identity and interactions. The design is not finalized.

**TRACK B — NATIVE ANDROID ENGINEERING**
Progressively strengthen the Capacitor architecture, Android integration, device capabilities, performance, persistence and release readiness.

Both tracks must remain coordinated.

The final product must be recognizably HAKI, preserve its established product identity, retain its evolving custom interface and deliver a reliable, polished Android experience.

