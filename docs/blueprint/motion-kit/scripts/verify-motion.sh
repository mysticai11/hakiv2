#!/usr/bin/env bash
# Machine check that the motion kit is actually USED in the app, not just copied in.
# Usage: scripts/verify-motion.sh [src_dir]     (default: src)
# Tune the MIN_* numbers once for your app, then keep them.
SRC="${1:-src}"
MIN_PRESS=${MIN_PRESS:-10}
MIN_RAIL=${MIN_RAIL:-4}
MIN_ROLL=${MIN_ROLL:-2}
MIN_HAPTIC=${MIN_HAPTIC:-8}
MIN_HOLD=${MIN_HOLD:-2}

fail=0
app() { grep -rEn --include='*.ts' --include='*.tsx' "$1" "$SRC" 2>/dev/null | grep -v '/motion/' | grep -v '/examples/' | grep -v 'motion-ignore'; }
n() { app "$1" | wc -l | tr -d ' '; }

need() { # label, actual, minimum
  if [ "$2" -ge "$3" ]; then printf 'PASS  %-46s %s (min %s)\n' "$1" "$2" "$3"
  else printf 'FAIL  %-46s %s (min %s)\n' "$1" "$2" "$3"; fail=1; fi
}
zero() { # label, regex
  c=$(n "$2")
  if [ "$c" -eq 0 ]; then printf 'PASS  %-46s 0\n' "$1"
  else printf 'FAIL  %-46s %s found:\n' "$1" "$c"; app "$2" | head -8 | sed 's/^/        /'; fail=1; fi
}

echo "== Motion kit usage check in: $SRC =="
need  "<Press> used"                       "$(n '<Press[ >]')"        "$MIN_PRESS"
need  "<Rail> used (segmented controls)"   "$(n '<Rail[ >]')"         "$MIN_RAIL"
need  "<RollingNumber> used (steppers)"    "$(n '<RollingNumber[ >]')" "$MIN_ROLL"
need  "haptic.* calls"                     "$(n 'haptic\.(tick|light|medium|success)')" "$MIN_HAPTIC"
need  "useHoldRepeat used"                 "$(n 'useHoldRepeat')"     "$MIN_HOLD"
need  "useRestTimer used"                  "$(n 'useRestTimer')"      1
need  "stepLoad used (unit-safe stepping)" "$(n 'stepLoad')"          1
zero  "no leftover Pressable/Touchable"    "import .*\b(Pressable|TouchableOpacity|TouchableHighlight|TouchableWithoutFeedback)\b.*from 'react-native'"
zero  "no RN-core Animated / LayoutAnimation" "Animated\.(timing|spring|Value)|LayoutAnimation"
zero  "no hard-coded durations (use dur.*)" "(withTiming|timing)\(.*duration: *[0-9]"
zero  "no hard-coded springs (use spring.*)" "withSpring\([^)]*(stiffness|damping): *[0-9]"
zero  "no lb conversion literal outside units" "2\.20462|0\.4535"
zero  "no setInterval countdown (use useRestTimer)" "setInterval\("
echo
if [ "$fail" -eq 0 ]; then echo "ALL CHECKS PASSED"; else echo "CHECKS FAILED: do not report this task as done"; fi
exit $fail
