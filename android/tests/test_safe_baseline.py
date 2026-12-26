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

    def test_no_accessibility_service(self):
        manifest = ET.parse(MAIN / "AndroidManifest.xml")
        for service in manifest.findall(".//service"):
            self.assertNotEqual(service.get(NS + "permission"), "android.permission.BIND_ACCESSIBILITY_SERVICE")
            self.assertFalse((service.get(NS + "name") or "").endswith("PilotService"))
            for action in service.findall(".//action"):
                self.assertNotEqual(action.get(NS + "name"), "android.accessibilityservice.AccessibilityService")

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
