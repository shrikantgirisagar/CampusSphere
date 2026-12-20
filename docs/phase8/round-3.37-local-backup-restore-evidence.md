# CampusSphere — Phase 8
## Round 3.37: Local Backup Restore Evidence Documentation

**Document Classification:** Internal Engineering & DBA Evidence Record (Documentation-Only)
**Target System:** Academic Management Portal — Bharatesh College of Computer Applications, Belagavi
**Recorded Subject:** Round 3.36 Isolated Local Restore Verification of the 27-Nov-2026 Logical Backup
**Production Lock Status:** **ENFORCED (`PRODUCTION_ATLAS_PROHIBITED_IN_ROUND_3_30`)**

---

## 1. Executive Verdict

Round 3.36 successfully verified restoration of the 27-Nov-2026 `CampusSphere` `mongodump` backup (`C:\CampusSphere_Backups\CampusSphere_20261127_110801`) into an **isolated local MongoDB `8.2.6` instance** (`127.0.0.1:27019`, database `CampusSphere_RestoreTest`), restoring **621 documents** with **0 failures** across **14 collections**, along with metadata index restoration and independent read-only verification of **49 indexes** across the **9** `AcademicStore` audit-allowlisted collections.

This record preserves owner-supplied Round 3.36 PowerShell and Node.js verification evidence for DBA review. It **does not** certify Atlas-managed Cloud Backup/PITR recoverability, recalculate backup checksums, validate live production data completeness, or authorize any production database connection, migration, cleanup, or index change.

---

## 2. Scope and Safety Boundary

- **Documentation-Only Round (Round 3.37):** This round creates only this Markdown evidence file inside `docs/phase8/` and performs **zero** database connections, backup/restore commands, migrations, consistency audits, code modifications, or Git state changes.
- **Evidence Attribution Standard:**
  - Facts concerning `mongodump` / `mongorestore` execution, local `mongod` (`127.0.0.1:27019`), collection counts, Node.js driver index inspection, and post-shutdown checks are recorded from **owner-supplied PowerShell and script output from Round 3.36**.
  - Facts concerning the 9-collection allowlist and production lock (`PRODUCTION_ATLAS_PROHIBITED_IN_ROUND_3_30`) match direct workspace inspection of `scripts/adapters/atlas-readonly-adapter.js` and `scripts/audit-academic-store-atlas.js`.
  - No unverified checksums, timestamps, or backup logs have been inferred or invented.
- **No Sensitive Output:** Zero connection strings, credentials, tokens, passwords, or personal user records are recorded in this document.

---

## 3. Backup and Isolated Restore Environment

### Backup Source (Owner-Supplied Evidence)
- **Backup Directory:** `C:\CampusSphere_Backups\CampusSphere_20261127_110801`
- **Database Subdirectory:** `CampusSphere`
- **Backup Creation:** Created earlier on `27-Nov-2026` using `mongodump` under explicit owner authorization.
- **Earlier Backup Summary Reported:** `14` collections, approximately `0.41 MB` total size.
- **Boundary Note:** Round 3.37 did **not** recalculate file checksums or independently validate individual BSON files on disk.

### Isolated Restore Target Environment (Owner-Supplied Evidence)
- **MongoDB Version:** `8.2.6`
- **MongoDB Database Tools Version:** `100.20.1`
- **Local Server Bind Address:** `127.0.0.1`
- **Local Port:** `27019`
- **Isolated Data Directory:** `C:\CampusSphere_RestoreTest_Data`
- **Restore Target Database:** `CampusSphere_RestoreTest`
- **Namespace Mapping:** `CampusSphere.*` mapped to `CampusSphere_RestoreTest.*`
- **Production Isolation:** Zero MongoDB Atlas connection was used during the restore test, and the original `CampusSphere` production database was not touched or overwritten.

---

## 4. Restore Command Outcome

Based on owner-supplied Round 3.36 `mongorestore` execution output:
1. **Initial Directory-Level Attempt:** The initial `mongorestore` invocation pointed to the wrong directory level, skipped the target BSON files, and restored `0` documents.
2. **Corrected Command & Final Outcome:** Pointing `mongorestore` to the backup parent directory with `CampusSphere.*` → `CampusSphere_RestoreTest.*` namespace mapping completed cleanly:
   - **Documents Restored Successfully:** `621`
   - **Documents Failed:** `0`
   - **Collections Processed:** `14`
   - **Indexes:** Metadata index restoration was reported by `mongorestore` across the processed collections.

---

## 5. Collection-by-Collection Document Counts

The table below records the independently verified per-collection document counts reported in Round 3.36 for `CampusSphere_RestoreTest`:

| # | Collection Name | Audit Allowlist Status (`APPROVED_COLLECTION_MAP`) | Document Count |
| :-: | :--- | :--- | ---: |
| 1 | `academicstores` | In 9-Collection Audit Allowlist | 1 |
| 2 | `academicyears` | In 9-Collection Audit Allowlist | 0 |
| 3 | `assignments` | In 9-Collection Audit Allowlist | 240 |
| 4 | `attendances` | In 9-Collection Audit Allowlist | 37 |
| 5 | `marks` | In 9-Collection Audit Allowlist | 21 |
| 6 | `messages` | Outside Audit Allowlist | 0 |
| 7 | `notes` | In 9-Collection Audit Allowlist | 43 |
| 8 | `notices` | In 9-Collection Audit Allowlist | 211 |
| 9 | `otpverifications` | Outside Audit Allowlist | 0 |
| 10 | `pendingsignups` | Outside Audit Allowlist | 0 |
| 11 | `pushsubscriptions` | Outside Audit Allowlist | 6 |
| 12 | `syllabuses` | Outside Audit Allowlist | 0 |
| 13 | `timetables` | In 9-Collection Audit Allowlist | 1 |
| 14 | `users` | In 9-Collection Audit Allowlist | 61 |
| | **Total Across All 14 Collections** | | **621** |

- **Arithmetic Correction Note:** An earlier stated total of `620` was an arithmetic error. Summing the 14 individual collection counts (`1 + 0 + 240 + 37 + 21 + 0 + 43 + 211 + 0 + 0 + 6 + 0 + 1 + 61`) equals **621**, which matches the `621` documents restored reported by `mongorestore`.

---

## 6. Independent Index Inspection Results

Owner-supplied read-only verification using the Node.js MongoDB driver listed indexes across the **9** collections in `APPROVED_COLLECTION_MAP` on `CampusSphere_RestoreTest`:

| # | Collection Name | Verified Index Count |
| :-: | :--- | ---: |
| 1 | `academicstores` | 2 |
| 2 | `academicyears` | 3 |
| 3 | `assignments` | 4 |
| 4 | `attendances` | 10 |
| 5 | `marks` | 6 |
| 6 | `notes` | 5 |
| 7 | `notices` | 5 |
| 8 | `timetables` | 6 |
| 9 | `users` | 8 |
| | **Total Inspected (9 Audit Collections)** | **49** |

- **Inspection Boundary:** Only these 9 collections (`49` indexes) were independently listed via the Node.js driver query. Indexes across the remaining 5 collections outside the audit allowlist (`messages`, `otpverifications`, `pendingsignups`, `pushsubscriptions`, `syllabuses`) were **not** independently inspected via that query, although `mongorestore` reported restoring indexes from metadata.

---

## 7. Timetable Legacy Index Finding

Read-only index inspection on the restored `timetables` collection identified both of the following unique indexes coexisting (`6` indexes total on `timetables`):
1. **Legacy Unique Index (Unscoped by Academic Year):** `{ division: 1, semester: 1, day: 1, time: 1 }` (does **not** include `academicYear`).
2. **Year-Scoped Unique Index:** `{ academicYear: 1, semester: 1, division: 1 }`.

### DBA Review Impact
- Flagged as an **important DBA review finding**: because `{ division: 1, semester: 1, day: 1, time: 1 }` enforces uniqueness without `academicYear`, legacy-shaped documents or writes sharing `(division, semester, day, time)` could collide across different academic years (`E11000` duplicate key conflict), or modern grid documents missing distinct `(day, time)` values could collide under null/unset tuple keys depending on index options.
- **No Mutation Taken:** Neither index was altered, rebuilt, or dropped during Round 3.36 or Round 3.37.

---

## 8. Shutdown and Preservation Evidence

Final owner-supplied PowerShell verification confirmed clean teardown of the local restore server and preservation of both directories:
- **Port Check:** Local port `27019` showed no listening connection.
- **Process Check:** No running `mongod` process remained.
- **Restored Data Directory Preserved:** `Test-Path "C:\CampusSphere_RestoreTest_Data"` returned `True`.
- **Original Backup Directory Preserved:** `Test-Path "C:\CampusSphere_Backups\CampusSphere_20261127_110801"` returned `True`.

---

## 9. Limitations and Unresolved DBA Questions

1. **Local Restore ≠ Managed Production Recovery Exercise:** Restoring a `0.41 MB` local BSON dump onto `127.0.0.1:27019` proves that those dumped files can be loaded into local MongoDB `8.2.6`, **not** a full production disaster-recovery drill.
2. **Atlas-Managed Backup / PITR Unavailable on M0:** This local restore does not prove Atlas-managed Cloud Backup or Point-in-Time Recovery (PITR) availability or restore capability (previously noted as unavailable on Atlas M0).
3. **Unverified Checksums & Atlas Logs:** Round 3.37 did not verify file-level BSON checksums, compare against Atlas cluster oplogs/audit logs, or validate live collection integrity beyond the Round 3.36 counts and 9-collection index totals.
4. **No Proof of Production Data Correctness or Completeness:** Clean restore counts (`621` documents) confirm dump readability, not historical `AcademicStore` reconciliation consistency.
5. **Observation on Empty Collections (`academicyears: 0`, `syllabuses: 0`):** Seeing `0` documents in `academicyears` and `syllabuses` reflects only the state captured in this backup snapshot and does **not** prove records are missing or corrupted. *(DBA Review Note: Under `scripts/audit-academic-store-consistency.js`, an empty `academicyears` collection while `AcademicStore.activeAcademicYear` is populated yields `CONFIGURATION_MISMATCH` findings unless `AcademicYear` documents exist or configuration is reviewed separately.)*
6. **Timetable Legacy Index Decision Pending:** DBA and engineering review is required before any production index deprecation, migration, or `syncIndexes` plan is authorized.
7. **Atlas M0 Role Support Remains Unverified:** As tracked from Round 3.34.1, whether the target Atlas M0 deployment supports custom per-collection `find`-only roles (`evaluateEffectivePrivileges()` requirement) remains unresolved prior to DBA verification.
8. **Production Audit Lock Unchanged:** No production database access, migration, index modification, write operation, or data cleanup is authorized (`PRODUCTION_ATLAS_PROHIBITED_IN_ROUND_3_30`).

---

## 10. Final Conclusion and Next-Step Recommendation

- **Conclusion:** Round 3.36 established empirical local restore evidence for the 27-Nov-2026 `CampusSphere` backup (`621` documents across `14` collections cleanly restored to `CampusSphere_RestoreTest` on local MongoDB `8.2.6` with `49` indexes verified across the `9` audit-allowlisted collections and clean shutdown verified).
- **Recommended Next Step (Offline Review Only):** Submit this evidence document alongside `docs/phase8/round-3.33-dba-readiness-package.md` for DBA review to:
  1. Assess the `timetables` legacy unique index (`{ division: 1, semester: 1, day: 1, time: 1 }`) and the `0`-document `academicyears` / `syllabuses` snapshot observations offline against expected schema behavior.
  2. Confirm whether the target Atlas cluster tier supports custom database roles scoped to database `listCollections` plus collection-level `find` on the `9` allowlisted collections.
  3. Keep `PRODUCTION_ATLAS_PROHIBITED_IN_ROUND_3_30` strictly enforced until all DBA checks and explicit written authorizations are complete.
