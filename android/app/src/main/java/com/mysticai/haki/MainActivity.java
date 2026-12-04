package com.mysticai.haki;

import android.graphics.Color;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.Window;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(HealthConnectPlugin.class);
        registerPlugin(HakiWidgetBridgePlugin.class);
        super.onCreate(savedInstanceState);

        // Read saved theme preference to set native window color before WebView loads
        boolean isLightMode = false;
        try {
            SharedPreferences capPrefs = getSharedPreferences("CapacitorStorage", MODE_PRIVATE);
            String hakiRaw = capPrefs.getString("haki_preferences", null);
            if (hakiRaw != null && hakiRaw.contains("\"theme\":\"light\"")) {
                isLightMode = true;
            }
            // Also check legacy standalone key
            String legacyTheme = capPrefs.getString("haki_theme", null);
            if (hakiRaw == null && "light".equals(legacyTheme)) {
                isLightMode = true;
            }
        } catch (Exception ignored) {}

        int bgColor = isLightMode ? Color.parseColor("#E3E5EA") : Color.parseColor("#050608");

        // 1. Configure window background immediately (zero native flash)
        Window window = getWindow();
        window.getDecorView().setBackgroundColor(bgColor);
        window.setStatusBarColor(bgColor);
        window.setNavigationBarColor(bgColor);
        WindowCompat.setDecorFitsSystemWindows(window, true);

        WindowInsetsControllerCompat insetsController =
            new WindowInsetsControllerCompat(window, window.getDecorView());
        // Light icons on dark, dark icons on light
        insetsController.setAppearanceLightStatusBars(isLightMode);
        insetsController.setAppearanceLightNavigationBars(isLightMode);
    }

    @Override
    public void onStart() {
        super.onStart();

        // 2. Performance Engineering: High-performance WebView lockdown
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                WebView webView = getBridge().getWebView();
                WebSettings settings = webView.getSettings();
                settings.setDomStorageEnabled(true);
                settings.setDatabaseEnabled(true);
                settings.setSupportZoom(false);
                settings.setBuiltInZoomControls(false);
                settings.setDisplayZoomControls(false);
                // Lock textZoom strictly to 100% so system font scaling never breaks rem calculations
                settings.setTextZoom(100);
                webView.setOverScrollMode(WebView.OVER_SCROLL_NEVER);

                // Anti-flash: Set WebView background from saved theme preference
                try {
                    SharedPreferences capPrefs = getSharedPreferences("CapacitorStorage", MODE_PRIVATE);
                    String hakiRaw = capPrefs.getString("haki_preferences", null);
                    boolean isLight = hakiRaw != null && hakiRaw.contains("\"theme\":\"light\"");
                    int wvBg = isLight ? Color.parseColor("#E3E5EA") : Color.parseColor("#050608");
                    webView.setBackgroundColor(wvBg);
                } catch (Exception ignored) {}
            }
        } catch (Exception ignored) {
        }
    }
}
