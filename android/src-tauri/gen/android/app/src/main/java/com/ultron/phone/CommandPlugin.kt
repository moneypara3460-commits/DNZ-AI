package com.ultron.phone

import android.app.Activity
import android.app.SearchManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.net.Uri
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Handler
import android.os.Looper
import android.provider.AlarmClock
import android.provider.MediaStore
import android.provider.Settings
import android.view.KeyEvent
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.IOException
import java.io.File
import org.json.JSONObject
import androidx.core.content.FileProvider
import java.net.HttpURLConnection
import java.net.URL
import java.text.Normalizer
import java.util.Calendar
import java.util.Locale
import java.util.concurrent.Executors
import kotlin.math.roundToInt

@InvokeArg
class CommandArgs {
    var action: String = ""
    var lang: String = "en-US"
    var text: String = ""
    var number: Int = -1
    var hour: Int = -1
    var minute: Int = -1
}

@InvokeArg
class LookupArgs {
    var kind: String = ""
    var query: String = ""
}

/**
 * The instant commands (frontend/src/lib/commands.ts), with what every app may do: no permission is
 * asked for. Media keys and volume are adapted from Vikas Kashyap's Ultron phone app (Player.kt).
 */
@TauriPlugin
class CommandPlugin(private val activity: Activity) : Plugin(activity) {
    private val work = Executors.newSingleThreadExecutor()
    private val audio get() = activity.getSystemService(Context.AUDIO_SERVICE) as AudioManager

    @Command
    fun run(invoke: Invoke) {
        val a = invoke.parseArgs(CommandArgs::class.java)
        if (a.action == "airstatus") {
            // Read only; no SSID, address, discovery, camera access or network packet.
            val status = try {
                val cm = activity.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
                val wifi = cm.allNetworks.any { cm.getNetworkCapabilities(it)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true }
                if (wifi) "Telefonda Wi-Fi bağlantısı var; CX007 bağlantısı doğrulanmadı. Uçuş kilitli."
                else "Telefonda etkin Wi-Fi ağı görülmedi. CX007 bağlantısı doğrulanmadı. Uçuş kilitli."
            } catch (_: Exception) { "Wi-Fi bilgisi alınamadı. CX007 bağlantısı doğrulanmadı. Uçuş kilitli." }
            invoke.resolve(JSObject().apply { put("said", status) })
            return
        }
        if (a.action == "agentlink") {
            activity.runOnUiThread {
                val valid = Regex("""https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/actions/runs/[0-9]+(?:/artifacts/[0-9]+)?""").matches(a.text)
                val ok = if (valid && activity.hasWindowFocus()) try { go(Intent(Intent.ACTION_VIEW, Uri.parse(a.text))); true } catch (_: Exception) { false } else false
                invoke.resolve(JSObject().apply { put("ok",ok); put("said",if(ok) "GitHub bağlantısı tarayıcıda açıldı." else "Bağlantı açılamadı.") })
            }
            return
        }
        if (a.action == "assistantrole") {
            activity.runOnUiThread {
                val result = try {
                    if (!activity.hasWindowFocus()) false to "DNZ AI ön planda olmalı."
                    else if (android.os.Build.VERSION.SDK_INT >= 29) {
                        val roles = activity.getSystemService(android.app.role.RoleManager::class.java)
                        if (roles == null || !roles.isRoleAvailable(android.app.role.RoleManager.ROLE_ASSISTANT)) false to "Bu cihaz asistan rolünü sunmuyor."
                        else if (roles.isRoleHeld(android.app.role.RoleManager.ROLE_ASSISTANT)) true to "DNZ AI varsayılan asistan olarak seçili. Sistem hareketiyle açabilirsin."
                        else {
                            activity.startActivityForResult(roles.createRequestRoleIntent(android.app.role.RoleManager.ROLE_ASSISTANT), 4312)
                            true to "Android asistan seçim ekranı açıldı; seçimin sistem tarafından onaylanması gerekiyor."
                        }
                    } else false to "Bu Android sürümünde rol isteği desteklenmiyor."
                } catch (_: Exception) { false to "Asistan rolü açılamadı." }
                invoke.resolve(JSObject().apply { put("ok",result.first); put("said",result.second) })
            }
            return
        }
        if (a.action in setOf("agentsave", "agentexport", "agentstatus")) {
            activity.runOnUiThread {
                val result = if (!activity.hasWindowFocus()) false to "DNZ AI ön planda olmalı." else try { agentFile(a) } catch (_: Exception) { false to "Proje dosyası işlemi tamamlanmadı." }
                invoke.resolve(JSObject().apply { put("ok", result.first); put("said", result.second) })
            }
            return
        }
        val said = try { act(a) } catch (_: ActivityNotFoundException) { if (a.action in CLOCK) "Your clock app doesn't let me set that. Please set it there yourself." else null }
            catch (_: SecurityException) { "Your phone didn't allow that." }
        val answer = { text: String? -> invoke.resolve(JSObject().apply {
            put("ok", commandAccepted(a, text))
            if (text != null) put("said", if (a.lang == "tr-TR") turkishResult(a, text) else text)
        }) }
        val sound = when (a.action) { "play", "next", "previous" -> true; "pause" -> false; else -> null }
        if (said == null || sound == null || said == SILENT) return answer(said)
        // A music app may ignore the key, or none may be open: say what really happened.
        Handler(Looper.getMainLooper()).postDelayed({ answer(if (audio.isMusicActive == sound) said else if (sound) "Nothing started playing. Open your music app first." else "It's still playing. Please pause it in its app.") }, 1500)
    }

    /** A search page or news feed for frontend/src/lib/skills.ts. Only these two addresses, and no redirects: a web page can't send Ultron anywhere. */
    @Command
    fun lookup(invoke: Invoke) {
        val a = invoke.parseArgs(LookupArgs::class.java)
        val base = LOOKUPS[a.kind] ?: return invoke.reject("Unknown lookup")
        val india = Locale.getDefault().country == "IN"
        val where = if (a.kind == "news") (if (india) "&hl=en-IN&gl=IN&ceid=IN:en" else "&hl=en-US&gl=US&ceid=US:en") else ""
        val url = if (a.kind == "news" && a.query.isBlank()) "https://news.google.com/rss?${where.drop(1)}" else base + Uri.encode(a.query.take(200)) + where
        work.execute {
            var c: HttpURLConnection? = null
            try {
                c = URL(url).openConnection() as HttpURLConnection
                c.instanceFollowRedirects = false
                c.connectTimeout = 6_000
                c.readTimeout = 8_000
                c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36")
                if (c.responseCode != 200) throw IOException("HTTP ${c.responseCode}")
                val page = c.inputStream.reader().use { r ->
                    val out = StringBuilder()
                    val part = CharArray(8192)
                    while (out.length < 400_000) { val n = r.read(part); if (n < 0) break; out.append(part, 0, n) }
                    out.toString()
                }
                invoke.resolve(JSObject().apply { put("page", page) })
            } catch (e: Exception) {
                invoke.reject("lookup failed: ${e.message}")
            } finally {
                c?.disconnect()
            }
        }
    }

    private fun agentFile(a: CommandArgs): Pair<Boolean, String> {
        val dir = File(activity.filesDir, "dnz-agent").apply { mkdirs() }
        val pointer = File(dir, "latest.txt")
        if (a.action == "agentsave") {
            if (a.text.length > 400_000) return false to "Dosya boyutu sınırı aşıldı."
            val json = JSONObject(a.text)
            if (json.length() != 2) return false to "Geçersiz dosya isteği."
            val kind = json.getString("kind")
            val content = json.getString("content")
            if (kind != "download" && a.text.length > 80_000) return false to "Dosya boyutu sınırı aşıldı."
            val name = when (kind) { "game" -> "dnz-game.html"; "app" -> "dnz-app.html"; "code" -> "dnz-code.txt"; "download" -> "dnz-document.txt"; else -> return false to "Geçersiz proje türü." }
            if ((if (kind == "download") content.isEmpty() else content.isBlank()) || content.toByteArray(Charsets.UTF_8).size > (if (kind == "download") 65_536 else 64_000)) return false to "Geçersiz dosya içeriği."
            val file = File(dir, name)
            val temp = File(dir, name + ".tmp")
            temp.writeText(content, Charsets.UTF_8)
            if (!temp.renameTo(file) || file.readText(Charsets.UTF_8) != content) return false to "Dosya doğrulanamadı."
            pointer.writeText(name)
            return true to ("Proje dosyası kaydedildi ve içeriği doğrulandı: " + name + ".")
        }
        val name = if (pointer.isFile) pointer.readText().trim() else ""
        if (name !in setOf("dnz-game.html", "dnz-app.html", "dnz-code.txt", "dnz-document.txt")) return false to "Henüz kayıtlı proje yok."
        val file = File(dir, name)
        if (!file.isFile || file.length() !in 1L..(if (name == "dnz-document.txt") 65_536L else 64_000L)) return false to "Proje dosyası bulunamadı."
        if (a.action == "agentstatus") return true to ("Son proje: " + name + ", " + file.length() + " bayt. Cihazda kayıtlı; çalıştırma testi veya mağaza yüklemesi yapılmadı.")
        val export = File(activity.cacheDir, "dnz-agent-export").apply { mkdirs() }
        val copy = File(export, name)
        file.copyTo(copy, overwrite = true)
        val uri = FileProvider.getUriForFile(activity, activity.packageName + ".fileprovider", copy)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = if (name.endsWith(".html")) "text/html" else "text/plain"
            putExtra(Intent.EXTRA_STREAM, uri)
            clipData = android.content.ClipData.newRawUri(name, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        go(Intent.createChooser(intent, "DNZ proje dosyasını paylaş"))
        return true to "Paylaşım ekranı açıldı. Dosyayı kaydedeceğin veya paylaşacağın uygulamayı sen seç."
    }

    /** What Ultron says, or null when this phone can't: the sentence then goes to the AI. */
    private fun act(a: CommandArgs): String? = when (a.action) {
        "open" -> open(a.text)
        "settings" -> PAGES[a.text]?.let { go(Intent(it)); "Opening settings." }
        "alarm" -> if (a.hour !in 0..23 || a.minute !in 0..59) null else {
            go(Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR, a.hour).putExtra(AlarmClock.EXTRA_MINUTES, a.minute)
                .putExtra(AlarmClock.EXTRA_MESSAGE, a.text.take(60)).putExtra(AlarmClock.EXTRA_SKIP_UI, true))
            "Alarm set for ${clock(a.hour, a.minute)}."
        }
        "timer" -> if (a.number !in 1..86400) null else {
            countdown(a.number, "")?.let { "Your clock app doesn't take timers from me, so I set an alarm for $it instead." } ?: "Timer started: ${span(a.number)}."
        }
        "remindat" -> if (a.hour !in 0..23 || a.minute !in 0..59 || a.text.isBlank()) null else {
            go(Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR, a.hour).putExtra(AlarmClock.EXTRA_MINUTES, a.minute)
                .putExtra(AlarmClock.EXTRA_MESSAGE, a.text.take(100)).putExtra(AlarmClock.EXTRA_SKIP_UI, true))
            "I'll remind you at ${clock(a.hour, a.minute)}: ${a.text}. It's in your clock app."
        }
        "remindin" -> if (a.number !in 1..86400 || a.text.isBlank()) null else {
            val at = countdown(a.number, a.text.take(100))
            "I'll remind you ${if (at == null) "in ${span(a.number)}" else "at $at"}: ${a.text}. It's in your clock app."
        }
        "pause" -> if (!audio.isMusicActive) SILENT else { key(KeyEvent.KEYCODE_MEDIA_PAUSE); "Paused." }
        "play" -> { key(KeyEvent.KEYCODE_MEDIA_PLAY); "Playing." }
        "next" -> { key(KeyEvent.KEYCODE_MEDIA_NEXT); "Next one." }
        "previous" -> { key(KeyEvent.KEYCODE_MEDIA_PREVIOUS); "The one before." }
        "louder" -> { audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_RAISE, AudioManager.FLAG_SHOW_UI); "Louder." }
        "quieter" -> { audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_LOWER, AudioManager.FLAG_SHOW_UI); "Quieter." }
        "volume" -> if (a.number !in 0..100) null else volume(a.number)
        "torch" -> if (a.number in 0..1) torch(a.number == 1) else null
        "battery" -> battery()
        // The dialer opens with the number: you press call.
        "call" -> if (!Regex("""\+?\d{3,15}""").matches(a.text)) null else { go(Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", a.text, null))); "Press call when you're ready." }
        "websearch" -> if (a.text.isBlank()) null else {
            go(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/search?q=${Uri.encode(a.text.take(100))}")))
            "Search page opened."
        }
        "youtubesearch" -> if (a.text.isBlank()) null else {
            go(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/results?search_query=${Uri.encode(a.text.take(100))}")))
            "YouTube search page opened."
        }
        "mapssearch" -> if (a.text.isBlank() || a.text.length > 100) null else {
            go(Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=" + Uri.encode(a.text))))
            "Map search opened."
        }
        "smsdraft" -> {
            val parts = a.text.split('|', limit = 2)
            if (parts.size != 2 || !Regex("""\+?\d{7,15}""").matches(parts[0]) || parts[1].isBlank() || parts[1].length > 300) null else {
                go(Intent(Intent.ACTION_SENDTO, Uri.fromParts("smsto", parts[0], null)).putExtra("sms_body", parts[1]))
                "SMS draft opened."
            }
        }
        "sharedraft" -> if (a.text.isBlank() || a.text.length > 300) null else {
            go(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, a.text), "Paylaşım uygulamasını seç"))
            "Share chooser opened."
        }
        "playthis" -> play(a.text.take(100))
        else -> null
    }

    /** Starts a timer. Samsung's clock takes none from other apps: then it sets an alarm, and gives its time. */
    private fun countdown(seconds: Int, label: String): String? {
        try {
            go(Intent(AlarmClock.ACTION_SET_TIMER).putExtra(AlarmClock.EXTRA_LENGTH, seconds).putExtra(AlarmClock.EXTRA_MESSAGE, label.ifEmpty { null }).putExtra(AlarmClock.EXTRA_SKIP_UI, true))
            return null
        } catch (e: ActivityNotFoundException) {
            val (hour, minute) = alarmFor(Calendar.getInstance(), seconds) ?: throw e
            go(Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR, hour).putExtra(AlarmClock.EXTRA_MINUTES, minute)
                .putExtra(AlarmClock.EXTRA_MESSAGE, label.ifEmpty { null }).putExtra(AlarmClock.EXTRA_SKIP_UI, true))
            return clock(hour, minute)
        }
    }


    /** Distinguish accepted Android requests from failures, before translating the message. */
    private fun commandAccepted(a: CommandArgs, text: String?): Boolean {
        if (text == null || text == "Your phone didn't allow that." ||
            text.startsWith("Your clock app doesn't let") ||
            text.startsWith("Nothing started playing") || text.startsWith("It's still playing")) return false
        if (a.action == "torch") return text == "Flashlight on." || text == "Flashlight off."
        return true
    }

    /** Translate only known actual outcomes; never invent success for a rejected command. */
    private fun turkishResult(a: CommandArgs, said: String): String = when {
        said == "Your phone didn't allow that." -> "Telefon bu işleme izin vermedi."
        said.startsWith("Your clock app doesn't let") -> "Saat uygulaması bu işleme izin vermedi."
        said == SILENT -> "Şu anda müzik çalmıyor."
        said.startsWith("Nothing started playing") -> "Müzik başlamadı. Önce müzik uygulamasını aç."
        said.startsWith("It's still playing") -> "Müzik hâlâ çalıyor. Uygulamasından durdurabilirsin."
        a.action == "open" && said.startsWith("Opening ") -> "${said.removePrefix("Opening ").removeSuffix(".")} açılıyor."
        a.action == "settings" -> "Ayarlar açılıyor."
        a.action == "battery" -> {
            val b = activity.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
            "Pil seviyesi yüzde ${b.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)}${if (b.isCharging) ", şarj oluyor" else ""}."
        }
        a.action == "torch" -> when (said) {
            "Flashlight on." -> "Fener açıldı."
            "Flashlight off." -> "Fener kapatıldı."
            else -> "Fener değiştirilemedi."
        }
        a.action == "volume" -> if (a.number == 0) "Ses kapatıldı." else "Ses seviyesi yaklaşık yüzde ${a.number}."
        a.action == "louder" -> "Ses artırıldı."
        a.action == "quieter" -> "Ses azaltıldı."
        a.action == "alarm" -> "Saat uygulamasına ${"%02d:%02d".format(a.hour, a.minute)} için alarm isteği gönderildi."
        a.action == "timer" -> "Saat uygulamasına zamanlayıcı isteği gönderildi."
        a.action == "call" -> "Arama ekranı açıldı. Aramayı sen başlatabilirsin."
        a.action == "websearch" -> "Arama sayfası açılıyor."
        a.action == "youtubesearch" -> "YouTube arama sayfası açılıyor."
        a.action == "mapssearch" -> "Harita araması açılıyor."
        a.action == "smsdraft" -> "SMS taslağı açılıyor. Mesajı kontrol edip gönderme işlemini sen yapmalısın."
        a.action == "sharedraft" -> "Paylaşım ekranı açılıyor. Uygulamayı, alıcıyı ve gönderimi sen seçmelisin."
        a.action == "pause" -> "Müzik duraklatıldı."
        a.action == "play" -> "Müzik oynatılıyor."
        a.action == "next" || a.action == "previous" -> "Şarkı değiştirme komutu gönderildi."
        else -> said
    }

    private fun go(intent: Intent) = activity.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))

    /** Discover only launcher-visible installed apps. Exact match first, then Turkish
     * accusative suffixes; never guess between ambiguous labels or start arbitrary packages.
     */
    private fun open(name: String): String? {
        val pm = activity.packageManager
        val want = appNameKey(name)
        if (want.length < 2) return null
        val apps = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
            .map { it.loadLabel(pm).toString() to it.activityInfo.packageName }.distinctBy { it.second }
        val exact = apps.filter { appNameKey(it.first) == want }
        val matches = if (exact.isNotEmpty()) exact else {
            val candidates = listOf("sini", "sunu", "yı", "yi", "yu", "yü", "ı", "i", "u", "ü")
                .map { appNameKey(it) }.distinct()
                .filter { want.endsWith(it) && want.length - it.length >= 2 }
                .map { want.dropLast(it.length) }.toSet()
            val calculator = want in setOf("hesapmakinesi", "hesapmakinasi", "hesapmakinesini", "hesapmakinasini", "calculator")
            apps.filter {
                appNameKey(it.first) in candidates ||
                    (calculator && (appNameKey(it.first) in setOf("hesapmakinesi", "hesapmakinasi", "calculator") ||
                        it.second in setOf("com.miui.calculator", "com.google.android.calculator", "com.android.calculator2")))
            }
        }
        val (label, id) = matches.singleOrNull() ?: return null
        go(pm.getLaunchIntentForPackage(id) ?: return null)
        return "Opening $label."
    }

    private fun appNameKey(value: String): String = Normalizer.normalize(value.trim().lowercase(Locale.ROOT).replace('ı', 'i'), Normalizer.Form.NFD)
        .replace(Regex("\\p{M}+"), "").replace(Regex("[\\s'’]+"), "")

    private fun key(code: Int) {
        audio.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, code))
        audio.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, code))
    }

    private fun volume(percent: Int): String {
        val most = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        audio.setStreamVolume(AudioManager.STREAM_MUSIC, (percent * most / 100.0).roundToInt().coerceAtLeast(if (percent > 0) 1 else 0), AudioManager.FLAG_SHOW_UI)
        return if (percent == 0) "Muted." else "Volume $percent percent."
    }

    private fun torch(on: Boolean): String {
        val cameras = activity.getSystemService(Context.CAMERA_SERVICE) as CameraManager
        val none = "This phone has no flashlight."
        return try {
            val id = cameras.cameraIdList.firstOrNull { cameras.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true } ?: return none
            cameras.setTorchMode(id, on)
            if (on) "Flashlight on." else "Flashlight off."
        } catch (_: Exception) {
            "The camera is busy, so I can't switch the flashlight."
        }
    }

    private fun battery(): String {
        val b = activity.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        return "Your battery is at ${b.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)} percent${if (b.isCharging) ", and charging" else ""}."
    }

    /** Your music app plays it; without one that takes a search, YouTube shows it. */
    private fun play(what: String): String? {
        if (what.isBlank()) return null
        val ask = Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH).putExtra(SearchManager.QUERY, what).putExtra(MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*")
        return try {
            // With several music apps and no favourite, Android asks which one.
            val asks = activity.packageManager.resolveActivity(ask, PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName == "android"
            go(ask)
            if (asks) "Pick the app that should play $what." else "Playing $what."
        } catch (_: ActivityNotFoundException) {
            go(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/results?search_query=${Uri.encode(what)}")))
            "Here is $what on YouTube."
        }
    }

    companion object {
        private val LOOKUPS = mapOf("web" to "https://html.duckduckgo.com/html/?q=", "news" to "https://news.google.com/rss/search?q=")
        private const val SILENT = "Nothing is playing."
        private val PAGES = mapOf(
            "main" to Settings.ACTION_SETTINGS, "wifi" to Settings.ACTION_WIFI_SETTINGS, "bluetooth" to Settings.ACTION_BLUETOOTH_SETTINGS,
            "display" to Settings.ACTION_DISPLAY_SETTINGS, "sound" to Settings.ACTION_SOUND_SETTINGS, "battery" to Intent.ACTION_POWER_USAGE_SUMMARY,
            "storage" to Settings.ACTION_INTERNAL_STORAGE_SETTINGS, "apps" to Settings.ACTION_APPLICATION_SETTINGS,
            "location" to Settings.ACTION_LOCATION_SOURCE_SETTINGS, "notifications" to "android.settings.ALL_APPS_NOTIFICATION_SETTINGS",
        )

        fun clock(h: Int, m: Int) = "${if (h % 12 == 0) 12 else h % 12}:${"%02d".format(m)} ${if (h < 12) "AM" else "PM"}"

        fun span(s: Int): String = listOf(s / 3600 to "hour", s / 60 % 60 to "minute", s % 60 to "second")
            .filter { it.first > 0 }.joinToString(" ") { "${it.first} ${it.second}${if (it.first == 1) "" else "s"}" }
    }
}

private val CLOCK = setOf("alarm", "timer", "remindat", "remindin")

/** The alarm that stands in for a timer: whole minutes, never early. Null when an alarm can't: under a minute, or a day away. */
internal fun alarmFor(now: Calendar, seconds: Int): Pair<Int, Int>? {
    if (seconds !in 60..86_000) return null
    val at = (now.clone() as Calendar).apply { add(Calendar.SECOND, seconds + 59) }
    return at.get(Calendar.HOUR_OF_DAY) to at.get(Calendar.MINUTE)
}
