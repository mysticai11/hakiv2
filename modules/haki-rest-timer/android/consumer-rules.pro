# Protect HakiRestTimer Expo Module & Android 14+ Foreground Service from R8 stripping
-keep class expo.modules.hakiresttimer.** { *; }
-keepclassmembers class expo.modules.hakiresttimer.RestTimerForegroundService { *; }
