package de.boppin

data class MusicApp(val id: String, val name: String)

data class MusicApps(val shown: Int, val musicApps: List<MusicApp>)

sealed interface MusicAppsOutcome {
    data class Listed(val musicApps: MusicApps) : MusicAppsOutcome

    data class Refused(val refusal: Refusal) : MusicAppsOutcome
}

internal fun musicAppsOutcome(body: String): MusicAppsOutcome =
    outcome(body, MusicAppsOutcome::Refused) { answer: SentMusicAppsAnswer ->
        MusicAppsOutcome.Listed(MusicApps(answer.shown.toInt(), answer.musicApps.map { MusicApp(it.id, it.name) }))
    }
