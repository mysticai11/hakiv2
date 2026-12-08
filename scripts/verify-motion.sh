#!/usr/bin/env bash
# Machine check that the HAKI motion kit is actively wired across src/ and app/.
# Usage: bash scripts/verify-motion.sh [dirs...]     (default: src app)
if [ "$#" -gt 0 ]; then
  TARGETS=("$@")
else
  TARGETS=("src" "app")
fi

MIN_PRESS=${MIN_PRESS:-10}
MIN_RAIL=${MIN_RAIL:-4}
MIN_ROLL=${MIN_ROLL:-2}
MIN_HAPTIC=${MIN_HAPTIC:-8}
MIN_HOLD=${MIN_HOLD:-2}

fail=0
app_scan() {
  grep -rEn --include='*.ts' --include='*.tsx' "$1" "${TARGETS[@]}" 2>/dev/null \
    | grep -v '/motion/' \
    | grep -v '/examples/' \
    | grep -v 'motion-ignore'
}
n() { app_scan "$1" | wc -l | tr -d ' '; }

need() { # label, actual, minimum
  if [ "$2" -ge "$3" ]; then printf 'PASS  %-48s %s (min %s)\n' "$1" "$2" "$3"
  else printf 'FAIL  %-48s %s (min %s)\n' "$1" "$2" "$3"; fail=1; fi
}
zero() { # label, regex, optional_exclude_regex
  if [ -n "$3" ]; then
    hits=$(app_scan "$2" | grep -Ev "$3")
  else
    hits=$(app_scan "$2")
  fi
  if [ -z "$hits" ]; then
    c=0
  else
    c=$(printf '%s\n' "$hits" | wc -l | tr -d ' ')
  fi
  if [ "$c" -eq 0 ]; then printf 'PASS  %-48s 0\n' "$1"
  else printf 'FAIL  %-48s %s found:\n' "$1" "$c"; printf '%s\n' "$hits" | head -8 | sed 's/^/        /'; fail=1; fi
}

echo "== Motion kit usage check in: ${TARGETS[*]} =="
need  "<Press> used"                       "$(n '<Press([ >]|$)')"        "$MIN_PRESS"
need  "<Rail> used (segmented controls)"   "$(n '<Rail([ >]|$)')"         "$MIN_RAIL"
need  "<RollingNumber> used (steppers)"    "$(n '<RollingNumber([ >]|$)')" "$MIN_ROLL"
need  "haptic.* calls"                     "$(n 'haptic\.(tick|light|medium|success)')" "$MIN_HAPTIC"
need  "useHoldRepeat used"                 "$(n 'useHoldRepeat')"     "$MIN_HOLD"
need  "useRestTimer used"                  "$(n 'useRestTimer')"      1
need  "stepLoad used (unit-safe stepping)" "$(n 'stepLoad')"          1
zero  "no leftover Pressable/Touchable"    "import .*\b(Pressable|TouchableOpacity|TouchableHighlight|TouchableWithoutFeedback)\b.*from 'react-native'"
zero  "no RN-core Animated / LayoutAnimation" "Animated\.(timing|spring|Value)|LayoutAnimation"
zero  "no hard-coded durations (use dur.*)" "(withTiming|timing)\(.*duration: *[0-9]"
zero  "no hard-coded springs (use spring.*)" "withSpring\([^)]*(stiffness|damping): *[0-9]"
zero  "no lb conversion literal outside units" "2\.20462|0\.4535" "src/domain/formatters/|src/domain/notesParser/|src/domain/csvTransfer/|src/domain/core/"
zero  "no setInterval countdown (use useRestTimer)" "setInterval\(" "src/native/|src/state/|app/onboarding/OnboardingScreen\.tsx"
echo
if [ "$fail" -eq 0 ]; then echo "ALL CHECKS PASSED"; else echo "CHECKS FAILED: do not report this task as done"; fi
exit $fail
