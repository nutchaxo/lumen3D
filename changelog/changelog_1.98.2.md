# Changelog 1.98.2

## [ADDED]
- **The frozen-core report is checked at install**: when a fork's release is installed, the manifest of its frozen core (what the operator was shown before switching) is recomputed on the code it actually ships; a release whose manifest hides a change is refused (`frozen_manifest_false`). Both servers compute the same hashes (`tests/test_frozen_units_twins.py`).
- **What going back to official disables**: on a fork, the *Back to the official repository* confirmation lists the plugins that will stop loading, and warns when no render mode would be left.

## [CHANGED]
- **Frozen core widened**: the official repository name, the release asset pattern and the start of an update now sit inside the frozen regions, so a fork cannot redirect the way home without the change showing in red. Contract change for forks: their manifest must be rebuilt with this version's `tools/build_release.py`.
- **A fork's republished tag is told by its archive**: the reinstall offer compares the archive's own line of `SHA256SUMS` with the one installed (`installedZip`), so re-uploading release notes or a pipeline pack no longer forces a full reinstall.

## [FIXED]
- **Python updates could never complete**: the update supervisor runs from a copy of `dev_server.py` in a temporary folder, and since 1.42.5 it could not import the modules beside it (`upload_staging`…), so it stopped at once after the server had shut down. It now takes copies of those modules with it.
- **Python updates rolled back on Windows**: the supervisor's log is a file, written in the Windows code page, which cannot hold the arrow of its first line: the update was rolled back (`pivot_failed`). Output redirected to a file is now UTF-8.
- **A plugin is updated only from where it came from**: `update_plugin` refused a plugin from another catalog only in the list; the server now refuses it too (`other_source`), and refuses a package whose `plugin.json` names another edition than its catalog entry.
- **PHP updates interrupted midway**: the retry of an update stopped after `version.json` was copied no longer forgets the files the previous release shipped, a switch half copied can no longer be cancelled (`partial_switch`), parked files of an older update are discarded, uploads and the installer files are protected, and protected paths are matched whatever their case. A raw binary `SHA256SUMS.sig` is accepted as on Python.
- **Two forks with one name**: a fork whose name is the one of the fork installed, from another repository, is refused (`edition_in_use`); the marketplace and the plugin gates follow the fork whose code is installed, never one still pending.
- **The admin keeps what the operator typed**: the fields of the *Update source* card survive the tab's background refreshes, a switch whose reinstall failed can be retried even when it leaves no render mode, and the refusals of the switch have their own messages in the four languages.
