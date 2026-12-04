# HAKI Feedback, Motion & Tactile Matrix

**Identity:** `Instrument` Dark (`#000000` OLED) + Warm Paper Light (`#F6F6F4`)  
**Physics:** Mechanical detent (`140ms`, `cubic-bezier(0.22, 1, 0.36, 1)`) · Spring `stiffness: 540, damping: 40`  
**Reduced Motion:** Every transition & animated feedback respects `prefers-reduced-motion` (`isReducedMotionPreferred()`).  
**Sound Default:** Opt-in (`soundEnabled === true` required; defaults `false` on first launch).

| Interaction / Moment | Tactile (`src/lib/feedback.js`) | Haptic | Visual / Motion Cue (`<= 600ms`) |
| --- | --- | --- | --- |
| Primary / nav button press | `feedback.tap()` | Light selection tap | `ui-press` GPU `scale(0.97)` (`90ms`) |
| Segmented control / tab switch | `feedback.select()` | Selection tick | Shared `layoutId` spring (`stiffness: 540, damping: 40`) |
| Root tab crossfade (`Today` / `Train` / `History`) | `feedback.tap()` | Light tap | `120ms ease-out` opacity crossfade (`0px` shift, keep-alive scroll preserved) |
| Push / Pop sub-screens (`Body`, `Split`, `Settings`) | `feedback.tap()` | Light tap | `260ms cubic-bezier(0.22, 1, 0.36, 1)` `translate3d(100% -> 0)` + root `-14%` recession |
| Active workout vertical cover (`Start` / `⌄`) | `feedback.tap()` | Light tap | `260ms` GPU vertical cover `translate3d(0, 100%, 0) -> 0` |
| Inline 1-tap set completion (`✓`) | `feedback.setComplete()` | Medium confirmation | Circle turns `--green`, rest timer bar + 4s `Undo` strip appears (`180ms`) |
| Personal record hit on set | `feedback.pr()` | Double celebratory pulse | Monochrome `PR` pill appears inline beside previous set summary |
| Rest timer active countdown | `restTimer` `scaleX` bar | Warning chime if `soundEnabled` | Smooth 2px `bg-ember` hairline `scaleX(progress)` at bottom of floating bar |
| Bottom sheet open / dismiss / swipe-to-close | `feedback.tap()` | Light detent | `200ms` slide + scrim fade, `backStack` LIFO hardware Back integration |
| Swipe set row (`Right`: Log / `Left`: Delete) | `feedback.select()` / `feedback.destructive()` | Threshold detent at `72px` | Gesture-driven `translate3d(x, 0, 0)` with zero React re-renders during drag |
| Keypad / Quick Stepper (`±2.5`, `±0.1`, keys) | `feedback.tap()` / `feedback.detent()` | Light mechanical detent | Instant numeric readout update + 6px `--ember` active focus dot |
| Save / Finish Workout | `feedback.finish()` | Success triple-tap | Summary sheet with `RollingNumber` tonnage readout + Share Graphic export |
