"""Static checks for the Android safety baseline. Does not replace an APK audit."""
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MAIN = ROOT / "android/src-tauri/gen/android/app/src/main"
NS = "{http://schemas.android.com/apk/res/android}"


class SafeBaseline(unittest.TestCase):
    def test_android_toolchain_consistency(self):
        gradle = (MAIN.parents[1] / "build.gradle.kts").read_text()
        workflow = (ROOT / ".github/workflows/dnz-android.yml").read_text()
        for setting in ('compileSdk = 36', 'targetSdk = 36', 'buildToolsVersion = "36.0.0"', 'ndkVersion = "27.2.12479018"'):
            self.assertIn(setting, gradle)
        for package in ("platforms;android-36", "build-tools;36.0.0", "ndk;27.2.12479018"):
            self.assertIn(package, workflow)
        self.assertNotIn("platforms;android-37", workflow)
        self.assertIn("Verify APK signature, architecture and manifest", workflow)

    def test_only_scoped_screen_lab_service(self):
        manifest = ET.parse(MAIN / "AndroidManifest.xml")
        services = manifest.findall(".//service")
        accessible = [s for s in services if s.get(NS + "permission") == "android.permission.BIND_ACCESSIBILITY_SERVICE"]
        self.assertEqual(len(accessible), 1)
        self.assertEqual(accessible[0].get(NS + "name"), "com.ultron.phone.DnzScreenLabService")
        config = ET.parse(MAIN / "res/xml/screen_lab.xml").getroot()
        self.assertEqual(config.get(NS + "packageNames"), "com.miui.calculator,com.google.android.calculator,com.android.calculator2,com.instagram.android,com.google.android.youtube,com.ultron.phone.screenlab")
        self.assertEqual(config.get(NS + "canPerformGestures"), "false")
        source = (MAIN / "java/com/ultron/phone/DnzScreenLabService.kt").read_text()
        for token in ("dispatchGesture", "ACTION_SET_TEXT", "performGlobalAction", "HttpURLConnection", "takeScreenshot", "TYPE_APPLICATION_OVERLAY"):
            self.assertNotIn(token, source)
        for token in ("ACTION_CLICK", "30_000", "TYPE_ACCESSIBILITY_OVERLAY", "isKeyguardLocked", "if (arrived)", "if (!approved)", "DURDUR / KAPAT"):
            self.assertIn(token, source)
        self.assertIn('applicationId = "com.ultron.phone.screenlab"', (MAIN.parents[1] / "build.gradle.kts").read_text())
        self.assertNotIn("PilotService", (MAIN / "AndroidManifest.xml").read_text())

    def test_guided_screen_restrictions(self):
        guide = (MAIN / "java/com/ultron/phone/DnzGuidedScreen.kt").read_text()
        brain = (MAIN / "java/com/ultron/phone/BrainPlugin.kt").read_text()
        for token in ("dispatchGesture", "performGlobalAction", "HttpURLConnection", "takeScreenshot", "ACTION_PASTE", "ACTION_IME_ENTER"):
            self.assertNotIn(token, guide)
        for token in ("ACTION_SET_TEXT", "ACTION_SCROLL_FORWARD", "ACTION_CLICK", "isPassword", "isKeyguardLocked", "generation != version", "DURDUR / KAPAT", "fresh == null"):
            self.assertIn(token, guide)
        self.assertIn("chooseScreenAction", brain)
        self.assertIn("android:exported=\"false\" android:label=\"DNZ Ekran Testi\"", (MAIN / "AndroidManifest.xml").read_text())

    def test_pilot_bridge_has_no_execution(self):
        source = (MAIN / "java/com/ultron/phone/PilotPlugin.kt").read_text()
        for forbidden in ("PilotService", "startActivity", "parseArgs", "PilotRoute", "Executors"):
            self.assertNotIn(forbidden, source)
        self.assertIn('fun fly(invoke: Invoke) = invoke.reject', source)
        self.assertIn('fun allow(invoke: Invoke) = invoke.reject', source)

    def test_no_pilot_permission_prompt(self):
        source = (ROOT / "frontend/src/components/PhoneHud.tsx").read_text()
        for forbidden in ("allowPilot", "Allow restricted settings", "onClick={p.onPilot}"):
            self.assertNotIn(forbidden, source)

    def test_turkish_voice_and_prompt(self):
        page = (ROOT / "frontend/src/pages/UltronPage.tsx").read_text()
        voice = (MAIN / "java/com/ultron/phone/VoicePlugin.kt").read_text()
        self.assertIn('saved.lang = \'tr-TR\'', page)
        self.assertIn('value="tr-TR"', page)
        self.assertIn("Doğal, akıcı Türkiye Türkçesiyle cevap ver", page)
        self.assertIn('it.locale.language == "tr"', voice)
        self.assertIn("!it.isNetworkConnectionRequired", voice)
        self.assertIn("t.setVoice(turkish)", voice)

    def test_local_screen_and_memory_safety(self):
        source = (MAIN / "java/com/ultron/phone/BrainPlugin.kt").read_text()
        screen = (ROOT / "frontend/src/lib/screen-analysis.ts").read_text()
        memory = (ROOT / "frontend/src/lib/local-memory.ts").read_text()
        manifest = (MAIN / "AndroidManifest.xml").read_text()
        for command in ("screenpick", "memoryget", "memoryset"):
            self.assertIn(f"fun {command}(", source)
        self.assertIn('getSharedPreferences("dnz_private_memory", Context.MODE_PRIVATE)', source)
        self.assertIn("12 * 1024 * 1024", source)
        for code in (screen, memory):
            self.assertIn("name: 'Gemma'", code)
            self.assertNotIn("phoneRoutes", code)
        for permission in ("SEND_SMS", "READ_SMS", "READ_CONTACTS", "QUERY_ALL_PACKAGES", "MANAGE_EXTERNAL_STORAGE"):
            self.assertNotIn(permission, manifest)

    def test_model_transfer_is_verified(self):
        source = (MAIN / "java/com/ultron/phone/BrainPlugin.kt").read_text()
        build = (ROOT / "android/src-tauri/build.rs").read_text()
        for command in ("gemmaexport", "gemmaimport"):
            self.assertIn(f"fun {command}(", source)
            self.assertIn(f'"{command}"', build)
        self.assertIn("part.length() != SIZE || hash != SHA256", source)
        self.assertIn("ok = hash == SHA256", source)


if __name__ == "__main__":
    unittest.main()
