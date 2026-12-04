# ProGuard rules for HAKI Mobile (com.mysticai.haki)

# Preserve Capacitor Bridge & Javascript Interfaces
-keep class com.getcapacitor.** { *; }
-keep interface com.getcapacitor.** { *; }
-keep class * extends com.getcapacitor.Plugin { *; }
-keepclassmembers class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod public *;
}
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface,*Annotation*,Signature,InnerClasses,EnclosingMethod
-dontwarn com.getcapacitor.**

# Preserve KeepAwake & Native Community Plugins
-keep class * extends com.getcapacitor.community.keepawake.** { *; }
-keep class io.ionic.starter.** { *; }
-keep class com.chumini.** { *; }
-dontwarn com.getcapacitor.community.keepawake.**

# Preserve Native SQLite & Durable Vault Bridge
-keep class com.getcapacitor.community.database.sqlite.** { *; }
-dontwarn com.getcapacitor.community.database.sqlite.**

# Preserve Health Connect SDK classes & permissions
-keep class androidx.health.connect.client.** { *; }
-keep interface androidx.health.connect.client.** { *; }
-dontwarn androidx.health.connect.client.**

# Preserve Jetpack Glance & AppWidgetProvider / GlanceAppWidgetReceiver
-keep class androidx.glance.** { *; }
-keep class * extends android.appwidget.AppWidgetProvider { *; }
-keep class * extends androidx.glance.appwidget.GlanceAppWidgetReceiver { *; }
-dontwarn androidx.glance.**

# Preserve WorkManager Worker Classes
-keep class * extends androidx.work.ListenableWorker { *; }
-keep class * extends androidx.work.Worker { *; }
-keep class com.mysticai.haki.HakiHealthSyncWorker { *; }
-dontwarn androidx.work.**

# Preserve Line Numbers for Crash Reporting
-keepattributes SourceFile,LineNumberTable
