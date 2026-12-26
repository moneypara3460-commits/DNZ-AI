package com.ultron.phone

import android.app.Activity
import android.os.Bundle
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/** Non-exported local test screen: proves text and scrolling without a third-party app. */
class DnzScreenPracticeActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24, 24, 24, 24)
        }
        content.addView(TextView(this).apply { text = "DNZ EKRAN LAB • yerel test"; textSize = 20f })
        content.addView(EditText(this).apply { id = R.id.dnz_lab_input; hint = "Deneme metni"; isSingleLine = true })
        val list = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            for (i in 1..40) addView(TextView(this@DnzScreenPracticeActivity).apply { text = "Deneme satırı " + i; textSize = 19f; setPadding(12, 24, 12, 24) })
        }
        val scroll = ScrollView(this).apply { id = R.id.dnz_lab_scroll; addView(list) }
        content.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(content)
    }
    override fun onResume() { super.onResume(); visible = true }
    override fun onPause() { visible = false; super.onPause() }
    companion object { @Volatile var visible = false; private set }
}
