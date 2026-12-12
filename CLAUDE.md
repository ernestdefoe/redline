# Redline (ernestdefoe/redline)

Flarum 2 extension, id `ernestdefoe-redline`, namespace `ErnestDefoe\Redline\`.
Keep that exact case (capital D) in every psr-4 prefix and `namespace` line: listeners, container bindings and
Composer prefixes match class names letter for letter, and the CI's standards job fails `Ernestdefoe\`.

## What this extension is

Redline: an in-composer image editor (crop, arrows, frames, cover, blur, pen, numbered steps, labels,
whole-picture border/corners/background). Scope, decisions and the mock: the Command Center notes
`image-editor-scope.md`; memory `redline_image_editor.md`.

- The editor is one lazy chunk (`js/src/forum/editor`, budget 30 kB gz); the forum bundle only holds
  the adapters: `adapters/markdown.tsx` (core textarea), `adapters/prosemirror.ts` (Scribe and
  fof/rich-text, one button over the selected picture), and the fof/upload `Uploader.upload` override
  for edit-before-insert.
- Server: `Api\ReplacementResource` records old→new; `ReplacedFiles::settle()` runs on
  Posted/Revised (queued) and deletes the replaced upload + thumbnail only when no post shows it, or
  moves it to the private `ernestdefoe-redline-originals` disk when Keep originals is on.
- Proofs to keep green: `tests/integration/api/ReplacementsTest.php` (delete on save, chains,
  undo, kept originals admin-only, erased with the member), `js/tests` (`npm test`).

## First steps after generating

1. Check the names: `extra.flarum-extension.title` in composer.json and the README heading come from the
   repo name (a hyphenated name gives "Redline"); fix the wording, description, icon and category.
2. `composer install`
3. `cd js && npm ci && npm run build`, then commit `js/dist`. The template's dist was built under the
   template's own id, so CI's "committed js/dist must equal a fresh build" check fails until you do.
4. Push. CI runs on git.ernestdefoe.online: `fj status`, `fj wait`, `fj log <repo> "<job name>"`.

## Workflow

- Work on a branch, push to Forgejo (origin); CI runs every lane (style, standards, PHPStan 8.3-8.5,
  MySQL, MariaDB, PostgreSQL, SQLite with and without a prefix, the JS build). Never open a PR; commit
  subjects `feat:` / `fix:`.
- Run the checks locally first: `composer test:unit`, `DB_DRIVER=sqlite composer test:setup && composer test:integration`
  (confirm the driver in `vendor/flarum/testing/src/integration/tmp/config.php`), `composer analyse:phpstan`,
  and in `js/`: `npm run check-typings && npm run format-check && npm run build`.
- Every new list endpoint gets a query-count test (`ErnestDefoe\FlarumDevKit\AssertsQueryCount`, see
  `tests/integration/api/ItemsQueryCountTest.php`): 1 vs 20 items, guest and admin.
- `screens.json` lists the pages the screenshot matrix captures; add every new page.
- Before the first release: the `ship-check` skill (N+1 pass, lean pass, security audit, the
  all-enabled dev check) and `pre-floxum`.
- Rules and traps: `~/claude-memory/rules.md` (UI checklist, server traps, shipping steps).
