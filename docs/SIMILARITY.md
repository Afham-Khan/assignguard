# How AssignGuard measures similarity

Code: `api/app/Services/Extraction/TextExtractor.php`, `api/app/Services/Similarity/{TextNormalizer,Winnowing,SimilarityEngine}.php`.
Tests that prove each claim below: `api/tests/Unit/Similarity`, `api/tests/Unit/Extraction`.
Algorithm: **winnowing** — Schleimer, Wilkerson & Aiken, *Winnowing: Local Algorithms for Document Fingerprinting*, SIGMOD 2003 (the algorithm behind Stanford MOSS).

## 1. Extract text
PDF via `smalot/pdfparser`, DOCX by unzipping `word/document.xml` (each `</w:p>` becomes a line break, tags removed, `&amp;` etc. decoded), TXT/MD and code files read directly.
Everything is converted to clean UTF-8 (BOM, UTF-16 and Windows-1252 handled; null and control bytes removed; `\r\n` → `\n`).
Caps: 400,000 characters of text, 8 MB read from a plain file, 50 MB of DOCX XML (zip-bomb guard).
Result status: `ready`; `empty` when there are fewer than 30 words (or a scanned PDF with no text layer); `failed` for unsupported, damaged or password-protected files — always with a human-readable `error`.

## 2. Normalise and tokenize
We split the text into **tokens** and remember where each token sits in the original text (`[value, charStart, charEnd]`). That is what lets the compare view highlight the exact copied sentence later.
- **Text mode:** a token is a run of letters/digits, lower-cased. Punctuation, spacing and case disappear, so `"Hello,   World!"` and `"hello world"` give the same tokens.
- **Code mode:** comments (`//`, `#`, `/* */`, `<!-- -->`) are skipped, every string literal becomes `S`, every number `N`, identifiers/keywords are lower-cased, and operators (`==`, `+=`, `{`) are tokens. Changing a comment or a printed message therefore changes nothing. The file extension fine-tunes this (in Python `//` is division, in C `#include` is code).

## 3. k-grams and hashes (k = 5)
A **k-gram** is k consecutive tokens. Each one is hashed: first 15 hex digits of `md5("tok1 tok2 tok3 tok4 tok5")` → a 60-bit positive integer that fits PostgreSQL `bigint`.

## 4. Winnowing (w = 4)
Storing every hash would work but is wasteful (one row per word). Winnowing keeps a small, *guaranteed* subset:
slide a window over w consecutive hashes, pick the **smallest** hash in each window (the **rightmost** one on a tie), and record it only when the pick changes.
Because the choice depends only on the window's contents, the same copied text selects the same hashes in both documents, wherever it appears.

### Worked example (tiny numbers, k = 3, w = 3)
```
Text:      "The cat sat on the mat today"
Tokens:     the  cat  sat  on  the  mat  today          (index 0..6)
3-grams:   [the cat sat] [cat sat on] [sat on the] [on the mat] [the mat today]
Hashes:          41           17           29           17            53
             (pos 0)      (pos 1)      (pos 2)      (pos 3)       (pos 4)
Windows of 3 hashes:   (41 17 29) → 17 @1     (17 29 17) → 17 @3 (rightmost tie)     (29 17 53) → 17 @3 (same pick, not recorded again)
Fingerprints:          [17, pos 1], [17, pos 3]
```
Real hashes are huge md5 numbers, so ties are rare; the paper's own example is reproduced in `WinnowingTest::test_matches_the_worked_example_in_the_paper`.

### The two guarantees (from the paper)
- **Detection:** any shared run of at least **w + k − 1 = 8 tokens** produces at least one shared fingerprint (every window of w k-grams inside the run is identical in both documents, so both pick the same minimum). Tested with 300 random documents.
- **Noise:** runs shorter than **k = 5 tokens** can never match, so common phrases ("on the other hand") are ignored.
- **Density:** about 2 / (w + 1) = 40 % of hashes are kept (measured: ~4,000 fingerprints for a 10,000-word document).

## 5. Starter text is removed
Every k-gram hash of the assignment's question/template text is removed from both documents before scoring. Two students who both paste the question score **0** for that part (fixture essays 05 and 06: 12.4 % → 0 %). We remove *all* starter k-grams, not just its winnowed ones, because the windows at the edges of a pasted question can pick k-grams the question alone never picked.

## 6. Score
```
shared = number of distinct fingerprints in both A and B
score  = shared / min(|A|, |B|) × 100        (overlap — the smaller document's view)
aCoverage = shared / |A| × 100,  bCoverage = shared / |B| × 100   (score = the larger of the two)
```
Using the smaller document means a short essay copied entirely into a long one still scores ~100.
Bands: **low** < 25, **watch** 25 to threshold, **high** ≥ the assignment threshold (default 40).

## 7. Passages (what gets highlighted)
1. Each shared fingerprint at token position `p` covers tokens `[p, p + k)` on each side. If a hash occurs several times, the i-th occurrence in A is paired with the i-th in B (extras with the last); duplicate pairs are dropped.
2. Pairs that continue the same run on **both** sides (gap ≤ 3 tokens) are merged into one passage — a changed word or two does not split it. Reordered paragraphs stay separate passages.
3. Each passage is grown token-by-token while both sides still match, so it starts and ends exactly where the copying does.
4. Token ranges are turned into character offsets (Unicode code points, end exclusive), sorted by position in A, capped at 200.
Stored as `passages: [{a: [start, end], b: [start, end]}]` in `similarity_matches`.

## 8. Complexity and speed
n = tokens. Tokenize O(n) (one regex pass). Hashing O(n·k). Winnowing O(n·w) (rescans only a 4-item window). Compare: hash-set intersection O(|A| + |B|), pairing/merging O(m log m) for m shared fingerprints.
Measured (PHP 8.4, 20-page ≈ 10,000-word documents): fingerprinting one document ≈ 12 ms; `compare()` 2–7 ms (unrelated 2.8 ms, 30 % copied 3.5 ms, identical 6.9 ms).
Against a whole class, the database does the candidate search with an index on `fingerprints.hash`, so we never compare every pair in PHP.

## 9. Why these parameters
- **k = 5:** long enough that ordinary 2–4-word phrases do not count, short enough to catch a copied sentence.
- **w = 4:** stores 40 % of hashes and still guarantees an 8-token (about half a sentence) copy is found. Bigger w = fewer rows but longer copies needed.
- **Merge gap 3 tokens:** joins a lightly edited sentence into one highlight without joining unrelated passages.
All are constants (`Winnowing::DEFAULT_K/DEFAULT_W`, `SimilarityEngine::MERGE_GAP_TOKENS`) and can be passed to the constructor.

## 10. Limitations (say these openly)
- Compares only against submissions and reference documents in the system — **no internet search**.
- Heavy paraphrasing, translation or synonym swapping every few words lowers the score (fixture essay 02, lightly paraphrased, still scores 78.8 %).
- Code mode keeps identifier names: renaming *every* variable lowers the score (renaming a few does not — fixture code 01 vs 02 scores 75.8 %).
- Scanned PDFs have no text; fewer than 30 words is `empty` and skipped.
- Same-topic essays share vocabulary but not 5-word runs: our original fixture essays score 0–1.2 % against each other.

## 11. How a teacher should read the score
A score is a **flag, not a verdict**. Open the compare view and read the highlighted passages:
- One long highlighted block across both documents → likely copying.
- Many tiny scattered highlights → usually shared terminology, quotations or a common source; check the reference list.
- A high score on a very short submission means less than the same score on a long one.
Then mark the match **dismissed** or **confirmed** with a note. The student's grade is never changed automatically.

## 12. In the database (jobs, candidate search, flags)
Code: `api/app/Jobs/{ProcessSubmissionVersion,ProcessReferenceDocument,RecheckAssignment}.php`, `api/app/Services/Similarity/{DocumentIndexer,SimilarityService,SimilarityOverview}.php`. Tests: `api/tests/Feature/{Jobs,Similarity}`.

**Pipeline per upload** (queued after the submit transaction commits; 3 tries, back-off 10/60/180 s, 120 s timeout, unique per version):
1. Extract the stored file → `documents.text`, `word_count`, `status` (`ready|empty|failed` + `error`).
2. Fingerprints: delete the document's old rows, insert the new ones in chunks of 1,000 inside one transaction.
3. If similarity is on for the assignment: `SimilarityService::compareDocument()`. Only the student's **current** version is compared; an older version is indexed (its text stays viewable) but skipped.

**Candidate search** is one Query Builder statement (no PHP loop over the class):
```sql
SELECT theirs.document_id, COUNT(DISTINCT mine.hash) AS shared
FROM fingerprints mine JOIN fingerprints theirs ON theirs.hash = mine.hash
WHERE mine.document_id = :doc AND theirs.document_id <> :doc
  AND theirs.document_id IN (  -- latest version of every OTHER student + the course's reference documents
        SELECT v.document_id FROM submissions s JOIN submission_versions v ON v.id = s.current_version_id
        WHERE s.assignment_id = :assignment AND s.id <> :submission AND v.document_id IS NOT NULL
        UNION ALL
        SELECT document_id FROM reference_documents
        WHERE course_id = :course AND document_id IS NOT NULL AND (assignment_id IS NULL OR assignment_id = :assignment))
GROUP BY theirs.document_id HAVING COUNT(DISTINCT mine.hash) >= 3
ORDER BY shared DESC
```
Measured plan (`EXPLAIN ANALYZE` on the seeded demo, 20 essays): the pool comes from `submissions_assignment_id_*` + `submission_versions_pkey`, their fingerprints from `fingerprints_document_id_index`, and each hash is probed with `fingerprints_hash_index`; 1.7 ms. With a large table PostgreSQL starts from `mine` (document_id index) and probes the hash index instead — both paths are indexed. Starter hashes are removed afterwards in PHP (the list can be long), so a pair that only shares the question becomes a candidate but scores 0 and is not stored.

**Storing a match:** pairs are ordered (`document_a_id < document_b_id`, so passages `a`/`b` always refer to the lower id). New pair → `pending`. Existing pair whose score moved by ≤ 5 points keeps the teacher's decision; a bigger move sends it back to `pending`. A pair that no longer shares ≥ 3 fingerprints is deleted if unreviewed, or kept with zero numbers if a teacher already reviewed it (the decision stays on record). Byte-identical files (same `sha256`) are a 100 % match even when no text could be extracted.

**Superseded versions:** when a student uploads again, matches pointing at their older version's document are deleted (derived data), and the other students in those pairs are recomputed.

**Flags (defined here, used everywhere):**
- `similarity_score` = highest score over the submission's matches — what the engine measured; a teacher's review never changes it. 0 when checked with no matches.
- `flagged` = the submission has a match that is **not dismissed** and scores ≥ the assignment threshold. Dismissing the only high match unflags it; confirming keeps it flagged; moving back to pending restores the flag.
- The teacher gets `HighSimilarityDetected` (database + mail) once each time a submission changes from not flagged to flagged by the pipeline (never for their own review actions).

**Re-check** (`POST assignments/{id}/similarity/recheck`, or after changing the threshold/starter text): every latest document is compared again, each pair once (a document skips the ones processed before it), then every submission's flag is recomputed with the current threshold.

**Concurrency:** all writes for one assignment run inside a transaction holding `pg_advisory_xact_lock(7311, assignment_id)`, so two workers never race on the same pair or flag. Each job commits its fingerprints before it compares, so of two simultaneous uploads at least the second one sees the first.
