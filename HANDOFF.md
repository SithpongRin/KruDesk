# KruDesk — Handoff for a new chat

> **ខ្មែរ (សង្ខេប)** ៖ ឯកសារនេះប្រាប់ AI ថ្មី (Claude ឬ Gemini) ពីស្ថានភាពគម្រោង ការសម្រេចចិត្តរបស់គ្រូ
> វិធានធ្វើការ និងការងារដែលនៅសល់។ ចាប់ផ្ដើមឆាតថ្មីដោយឲ្យ AI អានឯកសារនេះមុនគេ។
>
> Last updated: 2026-11-21 (Gemini, Step 7 docs complete) · Live commit: see `git log -1` on `main` (check Settings → «អំពីកម្មវិធី»)

---

## 00. ⚠️ Current state — read this first (2026-11-21): Firebase login + cloud sync (Steps 1–7 complete on local `main`)

**Plan files (git-ignored, local only — read both):** `GEMINI_FIREBASE_PROMPT.md` (login, admin approval,
rules, Vercel) and `GEMINI_CLOUD_SYNC_PROMPT.md` (cloud sync; replaces steps 5–6 of the first one).
The admin email lives ONLY in Firestore `config/admin` and in those git-ignored files — **never write it in a
tracked file**.

**Hosting & Firebase project**
- Main site: **https://krudesk.vercel.app** (Vercel Hobby, project `krudesk`, auto-deploys from `origin/main`,
  build = `npm test && npm run build`). Preview site for cloud sync testing: branch `test/cloud-sync` →
  `krudesk-git-test-cloud-sync-si-th-pong.vercel.app`. Old site `sithpongrin.github.io/KruDesk/` still deploys
  from `main` without Firebase auth (local-only; teachers download old backups there). Vite `base` is `/` on
  Vercel, `/KruDesk/` otherwise.
- Firebase project **`krudesk-1fa42`** (Spark, free). Owner = the teacher's admin account only. Firestore
  `(default)` in `asia-southeast1`. Auth: Google only. `config/admin` exists. `firestore.rules` with `users/*`,
  `backups/{backupId}/{rest=**}`, `docs/{docId}`, and `sync/{docId}` is **already deployed** to `krudesk-1fa42`.
- Vercel Production `VITE_FIREBASE_AUTH_DOMAIN = krudesk.vercel.app` + rewrite `/__/auth/*` →
  firebaseapp.com (login on iOS PWA). Fail-closed: a Vercel build without Firebase env (or with the
  emulator flag) fails on purpose (`build/validateVercelBuildEnv.ts`).

**Cloud Sync Architecture (Steps 1–7 complete)**
```
UI (unchanged, ~70 useLiveQuery) ⇄ Dexie KruDeskDB_<uid> (DBCore outbox middleware)
                                      ⇄ SyncEngine (push / pull / marker listener / daily snapshot)
                                      ⇄ Firestore users/{uid}/{docs, sync/marker, backups}
```
- **Auth & Admin (`d8d938b`, `4797914`):** Google sign-in + admin approval (`pending | approved | rejected | disabled`),
  offline status cache, dedicated Admin-only Sidebar item «គ្រប់គ្រងអ្នកប្រើ» (with pending-count badge).
- **Per-account DB & safe IDs (`43be585`):** Dexie v5 `KruDeskDB_<uid>` opened right after approval; random
  safe integer IDs (`Date.now() * 1000 + random(0..999)`) prevent offline ID collisions across devices; full
  reload on sign-out/account switch. Old `KruDeskDB` (no uid) is **never deleted or modified**.
- **Outbox middleware → Push → `users/{uid}/docs/*` (`19fbd7f`):**
  - Atomic Dexie DBCore middleware on `KruDeskDB_<uid>` only (`outbox` table written in the same transaction
    as data mutations; remote applies run inside per-tx remote scope so concurrent teacher edits still enqueue).
  - Grouped aggregates (`settings__<key>`, `class__<id>`, `students__<classId>`, `photo__<studentId>`,
    `att__<classId>__<YYYY-MM>`, `ms__<classId>__<YYYY-MM>`, `se__<classId>__<1|2>`, `holidays`, `template__<id>`)
    written with field-level `new FieldPath('rows', key)` so edits to different students in the same month
    never overwrite each other. Explicit allow-list `SYNCED_SETTING_KEYS` excludes device-only preferences
    (`theme`, `selectedClassId`, `selectedMonth`, `lastBackupAt`) and internal sync metadata.
  - Whole-doc 900 KB guard (`estimateFullDocBytes`) keeps oversized entries in outbox with a Khmer error without
    blocking other docs; per-entry photo compression (`photoCompression.ts`) isolates unreadable Blobs;
    single-flight `opChain` lock prevents overlapping push/pull/replace ops.
- **Oversized setting image shrinking (`2bea83a`):** `settingImageCompression.ts` re-encodes only oversized
  stamps, signatures, and document borders (including per-rank `certificateBorder_1/2/3`) for the Cloud copy
  (WebP with alpha or quantised PNG on Safari, scaled ×0.8/step until ≤ 760 KB) so every device gets the
  identical image without tripping the 1 MiB Firestore doc limit.
- **Live updates via change-marker listener (`d8f877f`):** every successful push bumps one tiny doc
  `users/{uid}/sync/marker` (best-effort `setDoc` after commit). Each device keeps ONE `onSnapshot` on that
  doc (`liveUpdates: true`, attached in `start()` ONLY after `syncInitialDone === true`) → remote edits arrive
  in ~2–3 s without listening to the whole collection. Focus/visibility/`pageshow` pull throttle = 5 s; 5-minute
  fallback pull while visible.
- **Legacy import & First sign-in Replace flow (`b00d43a`, Step 6c):**
  - Before the first sign-in check, if unclaimed legacy `KruDeskDB` has data on the device, `LegacyImportModal`
    asks «រកឃើញទិន្នន័យចាស់ (N ថ្នាក់, N សិស្ស)។ តើជាទិន្នន័យរបស់អ្នកទេ?» (`legacyImport.ts`). Yes copies via
    `buildBackupPayload` + `restoreBackupPayload(..., 'replace', userDb)` and marks `krudesk.legacyDbClaimedBy`
    without modifying/deleting `KruDeskDB`; No remembers per-uid in `krudesk.legacyDbDeclinedBy`.
  - Normal first sign-in (`firstSignIn.ts`, `useSyncStore.ts`): `requireInitialDone: true` blocks engine sync
    until `syncInitialDone === true` (no silent merge); 20 s slow-network timeout allows retry or deferring to
    `awaiting-first-sync`. Cloud-only → full pull; device-only → `pushFullReplace`; both have data →
    **Replace, not merge** (`FirstSignInConflictModal`, default Cloud): saves **both** gzipped Cloud snapshots
    (`pre-replace-device` + `pre-replace-cloud`, chunks ≤ 700 KB, SHA-256 verified) before touching either side
    (aborts safely if either fails), plus best-effort local JSON download.
  - Old-format **v1** JSON backups (e.g. downloaded from `sithpongrin.github.io`) restore cleanly via
    `restoreBackupPayload(..., 'replace')` (deriving `attendanceSessions`, normalizing subjects, rebuilding
    `photoBlob`s) and trigger `pushFullReplace` to sync every device.
- **Tombstones + 90-day purge + stale-device guard (`19fbd7f`, Step 6d):**
  - Deletes write tombstones `{ __deleted: true, ts }`; normal pulls delete locally ONLY on explicit tombstones
    and self-heal missing rows by re-queuing to outbox.
  - Tombstones older than 90 days (`TOMBSTONE_RETENTION_MS`) are removed with `deleteField()` only on docs this
    device writes anyway (piggybacked on `pushOutbox`/`pushFullReplace` and flushed for written docs during the
    daily snapshot — **zero extra full scans**).
  - **Stale-device guard:** if a device's `syncLastPullWallAt` (or `syncLastPulledAt`) is > 90 days old,
    `pullChanges()` forces `forceAll: true` and skips self-heal (`skipSelfHeal: true`, cloud wins: unedited
    local rows absent from Cloud are deleted locally instead of re-queued, while unpushed local outbox edits
    survive), updates `syncLastPullWallAt`, and resumes normal sync.
- **Automatic daily Cloud snapshots & Settings restore (Steps 6a & 6b):**
  - On the first successful sync of each local day (`toLocalDateKey`, UTC+7 safe) when online and
    `syncInitialDone === true`, `SyncEngine` runs a non-blocking background snapshot (`buildBackupPayload` →
    `saveBackupPayloadToCloudSnapshot(..., 'daily')`) and prunes `users/{uid}/backups` to the newest **10**
    snapshots (deleting both metadata docs and `chunks/*` docs). Reuses 1 list query to skip writing a duplicate
    `'daily'` snapshot if another device on the same account already took one today; failures log a warning
    and retry tomorrow without ever affecting normal sync.
  - Settings → **«ស្ដារពី Cloud Backup»** (`CloudBackupCard.tsx`): read-only list in 1 query (date/time, source
    `daily | manual | pre-replace-device | pre-replace-cloud`, size, class/student counts), **«បម្រុងទុកឥឡូវ»**
    (`'manual'` snapshot), and restore via `readCloudSnapshotPayload` (SHA-256 verified) → shared
    `BackupRestoreModal` (with the every-device Khmer warning) → `restoreBackupPayload(..., 'replace', db)` →
    immediate `pushFullReplace`.

**Spark Free Quota Budget (50,000 reads · 20,000 writes · 20,000 deletes / day)**
- **Normal daily use (2 devices per teacher):** ~20–200 reads/day (1 marker read per remote push + only changed
  aggregate docs on incremental pulls), ~10–100 writes/day (debounced field-level batch pushes + 1 marker write
  per push).
- **Daily Cloud snapshot (2 devices per teacher):** 1 list query/device/day (≤ 10 small metadata reads each,
  never reads chunks), `chunks + 1` writes/day ONCE across all devices (typically 1–3 chunks → **2–4 writes/day**),
  and `oldChunks + 1` deletes/day once > 10 snapshots (**2–4 deletes/day**). Opening Settings Cloud Backup list =
  1 read-only query (≤ 10 reads).
- Total footprint per active teacher is well under 0.5% of the Spark daily free tier.

**Branding, Contact & Recent Teacher Decisions (2026-11-21)**
- **Branding (`c4a6d07`, `b541c1e`, `0daa2c8`):** app UI must NOT use the ministry emblem. Logo =
  `KruDeskWordmark` («Kru» `#0b1b3f` + «Desk» `#1565f5`, extra-bold system font). App icon = blue notebook with
  «Kru DESK» on a light-blue squircle (`public/pwa-*.png`, `apple-touch-icon.png`, `favicon-64.png`). Open Graph
  link preview (`public/og-preview.png`, 1200×630 with real KruDesk monthly report card + `index.html` OG/Twitter
  tags). The ministry emblem stays ONLY on student ID cards.
- **Admin contact (`51f0b8b`):** Telegram link (`src/lib/contact.ts`, `https://t.me/Sithpong`) on pending /
  rejected / disabled screens and in the Sidebar.
- **Scores & Print (`0f417a3`, `f8fe0db`, `eb9ab4b`):** grades 7, 8 and 9 all default to the 10-subject preset
  (420 ÷ 8.4, coefficient = max ÷ 50, `ភាសាបរទេស` bonus score − 25); bold student name on monthly & semester
  report cards (`StudentReportSheet`, `SemesterReportSheet`); per-rank certificate frames (`certificateBorder_1/2/3`,
  selectable per rank 1/2/3 or shared in `DocumentBorderButton`).

**Git State & Release**
- All Cloud Sync steps 1–7 plus branding, 10-subject preset, Telegram contact, OG link preview, bold report
  card names, and per-rank certificate frames are merged with `origin/main` (keeping the sync side on the 3
  duplicated cherry-pick commits `a0a63b3`, `51a9e06`, `505f958`) and pushed to production `main` per the
  teacher's approval (2026-11-21) → Vercel Production (`https://krudesk.vercel.app`) auto-deploys.
- Preview branch `test/cloud-sync` → `krudesk-git-test-cloud-sync-si-th-pong.vercel.app`. Never force-push.

**Emulator notes (Java 24 on this PC):** run `npm run test:rules` (or
`firebase emulators:exec --only firestore --project demo-krudesk "npx vitest run --fileParallelism=false scratch/claude-repro/ tests/"`).
If the emulator fails with "Unable to establish loopback connection", set
`JAVA_TOOL_OPTIONS=-Djdk.net.unixdomain.tmpdir=D:/KruDesk/.firebase/jtmp` (create the folder first). If port
`8088` is taken by an orphaned `demo-krudesk` java emulator, run vitest directly with
`FIRESTORE_EMULATOR_HOST=127.0.0.1:8088` against it.

## 0. Earlier state (2026-11-20) — done, kept for history

**Live = `eb31a41`.** The working tree has **uncommitted work by Gemini** (13 files, on top of `eb31a41`):
- Task 1: ministry presets for grades 10, 11, 12 (`createGrade10/11/12Subjects`, `track?: 'science' | 'social'`
  on `SchoolClass`, track choice in `ClassFormModal` and the «គំរូវិទ្យាល័យ» confirm dialog, Excel column
  width for 3-digit maxima).
- Grades 7–8 switched to the **ministry preset** (teacher's decision 2026-11-20: «យកតាមក្រសួងជាចម្បង ហើយ
  អ្នកប្រើប្រាស់អាចកែឈ្មោះវាតាមក្រោយ — សាលាខ្លះគ្មានម៉ោង ICT»): 14 subjects, 750 (÷ 15); arts, ict,
  agriculture, extra_2/3 off. Banner/button now «ប្ដូរតាមគំរូក្រសួង».
- Fix for the duplicate `ict` id in `mergeSubjectsWithPreset` (`presetIds` guard + `used` check).

**Update 2026-11-20 (later): the problem below is FIXED in the working tree (still uncommitted).**
`mergeSubjectsWithPreset` promotes the first scored «សិល្បៈ» (`arts`, default-named `subj_14`, or hand-typed)
into the life-skills row (id kept, empty old `life_skills` dropped), turns off every subject that is off / not
in the preset even if scored, and returns `migratedSubjects` + `deactivatedSubjects`; the confirm dialog
previews both and the toast repeats them. Tests in `presetMerge.test.ts` cover decision 5. `npm test` 149/149,
build OK. Checked in the browser on a fake 15-subject class (scores in arts + ict): dialog listed
«សិល្បៈ → បំណិនជីវិតតាមមូលដ្ឋាន» and ICT off, after merging 14 active / 750, banner gone, ICT scores still in
the DB, class average matched (sum of 14) ÷ 750 × 50. Waiting for the teacher's OK to commit.

Original note — Claude reviewed it: every max score/total matches the ministry PDF, `npm test` 147/147, build OK, PDFs and
«មើលមុន» print fine. One problem was left, found by applying «ប្ដូរតាមគំរូក្រសួង» to a
fake class shaped like the teacher's real 8A (old 15-subject school preset with scores in `arts` and `ict`):
- `life_skills` is added as a new EMPTY subject → blank = 0 → every average drops (e.g. 40.46 → 38.08);
- `arts` and `ict` stay active because they have scores → 16 subjects, 850 (÷ 17), not the ministry 14 / 750;
- the orange banner is still shown after pressing the button.

**Teacher's decisions for the fix (2026-11-20, replace the old rule «scored subjects stay on»):**
1. **សិល្បៈ → បំណិនជីវិត.** The ministry subject is «បំណិនជីវិតតាមមូលដ្ឋាន (សិល្បៈ កសិកម្ម …)». When merging
   the lower-secondary preset into a class whose `arts` (or a hand-typed «សិល្បៈ») has scores and whose
   `life_skills` has none, use the existing `arts` subject (keep id `'arts'` so its scores stay) as the
   life-skills row (name / max / order / active from the preset). Do not add the preset `arts` row again
   with the same id, and an unscored old `life_skills` must not become active or duplicated.
2. **Subjects that are off in the preset are switched off even if they have scores** (ict, agriculture,
   extra_*, teacher-added subjects) — scores stay in the DB, the teacher can turn them on again in the
   «មុខវិជ្ជា» tab. Applies to all presets (grades 7–12).
3. The confirm dialog and the toast after merging say which subjects were switched off («ពិន្ទុនៅរក្សាទុក —
   អាចបើកវិញនៅផ្ទាំង "មុខវិជ្ជា"») and «សិល្បៈ → បំណិនជីវិតតាមមូលដ្ឋាន».
4. After merging, the banner must disappear (`subjectsDifferFromPreset` → false).
5. Test: a class with the old 15-subject school preset and scores in `arts` + `ict` → merge the ministry
   preset → 14 active, total 750, `arts` carries the life-skills name, `ict` off, no duplicate ids,
   `subjectsDifferFromPreset` false, one student's average = (sum of the 14) ÷ 750 × 50.

Then: `npm test` + `npm run build`, update §3 «Subjects» below (the merge rules there are now outdated),
report to the teacher, and commit/push only when the teacher says so. After deploying, the teacher's real
8A needs «ប្ដូរតាមគំរូក្រសួង» and a check of its math scores (typed on /50 earlier, now /100).

## 1. What KruDesk is

An offline-first web app for Cambodian homeroom teachers (គ្រូបន្ទុកថ្នាក់): classes & students,
daily roll call (បញ្ជីហៅឈ្មោះ), monthly/semester/annual scores (បញ្ជីពិន្ទុ), and student ID cards
(កាតសិស្ស). No login, no backend — all data lives in the browser (IndexedDB `KruDeskDB`).

- Live: https://sithpongrin.github.io/KruDesk/
- Repo: https://github.com/SithpongRin/KruDesk (public, branch `main`)
- Deploy: push to `main` → GitHub Actions (`npm ci → npm test → npm run build`) → `gh-pages`
- Local folder: `D:\KruDesk` · Original card app (read-only reference): `D:\កាតសិស្ស System`

## 2. Stack & layout

React 19 · Vite 6 · TypeScript strict · Tailwind 3 · Dexie 4 (DB version 4, backup schema v3) · Zustand · ExcelJS ·
pdf-lib + html-to-image · vite-plugin-pwa (`registerType: 'prompt'`) · Vitest.

```
src/app            App shell, ErrorBoundary
src/features/*     students, roster, results, attendance, scores, cards, dashboard, settings (lazy-loaded views)
src/print/*        print layouts (StudentList, Roster, Attendance, MonthlyScore, Semester, MonthlyResults, StudentReport, SemesterResults, SemesterReport, AnnualResults, HonorRoll, Certificate sheets)
src/lib/*          pure logic + tests: grading, attendance, monthlyResults, khmerDate, khmerSort, exportFilename, provinces
src/db/*           database.ts (Dexie schema), repos, presets (subject lists)
src/services/*     backup, excelImport/Export, pdfExport, card renderer (copied from card app)
reference/*.webp   photos of the official paper forms — print layouts must match them
private_samples/   teacher's real school PDFs/PNGs (git-ignored — NEVER commit or copy names/photos into repo/tests):
                   00_moeys_instruction_67_exams_2026-2027.pdf  official MoEYS rules (subjects, max scores, divisors, averages, calendar, absence rules)
                   01 monthly report card · 02 monthly results table · 03 honor roll · 04 certificate
                   05 semester report cards (54 pages, one per student) · 06 annual results · 07 semester results
                   (*_pN.png = page images of the same PDFs)
PLAN.md            original plan (Khmer) · GEMINI_PROMPT.md original build brief · README.md user guide
```

## 3. Teacher's decisions (do not change without asking)

| Area | Decision |
|---|---|
| Onboarding | teacher name, school, director, province/capital (required), academic year |
| Numbers | Arabic digits by default (Khmer digits optional in Settings); cards keep their own Khmer formatting |
| Student order | automatic Khmer alphabetical ក–អ (no drag reorder) |
| Attendance | Called **«បញ្ជីវត្តមាន»** (not «បញ្ជីហៅឈ្មោះ»; action words stay «ហៅឈ្មោះ»). **Only days where the teacher took roll call and pressed «រក្សាទុក» count** (`attendanceSessions`). Untaken days: blank on screen, grey on paper. Codes ច្ប / អច្ប / ឈ; **ឈ is counted inside ច្ប** in totals. Paper columns: ច្ប · អច្ប · សរុប. On screen only: «ចំនួនថ្ងៃបានហៅឈ្មោះ» and per-student «មក» |
| Roster | **«បញ្ជីហៅឈ្មោះ»** is a read-only class roster with parents' names/occupations & address (`RosterView` + `RosterSheet`), showing active students in ក–អ order |
| Subjects | editable per class; presets follow **MoEYS instruction ៦៧ អយក.សណន (2026-2027)** for all grades 7–12. **Grades 7–8** (`createLowerSecondarySubjects()`, MoEYS §4.1): 14 active subjects totalling 750 (÷ 15) — **តែងសេចក្ដី 60 + សរសេរតាមអាន 40** (group `អក្សរសាស្ត្រខ្មែរ`), **គណិតវិទ្យា 100**, others 50 (`រូបវិទ្យា`, `គីមីវិទ្យា`, `ជីវវិទ្យា`, `ផែនដី និងបរិស្ថានវិទ្យា`, `សីលធម៌-ពលរដ្ឋវិជ្ជា`, `ភូមិវិទ្យា`, `ប្រវត្តិវិទ្យា`, `ភាសាបរទេស`, `គេហវិទ្យា`, `អប់រំកាយ កីឡា និងសុខភាព`, `បំណិនជីវិតតាមមូលដ្ឋាន (សិល្បៈ កសិកម្ម គេហកិច្ច…)`). Optional school subjects (`arts`, `ict`, `agriculture`, `extra_2/3`) stay in the list with `isActive: false` so teachers can turn them on if taught. **Grade 9** (`createGrade9Subjects()`, MoEYS §2): 10 subjects totalling 420 (÷ 8.4), `ភាសាបរទេស` `isBonus` (only > 25 counts), others off. **Grades 10–12** (MoEYS §3, §5): `createGrade10Subjects()` (13 subjects, 800 ÷ 16), `createGrade11Subjects(track)` (13 subjects, 825 ÷ 16.5, science/social), `createGrade12Subjects(track)` (9 regular subjects, 625 ÷ 12.5 + `ភាសាបរទេស` `isBonus`, others off); optional `track?: 'science' | 'social'` stored on `SchoolClass`; `getPresetSubjects(preset, gradeLevel, track)`. The «គំរូអនុវិទ្យាល័យ / គំរូវិទ្យាល័យ» buttons **merge** (`mergeSubjectsWithPreset`): ids kept (scores safe), legacy ids `subj_4/13/14`, `extra_1`, `ict` mapped when still default-named and not already in the target preset, maxScore never lowered below an entered score, **non-preset / inactive subjects (including teacher-added ones) are turned off (`isActive: false`) even if scored** (scores stay in IndexedDB; teacher can re-enable them in «មុខវិជ្ជា»), and when migrating to the lower-secondary ministry preset, a scored `arts` (or hand-typed «សិល្បៈ») subject is promoted into `life_skills` (keeping its id) if `life_skills` has no scores yet. `isActive` / `isBonus` per subject. Score-grid headers are single-line (no wrap, no truncation). Grades A–F shown on screen only (not on paper). Averages not capped at 50 (pending teacher decision) |
| Khmer group | monthly sheet: two part columns under number 1, no total column. Semester summary: ONE «អក្សរសាស្ត្រខ្មែរ» column (sum of parts) with one rank |
| Averages | (sum of scores ÷ sum of max) × 50; **blank = 0 by default** (MoEYS divides by the full total; configurable); ties share rank (1,2,2,4). Display defaults to **truncation** (`កាត់ចោល`, e.g. `44.625 → 44.62`, configurable in Settings); **ranking, grade, and pass/fail use the 2-decimal displayed value** (`displayedAverage`) so equal printed averages share a rank |
| Documents & Sidebar | Sidebar order: `ផ្ទាំងដើម · សិស្ស · បញ្ជីហៅឈ្មោះ · បញ្ជីវត្តមាន · បញ្ជីពិន្ទុ · លទ្ធផលប្រចាំខែ · តារាងកិត្តិយស · ប័ណ្ណសរសើរ · កាតសិស្ស · ការកំណត់` (mobile nav shows 4 primary + «ច្រើនទៀត»). «លទ្ធផលប្រចាំខែ» has a `ប្រចាំខែ \| ឆមាសទី ១ \| ឆមាសទី ២ \| ប្រចាំឆ្នាំ` period switch (`SemesterResultsSheet`, `SemesterReportSheet`, `AnnualResultsSheet`, `exportSemesterResultsExcel`, `exportAnnualResultsExcel`). Annual pass/fail: fails if `annualAvg < 25` OR counted absences `> absenceFailLimit` (default `30`, `absenceFailCountType: 'unexcused'`, `0` = off; `អវត្តមានលើសកំណត់` in ផ្សេងៗ when failing by absence only). Shared `DocumentSignDialog` prompts for lunar date (free text typed by teacher), place (remembered), and Gregorian date; Certificate grade words (`A: ល្អប្រសើរ`, `B: ល្អណាស់`, `C: ល្អ`, `D: ល្អបង្គួរ`, `E: មធ្យម`, `F: ខ្សោយ`) are editable and remembered |
| Signatures | **Every document** (PDF and Excel) ends with the teacher's layout (2026-11-20, shared `DocumentSignature`): right — lunar line (typed once in the sign dialog, remembered as `documentLunarDate`, e.g. «ថ្ងៃ.....ខែ.....ឆ្នាំ មមែ អដ្ឋស័ក ព.ស. ២៥៧០»), «{place} ថ្ងៃទី.....ខែ.....ឆ្នាំ ២០២៦» (day/month blank for handwriting by default, `documentDateHandwritten`), «គ្រូទទួលបន្ទុកថ្នាក់», signing space, teacher's name (Moul); left — «បានឃើញ និង ឯកភាព» / «នាយកសាលា» (Moul) level with the teacher's title, **no dates and no director's name**. Certificate: same two blocks as the honor roll (teacher, 2026-11-20). Documents without the dialog (lists, attendance, score sheets, Excel) use the saved lunar line and place |
| Semesters | **Per MoEYS instruction ៦៧ អយក.សណន (2026-2027)**: grades 7–8 sit the S1 exam 8–13 Feb and S2 23–28 Aug → S1 months = Nov–Jan, S2 = Mar–Jul (`DEFAULT_SCORE_CONFIG`, `SCORE_RULES_VERSION = 2`; `resolveScoreConfig()` moves configs saved under older rules, incl. old backups, to these months and blank = 0 once; later Settings edits are kept). Semester `ពិន្ទុសរុប = displayed ខែប្រចាំឆមាស + displayed ប្រឡងឆមាស`, `មធ្យម = ពិន្ទុសរុប ÷ 2`; annual = (S1 + S2) ÷ 2 — **confirmed** by the ministry's worked examples (`src/lib/__tests__/ministry2026.test.ts`) |
| Students who leave | `statusChangedAt`; still shown in the month they left, hidden afterwards |

## 4. Rules for any AI working on this repo

1. **Never commit exported files or backups** (PDF, Excel, CSV, `KruDesk_Backup_*.json`). They can contain
   real student names. `.gitignore` blocks them — do not override it. A real class list was leaked once;
   the repo had to be deleted and recreated to remove it.
2. Never modify, move or delete anything in `D:\កាតសិស្ស System`.
3. Never force-push and never rewrite history unless the teacher explicitly asks.
4. Before every commit: `npm test` and `npm run build` must pass. Tests that need the original card app
   folder skip themselves on CI — keep it that way.
5. Never draw Khmer text with pdf-lib/jsPDF; PDFs are rasterised from HTML print layouts.
6. Dates: build `YYYY-MM-DD` keys from local year/month/day, never `toISOString()` (UTC+7).
7. Schema changes need a new Dexie version with an `.upgrade()` and a backup schema bump that still
   restores older backups.
8. Work in small steps; after each step report: what changed, test count, build result, commit hash.

## 5. How the teacher works

- **From 2026-11-20 Gemini (Antigravity) continues the work** (the teacher's choice). Claude wrote the
  code on 2026-11-19/20 (commits `f8ba48a` … see `git log`); before that Gemini wrote it and Claude reviewed.
- Each step: change → `npm test` + `npm run build` → try it in a browser (localhost and the live
  site) → commit/push only after the teacher says so (push to `main` deploys the live site).
- **Check every printed document against `private_samples/`** (layout) and
  `private_samples/00_moeys_instruction_67_exams_2026-2027.pdf` (rules). The teacher notices
  differences in column widths, fonts (Moul for headings), signature blocks and wording.
- Local dev server: `npm run dev` → http://localhost:5173/KruDesk/

## 6. Open items

- [x] **Privacy (done 2026-11-19):** a real 8A attendance PDF was committed once. History was
      rewritten, the GitHub repo was deleted and recreated, and clean `main` was pushed again —
      the old commit no longer exists on GitHub. Pages was re-enabled (`gh-pages` / root).
- [x] **Roll call blocked days (done in `da602a5`):** Sundays/future/holiday dates now show only the blocking banner without draft badges or draft subtitle.
- [x] **Migrated attendance display (done in `da602a5`, backup fix in `ba487c0`):** migrated sessions show «បានរក្សាទុក (ពីទិន្នន័យចាស់)» without a timestamp; Dexie v3 + backup restore flag shared `savedAt` sessions.
- [x] **Stale chunk after deploy (done in `ba487c0`):** `vite:preloadError` and `ErrorBoundary` reload once via `krudesk-chunk-reload` in `sessionStorage`, cleared after healthy app start.
- [x] **Subject names & lower-secondary scorebook (done in `c738653`, refined):** cols 4, 13, 14 named, `isActive`/`isBonus` added, Dexie v4 + backup restore (`< v3` only) normalize default-named preset subjects while leaving teacher-renamed subjects active.
- [x] **Restore from `.json` (checked on the live site 2026-11-19):** a fake-data schema v3 backup
      restored from the onboarding «ស្ដារពី Backup» (1 class, 3 students, attendance, monthly scores).
- [ ] Not yet tested by a human: Excel import from a real file, real PDF downloads,
      printing on real paper (attendance, scores, cards duplex alignment).
- [ ] Browser storage is not "persisted" on a normal visit → teachers should install the app and back up weekly.
- [x] **App updates (done in `82d7218`):** the installed app also checks for a new version when the
      window regains focus / becomes visible (max once a minute). Settings → «អំពីកម្មវិធី» shows
      version + commit + build time and has «ពិនិត្យរកកំណែថ្មី». Compare the commit there with `git log`.
- [x] **Ministry-preset reminder:** on «បញ្ជីពិន្ទុ», a grade 7–9 class whose active subjects differ
      from the ministry preset shows an orange banner «ប្ដូរតាមគំរូក្រសួង» (one click → merge) with
      «កុំបង្ហាញទៀត» (per class, `localStorage['krudesk.presetHintDismissed']`). The merge also
      matches hand-typed subjects **by name** (ignores spaces, hyphens, «(…)»), so no duplicates.
- [ ] **Teacher's 8A still has the old 11 subjects (math /50, Khmer 50+50)** until they click
      «ប្ដូរតាមគំរូក្រសួង». Math scores already typed on /50 then count on /100 — teacher must re-check them.
- [x] **Real PWA update flow (verified on the live site 2026-11-19):** after deploying `f8ba48a`, a tab
      still on `c882a6b` showed «មានកំណែថ្មី — ចុចដើម្បីធ្វើបច្ចុប្បន្នភាព»; the button loaded the new
      bundle, «អំពីកម្មវិធី» then showed `f8ba48a`, and the (fake) data was kept.
- [x] **Screen tables, no wrapping:** subject editor names have a minimum width (`f8ba48a`); the
      «លទ្ធផលប្រចាំខែ» tables (monthly / semester / annual) use single-line headers
      («ខែប្រចាំឆមាស», «ប្រឡងឆមាស»). Print layouts are unchanged.
- [ ] **MoEYS absence rules for grades 9 and 12 (§6.5)** not implemented: besides avg < 25 and
      unexcused > 30, the ministry also drops candidates with unexcused + excused > 40 or many
      excused absences (counted until 7 June 2027), and students missing semester-exam subjects.
      The app only has one absence limit. Ask the teacher before adding.
- [ ] Ask the teacher how the school counts «ប័ណ្ណសរសើរ» / «លិខិតសរសើរ» on the semester report
      (app counts months with a certificate; the school sample shows 0 / 0).
- [x] **PDF preview «មើលមុន» (2026-11-20):** `exportPrintNodesToPdf` renders each page to PNG once
      (`renderPrintNodesToPng`), shows those PNGs in `PdfPreviewModal` (`usePdfPreviewStore`, mounted
      in `App.tsx`), and builds the PDF from the same PNGs (`buildPdfFromPngs`) only when the teacher
      presses «ទាញយក PDF» — preview and PDF are identical. It returns `null` when the preview is
      closed; every caller shows the success toast only `if (exported)`. Card PDFs (`pdfService.ts`)
      keep their own `CardPreviewModal`. Tests: `src/services/__tests__/pdfPreview.test.tsx`.

- [x] **Document frames (2026-11-20):** the teacher's templates (Downloads\Template) ship in
      `public/images/frames/` (teacher's decision 2026-11-20, although the images come from other artists —
      remove them if an artist objects) and are listed in `BUILT_IN_PAGE_FRAMES` / `BUILT_IN_NAME_PLAQUES`
      (`src/utils/documentBorder.ts`) with each frame's measured width per side (`inner`). «ប្ដូរស៊ុម» /
      «ប្ដូរស៊ុមឈ្មោះ» open a picker (`DocumentBorderButton`): built-in thumbnails + «បញ្ចូលរូបខ្លួនឯង»
      (upload, turned to the page's orientation, frame width measured with `measureFrameInset`). Stored in
      settings as `{ presetId }` or the uploaded image (`certificateBorder`, `honorRollBorder`,
      `honorRollNameBanner`; travels in backups). Defaults: certificate = orange kbach, honor-roll page =
      drawn indigo band (sample 03), honor-roll names = gold plaque. Page padding follows the frame width
      (`framePaddingMm`), and the honor roll shrinks its content to fit inside wide frames (checked for every
      built-in frame on both documents). The gold crest frame is certificate-only (its crests would sit on
      the honor roll's long sides). Honor-roll title = month only; no crowns.

- [x] **Stamp and signatures (2026-11-20, optional):** Settings → «ត្រា និងហត្ថលេខា» (`DirectorSealCard`)
      stores three images in IndexedDB settings (`directorStamp`, `directorSignature`, `teacherSignature`;
      in backups, **never in git**). Before saving, the teacher turns/crops the photo in `ImageCropModal` (drag box, «បង្វិល») with a live preview of the printed result inside the real signature block (`DocumentSignature`, scaled to the dialog, with the other saved images), «ធ្វើឲ្យច្បាស់» (ink darker/more saturated, `enhanceInk`, on by default) and a «លុបផ្ទៃក្រដាស» slider around the automatically measured paper colour (`paperLuminance`); cleaning = `cleanSealCanvas` (paper → transparent,
      trimmed, ≤ 900 px PNG). The sign dialog shows «ដាក់ត្រា និងហត្ថលេខានាយក» and «ដាក់ហត្ថលេខាគ្រូ» only
      when the images exist; both are off by default and pass the images in `DocumentSignOptions`, so only
      documents exported through the dialog can carry them. `DocumentSignature` draws the director's
      signature under «នាយកសាលា» and a large stamp (min 30 mm; stamp+signature image min 34 mm, as on the school's score sheets) centred over «បានឃើញ និង ឯកភាព / នាយកសាលា», like the school's documents (a stamp+signature[+name] in one image goes in «ត្រាសាលា» alone: drawn taller, its stamp part — ~40% across — centred), and the teacher's signature between
      «គ្រូទទួលបន្ទុកថ្នាក់» and the name. Not in Excel exports.

## 7. «បញ្ជីពិន្ទុ» vs the MoEYS standard (checked 2026-11-20)

| Item | MoEYS instruction ៦៧ (2026-2027) | KruDesk now | Status |
|---|---|---|---|
| Grades 7–8 subjects | 14 exam subjects, total 750, i = 15 (§4.1) | **Teacher's decision 2026-11-21: grades 7, 8 and 9 all use the grade-9 list** (10 subjects, 420, i = 8.4, coefficient = max ÷ 50, ភាសាបរទេស bonus score − 25) — `getPresetSubjects('lower-secondary', any grade)` = `createGrade9Subjects()`. The 14-subject list (`createLowerSecondarySubjects()`) stays as the base list; teachers can switch subjects on or add their own. Existing classes change only when the teacher applies the preset (scores kept). | Changed on purpose |
| Grade 9 subjects | 10 subjects, total 420, i = 8.4 + ភាសាបរទេស bonus (score − 25) (§2.1) | `createGrade9Subjects()` | OK (tests reproduce the ministry example: 35.82) |
| Grades 10, 11, 12 subjects | grade 10: 13 subjects, 800 (i = 16), ភាសាខ្មែរ 150, គណិត 150, ភាសាបរទេស 100, others 25–50; grade 11 and 12: science / social-science tracks (825, i = 16.5 / 625, i = 12.5), grade 12 ភាសាបរទេស bonus (§3, §5) | `createGrade10Subjects()`, `createGrade11Subjects(track)`, `createGrade12Subjects(track)` + `SchoolClass.track` | OK (tests reproduce grade 12 «ខ» 32.45 and «គ» 38.55) |
| Monthly average | sum of all subjects ÷ i (on /50) | (sum ÷ sum of max) × 50 with blank = 0 → same value | OK |
| Monthly-in-semester average | sum of monthly averages ÷ number of months | same | OK |
| Semester exam average | sum of exam scores ÷ i | same (exam tab uses the class subjects) | OK |
| Semester average | (exam avg + monthly avg) ÷ 2 | same, on displayed 2-decimal values | OK |
| Annual average | (S1 + S2) ÷ 2 | same | OK |
| Decimals | examples are truncated (34.395 → 34.39) | truncate by default | OK |
| Semester months (grades 7–8) | S1 exam 8–13 Feb, S2 exam 23–28 Aug | S1 = Nov–Jan, S2 = Mar–Jul | OK (grade 9 sits S2 on 14–19 June, grade 12 on 7–12 June — the app has one calendar for all grades) |
| Fail / not eligible (grades 9, 12) | annual avg < 25; missing semester-exam subjects; unexcused > 30; unexcused + excused > 40; many excused absences (§6.5) | avg < 25 or one absence limit (default unexcused > 30) | **Partly** — open item above |

### Next tasks for Gemini (ask the teacher before each)
1. ~~Upper-secondary presets per grade (10, 11 science / social, 12 science / social) from §3 and §5 of the ministry PDF~~ — **done** (plus grades 7–8 switched to MoEYS §4.1 14 subjects / 750).
2. Per-grade semester calendars if the teacher wants grade 9 / 12 to differ from grades 7–8.
3. The grade 9 / 12 absence and missing-exam rules (open item above).
4. «ប័ណ្ណសរសើរ» / «លិខិតសរសើរ» counting on the semester report (open item above).
5. Results tables (samples 02, 06, 07) still use slightly smaller fonts than the samples.
