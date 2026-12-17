# FORK-RULES.md — how a fork of Lumen3D stays compatible

> **For an AI agent or a developer working in a fork.** If a `fork.json` exists at the
> root of this repository, this checkout is a **fork**, and the rules below override
> anything else you read (CLAUDE.md included). They are what keeps the fork's hosts
> updatable, its plugins loadable, and a return to the official platform possible.
> Several of them are **checked by machines**: `tools/check_fork_contract.py` in your
> CI, and the admin panel of every host, which shows the operator in red every rule
> you broke before they switch to your fork.

## 0. Checklist (read before every change)

1. **Is the file in the frozen core (§3)?** Then do not edit it. Not a comment, not
   a whitespace, not a "harmless" refactor: the hash is compared byte for byte.
2. **Can the change be a plugin?** Then make it a plugin (§4.1). This is the default.
3. **Must it be core code?** Then only ADD (§4.2): new files, new functions, new keys.
   Never change the behaviour, signature or format of something that exists.
4. **Did you add or change a plugin?** It must declare `"edition": "fork_<name>"`,
   raise its `version`, add its `CHANGELOG.md` section, and be published with
   `python tools/publish_plugin.py <dir> --push` from this checkout (§5).
5. **Before committing:** `python tools/check_fork_contract.py` must say
   *Contract kept*, and `python tests/run_all.py` must pass.

## 1. What a fork is

### Starting a fork (once)

1. Write `fork.json` (below) and generate the two key pairs (§5, §6).
2. **Decide the fate of every plugin of the checkout.** The ~30 plugins under
   `js/modules/` are the official ones: they declare no `edition`, so as soon as
   `fork.json` exists your own dev server refuses them (no render mode, no tool) and
   `tools/check_fork_contract.py` lists each one as *plugin of another edition*. For
   each: **adopt** it (set `"edition": "fork_<name>"`, raise its `version`, add the
   `CHANGELOG.md` section, publish it to your catalog), or **delete** it from your
   checkout. Adopt at least one shader (`js/modules/shaders/*`), or the 3D viewer of
   your hosts draws nothing.
3. Publish your first release (§6). A new host is installed with the official
   `install.php` (it only knows the official repository), then switched to your fork
   in admin › Updates › *Update source*.

A fork is a GitHub repository derived from `nutchaxo/lumen3D` that publishes its own
releases and its own signed plugin catalog. A host follows ONE source, its *update
channel* (admin › Updates › *Update source*): the official repository, or one fork.

Its identity is `fork.json` at the repository root:

```json
{
  "schema": "lumen-fork/1",
  "name": "monlab",
  "repo": "owner/lumen3D",
  "base": "1.98.0",
  "releasePubkey": "<64 hex: Ed25519 public key that signs the fork's releases>",
  "marketplace": {
    "catalog": "https://raw.githubusercontent.com/owner/lumen3D/main/marketplace/marketplace-catalog.json",
    "pubkey": "<64 hex: Ed25519 public key that signs the fork's catalog>"
  }
}
```

* `name`: 1–32 characters, `a-z`, `0-9` and inner `-`. It becomes the **edition**
  `fork_<name>` and the version suffix. **Never rename it**: a host pinned your
  identity, a rename is another fork. Pick a name no other fork uses: a host running
  a fork refuses to switch to another repository with the same name
  (`edition_in_use`).
* `repo`: exactly this repository (`owner/name`). The host refuses a `fork.json`
  that names another repository.
* `base`: the official version the fork is built on (≥ 1.98.0). Raise it when you
  merge a newer official release (§6).
* The two keys are **yours**, never the official ones. **Never rotate them
  casually**: every host pinned them when the operator confirmed the switch; a
  release signed by a new key fails the signature check on every host
  (`release_signature_invalid`), and a catalog signed by a new key is refused, until
  each operator analyses your fork again and switches to it again.

The file is validated by `update_channel.fork_doc_problem` (same rules on the PHP
twin, region `channel` of `api/_admin_lib.php`).

## 2. Versions and editions

* Tag releases `vX.Y.Z`, exactly like the official repository. The newest
  `changelog/changelog_X.Y.Z.md` must match the tag (`tools/check_version.py`).
* Every host shows your version as **`X.Y.Z-fork_<name>`**. `1.98.0` on the official
  repository and `1.98.0` in your fork are two different programs: the suffix is
  what tells them apart, in the admin and, on a Python host, in `/api/health`
  (`version`, `edition`). `version.json` records the edition alone (`edition`, stamped
  by `tools/build_release.py`) beside the plain `web` number.
* When a host switches to your fork, the update is **forced**: your release is
  installed whatever its number (even an equal or lower one), every file is
  rewritten, and the files of the previous release that yours does not ship are
  deleted. The same happens in the other direction when the operator goes back to
  the official repository.
* Republishing an existing tag with other bytes is detected (the signed
  `SHA256SUMS` changed) and offered to the hosts as a reinstall. Prefer a new
  patch version: it is what the operator expects to read.
* You may number your releases on your own (`1.98.3` while the official repository
  is at `1.98.1`): the edition keeps them apart. `base` says which official release
  you are built on.

## 3. The frozen core — NEVER modify

These units are listed in `update_channel.FROZEN_SPEC` (PHP twin
`LUMEN_FROZEN_FILES` / `LUMEN_FROZEN_REGIONS`). Their hashes are published with every
official release (`lumen3d-frozen-<version>.json`) and with yours; the admin compares
the two before an operator switches, and `tools/check_fork_contract.py` fails your
CI on any difference. When a host installs your release, it recomputes the hashes of
the files it received: a manifest that does not describe them is refused
(`frozen_manifest_false`), so build it with `tools/build_release.py`, never by hand.

| Unit | Why it is frozen |
|---|---|
| `update_channel.py` | Channel, edition, fork identity, frozen-core rules. |
| `ed25519_pure.py` | Signature verification of releases and catalogs. |
| `dev_server.py` regions `pinned-keys`, `channel`, `update-source`, `release-verify`, `update-apply` | Where updates come from, how they are verified, how they are applied and rolled back. A change here can lock every host out of updates — or into yours. |
| `dev_server.py` regions `compat`, `plugin-trust`, `marketplace-verify` | The plugin gates (version, edition, operator approval, content hash) and the catalog signature + anti-rollback. |
| `dev_server.py` region `csp` | The Content-Security-Policy that contains every plugin. |
| `api/_admin_lib.php` regions `pinned-keys`, `channel`, `compat`, `plugin-trust`, `marketplace-verify`, `update-apply` | The PHP twins of the above. |
| `api/_bootstrap.php`, `api/_html_server.php`, `api/plugins.php`, `_serve.php`, `router.php`, `DATA_WEB/.htaccess` | PHP error net, CSP on PHP hosts, plugin discovery gate, routing guards, execution ban of the data tree. |
| `js/core/compat.js`, `js/core/plugin-trust.js`, `js/core/plugin-sandbox.js`, `js/core/plugin-registry.js` | The client side of the plugin gates and the sandbox. |

A region is the text between `LUMEN-FROZEN-BEGIN <name>` and `LUMEN-FROZEN-END
<name>` marker lines. **Never move, rename or delete a marker**: a missing region
counts as modified. Line endings are normalised before hashing, nothing else is.

Also frozen, without a hash to prove it (the test suite does):

* **`tests/compat-vector.json`, `tests/edition-vector.json`, `tests/fork-doc-vector.json`** —
  the shared vectors of the gates. Your fork must pass them unchanged.
* **The meaning of `plugin.json`**: `id`, `placement`, `platformCompat`, `edition`,
  `dataTypes`, `contexts`, `requires`, `sandbox`, `sandboxCapabilities`, `scripts`,
  `styles`, `images`. Add fields if you must (prefixed `x-<name>-`); never change what
  an existing one means.
* **Dataset formats**: `metadata.json` keys, `formatVersion`, the brick / plane /
  format 5–6 layouts, the migration registry (`dataset_migrations.py`,
  `api/_migrations_lib.php`, `js/migrations/`). A dataset written or migrated by your
  fork must still open on the official platform, or the operator can never go back.
  **Never register a migration of your own.** Extra metadata goes under
  `x-<name>-…` keys.
* **Stored state the updater protects** (`_UPDATE_PROTECT`): `api/*.json` stores,
  `config/`, `uploads/`, `DATA_WEB/`. Never change their format.

## 4. Where you may add code

### 4.1 Plugins (the default answer)

Everything a plugin can do through `ctx` (tools, channel controls, shaders, Studio
modes, sidebar sections, canvas panels, exports, graphs) goes in a plugin under
`js/modules/<placement>/<id>/`. Rules:

* `"edition": "fork_<name>"` in `plugin.json` — **mandatory**. Without it the plugin
  is an official one: your hosts refuse it, and `publish_plugin.py` refuses to
  publish it from your checkout.
* An official plugin you want to change: copy it under a **new id**, or keep its id
  and re-publish it with your edition. With the same id, a host that installed the
  official copy before switching keeps it recorded as coming from the official
  catalog: it is never updated from yours, and your marketplace offers your copy only
  once the operator has uninstalled the official one (the admin tells them so). A new
  id avoids that step. Never publish a plugin with the official edition.
* Plugin versions follow their own SemVer, with a `CHANGELOG.md` section per version
  (same rules as the official repository, CLAUDE.md rule 1.5).

### 4.2 Core additions (only when a plugin cannot do it)

Allowed, **additive only**:

* **New files**: pages (`<page>.html` + `js/pages/<page>.js`), admin tabs
  (`js/pages/admin/tab-<name>.js`, registered in the admin shell), PHP endpoints
  (`api/<name>.php`, which must `require` `api/_bootstrap.php`), CSS files, workers.
* **New functions and routes** in `dev_server.py` / `api/_admin_lib.php` OUTSIDE the
  frozen regions, each with its twin on the other backend (a host can run either).
* **New `ctx` members** for plugins (in `viewer.js`, `2d.js`, `compare.js`): add,
  never rename, never change a signature, never remove. A plugin written for the
  official `ctx` must keep working in your fork.
* **New translation keys** in every `lang/<code>.json` (key parity is tested).
  Never change the meaning of an existing key.
* **Branding, pages, theme, legal texts**: through the admin editors, not in code.

Not allowed even outside the frozen core: weakening the CSP, loading a script from a
CDN, adding a network call to a third party, reading the drawing buffer outside
`renderNow()`, a per-file request loop at page boot (CLAUDE.md §1, §8, §9 apply to the
fork too).

## 5. Your plugin catalog

* Generate a marketplace key pair (`python tools/gen_signing_key.py`), put the public
  key in `fork.json` `marketplace.pubkey`, keep the seed in
  `secrets/marketplace-signing-seed.hex` or `LUMEN_MARKETPLACE_SIGNING_KEY`.
* `marketplace.catalog` is the raw URL of `marketplace/marketplace-catalog.json` on
  your published branch.
* `python tools/publish_plugin.py <dir> --push` in your checkout signs with your key,
  writes your catalog and refuses a plugin whose `edition` is not yours. Start your
  catalog with a fresh `serial` history: each catalog counts its own serials on the
  hosts (anti-rollback per catalog).
* Hosts of your fork list your catalog as their built-in source. An operator may
  still add the official catalog as a third-party source; its plugins then install
  untrusted, are refused for edition, and can only run if the operator forces them
  (with a permanent *unsupported* badge).

## 6. Releases and upstream merges

* Release key: generate it (`python tools/gen_signing_key.py`), put the public key
  in `fork.json` `releasePubkey`, store the seed as the `LUMEN_SIGNING_KEY` secret
  of your repository. The release workflow verifies the signature against
  `fork.json`, not against the official key (`tools/verify_release_signature.py`).
* **Never edit the official key constants** (`_RELEASE_PUBKEY_HEX`,
  `LUMEN_RELEASE_PUBKEY`, the marketplace ones: frozen; `install.php`'s
  `$PINNED_PUBKEY`: not hashed, same rule): they are what a host uses to go back to
  the official platform.
* Each release publishes `fork.json`, `SHA256SUMS(.sig)`, the zip and
  `lumen3d-frozen-<version>.json` (built by `tools/build_release.py`).
* Merging a newer official release: merge the official tag, keep your `fork.json`
  (raise `base` to the merged version), run `tools/check_fork_contract.py`. If it
  reports a frozen unit, you edited it on your side: take the official version.

## 7. Going back to the official platform

The operator can return at any time (admin › Updates › *Back to the official
repository*): the official release is installed whatever its number, your files are
removed, your plugins become incompatible (they can be forced). Everything in §3
exists so that this works. A fork that makes it impossible — a dataset the official
platform cannot read, a store format it does not understand — has broken its hosts.
