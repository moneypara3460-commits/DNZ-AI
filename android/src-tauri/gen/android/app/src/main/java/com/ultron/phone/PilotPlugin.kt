package com.ultron.phone

import android.app.Activity
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

/** Compatibility bridge only. DNZ AI does not offer cross-app screen control. */
@TauriPlugin
class PilotPlugin(activity: Activity) : Plugin(activity) {
    @Command
    fun state(invoke: Invoke) = invoke.resolve(JSObject().apply {
        put("state", "old")
    })

    @Command
    fun allow(invoke: Invoke) = invoke.reject("Pilot disabled in DNZ AI")

    @Command
    fun fly(invoke: Invoke) = invoke.reject("Pilot disabled in DNZ AI")

    @Command
    fun halt(invoke: Invoke) = invoke.resolve()
}
