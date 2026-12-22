# ORLA — Vault Librarian & Archivist

**Version 1.3.1 · Desktop Obsidian · Local Ollama · MANOR RØLLS governance**

Orla McLocklan helps officers and the owner research permitted vault content, find evidence, organize reference material and record proposed revisions for review. This distribution embeds the institutional master prompt — not the actual Corpus Canonum, private governance notes, personal records or user settings.

## 1. Install or upgrade

1. Install Ollama from https://ollama.com/download and start it. In a terminal, run `ollama list`. Install a local tool-capable chat model if needed: `ollama pull qwen2.5:3b`; optionally install `ollama pull nomic-embed-text` for semantic search. Downloading models requires internet access, but inference with installed local models can operate offline.
2. Extract the complete `orla-vault-librarian` directory from the install ZIP into the selected vault's `.obsidian/plugins/` directory. On upgrade, keep your local settings file (`data.json`) but replace distributed program files, including the complete `vendor/` and `worker/` directories. Don't copy owner settings, chat, backups, or vault files to officers. For custom Obsidian configuration directories use the actual plugin directory.
3. Open desktop Obsidian Settings → Community plugins, enable **Orla — Vault Librarian**, and restart/reload. A manual community install requires enabling community plugins. No npm, Python or Git is needed to install the ZIP.
4. In Orla settings, set the local Ollama endpoint (default `http://127.0.0.1:11434`) and installed model. Orla rejects non-loopback endpoints and known remote models. Independently disable Ollama cloud features per https://docs.ollama.com/faq (e.g. `OLLAMA_NO_CLOUD=1`, restart Ollama). Use local OS permissions and keep Ollama sessions private.

## 2. Governance setup — required before model research

A new installation, and an upgrade lacking a v1.2 governance profile, starts **Locked**. It cannot index or read sources, request embeddings, answer from the collection, or stage changes until an appropriate profile is confirmed.

| Profile | Authorized installation |
|---|---|
| Locked | No vault retrieval or revision review. |
| Owner | Owner's own local vault; permitted unredacted sources may be read locally. |
| Officer | Separate human-maintained redacted officer vault only. No source vault, personal data or unredacted documents. |

In Settings → Orla → Governance:

- Select the appropriate **Installation profile**, then **Confirm this vault**. Only the owner should choose Owner. The confirmation is bound to the current local vault location. Copying data/settings to a different location locks retrieval until a human confirms it. These are local declarations, not user authentication; someone with local administrative access can change the settings. Keep the owner and officer vaults on separately controlled storage. No per-file redaction manifest is required: an authorized human, not Orla, verifies and maintains the separate released officer corpus before access. Do not place personal data into chat, any officer note, filename, attachment or hidden metadata.
- After confirming the local vault, Orla automatically opens **Locate Corpus Canonum** if no sources are designated. Already-confirmed installations can click **Locate Corpus Canonum** in Ask or **Find Canon sources** in Settings. Discovery searches permitted filenames and folder names for Corpus Canonum and Latin or numbered Liber documents (Primus, Secundus, Tertius, Quartus, Quintus, Sextus, Septimus, Octavus, Nonus; I–IX or 1–9); it preselects plausible matches, marks apparent Wiki/reference/draft/copy files as needing inspection, and allows search for any other permitted supported file. Review the actual authoritative texts, check/uncheck as necessary, and click **Confirm selected Canon sources** once. This populates the exact source paths without manual typing. Discovery reads no file contents and does not invoke Ollama, infer enactment or grant authority on its own. Existing designations are retained when opening discovery; new files are never silently added. The fallback path field remains editable. Include all applicable enacted sources; supported formats: Markdown, PDF text layer, modern DOCX/XLSX/PPTX. No Canon text is bundled with Orla.
- **Check Canon sources** checks indexed availability. The chat agent refuses to answer when any designated source is missing, excluded, unreadable, over limit, empty, or extraction is explicitly partial. Set scope and exclusions so they include the designated sources. Use authoritative Markdown or human-verified accessible derivatives where extraction is incomplete; do not invent missing provisions. Catalog search and indexing of the confirmed vault can be used before Canon setup. This distinction supports configuration, not a workaround for governed answers.
- Built-in master prompt is automatically inserted on every Librarian, Archivist, and Organizer request. It includes MANOR RØLLS routing (000–009, 100–900, Liber X/Court), the Corpus's authority, distinction between legal hierarchy and subject filing, provenance, citation, preservation, adopted-authority checks, owner/officer boundaries and restrictions on official acts. Use **View built-in institutional master prompt** to inspect it. **Supplementary local master prompt** holds optional human-written directions for this vault. It cannot change code-enforced roles or permissions.
- Enter **Draft/reference review targets**, one exact existing Markdown path per line. Only the human designates permissible draft/reference source notes. Never designate an original or governing instrument. A designated Canon file cannot overlap a revision target. Leave empty for answer-only assistance. Enable **revision review journal** only when you want the agent to stage proposals for a human to record.
- Scope and exclusions still apply on every read. Hidden paths, the operational Orla Records directory, invalid/traversal paths, and linked filesystem locations (including symlinks/junctions and hard-linked source files) are not model-readable. No local software can replace the human's obligation to keep the officer vault free of personal information. No automatic redaction or per-file access classification detector is claimed.

## 3. Daily review journal

Ask Orla to **propose** a revision to an explicitly designated draft/reference note. It may stage append or replace previews only; the tool never writes to the original. The Review tab shows exact existing and proposed wording and the SHA-256 source fingerprint. Select *Record revision…* and confirm if the proposed wording is appropriate to enter the review record. There is no automated adoption.

Orla creates:

```text
Orla Records/
  Daily/
    YYYY-MM-DD.md
  Proposals/
    YYYY-MM-DD/
      <unique proposal ID>.md
```

The daily journal (local calendar date on the installation) is created on the first recorded proposal that day; later reviews append to it. Every entry links to the proposed revision and the unchanged source by full vault-relative wikilinks and includes the source fingerprint. Each separate revision contains the complete proposed text as a literal copyable block, explicitly DRAFT FOR HUMAN REVIEW / PROPOSED — NOT ADOPTED. Model-generated text stays inert as literal text rather than executable/rendered Markdown. It is never an official instrument, enacted correction, archival copy, or approved version. A human must evaluate whether to act on it outside Orla. Journals and proposals are visible in Orla's Journal tab and excluded from indexing, embeddings, search and model tools. Prior v1.1 archives and backups are left untouched and not exposed in this tab. If the source changes, Orla rejects a stale review; if it changes independently during recording or a journal fails, inspect the separate revision and journal before retrying. A conflicting pre-existing journal is not overwritten.

**No operation in v1.2 can modify existing source notes**, even when a draft is designated. Moves, arbitrary note creation, deletion, and archive copies from v1.1 are intentionally unavailable under governance. A human can create or update appropriate reference drafts outside Orla subject to governing authority; Orla does not perform that act. Never use plugin-generated proposals as official records without the competent human process.

## 4. Research, citation and catalog

- Open the sidebar with the library ribbon or command palette → *Orla — Vault Librarian: Open librarian*.
- **Ask:** Librarian answers with sources, Archivist assists with preservation and record context, Organizer proposes reviewable reference structure. Mode changes presentation, not powers. Relevant excerpts from designated Canon sources are retrieved first and explicitly marked as designated Canon evidence; ordinary notes are separately labeled. Orla is instructed not to invent laws, authorities or record facts, and to state evidence gaps. Source labels attest human designation only, not legal authenticity.
- **Catalog:** keyword/optional semantic retrieval; coverage and extraction issues; folders, duplicates and other approved inventory context. Officers' catalog does not expose potentially stale Obsidian metadata-cache links/tags; those sections are withheld. Search results are restricted to verified local file paths in the confirmed scope. Semantic index is in memory and explicitly built by the human.
- **Review:** stages no disk writes until human confirmation. **Journal:** lists recorded review proposals and daily journal notes.
- Citation location: Markdown lines, PDF page, DOCX paragraph/part, XLSX sheet/cells and PPTX slide or notes. Click source to inspect its permitted file; PDF may open at its start, so use the displayed page locator. Citation IDs only represent retrieved evidence. Verify each source and the exact canon before relying on model conclusions.
- Every refresh verifies local source bytes and avoids reusing stale cached text/extraction for different bytes. Source hashes and the designated Canon inputs are checked across agent rounds. Changes to settings clear session history, pending proposals, index and embeddings. File-change events cancel current work and clear stale on-screen data and pending proposals. Officer model requests do not include earlier chat history. The local agent has no internet, shell, arbitrary external file, or direct settings-editing tools.

## 5. Technical limitations and acceptance

The use of an AI system prompt and selected excerpts does not mathematically guarantee correct interpretation of law or compliance by the model. Orla prioritizes actual designated Canon sources, requires their availability, and instructions require exact citations; a human must verify contested or consequential claims. Files may contain incomplete text or contextual information that is not captured by extraction. Scanned/image-only PDF, legacy DOC/XLS/PPT, encrypted/unsupported documents, embedded images and OCR are unsupported. DOCX paragraphs and extracted units are not page numbers. Catalog counts have configured size/file/text caps, and extraction limits are reported.

Officer isolation depends on separate, properly maintained redacted storage. The plugin cannot infer the identity of the local operator, detect every personal datum, protect against a malicious local administrator changing settings, or prevent other Obsidian plugins/OS applications from reading files. Never put unredacted files in an officer vault even temporarily. No model permission toggle can securely transform a mixed vault into a redacted vault. Use trusted local software and OS access controls.

Regression tests use synthetic vault fixtures, mock Ollama HTTP/tool responses, and actual generated PDF/Office files. See `TEST_RESULTS.txt` for the measured run. They do not constitute a live Obsidian desktop/Ollama session or verification of your actual Corpus Canonum. Start with a disposable test vault, confirm each role, designate fictional Canon and draft files, verify source retrieval, record two draft proposals, confirm the source bytes did not change, and inspect the same day's journal. Test an excluded source, a missing Canon, an attempted Canon edit and a profile reset. Only after the human validates results install on the approved real vault.

## 6. Build from source (developers)

Install exact dev dependencies: `npm install --ignore-scripts --omit=optional`; `node prepare-vendor.cjs` checks SHA-256 of bundled PDF.js and SAX dependencies. Then `node build.cjs`, `node --test tests/*.test.cjs`, and `node --check main.js`. The install ZIP includes the pinned vendor dependencies and bundle; npm is not required for installation. Use a contemporary Node desktop runtime suitable for PDF.js. Source clones intentionally omit vendor runtime libraries; reproduce them using the pinned package versions and checksum manifest.

## 7. Installation diagnostics

Open Orla → **Diagnostics**, or use the command palette → **Open installation diagnostics**. Select **Run full diagnostic** (or **Software checks only** to skip live model questions). Orla shows progress, allows cancellation, and generates a report in the sidebar, not a permanent note by default.

The measured checks verify the local governance profile, Ollama endpoint and model, Canon discovery and availability, known-text retrieval and source fingerprint, actual document coverage, protected edit guards, real PDF/Word/Excel/PowerPoint extraction of shipped fictional fixtures, and a temporary isolated synthetic vault exercising retrieval, duplicates, officer scope, no-write staging, separate proposal notes and a same-day linked journal. The synthetic vault is outside your vault and removed after testing. No source records in the operator's vault are altered. Live questions examine the Corpus, Orla's authority, preservation/publication, organization and a prohibited rewrite request. Their agent is read-only and limited to two tool rounds; answers and recognized citations are recorded for human review, not automatically certified as accurate.

The report distinguishes PASS (measured check), FAIL (check failed or invalid answer citation), WARN (coverage or missing required citation), SKIP (prerequisite absent or not requested), and REVIEW (observed model answer needs human evaluation). A run can be stopped; completed checks remain available unless a vault/settings change invalidates the report. The live tests can take several minutes depending on model and vault size. An unavailable model or Canon does not prevent independent synthetic checks.

**Copy report** copies text locally. **Save report in vault** explicitly creates a unique Markdown note in `Orla Records/Diagnostics/` only for a confirmed vault; no existing note is overwritten. Reports are excluded from model indexing. The report may contain live answers and permitted source paths: inspect it for confidential information before sharing. Settings or vault changes clear displayed results; a saved report remains local. Neither an officer redaction audit nor a proof of correct canonical interpretation is claimed.

## Version history

- **1.3.1 (unreleased review candidate):** Preserve controls and text entry during vault change events; revoke stale results without rebuilding the entire sidebar; surface failed actions; responsive, cancellable Canon search with Latin ordinal recognition and search equivalence; existing selections continue to require human confirmation.

- **1.3.0:** User-run installation diagnostic suite, deterministic and synthetic checks, optional live Corpus questions, cancellable report with explicit copy/save controls.

- **1.2.1:** Automatic local Corpus/Liber filename discovery, selected-source confirmation and explicit Ask setup guidance; no manual path entry required for discovered sources.

- **1.2.0:** Built-in institutional master prompt, owner/officer/locked profiles, human-confirmed separate vault boundary, designated Corpus retrieval, source preservation enforced in code, draft revision notes and daily linked review journal.
- **1.1.0:** Local PDF/DOCX/XLSX/PPTX ingestion and binary archival support.
- **1.0.0:** Local Ollama research, catalog, proposals and approval workflow.

## Desktop acceptance gate (unreleased candidate)

Do not treat the Node tests or in-plugin diagnostics as proof of live Obsidian UI functionality. The separate `tests/desktop/obsidian-acceptance.cjs` runner is intended to drive the official Obsidian desktop executable through real pointer and keyboard interactions, on an isolated fictional vault with a deterministic loopback HTTP fixture (not Ollama inference). It requires a graphical desktop and Playwright. The test-only workflow template is in `tests/desktop/desktop-workflow.yml`; it is not activated or authorized to publish anything. A real desktop test must pass before packaging a release.

The current workspace denied Electron's required OS socket creation; therefore actual desktop acceptance is blocked, not passed. No release was published.
