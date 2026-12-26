package com.ultron.phone

import android.accessibilityservice.AccessibilityService
import android.app.Activity
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.graphics.PixelFormat
import android.graphics.Rect
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.Gravity
import android.view.WindowManager
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import java.util.Locale

/** Narrow, per-step user-approved navigation. No coordinates, arbitrary package IDs or screen text sent to a model. */
internal class DnzGuidedScreen(private val service: AccessibilityService) {
    data class Task(val app: String, val goal: String, val query: String = "", val ai: Boolean = false)
    private data class Candidate(val token: String, val label: String, val node: AccessibilityNodeInfo?, val fingerprint: String)
    private val handler = Handler(Looper.getMainLooper())
    private val wm = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private var task: Task? = null
    private var generation = 0
    private var deadline = 0L
    private var phase = 0
    private var arrived = false
    private var expected = ""
    private var panel: LinearLayout? = null
    private var status: TextView? = null
    private var approve: Button? = null
    private var proposal: Candidate? = null
    private var modelPending = false
    private var modelTried = false
    private var finished = false
    private var settleUntil = 0L

    fun start(activity: Activity, input: String, ai: Boolean): String {
        val request = parse(input, ai) ?: return "Desteklenen görev: Instagram profil, Instagram ara | konu, YouTube ara | konu, YouTube kaydır, LAB yaz | metin, LAB kaydır, Instagram > YouTube."
        stop()
        val pkg = packageFor(request.app)
        val intent = if (request.app == "lab") Intent(activity, DnzScreenPracticeActivity::class.java)
            else activity.packageManager.getLaunchIntentForPackage(pkg) ?: return "İstenen uygulama yüklü değil."
        task = request
        expected = pkg
        deadline = SystemClock.elapsedRealtime() + 120_000
        return try {
            activity.startActivity(intent)
            handler.post(poll)
            "Ekran oturumu başlatıldı. Her işlem için ekrandaki ONAY düğmesine bas. Henüz işlem yapılmadı."
        } catch (_: Exception) { stop(); "Uygulama açılamadı." }
    }

    fun stop() {
        generation++
        handler.removeCallbacks(poll)
        panel?.let { try { wm.removeView(it) } catch (_: Exception) {} }
        task = null; panel = null; status = null; approve = null; proposal = null
        arrived = false; phase = 0; finished = false; modelPending = false; modelTried = false
        settleUntil = 0L
    }

    private fun packageFor(app: String) = when (app) {
        "instagram" -> INSTAGRAM
        "youtube" -> YOUTUBE
        else -> service.packageName
    }

    private fun currentRoot(): AccessibilityNodeInfo? {
        if ((service.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isKeyguardLocked) return null
        val root = service.rootInActiveWindow ?: return null
        if (root.packageName?.toString() != expected) return null
        if (task?.app == "lab" && !DnzScreenPracticeActivity.visible) return null
        return root
    }

    private val poll = object : Runnable {
        override fun run() {
            val t = task ?: return
            val now = SystemClock.elapsedRealtime()
            if (now >= deadline || (service.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isKeyguardLocked) { stop(); return }
            val root = currentRoot()
            if (root == null) {
                if (arrived) { stop(); return }
                handler.postDelayed(this, 250); return
            }
            arrived = true
            if (panel == null && !showPanel()) { stop(); return }
            if (finished || now < settleUntil) { handler.postDelayed(this, 250); return }
            val options = candidates(root, t)
            if (finished) { handler.postDelayed(this, 250); return }
            val previous = proposal
            if (previous != null && options.none { it.token == previous.token && it.fingerprint == previous.fingerprint }) {
                proposal = null
                approve?.isEnabled = false
                modelTried = false
            }
            if (options.isEmpty()) {
                status?.text = "DNZ EKRAN LAB\nİzinli ekran öğesi bulunamadı. Başka ekranda işlem yapılmaz."
                approve?.isEnabled = false
            } else if (proposal == null && !modelPending) {
                if (t.ai) {
                    if (!modelTried) askModel(t, options)
                } else propose(options.first())
            } else if (proposal == null) {
                approve?.isEnabled = false
            }
            if (task != null) handler.postDelayed(this, 250)
        }
    }

    private fun askModel(t: Task, options: List<Candidate>) {
        modelTried = true; modelPending = true
        status?.text = "Gemma görünür izinli seçenekleri değerlendiriyor…"
        approve?.isEnabled = false
        val version = generation
        val requestedPhase = phase
        val tokens = options.map { it.token }.distinct()
        BrainPlugin.chooseScreenAction(t.goal, tokens) { token ->
            handler.post {
                if (generation != version || phase != requestedPhase || task == null || finished) return@post
                modelPending = false
                val root = currentRoot() ?: run { stop(); return@post }
                val current = candidates(root, t)
                val picked = current.singleOrNull { it.token == token }
                if (picked == null) finish("Gemma geçerli bir görünür işlem seçemedi. Hiçbir yeni işlem yapılmadı.")
                else propose(picked)
            }
        }
    }

    private fun propose(candidate: Candidate) {
        proposal = candidate
        status?.text = "DNZ EKRAN LAB\nÖneri: " + candidate.label + "\nSadece bu adım onaylanır."
        approve?.isEnabled = true
    }

    private fun showPanel(): Boolean {
        val view = LinearLayout(service).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(20, 12, 20, 12)
            setBackgroundColor(0xff17212b.toInt())
        }
        status = TextView(service).apply { setTextColor(0xffffffff.toInt()); textSize = 14f; text = "Görünür ekran öğeleri kontrol ediliyor…" }
        approve = Button(service).apply {
            text = "ONAYLA"
            isEnabled = false
            setOnClickListener { performApproved() }
        }
        val stopButton = Button(service).apply { text = "DURDUR / KAPAT"; setOnClickListener { stop() } }
        view.addView(status); view.addView(approve); view.addView(stopButton)
        return try {
            wm.addView(view, WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                PixelFormat.TRANSLUCENT
            ).apply { gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL; y = 24 })
            panel = view
            true
        } catch (_: Exception) { false }
    }

    private fun finish(message: String) {
        finished = true; proposal = null
        approve?.isEnabled = false
        status?.text = "DNZ EKRAN LAB\n" + message
        deadline = minOf(deadline, SystemClock.elapsedRealtime() + 10_000)
    }

    private fun performApproved() {
        val t = task ?: return
        val chosen = proposal ?: return
        if (finished || SystemClock.elapsedRealtime() >= deadline) { stop(); return }
        val root = currentRoot() ?: run { stop(); return }
        val fresh = candidates(root, t).singleOrNull { it.token == chosen.token && it.fingerprint == chosen.fingerprint }
        proposal = null; approve?.isEnabled = false
        if (fresh == null) { finish("Ekran değişti. İşlem yapılmadı."); return }
        val node = fresh.node
        val accepted = try {
            when (fresh.token) {
                "switch_youtube" -> {
                    val intent = service.packageManager.getLaunchIntentForPackage(YOUTUBE)
                    if (intent == null) false else {
                        expected = YOUTUBE; arrived = false
                        service.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true
                    }
                }
                "write_query", "write_lab" -> node?.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, Bundle().apply {
                    putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, t.query)
                }) == true
                "scroll" -> node?.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD) == true
                else -> node?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true
            }
        } catch (_: Exception) { false }
        if (!accepted) { finish("Android işlemi reddetti. Kalan işlemler durduruldu."); return }
        phase++
        modelTried = false; modelPending = false
        settleUntil = SystemClock.elapsedRealtime() + 600
        when (fresh.token) {
            "profile" -> finish("Profil düğmesine tıklama kabul edildi. Açılan ekranı kontrol et.")
            "write_query" -> finish("Arama alanına yazma kabul edildi. Aramayı sen başlatabilirsin.")
            "write_lab" -> finish("LAB yazma işlemi kabul edildi. Metni kontrol et.")
            "scroll" -> finish("Kaydırma isteği kabul edildi. Ekranı kontrol et.")
            else -> status?.text = "İşlem kabul edildi. Sonraki ekran doğrulanıyor…"
        }
    }

    private fun candidates(root: AccessibilityNodeInfo, t: Task): List<Candidate> {
        if (root.packageName?.toString() != expected) return emptyList()
        val queue = ArrayDeque<AccessibilityNodeInfo>()
        queue.add(root)
        val nodes = mutableListOf<AccessibilityNodeInfo>()
        var count = 0
        while (queue.isNotEmpty() && count++ < 220) {
            val n = queue.removeFirst()
            if (n.packageName?.toString() != expected) continue
            // If a password field is visible, do not act even on allowed navigation.
            if (n.isPassword && n.isVisibleToUser) { finish("Hassas ekran. İşlemler durduruldu."); return emptyList() }
            if (n.isVisibleToUser && n.isEnabled && !n.isPassword) nodes.add(n)
            for (i in 0 until minOf(n.childCount, 45)) n.getChild(i)?.let { if (queue.size < 220) queue.add(it) }
        }
        if (queue.isNotEmpty()) return emptyList() // bounded traversal must not hide a sensitive field
        fun make(token: String, label: String, allowedIds: Set<String>, action: Int): Candidate? {
            val matches = nodes.filter { n ->
                val id = n.viewIdResourceName?.substringAfterLast('/') ?: ""
                id in allowedIds && n.actionList.any { it.id == action } &&
                    (action != AccessibilityNodeInfo.ACTION_SET_TEXT || n.isEditable)
            }.map { n ->
                val rect = Rect().also { n.getBoundsInScreen(it) }
                Candidate(token, label, n, n.viewIdResourceName + ":" + rect.toShortString())
            }.distinctBy { it.fingerprint }
            return matches.singleOrNull()
        }
        if (t.goal == "tour") {
            if (phase == 1 && expected == YOUTUBE) { finish("YouTube ön planda doğrulandı."); return emptyList() }
            return if (phase == 0 && expected == INSTAGRAM) listOf(Candidate("switch_youtube", "Instagram'dan YouTube'a geç", null, expected)) else emptyList()
        }
        if (t.goal == "profile" && phase == 0)
            return listOfNotNull(make("profile", "Instagram profil sekmesini aç", setOf("profile_tab"), AccessibilityNodeInfo.ACTION_CLICK))
        if (t.goal == "scroll" && phase == 0) {
            val ids = if (t.app == "lab") setOf("dnz_lab_scroll") else setOf("recycler_view", "results", "feed")
            return listOfNotNull(make("scroll", "Görünür listeyi ileri kaydır", ids, AccessibilityNodeInfo.ACTION_SCROLL_FORWARD))
        }
        if (t.goal == "write" && phase == 0 && t.app == "lab")
            return listOfNotNull(make("write_lab", "LAB metin alanına yaz: " + t.query, setOf("dnz_lab_input"), AccessibilityNodeInfo.ACTION_SET_TEXT))
        if (t.goal == "search" && phase <= 1) {
            val field = if (t.app == "instagram") setOf("action_bar_search_edit_text", "search_edit_text") else setOf("search_edit_text")
            val write = make("write_query", "Arama alanına yaz: " + t.query, field, AccessibilityNodeInfo.ACTION_SET_TEXT)
            if (write != null) return listOf(write)
            if (phase == 0) {
                val button = if (t.app == "instagram") setOf("search_tab", "action_bar_search_button") else setOf("search_button")
                return listOfNotNull(make("open_search", "Arama ekranını aç", button, AccessibilityNodeInfo.ACTION_CLICK))
            }
        }
        return emptyList()
    }

    companion object {
        const val INSTAGRAM = "com.instagram.android"
        const val YOUTUBE = "com.google.android.youtube"
        private val SECRET = Regex("şifre|sifre|parola|password|passcode|iban|cvv|otp|doğrulama|dogrulama|(?:[0-9][ -]?){9,}", RegexOption.IGNORE_CASE)
        internal fun parse(input: String, ai: Boolean = false): Task? {
            val parts = input.trim().split('|', limit = 2)
            val name = parts[0].trim().lowercase(Locale.ROOT).replace('ı', 'i')
            val query = parts.getOrNull(1)?.trim().orEmpty()
            if (query.length > 80 || SECRET.containsMatchIn(query) || query.any { it.isISOControl() }) return null
            return when {
                name == "instagram profil" && parts.size == 1 -> Task("instagram", "profile", ai = ai)
                name == "instagram ara" && query.isNotEmpty() -> Task("instagram", "search", query, ai)
                name == "youtube ara" && query.isNotEmpty() -> Task("youtube", "search", query, ai)
                name == "youtube kaydir" && parts.size == 1 -> Task("youtube", "scroll", ai = ai)
                name == "lab kaydir" && parts.size == 1 -> Task("lab", "scroll", ai = ai)
                name == "lab yaz" && query.isNotEmpty() -> Task("lab", "write", query, ai)
                name == "instagram > youtube" && parts.size == 1 -> Task("instagram", "tour", ai = ai)
                else -> null
            }
        }
    }
}
