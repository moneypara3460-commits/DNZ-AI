"""Static checks for the Android safety baseline. Does not replace an APK audit."""
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MAIN = ROOT / "android/src-tauri/gen/android/app/src/main"
NS = "{http://schemas.android.com/apk/res/android}"


class SafeBaseline(unittest.TestCase):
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

if __name__ == "__main__":
    unittest.main()
