# DNZ AIR · CX007 lab
This branch is based on DNZ AI V4. The owner's photos identify Corby CX007, KY-615R board, PAN2025-family IC, camera board and 3.7 V 1200 mAh battery. Exact firmware and control/video protocol are unverified.
- Open DNZ AIR in the phone HUD. All controls are simulation-only, with a latched stop and explicit reset; hiding the document stops the simulation.
- "DNZ AIR durum" reads Android Wi-Fi transport state. It does not identify the drone, send packets, or prove connectivity. "DNZ AIR Wi-Fi ayarlarını aç" (typed) opens Android settings.
- No sockets, raw flight commands, camera URL guesses, telemetry claims or autonomous control are implemented.
- Bench test: remove propellers and disconnect battery before inspection; do not use a damaged/swollen battery or a bare USB wire charger. Use the original compatible charger. Connect only to the owner's drone via its official application, record network name and whether preview works, without activating motors. Capture protocol details separately with consent; do not infer control from a similar model.
- Before any physical flight implementation: verify exact protocol, manual control priority, link-loss behavior and safe landing on actual hardware; no autonomous AI control. Camera protocol and telemetry remain unknown.
