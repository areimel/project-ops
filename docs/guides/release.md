# Release a version

The runbook for publishing a new version so installed copies see it. The app's updater (`electron/features/update/`, through `electron-updater`) reads the **stable GitHub releases** of the repository named in `electron-builder.yml` (`publish`: `areimel/project-ops`, which `tests/brand.test.ts` keeps in step with `brand.links.source`). It finds the newest release that is not a draft or a pre-release, reads its `latest-linux.yml`, and compares that file's `version` with the running one (`app.getVersion()`, which is `package.json` `version`). So a release needs three things to match: the `package.json` version, the tag, and the `latest-linux.yml` attached to it.

Note: `package.json` says `0.13.0`, the version the plugin system first shipped in (a plugin's `minAppVersion` is compared against it). Set `package.json` to the version you are releasing before every published release, or installed copies and plugins will compare against the wrong number.

## Steps

1. **Version.** Set `version` in `package.json` (semantic version, no `v`; a pre-release such as `0.13.0-beta.1` is only offered once published as a full release).
2. **Changelog.** Rename `## Unreleased` in `CHANGELOG.md` to `## <version> - <YYYY-MM-DD>` (the format is in CLAUDE.md, "CHANGELOG format"; `tests/changelog.test.ts` parses it). The same bullets make good release notes: the updater shows the GitHub release's description as plain text in its dialog.
3. **Gates.** `pnpm typecheck && pnpm test` (check the exit status).
4. **Build.** `pnpm dist`. It writes to `release/`: `project-ops_<version>_amd64.deb` and `latest-linux.yml` (version, file name, size and SHA-512). It never uploads (`--publish never`).
5. **Commit and tag.** Commit the version and changelog, then tag `v<version>` (the `v` matters: the updater and the fallback commands build `.../releases/download/v<version>/...`) and push the tag.
6. **Publish.** Create a GitHub release for the tag (`gh release create v<version> release/project-ops_<version>_amd64.deb release/latest-linux.yml --title "<version>" --notes-file <notes>`), not marked as a pre-release or draft. Attach **both** files: without `latest-linux.yml` the updater reports "No release with an update file was found on GitHub."
7. **Check.** On a machine with the previous `.deb` installed, open Settings > General and press "Check now": the new version should show, download and install.

## What the app does with it

- A packaged build checks a minute after start and then once a day (Settings > General turns it off; "Check for updates" in the palette or Help menu checks now). A dev build never checks; `APP_UPDATE_FAKE=available|downloading|ready|error|current` shows a stand-in for captures.
- On a `.deb` install (electron-builder writes `resources/package-type`) Install downloads the package, checks its SHA-512 against `latest-linux.yml`, runs `dpkg -i` through `pkexec` (a password prompt) and restarts the app.
- Everywhere else (Windows, macOS, a Linux copy not installed from the `.deb`, or after a failed download or install) the dialog shows the terminal commands (`updateCommands` in `shared/update.ts`) and the release page.

## Gotchas

- Do not rename the `.deb`: the fallback commands are built from `artifactName` (`project-ops_<version>_amd64.deb`).
- Do not edit `latest-linux.yml` by hand; a wrong SHA-512 makes every download fail its check.
- The release must be public and not a draft; the repository must stay public (the updater reads it without a token).
- An older release marked "latest" by hand is still compared by version, so it is never offered as a downgrade (`allowDowngrade` is off).
