package com.ultron.phone

import android.accessibilityservice.AccessibilityService
import android.app.KeyguardManager
import android.content.Context
import android.graphics.PixelFormat
import android.graphics.Rect
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.Gravity
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/** Local, calculator-only, short-lived experiment. No generic gestures or text entry. */
class DnzScreenLabService : AccessibilityService() {
    private val handler = Handler(Looper.getMainLooper())
    private val guided by lazy { DnzGuidedScreen(this) }
    private val wm by lazy { getSystemService(Context.WINDOW_SERVICE) as WindowManager }
    private var panel: LinearLayout? = null
    private var status: TextView? = null
    private var approve: Button? = null
    private var target: String? = null
    private var keys = ""
    private var index = 0
    private var deadline = 0L
    private var nextTap = 0L
    private var arrived = false
    private var approved = false
    private var finished = false

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // No passive collection. Poll only during an explicitly armed session.
    }
    override fun onInterrupt() { stopSession(); guided.stop() }
    override fun onDestroy() {
        stopSession()
        guided.stop()
        if (instance === this) instance = null
        super.onDestroy()
    }

    private fun begin(pkg: String, sequence: String): Boolean {
        if (pkg !in PACKAGES || !validKeys(sequence)) return false
        stopSession()
        guided.stop()
        target = pkg
        keys = sequence
        deadline = SystemClock.elapsedRealtime() + 30_000
        handler.post(poll)
        return true
    }

    private val poll = object : Runnable {
        override fun run() {
            val pkg = target ?: return
            val now = SystemClock.elapsedRealtime()
            if (now >= deadline || (getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isKeyguardLocked) {
                stopSession(); return
            }
            val root = rootInActiveWindow
            if (root?.packageName?.toString() != pkg) {
                if (arrived) { stopSession(); return }
                handler.postDelayed(this, 250)
                return
            }
            arrived = true
            if (panel == null && !showPanel()) { stopSession(); return }
            if (finished) {
                handler.postDelayed(this, 250)
                return
            }
            val nodes = visibleKeys(root)
            if (!approved) {
                status?.text = "DNZ EKRAN LAB\nCanlı tuşlar: " + nodes.keys.sorted().joinToString(" ") +
                    "\nİstenen: " + keys + "\nYalnızca bu tuşlara basılacak."
                approve?.isEnabled = keys.all { nodes[it]?.size == 1 }
            } else if (now >= nextTap) {
                val key = keys[index]
                val candidates = nodes[key].orEmpty()
                if (candidates.size != 1 || !candidates.single().performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                    finish("Tuş bulunamadı veya tıklama reddedildi: " + key)
                } else {
                    index++
                    if (index == keys.length) finish("Android tıklamayı kabul etti: " + index + "/" + keys.length + ". Sonucu kontrol et.")
                    else {
                        status?.text = "DNZ EKRAN LAB\nTıklanan: " + index + "/" + keys.length
                        nextTap = now + 400
                    }
                }
            }
            if (target != null) handler.postDelayed(this, 250)
        }
    }

    private fun showPanel(): Boolean {
        val view = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24, 16, 24, 16)
            setBackgroundColor(0xff17212b.toInt())
        }
        status = TextView(this).apply { setTextColor(0xffffffff.toInt()); textSize = 14f; text = "Canlı tuşlar kontrol ediliyor…" }
        approve = Button(this).apply {
            text = "Bu tuşlara basmayı onayla"
            isEnabled = false
            setOnClickListener {
                if (!arrived || target == null || approved || finished) return@setOnClickListener
                approved = true
                isEnabled = false
                nextTap = SystemClock.elapsedRealtime()
                status?.text = "Onaylandı. Tuşlar tıklanıyor…"
            }
        }
        val stop = Button(this).apply { text = "DURDUR / KAPAT"; setOnClickListener { stopSession() } }
        view.addView(status)
        view.addView(approve)
        view.addView(stop)
        return try {
            val params = WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                PixelFormat.TRANSLUCENT
            ).apply { gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL; y = 24 }
            wm.addView(view, params)
            panel = view
            true
        } catch (_: Exception) { false }
    }

    private fun finish(message: String) {
        finished = true
        approve?.isEnabled = false
        status?.text = "DNZ EKRAN LAB\n" + message
        deadline = minOf(deadline, SystemClock.elapsedRealtime() + 6000)
    }

    private fun stopSession() {
        handler.removeCallbacks(poll)
        panel?.let { try { wm.removeView(it) } catch (_: Exception) {} }
        panel = null; status = null; approve = null
        target = null; keys = ""; index = 0; arrived = false; approved = false; finished = false
    }

    private fun visibleKeys(root: AccessibilityNodeInfo): Map<Char, List<AccessibilityNodeInfo>> {
        val pkg = target ?: return emptyMap()
        if (root.packageName?.toString() != pkg) return emptyMap()
        val found = mutableMapOf<Char, MutableMap<String, AccessibilityNodeInfo>>()
        val todo = ArrayDeque<AccessibilityNodeInfo>()
        todo.add(root)
        var count = 0
        while (todo.isNotEmpty() && count++ < 180) {
            val node = todo.removeFirst()
            if (node.packageName?.toString() != pkg || node.isPassword) continue
            if (node.isVisibleToUser && node.isEnabled) {
                val key = calculatorKey(node.text?.toString(), node.contentDescription?.toString(), node.viewIdResourceName)
                if (key != null) {
                    // Accept a clickable key itself, or its immediate same-package clickable parent.
                    val click = if (node.isClickable) node else node.parent?.takeIf {
                        it.packageName?.toString() == pkg && it.isClickable && it.isEnabled && it.isVisibleToUser && !it.isPassword
                    }
                    if (click != null) {
                        val rect = Rect().also { click.getBoundsInScreen(it) }
                        if (!rect.isEmpty) found.getOrPut(key) { mutableMapOf() }[rect.toShortString()] = click
                    }
                }
            }
            for (i in 0 until minOf(node.childCount, 40)) node.getChild(i)?.let { if (todo.size < 180) todo.add(it) }
        }
        return found.mapValues { it.value.values.toList() }
    }

    companion object {
        val PACKAGES = setOf("com.miui.calculator", "com.google.android.calculator", "com.android.calculator2")
        @Volatile private var instance: DnzScreenLabService? = null
        fun connected() = instance != null
        // Called only on the main thread, by the foreground DNZ activity.
        fun arm(pkg: String, sequence: String) = instance?.begin(pkg, sequence) == true
        fun cancel() { instance?.let { it.stopSession(); it.guided.stop() } }
        fun guide(activity: android.app.Activity, input: String, ai: Boolean): String {
            val live = instance ?: return "Ekran LAB erişilebilirlik izni kapalı."
            live.stopSession()
            return live.guided.start(activity, input, ai)
        }
        fun validKeys(value: String) = value.matches(Regex("[0-9+*/=.-]{1,16}"))

        internal fun calculatorKey(text: String?, description: String?, id: String?): Char? {
            val labels = mapOf("+" to '+', "-" to '-', "−" to '-', "×" to '*', "÷" to '/', "*" to '*', "/" to '/', "=" to '=', "." to '.', "," to '.',
                "artı" to '+', "plus" to '+', "eksi" to '-', "minus" to '-', "çarpı" to '*', "multiply" to '*', "bölü" to '/', "divide" to '/', "eşittir" to '=', "equals" to '=')
            val ids = mapOf("op_add" to '+', "op_sub" to '-', "op_mul" to '*', "op_div" to '/', "eq" to '=', "dec_point" to '.',
                "btn_plus" to '+', "btn_minus" to '-', "btn_multiply" to '*', "btn_divide" to '/', "btn_equal" to '=', "btn_dot" to '.')
            val leaf = id?.substringAfterLast('/')
            val byId = leaf?.let { Regex("(?:digit_|btn_)([0-9])").matchEntire(it)?.groupValues?.get(1)?.single() ?: ids[it] }
            val byText = listOfNotNull(text, description).mapNotNull {
                val v = it.trim().lowercase(java.util.Locale.ROOT)
                if (v.length == 1 && v[0] in '0'..'9') v[0] else labels[v]
            }.distinct()
            if (byText.size > 1 || (byId != null && byText.isNotEmpty() && byText[0] != byId)) return null
            return byId ?: byText.singleOrNull()
        }
    }
}
