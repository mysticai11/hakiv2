package com.mysticai.haki

import android.app.Activity
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

class HealthConnectRationaleActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = android.graphics.Color.rgb(11, 11, 14)
        window.navigationBarColor = android.graphics.Color.rgb(11, 11, 14)

        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(48, 48, 48, 48)
            setBackgroundColor(android.graphics.Color.rgb(11, 11, 14))
        }
        val heading = TextView(this).apply {
            text = "HAKI and Health Connect"
            textSize = 24f
            setTextColor(android.graphics.Color.WHITE)
        }
        val explanation = TextView(this).apply {
            text = "HAKI requests read-only access to daily step totals so you can sync them to your local activity log. HAKI does not write health records or upload Health Connect data. You can revoke access at any time in Health Connect settings."
            textSize = 16f
            setTextColor(android.graphics.Color.LTGRAY)
            setPadding(0, 24, 0, 24)
        }
        val close = Button(this).apply {
            text = "Close"
            setOnClickListener { finish() }
        }

        content.addView(heading)
        content.addView(explanation)
        content.addView(close)
        setContentView(content)
    }
}
