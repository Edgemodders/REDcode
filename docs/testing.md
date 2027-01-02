# <span class="y">Tests</span>

Every test of REDcode on record: how to run it again, what to expect, and what it showed. Each step of the build ends with a hand test by the owner in VS Code ([CR2W editor](design/cr2w-editor.html#milestones), [Ship](design/ship.html), [View](design/view.html)). Add new tests here when they are first run.

Gathered on 2026-10-16 from the design pages, the project notes and the session logs. Last updated 2027-01-01.

## At a glance

| Test | Kind | Phase | Last run | Result |
|---|---|---|---|---|
| [Type check and build](#type-check-and-build) | Automated | All | 2026-10-16 | Pass |
| [Smoke test](#smoke-test-the-bridge-client-against-the-game) | Automated, needs the game | C1 on | 2026-10-16 | Pass |
| [Bridge checks against the game](#bridge-checks-against-the-game) | Scripts outside the repo | C3 on | 2026-10-16 | Pass |
| [MCP server](#mcp-server) | MCP client script | C3 on | 2026-11-12 | Pass |
| [WolvenKit round trip](#c2-wolvenkit-round-trip-and-extract-to) | By hand | C2 | 2026-10-11 | Pass |
| [Save JSON to Project](#save-json-to-project) | By hand | C3 | 2026-10-11 | Pass |
| [Texture viewer](#texture-viewer) | By hand | C3 | 2026-10-11 | Pass after a fix |
| [TweakXL language](#tweakxl-language) | By hand | C3 | 2026-10-11 | Pass |
| [E2 CR2W editor](#e2-the-cr2w-editor) | By hand | C3 | 2026-10-12 | Pass after a fix |
| [E3 search and table](#e3-search-and-the-table-view) | By hand | C3 | 2026-10-13 | Pass, three fixes |
| [E4 atlas view](#e4-the-atlas-view) | By hand | C3 | 2026-10-13 | Pass after REDbridge 0.5.1 |
| [Bridge install and update](#bridge-install-and-update) | By hand | C3 | 2026-10-13 | Pass |
| [E5 texture view, read-only files, Properties](#e5-texture-view-read-only-game-files-properties-view) | By hand | C3 | 2026-10-13 | Pass, three fixes |
| [S1 Pack](#s1-pack) | By hand | C4 | 2026-10-13 | Pass after two fixes |
| [S2 Install and Run](#s2-install-and-run) | By hand | C4 | 2026-10-14 | Pass; hot folder not run |
| [S3 Export, S4 Import](#s3-export-and-s4-import) | By hand | C4 | 2026-10-14 | Pass, one fix |
| [V1 mesh viewer](#v1-mesh-viewer) | By hand | C5 | 2026-10-14 | Pass |
| [Tree filter](#tree-filter) | By hand | C5 | 2026-10-14 | Pass |
| [Copy path](#copy-path) | By hand | C5 | 2026-10-14 | Pass |
| [V2 audio player](#v2-audio-player) | By hand | C5 | 2026-10-15 | Pass on the retest |
| [V3 TweakDB view](#v3-tweakdb-view) | By hand | C5 | 2026-10-15 | Pass, one fix |
| [Add to Library (#19)](#add-to-library-19) | By hand | Requests | 2026-11-06 | Pass, one fix |
| [Open contract (#22)](#open-contract-22) | By hand | Requests | 2026-11-06 | Pass |
| [Open contract: game files (#70)](#game-files-70) | Unit checks; by script, in VS Code | Requests | 2027-01-01 | **Passed**: the checks, and OF-1 to OF-7 (EDGEweb's run on 6efd63b) |
| [Animations A1 (#21)](#animations-a1) | By hand | Requests | 2026-11-06 | Pass |
| [Animations A2 (#21)](#animations-a2) | By hand | Requests | 2026-11-15 | Pass, three fixes |
| [Animations A3 (#21)](#animations-a3) | By hand | Requests | 2026-11-20 | Pass (owner, REDbridge 0.17.0), with three fixes |
| [Edit in Blender: skinned meshes](#edit-in-blender-skinned-meshes) | By hand | | 2026-11-20 | Pass (owner) |
| [Keys (K4b)](#keys-k4b) | By hand | Requests | 2026-11-21 | Pass (owner), steps 1 to 8 on REDbridge 0.18.0; the optional step 9 not run |
| [Animation Probe A](#animation-probe-a) | By hand, in the game | Research | 2026-11-21 | Pass (owner), run 2, once the clips' fallback frames were cleared |
| [Animation Probe D](#animation-probe-d) | By hand, in the game | Research | 2026-11-22 | Pass (owner), run 2, once every bone's translation was keyed |
| [anim-core check](#anim-core-check) | Automated, on the PC (game and Uthana key) | Animation Tools AT1 | 2026-11-22 | Pass, 22 of 22 |
| [Hand poses (TL10, first part)](#hand-poses-tl10-first-part) | Automated (`check:hands`, the game); by hand | Animation Timeline TL10 | 2026-12-16 | **Passed**: `check:hands`, 23 of 23; HP1 to HP8 and HP-R1 by script (EDGEweb, 2026-12-03); the looks and HP8 in the game by the owner (2026-12-16), with the hand's skin kept for later (Bodies B2c) |
| [Choosing bones (TL10)](#choosing-bones-tl10) | By hand | Animation Timeline TL10 | 2026-12-16 | **Passed**: CB1 to CB10 and the retests CB-R1 to CB-R3 by script (EDGEweb, 2026-12-03), every step as expected after the fixes; the looks (CB1, CB2) by the owner, 2026-12-16 |
| [When REDbridge stops](#when-redbridge-stops-rs1-to-rs3) | By hand or by script | Bridge | 2026-12-05 | **Passed by script** (EDGEweb): RS1 to RS3 (night of 2026-12-04; RS3 on REDbridge main 39b2d4b), with two fixes to the messages; RS-R1 and RS-R2; RS-R3 as expected but for the status bar's words, fixed; RS-R4 passes (2026-12-05) |
| [Copy and paste across clips (TL10)](#copy-and-paste-across-clips-tl10) | Automated (`check:timeline`), script in Chrome; by hand | Animation Timeline TL10 | 2026-12-16 | **Passed**: `check:timeline` 41 of 41 and the page check; CP1 to CP9 and the retests CP-R1 to CP-R4 by script (EDGEweb, 2026-12-04), the four findings fixed; the hand's look by the owner (W7 on 2026-12-15, CP2 on 2026-12-16) |
| [EDGEmat's live material shader (#43)](#edgemats-live-material-shader-43) | Script in Chrome; by hand with EDGEmat | REDcode #43 | 2026-12-16 | **Passed**: the script check; L1 to L5 by script (EDGEweb, 2026-12-03, EDGEmat 634e09b); L1 to L3 by the owner (2026-12-16) |
| [Glass and glow in REDcode's own views (#42)](#glass-and-glow-in-redcodes-own-views-42) | By hand, with EDGEmat main | REDcode #42 | 2026-12-16 | **Passed**: G1 to G6 and G-R1 by script (EDGEweb, 2026-12-03 and 04), the looks by the owner (2026-12-16), who notes that the tubes cast no glow round them |
| [Animation Tools AT2](#animation-tools-at2) | By hand, in REDcode and the game | Animation Tools AT2 | 2026-11-22 | Pass (owner), steps 1 to 9 with 3b, after fixes |
| [Animation Tools pack (AT3)](#animation-tools-pack-at3) | By hand, in the game | Animation Tools AT3 | 2026-11-22 | **Passed** 2026-11-24 (run 2, with the fixes it raised) |
| [Clips for V (AT4)](#clips-for-v-at4-redcodes-side) | Scripts against the game; by hand | Animation Tools AT4 | 2026-12-01 | **Partly run; every required step passes** (the owner, 2026-12-01, REDnode 0.83.0): steps 1 to 8 and 10 pass; step 9 failed three ways (SIMD clips, the turned Root, V armless in the view), each fixed the same day, and the retests V-R1, V-R4, V-R6 and V-R7 pass. Not run: optional steps 6, 7, 11 and retest V-R5 |
| [Sector Properties tab](#sector-properties-tab) | By hand | Sector selection | 2026-11-25 | **Passed** (EDGEweb by script, P1 to P6; the owner, the two fixes) |
| [Animation Editor (AE5)](#animation-editor-ae5) | By hand, with Blender | Animation Editor AE5 | 2026-11-25 | **Passed** (the owner, B1 to B5) |
| [Animation view: tabs, transport, Redo](#animation-view-tabs-transport-redo) | By hand | Animation Editor | 2026-11-25 | **Passed** (the owner) |
| [Animation Editor (AE2)](#animation-editor-ae2) | By hand | Animation Editor AE2 | 2026-11-24 | **Passed** 2026-11-24 (owner, D1 to D7, with the changes run 1 asked for) |
| [Animation Editor (AE1)](#animation-editor-ae1) | Script, MCP client, and by hand in the game | Animation Editor AE1 | 2026-11-24 | **Passed** 2026-11-24 (script, MCP, and E1 to E3 in the game) |
| [CR2W editor: buffers and nodeData](#cr2w-editor-buffers-and-nodedata) | By hand | A modder's report, 2026-11-24 | 2026-11-24 | **Passed** 2026-11-24 |
| [Replace with a WAV, titled models (#29), every window's project (#32)](#replace-with-a-wav-titled-models-29-and-every-windows-project-32) | By hand, in the game | Requests | 2026-11-20 | Pass (owner), with two fixes |
| [Replace All](#replace-all) | By hand, in the game | Requests | 2026-11-20 | Pass (owner), with one fix |
| [Sector view](#sector-view) | By hand | C5 | 2026-11-20 | Pass (owner), with two fixes and five changes, each retested |
| [Sector materials (M2)](#sector-materials-m2) | By hand, with EDGEmat | C5 | 2026-11-30 | **Passed** (EDGEweb by script, 2026-11-30, M2-1 to M2-8; the owner by eye, 2026-12-02, M2-3 and M2-4; the looks L-M2-1 and L-M2-3, 2026-12-12) |
| [Sector materials (M1)](#sector-materials-m1) | By hand | C5 | 2026-11-21 | Pass (owner), all 10 steps; the fix's retest R1 to R3 passed 2026-11-22 |
| [Sector camera](#sector-camera) | By hand | C5 | 2026-11-21 | Pass (owner, 2026-11-22), steps 1 to 10 |
| [Sector selection](#sector-selection) | By hand | C5 | 2026-11-21 | Pass (owner, 2026-11-22), steps 1 to 12, two fixes |
| [Run Game in Tab over REDbridge](#run-game-in-tab-over-redbridge) | By hand, in the game | 0.10.20 (#58) | 2026-12-20 | **Passed** (owner), GT-1 to GT-10 and GT-R1; GT-R3 to GT-R5 after the review's fixes |
| [Run Game in Tab](#run-game-in-tab-g2-redcodes-side) | By hand, in the game | Game in a tab G2 | 2026-11-22 | Pass (owner, 2026-11-23), steps 1 to 8; retests R1 and R2 pass (2026-11-29); the size selector S1 to S5 pass (owner, 2026-11-29: a size sometimes took a few picks; closing the tab leaves the game running) |
| [The game tools for assistants](#the-game-tools-for-assistants-redcode-mcp-game_) | By hand, with a Claude session | Game tests | 2026-11-23 | Pass (owner, 2026-11-29), T1 to T5; retests R3, R4 and R6 pass (R5 failed, fixed for R6) |
| [The game tools ask first (#44)](#the-game-tools-ask-first-44) | By hand, with a Claude session | Game tests | 2026-12-17 | **Passed** (the owner), Q1 to Q4 |
| [Sector scripts](#sector-scripts) | By hand | Sector scripts | 2026-11-23 | **Passed** (owner, 2026-11-24), steps 1 to 15 with 3b and 3c, with the fixes and changes run 1 raised |
| [Sector scripts: a changed script](#sector-scripts-a-changed-script) | By hand | Sector scripts | 2026-11-25 | **Passed** (EDGEweb by script, H1 to H4, and its fix) |
| [Sector layers L2 and L3](#sector-layers-l2-and-l3) | By hand | Sector layers L2 and L3 | 2026-11-25 | **Passed** (EDGEweb by script, L2-1 to L3-6, and its three fixes) |
| [Sector layers L4 and Sector Tools L1](#sector-layers-l4-and-sector-tools-l1) | By hand, in the game | Sector layers L4 | 2026-12-02 | **Passes** (the owner, REDnode 0.83.0): H1 to H9 (H5 after the package 0.4.1 fix); R1 passes (the owner, 2026-12-02) |
| [Sector overlaps O2](#sector-overlaps-o2) | By hand | Sector overlaps O2 | 2026-12-02 | **Passed** (EDGEweb by script): O2-1 to O2-4 and O2-6 to O2-9 as expected (O2-9 on 2026-12-02, with the per-sector counts); O2-5 and its retest O2-R1 (dark red) pass (the owner, 2026-12-02); the tint is now the modder's choice, a swatch in the tab, and its retest O2-R2 passes (the owner, 2026-12-02) |
| [A modder's report: copies, metres, proxies](#a-modders-report-copies-metres-proxies) | By hand | Sector view | 2026-11-29 | **Passed**: the owner on 2026-12-04, R1 to R15 (R4 after its 3D link was built the same day; R10 to R14 are Show in 3D, Back and Forward and the path's copy button; R15 the To Tab tree after a window reload). EDGEweb by script: R1, R2, R3, R5, R6 and R9 as expected; R4's and R7's looks are the owner's; R8's "5 more" not checked (2,282 in the footprint both nights, no count from before); the search fix it raised, retest RC14-S1 as expected (2026-11-30: "1 thing selected", #502) |
| [Sector overlaps O1](#sector-overlaps-o1) | By hand | Sector overlaps O1 | 2026-12-06 | **Passed** (EDGEweb by script): steps 1 to 11 pass; step 12 partly, its finding (Coarser levels could not be turned off while loading) fixed, retest O1-R1 as expected (2026-11-29) but for the button's label, changed and as expected on 2026-11-30 (it stays "Loading coarser levels…" while a layer exports). O1-R2 and O1-R3, for the origin rule dropped and the REDbridge 0.23.0 minimum, as expected (EDGEweb by script, 2026-12-05). Coarser levels to the end as expected on a warm cache (2026-12-06), but slow; its causes (each export read a growing folder, six failing meshes tried per sector) fixed the same day, retest O1-R4. O1-R4 to O1-R6 as expected (EDGEweb by script, 2026-12-06): an empty cache 589 s with every mesh, a warm one 87 s; so step 12 passes |
| [Sector search](#sector-search) | By hand | Sector view (0.10.17) | 2026-11-26 | **Passed** (EDGEweb by script, SR1 to SR5 on 2026-11-27, after the class and cooked mesh fix SR2 raised) |
| [Body deformation graph](#body-deformation-graph-probe) | Scripts against the game; by hand | Bodies B2a | 2026-11-26 | **Passed** (owner, steps 1 to 5); against the game a median 1.6 mm, the bulges' rule not settled |
| [The tree in its own tab](#the-tree-in-its-own-tab) | By hand | Sector view | 2026-11-26 | **Passed** (owner: "looks good"; the panel tab renamed Sector after it) |
| [Animation Timeline TL2 to TL4](#animation-timeline-tl2-to-tl4) | By hand | Animation Timeline | 2026-11-28 | **Passed** (2026-12-02): T1 to T10, the trim and retests R1 to R13 pass (EDGEweb by script, 2026-11-25 and 27); T2 and T3 pass (owner); Use in Timeline U1 to U5 and Clip search S1 to S7 pass (EDGEweb by script); Saved as you go D1 to D7 pass (EDGEweb by script, 2026-11-28) with one fix (D4's status line); its retests D-R1 and D-R2, R4's Fist, S8's Cancel and D7 with overDraft pass (EDGEweb by script, 2026-11-29); T4 and T11 pass (owner, 2026-12-02); the fist is not yet natural (R4.1, R4.4: for TL10) |
| [Sector layers (L1)](#sector-layers-l1) | By hand | Sector layers L1 | 2026-11-25 | **Passed** (EDGEweb by script, L1 to L9; the owner, the ghosted look) |
| [Lip Sync L1](#lip-sync-l1-the-editor-in-redcode) | Scripts and an MCP client; by hand | Lip Sync L1 | 2026-11-25 | **Passed but step 9** (scripts, MCP and EDGEweb's script for 1 to 8 and 10; the owner, the sound, mouth and head); step 9 not run, shipped untested at the owner's word |
| [Made lines W2](#made-lines-w2-the-voice-for-the-game-51) | Script, with the real Wwise; by hand, in VS Code and in the game | Made lines W2 (#51) | 2026-12-28 | The checks **pass**. WV-1 **passed** (EDGEweb's run on 01402c9); WV-2 half passed (EDGEweb's run, 2026-12-29: the slots' `.xl` was gone from the game, fixed); WV-4 **passed** (EDGEweb's run); WV-2 **passed** (EDGEweb's run); WV-3, the look, is the owner's |
| [Made lines W4](#made-lines-w4-lips-from-the-voice-51) | Scripts; by hand, in VS Code and in the game | Made lines W4 (#51) | 2026-12-30 | The checks **pass**, and VL-1 to VL-5 by script in a test VS Code; VL-1 to VL-5 **passed** (EDGEweb's run on 4cd3250); VL-6's look **passed** (the owner, 2026-12-30); VL-7, in the game, failed on 4cd3250 (the mouth hung open in a pause), fixed the same day and seen right in the game on 2027-01-01 (EDGEweb's run); its look, the voice's lips against the letters', is the owner's |
| [Other tools in the sector view (P1)](#other-tools-in-the-sector-view-p1) | Unit checks; by script, in VS Code | Sector view plugins P1 (#35) | 2026-12-30 | **Pass**: SV-1 to SV-9 by EDGEweb's run on d24fe5a |
| [Other tools in the sector view (P2)](#other-tools-in-the-sector-view-p2) | Unit checks; by script, in a browser and in VS Code | Sector view plugins P2 (#35) | 2026-12-31 | **Passed**: the checks, and SV-10 to SV-16 (EDGEweb's run on 25ab763); its three small finds fixed |
| [Other tools in the sector view (P3)](#other-tools-in-the-sector-view-p3) | Unit checks and a browser; by script, in VS Code | Sector view plugins P3 (#35) | 2027-01-01 | **Passed**: the checks, and SV-17 to SV-25 (EDGEweb's run on c44dfc9); two small fixes from it |
| [Other tools in the sector view (P4)](#other-tools-in-the-sector-view-p4) | Unit checks and a browser; by script, in VS Code | Sector view plugins P4 (#35) | 2027-01-01 | **Passed**: the checks, and SV-26 to SV-34 (EDGEweb's run on 254d95d) |
| [Other tools in the sector view (P5)](#other-tools-in-the-sector-view-p5) | Unit checks, an MCP client and a browser; by script, in VS Code | Sector view plugins P5 (#35) | 2027-01-01 | **Passed**: the checks, and SV-35 to SV-41 (EDGEweb's run on 9081db6) |
| [Find Every Copy (W3)](#find-every-copy-w3) | Unit checks and a probe; by script, in VS Code | World index W3 | 2026-12-30 | **Passed**: the checks, and FC-1 to FC-6 (EDGEweb's run on d0f547c); two small fixes from it |
| [Made lines W5](#made-lines-w5-the-lips-changed-by-hand-51) | Scripts; by script, in VS Code | Made lines W5 (#51) | 2026-12-30 | **Passed**: the checks, and CE-1 to CE-6 (EDGEweb's run on c86b603) |
| [Made lines W3](#made-lines-w3-the-lip-sync-tab-51) | Unit checks and a scratch script; by hand, in VS Code and in the game | Made lines W3 (#51) | 2026-12-15 | **Passed**: MW1 to MW6 by EDGEweb's script after one fix, MW7 to MW11 by the owner in the game |
| [The world index (W1)](#the-world-index-w1) | Unit checks and a probe; by hand (EDGEweb's script) | World index W1 | 2026-12-11 | **Passed** (EDGEweb's script, 2026-12-11 and 2026-12-14, WI1 to WI7) |
| [A mesh on a given look (#38)](#a-mesh-on-a-given-look-38) | By hand | Requests | 2026-11-28 | **Passed** (EDGEweb by script, M1 to M6, and M6 with `white` from the command on 2026-11-29; the steps' colours corrected; M6's look passed by the owner on 2026-12-04, the patches' edges smooth after EDGEmat's fix) |
| [Made clips in the Library (#39)](#made-clips-in-the-library-39) | By hand | Requests | 2026-11-28 | **Passed** (EDGEweb by script, L1 to L6, with L4 again after its id and name change and L6's same-id half on 2026-11-29) |
| [Library view (#23)](#library-view-23) | By hand | Requests | 2026-11-15 | Pass, two fixes |
| [EDGEwave's sounds in the Library view (#45)](#edgewaves-sounds-in-the-library-view-45) | By hand, with EDGEwave main | Requests | 2026-12-05 | Pass, W1 to W6 (EDGEweb by script, night of 2026-12-04) |
| [Run Game without ELECTRON_RUN_AS_NODE (#24)](#run-game-without-electron_run_as_node-24) | By hand, in the game | Requests | 2026-11-20 | Pass |
| [New File](#new-file) | By hand | Requests | 2026-11-20 | Pass, steps 1 to 13, four fixes |
| [New File hover button](#new-file-hover-button) | By hand | Requests | 2026-11-20 | Pass |
| [No Red Hot Tools](#no-red-hot-tools) | By hand | C4 | 2026-11-10 | Pass, one fix |
| importFile's texture (#25) | By hand, through EDGEhack | Requests | 2026-11-10 | Pass: EDGEhack 0.0.19's H3b.2 Upload test (EDGEhack's `docs/testing.md`), all 10 steps, run by the owner with REDcode main e9b5e7b; the icons showed in the game. Reported by the EDGEhack session |
| [Resizable table columns (#26)](#resizable-table-columns-26) | By hand | Requests | 2026-11-10 | Pass, one fix |
| [Export every LOD](#export-every-lod) | By hand | C4 | 2026-11-12 | Pass |
| [Reveal in Project (#27) and the search wording (#28)](#reveal-in-project-27-and-the-search-wording-28) | By hand | Requests | 2026-11-15 | Pass |
| [Item search (#28)](#item-search-28) | By hand | Requests | 2026-11-15 | Pass, one fix |
| [Release 0.10.0: issues #5 to #8 and V4](#release-0100-issues-5-to-8-and-v4) | By hand | C5 | 2026-10-16 | Pass, ten fixes retested |
| [Unit checks](#unit-checks) | Automated | C4 on | 2026-10-25 | Pass |
| [Issue #11: Pack and Try through REDnode](#issue-11-pack-and-try-through-rednode) | By hand, in the game | C4 | Partly passed | On game 2.5, A and B pass (2026-10-26); steps 1 to 6 wait for Red Hot Tools on 2.5 |
| [Issue #16: EDGEmat colors repeat past the UV square](#issue-16-edgemat-colors-repeat-past-the-uv-square) | By hand | C5 | 2026-10-26 | Pass |
| [Release 0.10.5: requests #2, #13, #14, #15, #18 and deployMod](#release-0105-requests-2-13-14-15-18-and-edgedecks-deploymod) | By hand | C5 | 2026-10-29 | Pass, steps 1 to 11 |
| [Paired animations: a finisher on demand (P2)](#paired-animations-a-finisher-on-demand-p2) | By hand, in the game | Animation | 2026-12-18 | **Pass** (the owner, every step, after the keys moved to the arrows) |
| [New strikes and a third-person kick (S1)](#new-strikes-and-a-third-person-kick-s1) | By hand, in the game | Animation | 2026-12-18 | **Pass** (the owner): S1-1, S1-2 and S1-R5 to R7 pass; S1-R2 answered that the strike layer does not move V's legs |
| [Our own finisher entries and a handshake (P3, P1)](#our-own-finisher-entries-and-a-handshake-p3-p1) | By hand, in the game | Animation | 2026-12-18 | **P3 passes** (the owner, P3-1 to P3-3 and P3-R1, after a crash and a flash at the end were fixed); P1 (the dialog choice) dropped |
| [A list of pairs of our own (P6)](#a-list-of-pairs-of-our-own-p6) | By hand, in the game | Animation | 2026-12-18 | **Pass** (the owner, every step) |
| [The Action Camera (AC1)](#the-action-camera-ac1) | By hand, in VS Code | Animation Timeline | 2026-12-20 | **Passed** (EDGEweb's script; AC-3's Look, the owner's, on two people) |
| [Connect an Assistant, and how buttons answer](#connect-an-assistant-and-how-buttons-answer) | By hand, in VS Code | Requests | 2026-12-20 | Passed by script (EDGEweb), CA-5's Look by the owner; CA-4 not run (it changes the owner's settings); CA-7 to CA-9 passed by script 2026-12-28; CA-10 (Claude Desktop) passed by the owner 2026-12-30; CA-11 and CA-12 skipped, the owner has none of those assistants; CA-6 passed by script 2026-12-30 |
| [The big man and the camera in a pair (PM4)](#the-big-man-and-the-camera-in-a-pair-pm4) | By hand, in VS Code and the game | Animation, the pair mode | 2026-12-20 | **Passed** (the owner, B-1 to B-7, after one fix to the camera; B-1 to B-4 by EDGEweb's script too) |
| [Heads and marks in a pair (PM4)](#heads-and-marks-in-a-pair-pm4) | By hand, in VS Code and the game | Animation, the pair mode | 2026-12-20 | **Passed** (the owner, M-1 to M-4; M-1 and M-2 by EDGEweb's script too) |
| [EDGEanim's own extension (E1)](#edgeanims-own-extension-e1) | By hand, in VS Code | EDGEanim | 2026-12-18 | **Passed** (the owner, E1-1 and E1-2's Look; E1-2 to E1-9 by EDGEweb's script); E1-10 is optional, it spends credit, and was not reported |
| [Make for Game and Hold Together (PM2, PM3)](#make-for-game-and-hold-together-pm2-pm3) | By hand, in VS Code and the game | Animation, the pair mode | 2026-12-18 | **Pass** (the owner, after the script's check of who she is was fixed) |
| [Hands held on another body (P7)](#hands-held-on-another-body-p7) | By hand, in the game | Animation, the pair mode | 2026-12-18 | **Pass** (the owner, P7-R4 to P7-R7, after two fixes to the test): the hands hold, both at once; the exact spot and the palm's direction are PM3's |
| [Two people in the view (PM1)](#two-people-in-the-view-pm1) | By hand, in VS Code | Animation, the pair mode | 2026-12-25 | **Passed** (by EDGEweb's script; PM-2's Look, the owner's) |
| [Search and Filter in the side bar](#search-and-filter-in-the-side-bar) | By hand, in VS Code | Requests, EDGEanim | 2026-12-28 | SF-1 to SF-29 **passed** (EDGEweb's script; SF-3's Look, the owner's); SF-30 **passed** (EDGEweb's run on f75fabf) |
| [A click through what draws nothing (#65)](#a-click-through-what-draws-nothing-65) | By hand, in VS Code | Requests (EDGEmat) | 2026-12-28 | CT-1 and CT-2 **passed** (EDGEweb's run on 01402c9, CT-2 after a fix) |
| [Packing any project, with others added (#67)](#packing-any-project-with-others-added-67) | By hand, in VS Code | Requests (EDGEfactory) | 2026-12-28 | PK-1 and PK-2 **passed** (EDGEweb's run on f75fabf); the packing itself checked with the real REDbridge |
| [A tool's 3D tab after a window reload (#66)](#a-tools-3d-tab-after-a-window-reload-66) | By hand, in VS Code | Requests (EDGEfab) | 2026-12-25 | **Passed** (RS-1 to RS-4 by script) |
| [Simple motions on a model a tool opened (#68)](#simple-motions-on-a-model-a-tool-opened-68) | By hand, in VS Code | Requests (EDGEfab) | 2026-12-30 | MO-1 to MO-6 **passed** (EDGEweb's run on 3fc4c0a) |
| [The app for the game, offered in VS Code](#the-app-for-the-game-offered-in-vs-code) | By hand, in VS Code and the game | EDGEanim | 2026-12-28 | GA-1 to GA-6 **passed** (EDGEweb's script); GA-9 to GA-14 **passed** (EDGEweb's script; GA-11 after a fix); GA-7 and GA-8 closed without a run (2026-12-29, covered by the rest) |
| [Colour only in the 3D view](#colour-only-in-the-3d-view-56) | By hand, in VS Code | Requests | 2026-12-28 | **Passed** (EDGEweb's script; by the pixel in Chrome before) |
| [The Ad, Startup and Theme Editors: what the game takes (SU0, TH0, AD0)](#the-ad-startup-and-theme-editors-what-the-game-takes-su0-th0-ad0) | By hand, in the game | The three editors | 2027-01-01 | **Partly run** (EDGEweb's runs): passed or answered but for SU-9 to SU-11 (the silence under our own song, with the game in front); the owner's: how the song sounds (SU-3, SU-13) |
| [Ad Editor: the game's ads (AD1)](#ad-editor-the-games-ads-ad1) | By hand, in VS Code | The three editors | 2026-12-31 | AE-1 to AE-9 **passed** (EDGEweb's runs) |
| [Ad Editor: a still ad of your own (AD2)](#ad-editor-a-still-ad-of-your-own-ad2) | By hand, in VS Code | The three editors | 2026-12-31 | AO-1 to AO-14 **passed** (EDGEweb's runs, AO-6 after a fix) |
| [Ad Editor: an ad that moves (AD3)](#ad-editor-an-ad-that-moves-ad3) | By hand, in VS Code | The three editors | 2026-12-31 | AM-1 to AM-12 **passed** (EDGEweb's run) |
| [Ad Editor: one of the game's ads as a copy (AD3b)](#ad-editor-one-of-the-games-ads-as-a-copy-ad3b) | By hand, in VS Code | The three editors | 2026-12-31 | AC-1 to AC-14 **passed** (EDGEweb's runs) |
| [Ad Editor: the effects (AD4)](#ad-editor-the-effects-ad4) | By hand, in VS Code | The three editors | 2026-12-31 | AF-1 to AF-8 **passed** (EDGEweb's run) |
| [Ad Editor: a video in an ad (AD4)](#ad-editor-a-video-in-an-ad-ad4) | By hand, in VS Code | The three editors | 2026-12-31 | AV-1 to AV-9 **passed** (EDGEweb's run) |
| [Ad Editor: one screen of the city (AD5)](#ad-editor-one-screen-of-the-city-ad5) | By hand, in VS Code, AP-7 with the game | The three editors | 2027-01-01 | AP-1 to AP-8 **passed** (EDGEweb's runs) |
| [Theme Editor, the background (TH1)](#theme-editor-the-background-th1) | By hand, in VS Code | The three editors | 2026-12-31 | TE-1 to TE-12 **passed** (EDGEweb's run) |
| [Theme Editor, the colors, fonts, map and versions (TH2 to TH4)](#theme-editor-the-colors-th2) | By hand, in VS Code; TH-10 in the game | The three editors | 2027-01-01 | TE-13 to TE-50 **passed** (EDGEweb's runs). TH-10, Try in Game, not run: it installs a test theme, which waits for the owner's yes |
| [Startup Editor (SU1, SU1b, SU2)](#startup-editor-su1) | By hand, in VS Code | The three editors | 2026-12-31 | SE-1 to SE-35 **passed** (EDGEweb's runs, SE-26 after a fix) |
| [Startup Editor: the main menu's music (SU3)](#startup-editor-the-main-menus-music-su3) | By hand, in VS Code | The three editors | 2026-12-31 | SE-36 to SE-45 **passed** (EDGEweb's run) but for SE-39's listen, which goes with SU-13's |
| [Startup Editor: the main menu's panel and logo (SU4)](#startup-editor-the-main-menus-panel-and-logo-su4) | By hand, in VS Code | The three editors | 2026-12-31 | SE-46 to SE-54 **passed** (EDGEweb's run) |
| [The Proxies switch (O3)](#the-proxies-switch-o3) | Unit check; by script, in VS Code | Sector overlaps O3 | 2027-01-02 | The check and REDcode's own run pass; **passed**: PX-1 to PX-6 by EDGEweb's run |
| [Remove in the sector view (#35)](#remove-in-the-sector-view-35) | Unit checks; a run on the real EDGEbuilder command; by script, in VS Code | Sector view plugins (#35) | 2027-01-02 | The checks and REDcode's own run pass; RM-1 to RM-9 **passed** by EDGEweb's run (RM-7 and RM-8 after a mend); RM-10 (in the game) not run |
| [The editors in a narrow tab](#the-editors-in-a-narrow-tab) | By hand, in VS Code | The three editors | 2027-01-01 | NW-1 to NW-3 as expected by REDcode's own script, NW-4 by numbers; EDGEweb's run to come |
| [Perk Trees (PT0)](#perk-trees-pt0) | By hand, in the game | Perk Trees | 2026-12-31 | PK-1 to PK-9 **passed** (EDGEweb's run) |
| [Perk Trees (PT1)](#perk-trees-pt1) | By hand, in VS Code | Perk Trees | 2026-12-30 | PV-1 to PV-6 **passed** (REDcode's own script) |
| [Changing the perk trees (PT2)](#changing-the-perk-trees-pt2) | By hand, in VS Code and the game | Perk Trees | 2026-12-31 | PE-1 to PE-15 and PG-1 to PG-9 passed by EDGEweb's runs (2027-01-01) |
| [What the editors' manuals turned up](#what-the-editors-manuals-turned-up) | By hand, in VS Code and the game | The Ad, Startup and Theme Editors | 2027-01-01 | MF-1 to MF-5 passed by EDGEweb's run; MF-6 (a start of the game) not run |
| [A perk screen of one's own (PT3)](#a-perk-screen-of-ones-own-pt3) | By hand, in VS Code | Perk Trees | 2026-12-31 | PS-1 to PS-12 passed by EDGEweb's run, but for three circuits in PS-6, fixed since |
| [A perk screen of one's own in the game (PT4)](#a-perk-screen-of-ones-own-in-the-game-pt4) | By hand, in VS Code and the game | Perk Trees | 2026-12-31 | PS-13 to PS-19 passed 2027-01-01 (EDGEweb's run). PO-1 to PO-14 passed in the game the same day (EDGEweb's runs), after eight faults mended between them |
| [New perks in the game's trees (PT5)](#new-perks-in-the-games-trees-pt5) | By hand, in VS Code and the game | Perk Trees | 2027-01-01 | PN-1 to PN-12 **passed**; PR-2 to PR-9 **passed** in the game after two faults mended (EDGEweb's runs). PR-10 to PR-12 not run |
| [Actions on a clicked part (#57)](#actions-on-a-clicked-part-57) | By hand, in VS Code | Requests (EDGEfab) | 2026-12-28 | **Passed** (EDGEweb's script; PA-2's Look, the owner's) |
| [A tool's section and live materials in the 3D view (#62)](#a-tools-section-and-live-materials-in-the-3d-view-62) | By hand, in VS Code | Requests (EDGEfab) | 2026-12-28 | MS-1 to MS-16 **passed** (EDGEweb's script; two Looks, the owner's) |
| [The wiki's books](#the-wikis-books-in-the-side-bars-header-and-in-the-integrated-browser) | By hand, in VS Code | Requests | 2026-12-24 | BK-1 to BK-5 **passed** (EDGEweb's script) |
| [An open file is one tab, and a mesh follows its file (#61, #59)](#an-open-file-is-one-tab-and-a-mesh-follows-its-file-61-59) | By hand, in VS Code | Requests | 2026-12-24 | FO-1 to FO-5 **passed** (REDcode's own script) |
| [Pack and Play with REDnode's MCP server off (#55)](#pack-and-play-with-rednodes-mcp-server-off-55) | By hand, in VS Code and the game | Requests (REDnode) | 2026-12-24 | EC-1 to EC-6 not run: the owner's (RC57). The calls checked by script |
| [REDbridge ends when idle](#redbridge-ends-when-idle) | Scripts | Requests | 2026-12-30 | **Passed** by script |
| [Stop REDbridge](#stop-redbridge) | By hand, in VS Code | Requests | 2027-01-01 | SB-1 to SB-3 and WB-1 to WB-4 **passed** (EDGEweb's runs) |
| [Never run](#never-run) | | | Not run | Three of them run by EDGEweb's script on 2026-12-05: Blender found, Open in EDGEwave from a vsix of v0.3.0, a template with another submesh count; all as expected |

## Automated

### Type check and build

```powershell
npm install
npm run typecheck
npm run build
```

Expected: no errors. `npm run build` bundles every extension and the MCP server with esbuild.

### Unit checks

```powershell
cd extensions/redcode
npm run build
npm test
```

Expected: `167 passed` (2026-12-24), in about 20 seconds: the slowest checks run in processes of their own beside the rest, and their scratch folder is in `node_modules/.cache`. `scripts/unit.mjs` runs `dist/hotSwap.js`, `dist/exportCache.js`, `dist/library.js`, `dist/opens.js` and `dist/animsGlb.js` with no VS Code or game: REDnode's settings, what Pack and Play says when it installs, REDnode's replies, the export cache's stamp, and Add to Library's walk and item, the open contract's reader and matcher (#22), and the animation view's list, skeleton and clips (#21). Added 2026-10-25 for issue #11; pass.

### Smoke test: the bridge client against the game

```powershell
cd extensions\redcode
$env:DOTNET_ROOT = "$env:LOCALAPPDATA\Microsoft\dotnet"
npm run smoke -- "<path to REDbridge.exe>" "<Cyberpunk 2077 folder>"
```

Drives `bridgeClient.ts` without VS Code ([dev setup](dev-setup.html), section 4). It prints one line per step with its time; any step that throws stops the run.

| Step | Checks |
|---|---|
| `bridge.info`, `archive.archives`, `archive.search nokota` | The bridge starts and indexes the game |
| `cr2w.toJson`, `hash.fnv1a64`, `hash.resolve` | Conversion and hashing on the first search hit |
| `sound.events`, `tweakdb` | Event names (bridge 0.7.2) and TweakDB reads (bridge 0.8.0); skipped on an older bridge |
| `archive.tree`, `archive.extractMany`, `cr2w.fileToJson` | Browsing and extraction |
| `cr2w.open`, `getNode`, `patch` and its inverse, `save` | A document session: a value patched, undone, saved to a new file and read back after reopening |
| `texture.toPng`, `texture.fileToPng` | Textures from the game and from disk |
| `project.pack`, `archive.openMod`, `archive.extractFromMod` | Pack the extracted files and read the archive back (bridge 0.6.1 on) |
| `project.export`, `project.import` | A texture to PNG and back, keeping its setup (bridge 0.7.0 on); then imported with the game's UI setup (`TEXG_Generic_UI`, `TCM_QualityColor`, `TRF_TrueColor`, gamma, no mips, not streamed), and the answer's `texture` matches it field by field (bridge 0.12.0 on, REDcode #25; passed 2026-11-10 against REDbridge 0.12.1, 16.2 s in all) |
| `project.export` with every LOD, and back | A police Archer Hella door (15 submeshes over three LODs) exported as WolvenKit does (5 meshes in the `.glb`) and with `meshLodFilter: false` (15), then that `.glb` imported back over the mesh, which keeps its 15 submeshes (`redcode.export.meshLods`; passed 2026-11-12 against REDbridge 0.12.1, 21.7 s in all) |

About 8 seconds on the reference machine before TweakDB; the first TweakDB load adds about 12 seconds.

### Bridge checks against the game

Each new bridge method was checked by a script against the owner's game before the hand test. The scripts lived in the session's scratch folder and are **not in the repo**, so they cannot be rerun as they are. What they showed:

| Date | Bridge | Checks | Result |
|---|---|---|---|
| 2026-10-12 | 0.5.0 document sessions (E1) | 40: node reads at every level of an entity, replace with its inverse, add, insert, move and remove on a mesh's bone names, a bad operation leaves nothing applied, a wrong value type is rejected with its path, save and reopen, `compiledData` rebuilt after save, read-only game opens refuse patches, the onscreens file | Pass. Open the 8.8 MB onscreens file 377 ms, a page of 200 rows under 1 ms |
| 2026-10-13 | 0.5.1 to 0.7.0 (C4) | Pack against WolvenKit's pack of TestMod; export and re-import of a texture keeps all ten setup fields and the image the right way up | Pass |
| 2026-10-14 | 0.7.2 sound (V2) | 74 sounds sampled across all packages come out as valid Ogg | Pass |
| 2026-10-15 | 0.8.0 TweakDB (V3) | 843 types; Clothing has `Items` (1,991) and `TEST` (6); "quadra type66" finds 415 records in 38 ms | Pass |
| 2026-10-15 | `REDcodeApi` (#4) | Sound index in 126 ms, a sound effect as WAV in 16 ms, voice lines, project files, bad references | Pass |
| 2026-10-16 | 0.9.0 (REDbridge #5, #6) | A GLB imported over a game mesh template; sound effect WAVs back into `.opuspak` and `.opusinfo` | Pass |
| 2026-10-16 | 0.10.0 game entries' file and row | 10: for `Johnny Silverhand` and `LocKey#7052` (en-us) and `Dogtown` (de-de), each entry names its game onscreens file, and that row holds the same LocKey | Pass |
| 2026-10-16 | 0.10.0 onscreens by folder | 4 on TestMod: its `en-us\onscreens\onscreens.json` copy is found, its subtitles file is not, de-de has none, `LocKey#7052` comes from the project | Pass |
| 2026-10-16 | 0.10.0 `loc` (V4) | 22: 19 languages; search by words, `LocKey#n`, number and secondary key; an unknown key gives null; a project `.xl` overlay wins for its language only; `loc.newFile` with no `.xl`, with an `.xl` holding other blocks (CRLF kept), a second language, a flow list; a row added through a patch reads back as the project's row 0 | Pass |

The editor page, the mesh viewer, the audio player and the TweakDB record page were also run in Chrome over a recorded bridge fixture before each hand test. That checks the page, not the extension host.

### MCP server

Register the server ([MCP](mcp.html)) and run a client against it. Checked by an MCP client script each time tools were added:

| Date | Tools | Result |
|---|---|---|
| 2026-10-12 | The first 23 (archives, conversion, document sessions, `cr2w_read`, `cr2w_edit_file`) | 21 checks pass, including a game light copied with a bigger radius and both `components` and the rebuilt `compiledData` holding it |
| 2026-10-14 | `sound_events`, `sound_extract` | Pass |
| 2026-10-15 | The six `tweakdb_*` tools | Pass |
| 2026-10-16 | `@edgemodders/redcode-mcp` 0.2.0 installed from its packed `.tgz` into an empty folder and started through `npx` | All 38 tools listed; bridge, TweakDB and sound tools answer |
| 2026-10-27 | `loc_languages`, `loc_search`, `loc_get`, `mesh_items` (Claude Code through the edge plugin, which in the REDcode checkout runs the workspace build; REDbridge 0.11.0, game 2.5) | Pass: 19 languages; "sunny ammo high-tops" finds LocKey#4123 with its onscreens file and row; de-de text for it and `null` for an unknown key; `mesh_items` on the high-tops mesh, `red_yellow_graphic`, gives `Items.CasualShoes_01_basic_01` and two more |
| 2026-11-10 | `project_import` with `texture`, before redcode-mcp 0.5.0 (an MCP SDK client script against the workspace build, REDbridge 0.12.1, game 2.5). `library_add` was checked the same way for REDcode 0.10.6 (16 checks) | 5 checks pass: `texture` in the tool's schema; a game texture's PNG imported as a new `.xbm` with `TEXG_Generic_UI`, with the six fields, and with the preset `normal`, each answering that setup read back; a number for `texture` refused |
| 2026-11-12 | `project_export` with `meshLods`, before redcode-mcp 0.5.1 (an MCP SDK client script against the workspace build, REDbridge 0.12.1, game 2.5) | 4 checks pass: `meshLods` in the tool's schema; the police Archer Hella door (15 submeshes over three LODs) exports 5 meshes without it and with `false`, 15 with `true` |

## Before any hand test

| Need | Why |
|---|---|
| The repo built and **F5** with **Run REDcode** (or **Run REDcode and EDGEdeck** when EDGEdeck is part of the test) | Runs the source in an Extension Development Host; the installed copy is replaced while it runs |
| **REDcode: Update REDbridge** first when the test needs a new bridge | The checkout path pulls and builds. Other windows' bridges lock the exe; the command offers to stop them |
| The test project `E:\Modding\Cyberpunk 2077\Projects\TestMod` | WolvenKit project with an `.ent`, `.app`, atlas, onscreens file, `tower.mesh`, a decal `.xbm` and tweaks. Nothing from it goes into this repo |
| The REDcode output channel | Most steps log there; send its lines with any failure |

**Known: the development host sometimes aborts at startup** (exit code 134, seen on 2026-10-12, 10-13, 10-14 and 10-15). Pressing F5 again works, sometimes on the third try. Cause unverified. Next time, read the Debug Console of the F5 window for the assertion text.

## C2: WolvenKit round trip and Extract To

Run 2026-10-11 by the owner: **pass.**

| # | Do | Expected |
|---|---|---|
| 1 | **New Project**, then add one file and one whole folder from Game Assets | Files under `source/archive` |
| 2 | Open the `.cpmodproj` in WolvenKit | It loads, shows the same files and packs |
| 3 | Edit or add a file in WolvenKit, save, then **Refresh Project** in REDcode | The view picks it up; the XML diffs cleanly |
| 4 | **Extract To** on a folder; extract the same folder in WolvenKit | Same output |

## C3: Edit

### Save JSON to Project

Run 2026-10-11: **pass.** On the first try the value reverted, because the edit was under `compiledData`, which WolvenKit rebuilds from `components`. Numbers come back as 32-bit floats (0.22 reads 0.219999...).

| # | Do | Expected |
|---|---|---|
| 1 | Add an `.ent` or `.app` from Game Assets, click it under Archive | It opens as JSON with the yellow Save JSON to Project icon in the editor title |
| 2 | Change a value under `components`, Ctrl+S | The project file is not touched yet |
| 3 | Click the yellow icon and confirm | "Saved" with the byte count; the Project view refreshes |
| 4 | Click the file again | The JSON shows the new value |
| 5 | Open the project in WolvenKit | The file loads with the value |
| 6 | Break the JSON and click the icon | Refused with "not valid JSON"; the file is left alone |

### Texture viewer

Run 2026-10-11: **pass after a fix.** The image first showed as broken (401 from the webview resource URL); the viewer now sends the PNG inline when the URL fails.

| # | Do | Expected |
|---|---|---|
| 1 | Click an `.xbm` in Game Assets | The image over a checkerboard, its size in the header |
| 2 | Fit, 1:1, Pixels | Each works |
| 3 | Add it to the project and click it under Archive; open it from the Explorer too | The same viewer, from the file on disk |
| 4 | Open With... the text editor | Still possible |
| 5 | Stop the bridge and reopen a project `.xbm` | "Bridge is not running", not an empty tab |

### TweakXL language

Run 2026-10-11: **pass.**

| # | Do | Expected |
|---|---|---|
| 1 | Open `extensions/redcode/samples/example.tweak` | Keywords, names, types, numbers, strings and comments each coloured |
| 2 | `record`, `append`, `fk` and Tab | Snippets expand |
| 3 | Ctrl+/ on some lines | `//` comments toggle |
| 4 | Type `{` | `}` auto-closes; brackets highlight their pair |

### E2: the CR2W editor

Run 2026-10-12 on an `.ent` and an `.app`: **pass after a fix.** Found: after an edit and Ctrl+S, a duplicate row appeared and the tab stayed dirty until a second save. Fixed (pending input is flushed before every save) and retested the same day.

| # | Do | Expected |
|---|---|---|
| 1 | Click an `.ent` under Archive | The CR2W editor: yellow file name, root type and size, tree and property grid |
| 2 | Expand `components`, click one | Its properties with types; small structs inline |
| 3 | Change a number, Enter | "Set components.0.radius" in the footer, dirty dot |
| 4 | Ctrl+Z, Ctrl+Y | Reverts and reapplies |
| 5 | Click `compiledData` | Yellow banner, fields disabled |
| 6 | Change a value, Ctrl+S, reopen | The value is there, in `compiledData` too |
| 7 | Close the host with an unsaved edit, reopen | The edit is restored, the tab dirty |
| 8 | On an array, + add, remove, move | Each works |
| 9 | JSON button | The file as text |

### E3: search and the table view

Run 2026-10-13: **pass, three fixes.** Found: Add row did not scroll to the new row; long search hits overflowed the pane; the tree pane needed a resizable divider. All three fixed the same night; no separate retest is recorded.

Setup: add `base\localization\en-us\onscreens\onscreens.json`, one file from `base\localization\en-us\subtitles\` and an `.ent` to the project.

| # | Do | Expected |
|---|---|---|
| 1 | In the `.ent`, type in the footer search, Enter | A results list: path, type, preview |
| 2 | Click a hit | The tree expands to it, the grid shows it |
| 3 | Search a component name | Two hits; the `compiledData` one dimmed and read-only with its banner |
| 4 | Esc | Results clear |
| 5 | Open `onscreens.json` | The CR2W editor in table mode: keys, female and male text, 200 rows a page |
| 6 | Type in the filter | Rows narrow, the count in the status line |
| 7 | Edit a text and a key cell; undo, redo | The cells follow |
| 8 | + add row, edit, delete, undo the delete | Lands on the new row; the row returns |
| 9 | Tree, then Table | Same file; filter and page kept |
| 10 | Ctrl+S, close, reopen | Edits kept; the file still opens in WolvenKit |
| 11 | Open the subtitles file | The same table with a `stringId` column |
| 12 | Open a plain settings `.json` | The normal text editor |

### E4: the atlas view

Run 2026-10-13: **pass after REDbridge 0.5.1.** Found: on `item_icons.inkatlas` the parts did not sit on their icons, while WolvenKit's did. Game textures are stored bottom-up; REDbridge 0.5.1 flips them on `toPng` as WolvenKit does. Use `base\gameplay\gui\common\icons\items\item_icons0.inkatlas`; `item_icons.inkatlas` one folder up, in `basegame_1_engine`, is an older leftover.

| # | Do | Expected |
|---|---|---|
| 1 | Add `base\gameplay\gui\common\icons\achievement_icons.inkatlas`, open it | The texture with five rectangles, labels on, the first part selected |
| 2 | Click rectangles and list rows; change a pixel value, Enter; Ctrl+Z | The rectangle moves and back |
| 3 | Slot picker to slot 1 and back | The 1080p texture |
| 4 | Add a part, rename, delete, undo | Each works |
| 5 | Save, reopen | Edits kept |
| 6 | Open `base\gameplay\gui\common\icons\items\item_icons0.inkatlas` | Hundreds of parts, labels off, each on its icon; filter, Fit and 1:1 work |
| 7 | Tree, then Atlas | The part expanded and selected |

### Bridge install and update

Run 2026-10-13: **pass.** Not run: the .NET runtime prompt, which needs a machine without .NET 10.

| # | Do | Expected |
|---|---|---|
| 1 | Reload with a checkout one commit behind | The old version in the status bar |
| 2 | **REDcode: Update REDbridge** | Build lines in the log, about a minute, then "REDbridge 0.5.0 → 0.5.1" |
| 3 | Update again | A quick rebuild, "0.5.1 is running" |
| 4 | Clear `redcode.bridgePath` | A prompt offers Install REDbridge |
| 5 | Accept | Download with progress; the setting points under the extension's storage |
| 6 | Update on that install | "Already the latest release" |
| 7 | Set `redcode.bridgePath` back to the checkout exe | |

Install REDbridge overwrites `redcode.bridgePath`, so note the old value first. EDGEdeck has its own `edgedeck.bridgePath`.

### E5: texture view, read-only game files, Properties view

Run 2026-10-13: **pass, three fixes.** Found: the Open With list lacked the editor for `.xbm` (a second view type fixed it); the Project view needed the project as its root node; the Properties view did not follow a newly opened file after all editors were closed (it now follows the editor's own shown event). No separate retest is recorded.

| # | Do | Expected |
|---|---|---|
| 1 | Open With **REDcode CR2W Editor** on a project `.xbm` | The image above the grid, `setup` selected |
| 2 | Click an `.ent` in Game Assets | The editor with a lock on the tab, "game copy, read-only", no edit controls; Open as JSON still in the menu |
| 3 | Open the Properties view with a project `.ent` active; click nodes, edit on each side; Ctrl+Z in the editor | The sidebar follows; edits show on both sides; undo reverts both |
| 4 | Switch to a text tab, then close the editor | The sidebar keeps the node, then shows the empty message |

## C4: Ship

### S1 Pack

Run 2026-10-13 on TestMod: **pass after two fixes.** Found: Update REDbridge failed while other windows ran bridges from the same exe (it now offers to stop them); the build task failed with EPERM on cleaning `packed` (fixed). Against WolvenKit's pack of TestMod: the same 21 resources, same sizes, same archive size, identical loose files. Kept on purpose: `.tweak` files in `r6/tweaks` are packed, where WolvenKit drops them.

| # | Do | Expected |
|---|---|---|
| 1 | **REDcode: Update REDbridge** | "REDbridge 0.5.1 → 0.6.1" |
| 2 | Open TestMod, press the package button | `packed/archive/pc/mod/TestMod.archive` revealed; the tweak under `packed/r6/tweaks` |
| 3 | Ctrl+Shift+B, `redcode: pack` | The same log in a terminal |
| 4 | Pack the same project in WolvenKit into a copy and compare | Same file list |
| 5 | Turn on `redcode.pack.redmod`, pack | The archive in `packed/mods/<mod>/archives`, `info.json` from the project file. Turn it off and pack again after |

### S2 Install and Run

Run 2026-10-14 through REDdeck: **pass.** The direct install (no REDdeck) was checked against a fake game folder only. Not run: the hot folder, since Red Hot Tools is not installed here.

TestMod carries edited copies of real game files; while installed they replace the game's. Uninstall takes them out.

| # | Do | Expected |
|---|---|---|
| 1 | F5 with **Run REDcode and EDGEdeck** | EDGEdeck's Mods view shows the library |
| 2 | Open TestMod, press the rocket (**Pack and Install**) | A pack, then EDGEdeck adds "TestMod" version dev and deploys; a question first if other mods have changes waiting |
| 3 | Look in the game folder | `archive/pc/mod/TestMod.archive`, the `.xl`, the YAML in `r6/tweaks`, all in `edgedeck.deployment.json` |
| 4 | Rocket again | The same TestMod refreshed, not a second one |
| 5 | **Uninstall** from the Project view's `...` | EDGEdeck turns it off and deploys; the files leave |
| 6 | Play button, **Run Game** | Steam starts the game |

### S3 Export and S4 Import

Run 2026-10-14: **pass, one fix.** Found: a click on a `.png` in Raw gave a "cannot open" toast. Fixed: files with no REDcode editor open as VS Code would, and `.tga` and `.dds` open in the texture viewer (`texture.imageToPng`). A follow-up the same day sends project PNG, JPG, BMP and TIFF to the texture viewer too, for its checkerboard behind an all-black texture; **that follow-up has not been retested.**

| # | Do | Expected |
|---|---|---|
| 1 | **REDcode: Update REDbridge** | "REDbridge 0.6.1 → 0.7.0" |
| 2 | Export button on `tower.mesh` | `tower.glb`, a `.Material.json` and material textures under Raw, the `.glb` selected |
| 3 | Export `w_borg_decal_01_n01_alpha.xbm`, edit the PNG, **Import from Raw**, open the `.xbm` in the editor | The edit shows; setup fields unchanged |
| 4 | **Import from Raw** on the Raw root | Only the mesh and the decal, not the `engine/textures/editor` images |
| 5 | Right-click an `.ent` | No Export entry |
| 6 | Optional: change `tower.glb` in Blender, import, Pack and Install, look in game | Not reported |

## C5: View

### V1 mesh viewer

Run 2026-10-14: **pass** (step 2 first, steps 3 to 5 after the filter below).

| # | Do | Expected |
|---|---|---|
| 1 | Click `tower.mesh` under Archive | The 3D view; orbit, wireframe and submesh checkboxes work; Tree and 3D switch |
| 2 | Open `ep1\weapons\firearms\rifle_sniper\nokota_osprey\entities\meshes\w_rifle_sniper__nokota_osprey__base1_01.mesh` from Game Assets | The LOD picker: 44,459 triangles at LOD 1, 4,638 at LOD 2 |
| 3 | Click `tower.glb` under Raw | The same viewer |
| 4 | Look at the contrast in the dark theme and how it navigates | Acceptable |

### Tree filter

Run 2026-10-14: **pass.**

| # | Do | Expected |
|---|---|---|
| 1 | Game Assets, Filter, `osprey mesh` | The Osprey meshes as you type, folders open |
| 2 | Enter | The filter stays; the pattern and count above the tree |
| 3 | `ep1/weapons/*.xbm`, then `*.mesh` | The second says it shows only part (5,000 of about 102,000) |
| 4 | Add to Project on a folder in the filtered tree | Only the matching files |
| 5 | Clear Filter | The full tree |
| 6 | Project view, filter `.xbm`, clear | Roots with no match hidden, then back |

### Copy path

Run 2026-10-14: **pass.**

| # | Do | Expected |
|---|---|---|
| 1 | Copy button on a file and a folder in Game Assets, paste | The game path, without quotes |
| 2 | Copy button on a file, a folder and a root in the Project view, paste | The full path on disk |

### V2 audio player

First run 2026-10-14: sound effects failed with "no supported source was found" (VS Code's webview decodes no Opus), and a `.wav` in Raw had no Open With. Fixed: REDcode decodes Opus itself (opus-decoder) and sends WAV; the Project view runs VS Code's Open With. **Retest 2026-10-15: pass.**

| # | Do | Expected |
|---|---|---|
| 1 | **REDcode: Update REDbridge** | 0.7.2 or later in the status bar |
| 2 | **Browse Game Sounds**, filter `revol reload`, click a row, then a variation | It plays, the clock moves; the format line says "Played as WAV, decoded from Opus by REDcode" |
| 3 | Loop, seek, Space, arrow keys, Copy Hash, Save | Each works |
| 4 | Game Assets filter `vo .wem`, click one | A voice line plays |
| 5 | Save a sound as `.opus` into Raw, click it | The same player |
| 6 | Right-click a `.wav` in Raw, Open With..., **REDcode Audio** | The player |
| 7 | Set `redcode.gamePath` to a wrong folder, reload | REDcode offers the found install (EDGEdeck's or Steam's); **Use It** restores it |

Found in step 7: the host aborted at startup twice after the setting change (see [Before any hand test](#before-any-hand-test)).

### V3 TweakDB view

Run 2026-10-15: **pass, one fix.** Found: the new tweak file stayed buried in the Project view; it is now revealed. No separate retest is recorded. Open in EDGEwave was checked without EDGEwave installed.

| # | Do | Expected |
|---|---|---|
| 1 | Open the **TweakDB** view | A loading message for about 10 s, then 843 types |
| 2 | Clothing, Items, click a record | The record page with its flats |
| 3 | Click a link such as `equipArea`, then Back | Follows and returns |
| 4 | Filter `quadra type66`, then Clear | 415 records, then the types |
| 5 | Right-click a record, **New Tweak from This Record**, Clone, keep the path | A YAML file under `source/resources/r6/tweaks/<mod>/` opens |
| 6 | Hover the `$base` path in it | Type and main flats, with a link |
| 7 | **REDcode: Open TweakDB Record...**, type `jacket` | Matching records |
| 8 | Play a sound in Browse Game Sounds, **Open in EDGEwave** | Without EDGEwave: an offer to install it |

## Release 0.10.0: issues #5 to #8 and V4

Run 2026-10-16: **pass, with ten fixes and their retests the same day.** REDbridge 0.10.0 from the checkout (`f38162e`), REDcode main. Steps 1 and 6 ran through EDGEwave in **Run EDGEwave with REDcode main** (EDGEwave's F5 configuration).

| # | Do | Expected |
|---|---|---|
| 1 | **Sound WAV import** (REDbridge #6): in Browse Game Sounds pick a sound, **Open in EDGEwave**, edit, **Into the Game... > Override this variation** | A message naming the files; `sfx_container_<n>.opuspak` and `sfx_container.opusinfo` in `source/archive`, the `.opuspak` selected in the Project view |
| 2 | **GLB as a new mesh** (REDbridge #5): **Export to Raw** on a project `.mesh`, copy the `.glb` to a new name under `source/raw`, **Import from Raw**, **Choose a Template...** | A new `.mesh` at the GLB's path; the log reports submeshes, materials and appearances; it renders in the viewer |
| 3 | **Viewer appearances** (#6): a garment `.mesh` with several appearances; a GLB with its own textures | An Appearance list that changes the materials; the GLB's textures, with Shading back to flat colours |
| 4 | **Pack and Try** (#7) | Without Red Hot Tools: Pack and Install |
| 5 | **Edit in Blender** (#7): right-click a `.glb` in Raw, change the model in Blender, Ctrl+S, again, close Blender | Blender opens; each save re-imports into Archive and the viewer shows it; the status bar watch goes when Blender closes |
| 6 | **Custom sounds** (#8): `redcode.pack.redmod` on, EDGEwave **Into the Game... > Replace the event with REDmod**, Pack | The WAV in `packed/mods/<mod>/customSounds`, the entry in `packed/mods/<mod>/info.json` |
| 6a | Rename the WAV, Pack; then **Pack and Install** | Pack warns the WAV is missing; Pack and Install asks "Install anyway?", Cancel logs "Install cancelled" and installs nothing |
| 6b | Rename it back, Pack and Install | Installs with no question |
| 7 | **LocKeys** (V4): search `Johnny Silverhand`, then `LocKey#7052`; the globe on the view's title bar to switch language | Results with key and texts in each language |
| 8 | In a language the project has no file for (de-de for TestMod), **+** on a result | `source/archive/<mod>/localization/de-de.json` made and selected; a `de-de:` line under `localization: onscreens:` in the project's `.xl`; the table on the new row |
| 9 | Change the text, save, search again; click it, then click a game entry | The project's version with a pencil icon (the key and "project" show when the sidebar is wide enough); the click opens the project's file on its row, the game entry the game's `onscreens.json` read-only on its row |
| 10 | Hover a `LocKey#` in a `.yaml` file; open `base\gameplay\devices\vending_machines\vending_machine_v.ent`, search `LocKey#`, hover a hit, click it | The text in the hover, in the chosen language and the project's version; the hit's hover and the grid show the text of `LocKey#176` |

Found and fixed during the run (each retested the same day):

| Found | Fix |
|---|---|
| The test window ran REDbridge 0.8.0: the checkout's exe had not been rebuilt since 2026-10-15, as seven windows' bridges locked it | The checkout rebuilt with the update marker, so every window's bridge restarted on 0.10.0 by itself |
| An import through the API (EDGEwave's Into the Game) did not show its result | It reveals what it wrote, a sound's `.opuspak` first (`93c0ba2`) |
| **Edit in Blender** missing from the Project view menu: the menu tested `resourceExtname`, which the tree does not set | Models carry `.model` in their `contextValue` (`4f353e9`) |
| An empty `redcode.blenderPath` read as "Blender not found"; its description had lost a backslash | A found Blender is written to the setting, and a gone path is searched again (`67df54d`, `1cbba95`) |
| `source/customSounds` missing from the Project view | A Custom Sounds root when the project has the folder (`e052105`) |
| Pack and Install installed a REDmod that REDmod refuses (a missing custom sound) after only a warning | Pack and Install and Pack and Try ask first (`1b33596`) |
| A LocKeys click only copied the key, with no visible sign | A click opens the entry in its file on its row; game entries carry their file and row (REDbridge `40ae414`, REDcode `e7ad7fe`) |
| **+** did not show where the file went | The onscreens file is selected in the Project view (`9cd04ed`) |
| A project's onscreens files by folder took any JSON under the language, subtitles included | Only files under `<language>\onscreens` (REDbridge `f38162e`) |
| CR2W editor search hits showed no LocKey text | On hover (`3adf1ae`) |

Not seen: the plain-pack custom sound warning as a toast (it is in the log on every pack; REDdeck's install messages covered it). Not covered: a GLB template whose submesh count differs from the GLB's, so the appearance resizing; step 2 used the GLB's own mesh as the template.

Also found: TestMod has `.vscode/settings.json` with its own `redcode.pack.redmod`, which wins over the user setting (the Settings editor says "Also modified in Workspace"); and an English copy of the game's whole `onscreens.json`, so every English entry is a project entry there.

## Issue #9: Install through EDGEdeck

Given to the owner 2026-10-17. REDcode main (`8ba7879`) with EDGEdeck 0.27.1 installed from the store. **Run REDcode** keeps installed extensions, so it needs no EDGEdeck clone.

| # | Do | Expected |
|---|---|---|
| 1 | F5 with **Run REDcode**; open the REDcode log | REDcode starts; EDGEdeck is in the Extensions view |
| 2 | Open TestMod, press the rocket (**Pack and Install**) | A pack, then the log says "Added TestMod in EDGEdeck" (or "Refreshed"); EDGEdeck deploys, asking first if other mods have changes waiting |
| 3 | Look in the game folder | `archive/pc/mod/TestMod.archive` and its files listed in `edgedeck.deployment.json` |
| 4 | **Uninstall** from the Project view's `...` | The log says "Uninstalled TestMod through EDGEdeck"; the files leave |
| 5 | Set `redcode.gamePath` to a wrong folder, reload the window | REDcode offers the install EDGEdeck uses, labelled "(EDGEdeck)", when EDGEdeck started first; otherwise a found Steam install. **Use It** restores it |

Run 2026-10-17: **pass, with one fix, retested the same day.** Step 3: TestMod's own `.vscode/settings.json` turns on `redcode.pack.redmod`, so the archive went to `mods/TestMod/archives/` as packed, not to `archive/pc/mod`; the expected result above did not allow for that. Step 5: the wrong path was in TestMod's workspace settings, and **Use It** wrote the user setting, which the workspace value hides, so the setting still showed the wrong path. Fixed: Use It and Set Game Folder write the workspace setting when the workspace has one. Retest of step 5: **pass**; TestMod's `.vscode/settings.json` holds the path chosen.

Released as 0.10.1 on 2026-10-18. The smoke test on the release commit (`7f0ea36`) with the REDbridge checkout build: **pass** (14.3 s).

## Close Project

Given to the owner 2026-10-19. REDcode main, F5 with **Run REDcode**.

| # | Do | Expected |
|---|---|---|
| 1 | Open TestMod; open the Project view's `...` menu | **Close Project** below Install and Uninstall, in its own group |
| 2 | Edit a project file without saving, then **Close Project** | VS Code asks to save; Cancel keeps the project open |
| 3 | **Close Project** again, saving or not | The window has no folder; the Project view shows New Project and Open Folder |
| 4 | **File > Open Recent**, TestMod | The project is back, with its tree |
| 5 | Optional: **File > Add Folder to Workspace** with another folder, then **Close Project** | Only TestMod's folder leaves the workspace; the other stays |

Released in 0.10.2 (2026-10-20) at the owner's request before this test was run.

## A project with no files

Given to the owner 2026-10-19. REDcode main, F5 with **Run REDcode**, EDGEdeck installed. Found by the owner: Pack and Try on a project with only its folders left showed an unclear error, most likely EDGEdeck's "has no packed output yet. Pack the project first".

| # | Do | Expected |
|---|---|---|
| 1 | **New Project**, then **Pack** | A warning: nothing to pack, `source\archive` and `source\resources` have no files |
| 2 | **Pack and Install** (the rocket), then **Pack and Try** | Each: a warning that the project has nothing to install yet, no error, no "packed and installed" |
| 3 | Add one file from Game Assets, **Pack and Install** | Installs through EDGEdeck as usual |
| 4 | Delete the file from the project, **Pack and Install** | A question: nothing to install, an earlier install is still in EDGEdeck, **Uninstall** or Cancel |
| 5 | **Uninstall** | The log says it was uninstalled through EDGEdeck; the file leaves the game |

Released in 0.10.2 (2026-10-20) at the owner's request before this test was run.

## A mesh opens on the 3D view

Given to the owner 2026-10-20. REDcode main, F5 with **Run REDcode**. Found by the owner: a `.mesh` clicked in the Project view showed the property grid with a **Tree** button, and 3D only after Tree and back. Cause: the Properties view sent its selection back to the editor when it loaded, often before the editor had chosen the file's view, and the editor drew the grid. First fix (e8a5746, 3670598) only guarded the editor once it was deciding; the owner still saw the grid before the atlas (2026-10-20). Second fix: the Properties view no longer sends that selection back, and the editor ignores selections until its view is chosen.

| # | Do | Expected |
|---|---|---|
| 1 | With the Properties view open, click a `.mesh` in the Project view | The 3D view, with the **Tree** button |
| 2 | **Tree**, then **3D** | The tree, then the 3D view again |
| 3 | Click an `.inkatlas`, then a localization `.json` | The atlas view, then the table view, with no flash of the grid before either (the owner saw one on the atlas, 2026-10-20) |
| 4 | In the Properties view, click **open** on a field, then **Tree** in the editor | The 3D, atlas or table view stays until Tree; the tree then shows that field selected |

Result 2026-10-20: pass after the second fix (618f012), reported by the owner. Released in 0.10.2; smoke test passed (19.5 s) before the tag.

## Release 0.10.3: menu kinds and an awaited install

Run 2026-10-21 before the tag, on bda36ce's successor with 3a6ac88, 4db10b8 and fd6a92a: build and type check pass, smoke test passed (19.3 s). No hand test: released at the owner's request so EDGEwave (#6) and EDGEmat (#2) can test against the installed REDcode. Their tests cover the `.sound` and `.mlsetup` kinds; the awaited `installProject` waits on EDGEdeck #3.

## Issue #12: journals and opening at a node

Given to the owner 2026-10-22. REDcode main, F5 with **Run REDcode**. Steps 2 and 3 need a caller: EDGEquest's raw nodes link, once it uses `openFile`. Checked before: REDbridge opens both game journals (`gameJournalResource`, root `entry` with 9 folders; base 1.4 s, ep1 0.2 s), and the build and type check pass.

| # | Do | Expected |
|---|---|---|
| 1 | Game Assets: the funnel button (**Filter Game Assets**, not the magnifier), `cooked_journal`, then click `base\journal\cooked_journal.journal` in the tree | The CR2W editor, read-only, `gameJournalResource` with `entry` |
| 2 | F5 with **Run REDcode with Opens Test and EDGEquest (no other extensions)** (EDGEquest's clone at `../EDGEquest`, built at aada07b or later). EDGEquest's **Game Quests** view (or Find Quest): open `sq030`, then a phase page. On a step, press its small **raw** link; then another step's; then a step inside an inline phase; then, on a scene page, a node's **raw** | Each time the file opens, or its tab is focused, with the tree expanded to that step's node (`graph.Data.nodes.<i>`, or `...phaseGraph.Data.nodes.<j>` inside an inline phase, `sceneGraph.Data.graph.<i>` on a scene) and the node selected; the Properties view shows it. The page's own **Raw** still opens the whole file at its root |
| 3 | Same window: **Opens Test: Open a Mesh File at appearances.0** (`openFile` on the sneakers' `.mesh` with `appearances.0`) | The tree, not the 3D view, at that node; the header button offers **3D** |
| 4 | A test project open: File, Open Folder on the folder that holds its `.cpmodproj` (a parent folder does not count; the Project view shows the project). The entry is written into its onscreens file. REDcode sidebar: open the **Properties** view, then the **LocKeys** view, magnifier, search a word such as `jacket`. Hover a game entry and press its **+** (or right-click, **Add to Project Onscreens**) | The project's onscreens file opens in the table view, scrolled to the new last row with the entry's key and texts; the Properties view does not take it. The first time, the file is created under `source\archive` and named in the project's `.xl`; the Output channel REDcode says so |

Result 2026-10-26, reported by the owner: steps 1 and 4 pass. Step 1 was first tried through the magnifier (Search game files), whose pick list ends in a toast for every file; the step now names the filter. Step 4 needs the project folder itself open, which the step now says. Steps 2 and 3 wait for EDGEquest to call `openFile` ([EDGEquest #2](https://github.com/Edgemodders/EDGEquest/issues/2)); they do not hold up the release.

Steps 2 and 3 ready 2026-12-04: EDGEquest #2 is on EDGEquest's main (aada07b; its smoke test resolves all 469 steps of `sq030.questphase` and every node of a scene to the right node), and the Opens Test has the mesh command. On the dashboard as EDGEquest's EQ14.

**Steps 2 and 3 by script, night of 2026-12-04** (EDGEweb's session, REDcode c403e56, EDGEquest main 1d87a3e, **Run REDcode with Opens Test and EDGEquest**, no game): **both pass.**
- Step 2: `sq030.questphase` was opened through Find Quest (the index took 71 s to build), with 469 raw links.
  - A step's raw (`graph.Data.nodes.4`) opened the CR2W editor with "4 questPhaseNodeDefinition" selected.
  - Another step's (`nodes.5`) focused the same tab with node 5 selected.
  - A step in an inline phase (`graph.Data.nodes.13.Data.phaseGraph.Data.nodes.26`) selected node 26.
  - On `sq030_05_lake_test.scene`, a node's raw (`sceneGraph.Data.graph.36`) opened the scene with "36 scnStartNode" selected.
- The page's own **Raw**, with the file already open, focused its tab, which stayed on node 26. That is as designed: `openFile` with no node shows an open file as it is, and opens a closed one at its root. Not tried: Raw with the file closed, and the separate Properties view.
- Step 3: the Opens Test command opened the sneakers' `.mesh` as the tree, with `appearances` (16 items) and entry 0 expanded, and the header offering 3D.

With steps 1 and 4 (the owner, 2026-10-26), **every step of this test has passed.**

## Issue #11: Pack and Try through REDnode

Built 2026-10-25, given to the owner the same day. REDcode main, F5 with **Run REDcode**. Needs a game with REDnode 0.26.8 or later and Red Hot Tools, a loaded save, and two projects: one plain (a mesh or texture change) and one with a sound override (`.opuspak` and `sfx_container.opusinfo` under Archive, from Import of a `<hash>.wav` or from EDGEwave).

Checked before: `npm test` (26 pass), and the MCP call against REDnode's own `mcp.js` with a stand-in host on another port: the answer, a sound answer, a failed file, a refusal (no save loaded), a wrong token and the launcher switch off (both 401, `unauthorized`), the tool switched off in the Tools Manager (refused, with a hint), and the server stopped (`unreachable`). A `tools/call` with no `initialize` works on REDnode's stateless server.

| # | Do | Expected |
|---|---|---|
| 0 | In REDnode's launcher, switch on the **Test timer**, press **Start**, and press **Mark** after each step | Marks in REDnode's Mod log |
| 1 | REDnode's launcher, Settings drawer: **MCP server** on. In the plain project, **Pack and Try** | A notification: REDnode swapped `<name>.archive` in some ms; the REDcode log has REDnode's answer as JSON; the change shows after a respawn or re-equip |
| 2 | In the sound project, **Pack and Try** | REDnode swaps it; the notification has REDnode's note on sounds; the new sound plays (equip the weapon again if it played just before) |
| 3 | **MCP server** off. Plain project, **Pack and Try** | The archive goes to the hot folder; the notification adds a hint to switch REDnode's MCP server on (with the official Red Hot Tools and a mixed-case archive name, step 6's warning instead) |
| 4 | Sound project, **Pack and Try** (MCP server still off) | No hot swap, no crash: a warning that sound archives swap only through REDnode 0.26.8 or later, with **Install for Next Start** |
| 5 | Quit the game. Sound project, **Pack and Try** | The same warning; **Install for Next Start** installs it |
| 6 | Optional, official Red Hot Tools 1.3.0 only: a project whose archive name mixes capitals (`MyMod`), installed once, then **Pack and Try** without REDnode | A warning that the swap would end the game, with **Get the Edgemodders Build** and **Install for Next Start** |

**On game 2.5, until RED Hot Tools has a 2.5 build** (it is not installed on the dev PC, and REDnode swaps through it): steps 1 to 6 cannot run. These two can, and are what every 2.5 user gets from Pack and Try today. Given to the owner 2026-10-26.

| # | Do | Expected |
|---|---|---|
| A | Game running with REDnode, a save loaded; REDnode's **MCP server** on. Plain project, **Pack and Try** | Packs, asks REDnode ("swapping through REDnode"); REDnode cannot swap without RED Hot Tools, and REDcode shows its reason (an error or a warning with **Show log**). No crash. REDnode's wording is not known yet |
| B | **MCP server** off. Plain project, **Pack and Try**; then **Uninstall** from the Project view's `...` menu | Packed and installed (through EDGEdeck when present), with a notice to restart the game, since hot swaps need REDnode or RED Hot Tools. No crash. With the game still running, EDGEdeck first asks to quit it (it keeps mod files open, so a deploy would fail partway): quit, then **The game is closed now** |

Result (owner, 2026-10-26): A passes. B ran against the wrong game: `redcode.gamePath` (user settings) was `L:\Backups\Cyberpunk 2077 (2026-10-21)`, the 2.31 backup, which still has a RedHotTools folder, so Pack and Try took the hot route ("packed and sent to the hot folder", with the MCP server hint) and copied `EDGEquest_Q2.archive` into the backup's `archive/pc/hot`. Uninstall then said the mod was "not installed in EDGEdeck or by REDcode": it does not look in the hot folder. Fixed the same day: Uninstall removes the project's archives from `archive/pc/hot` first (checked against a fake game folder; the two archives left in the backup's hot folder were removed by hand). B to run again with the game folder on the 2.5 game (**REDcode: Set Game Folder**, `E:\SteamLibrary\steamapps\common\Cyberpunk 2077`). Retest the same day on the 2.5 game: B passes (EDGEdeck asked to quit the game, then installed the mod with the restart notice; Uninstall took it out through EDGEdeck). Steps 1 to 6 wait for a Red Hot Tools build for 2.5.

Since REDnode 0.41.0 (2026-10-27), REDnode swaps archives on game 2.5 through REDswap, its own plugin, with no Red Hot Tools, and its answer says `via: "redswap"`. So steps 1 and 2 (through REDnode) can run on 2.5 now, with REDnode 0.41.0 or later. Steps 3 to 6 are the hot folder, which still needs Red Hot Tools. The command is called **Pack and Play** since issue #14. Steps 3 to 6 are retired: REDcode 0.10.8 drops the hot folder ([No Red Hot Tools](#no-red-hot-tools)).

## Find Items in the 3D view

Built 2026-10-26, given to the owner the same day. REDcode main, F5 with **Run REDcode**, with a REDbridge from main (REDbridge 1412a1d or later; **REDcode: Update REDbridge** on a checkout). Checked before: REDbridge's probe passes with a `mesh.items` step (17 items for the Converse high-tops, `Items.CasualShoes_01_basic_01` on `red_yellow_graphic`; 0.4 s after TweakDB), the smoke test passes with the same check (14.7 s), and type check, build and `npm test` (26) pass. The result matches the chain traced by hand on 2026-10-25.

| # | Do | Expected |
|---|---|---|
| 1 | Game Assets: open `base\characters\garment\player_equipment\feet\s1_055_shoe__converse\s1_055_pma_shoe__converse.mesh`, pick appearance `red_yellow_graphic`, **Find Items** | A progress notification (about 10 s the first time, while TweakDB loads), then a list: under **Shows red_yellow_graphic**, `Items.CasualShoes_01_basic_01` (Sunny Ammo synthetic high-tops) and two more; under **Other appearances of this mesh**, the other high-tops, `Items.Q001_Shoes` and two outfits |
| 2 | Pick `Items.CasualShoes_01_basic_01` | Its TweakDB record page opens |
| 3 | **Find Items** again; on a row, the copy button, then the file button | The record name is on the clipboard; the file button opens `s1_casual_01.app` in the CR2W editor |
| 4 | Open the same mesh from a project's Archive (add it to a project first), **Find Items** | The same list |
| 5 | A weapon mesh, such as one under `base\weapons`, **Find Items** | A message that no item record shows it, or a list of `.app` looks to open |
| 6 | With the released REDbridge 0.10.0 (optional) | A warning that Find Items needs a newer REDbridge |

Result 2026-10-26, reported by the owner: steps 1 to 5 pass, with REDbridge main through Update REDbridge. Step 6 not run yet (optional).

## Issue #16: EDGEmat colors repeat past the UV square

Built 2026-10-26, given to the owner the same day. REDcode main, F5 with **Run REDcode**, with EDGEmat installed. Found in the owner's EDGEmat test: the 3D view clamped EDGEmat's maps, so UVs outside 0 to 1 took the map's edge color. The fix sets three.js's `RepeatWrapping` on the maps EDGEmat provides. Own textures (a `.glb` opened with its textures; a game mesh is exported without them) load through three.js's glTF loader, which takes the file's samplers, and glTF repeats when a file names none. Checked before: type check and build pass. Not checked: whether any game material relies on clamping.

| # | Do | Expected |
|---|---|---|
| 1 | Game Assets: open `base\characters\garment\player_equipment\legs\l1_012_pants__jeans_tight\l1_012_pwa_pants__jeans_tight.mesh`, appearance `leather`, EDGEmat shading | The pants are even all over; no seam or edge-colored patch on the left leg below the thigh |
| 2 | Another appearance or two, and a garment you tried with EDGEmat before | No new seams or stripes where the maps used to stop at the edge |

Result 2026-10-26, reported by the owner: pass, run in the EDGEmat session as part of EDGEmat's own tests.

## Release 0.10.5: requests #2, #13, #14, #15, #18 and EDGEdeck's deployMod

Built 2026-10-27, given to the owner the same day. REDcode main, F5 with **Run REDcode**. Checked before: type check, build and `npm test` (26) pass. Steps 2 and 3 need EDGEmat installed (its `edgemat.openMesh`); step 4 needs it uninstalled or disabled, or skip it. Steps 6 and 7 need EDGEdeck 0.28.0 or later (0.29.0 is installed here). Steps 8 to 10 (#18, built 2026-10-29) need REDnode in the game; the project file is `project.json` in the `REDcode` folder under `%LOCALAPPDATA%`. Checked before: a mock check of the state file, the package's `service.mjs` (with a stand-in `rednode` module) and its install (scratchpad `svc18/check.mjs`, 14 checks), and REDnode's `rednode describe` reads the service with no warnings.

| # | Do | Expected |
|---|---|---|
| 1 | Command Palette: type **Pack and** | **REDcode: Pack and Play** is listed, and no Pack and Try. The flame button in the Project view's title bar says Pack and Play on hover and packs as before |
| 2 | Game Assets: open `base\characters\garment\player_equipment\feet\s1_055_shoe__converse\s1_055_pma_shoe__converse.mesh`, pick appearance `red_yellow_graphic`, press **Open in EDGEmat** in the 3D view's toolbar | EDGEmat shows the mesh on its Desk, with `red_yellow_graphic` open. Output > REDcode has an "Open in EDGEmat" line |
| 3 | Game Assets: right-click that `.mesh`, then an `.mlsetup` and an `.ent`. Project view: right-click a `.mesh` and a `.glb` | EDGEmat's Open in EDGEmat entry shows on the `.mesh` and `.mlsetup` game files, and on the project `.mesh`. Whether it shows on the `.ent` and the `.glb` depends on EDGEmat's own menus: its current `when` still takes plain `assetFile` and every project model, until it narrows them to the new kinds (#15) |
| 4 | Without EDGEmat: **Open in EDGEmat** in the 3D view | "Open in EDGEmat needs EDGEmat, the EDGE material editor." with **Install EDGEmat** |
| 5 | In a project, make a folder `source\scenes` with a file `test.scene.json` holding `{}` | The Project view shows a **Scenes** root holding it (refresh the view if it does not show), and a click opens it as JSON. **Pack** leaves it out of `packed` |
| 6 | With EDGEdeck 0.28.0 or later: in EDGEdeck, turn some other mod off (so it has a change waiting), then in REDcode **Pack and Install** the project | No question about deploying other mods. The project goes into the game; the other mod's change still waits in EDGEdeck. Output > REDcode: "EDGEdeck deployed: ..." ending with how many files of other mods' changes still wait |
| 7 | **Uninstall** | The project's files come out; the other mod's change still waits. Then turn that mod back on in EDGEdeck |
| 8 | (#18) With `redcode.gamePath` on the game with REDnode, reload the window with a project open | Output > REDcode: "Installed REDcode's REDnode package 0.1.0 in ..." naming the game's REDnode apps folder, which now has a `redcode` folder with `rednode-app.json` and `service.mjs`. The project file under LOCALAPPDATA (see below) names the project and a `pid` |
| 9 | Start the game with REDnode, MCP server on in its launcher's Settings drawer. Ask Claude to call the tool `redcode__project` | The Mod Manager lists **REDcode** with the function `project`. The tool answers the open project: name, mod name, the `.cpmodproj` file and its folders. It runs without asking (read-only) |
| 10 | Close the project's folder in VS Code (File > Close Folder), call `redcode__project` again; then open the project again, close the VS Code window, wait 5 seconds and call it again | `null` after the folder closes, the project again after it opens, `null` after the window closes |

**Result (2026-10-29, the owner):** steps 1 to 10 pass, with no fixes.

Added 2026-10-29 for the game file cache fix (3ebf726, six unit checks). The cache is `cache\audio\game` in REDcode's global storage (`%APPDATA%\Code\User\globalStorage\edgemodders.redcode-cyberpunk`); on this machine the fix had already stamped it for game 2.5 at 21:12 and extracted the sound index again.

| # | Do | Expected |
|---|---|---|
| 11 | F5 on main. **REDcode: Browse Game Sounds**, play three sound effects. Then open `cache\audio\game\stamp.txt`, change its text to `x`, save, reload the window (Developer: Reload Window) and play one of them again | Each sound plays. After the reload, `stamp.txt` holds the game folder again and the files beside it are newly written (their times are now) |

**Result (2026-10-29, the owner):** step 11 passes.

## Add to Library (#19)

REDcode 0.10.6: `code --install-extension "E:\Modding\Cyberpunk 2077\REDcode\dist\redcode-cyberpunk-0.10.6.vsix"`, then **Developer: Reload Window**. Checked before: type check, build, `npm test` (43), the smoke test's new step, `library_add` through the real MCP server (16 checks) and the command driven in real VS Code with a scratch Library (all but the menus themselves and Show in Explorer), each on game 2.5. No game needs to run. This writes into your real Library; delete `Test19` from it after.

| # | Do | Expected |
|---|---|---|
| 1 | Game Assets: filter on `henry_2020_rockerboy`, right-click `henry_2020_rockerboy.mesh` | **Add to Library...** under Add to Project and Extract to |
| 2 | Click it. In the picker, select **Use the game path** twice | Title `Add to Library: henry_2020_rockerboy.mesh.asset`; your Library folders, The Library's root and **New Folder...**. The switch goes On and Off, and the picker stays open |
| 3 | **New Folder...**, type `Test19/Meshes`, Enter | A notice: `Added Test19/Meshes/henry_2020_rockerboy.mesh.asset to the Library: 5 file(s) copied, 3 stay in the game.` |
| 4 | Click **Show in Explorer** on the notice | Explorer on `asset.json`, beside `source`. Under `source\archive\base\characters\...`: the mesh and four `.xbm` |
| 5 | Open `asset.json` | `format` 1, an `id`, `name`, `kind` mesh, `main`, `version` 1, `from` with `gameVersion` 2.5, `license` game, one `history` line `REDcode 0.10.6` |
| 6 | Add the same file again | `Test19/Meshes` comes first, marked Last used. Picking it asks: **Replace It** or **Add Another**. Add Another makes `henry_2020_rockerboy_2.mesh.asset` |
| 7 | Again, **Replace It** | `henry_2020_rockerboy.mesh.asset` keeps its `id`, `version` 2, two `history` lines |
| 8 | Filter on `vending_machine_v`, Add to Library on `vending_machine_v.ent`. Switch **Use the game path** on, pick `Test19` | The item in `Test19\base\gameplay\devices\vending_machines\`: about 41 files, about 54 staying, 1 it names not in the game. If it warns of paths past 259 characters, try opening the item's deepest folders in Explorer and say what happens |
| 9 | Add a third file | Use the game path is still on, as you left it |
| 10 | Add `henry_2020_rockerboy.mesh` to a test project, then right-click it in the Project view | **Add to Library...** is there. In the item's `asset.json`, `from` names the project and the path |
| 11 | In the Project view, right-click a file under `source/raw` | No Add to Library |
| 12 | Delete `Test19` from the Library | Your other Library folders are untouched |

**Found on 2026-11-06, the owner, on the laptop, step 8:** the toast `EPERM: operation not permitted, rename` for the move of the finished item into place. Windows refuses to rename a folder while anything has a file inside open (reproduced with a file held open). Which program held it on the laptop is unverified; an antivirus or the search indexer is the likely one, as the 41 files were just written. Fixed: `renameFolder` in `src/library.ts` tries for about 13 seconds, then says what is wrong. One unit check.

**Result (2026-11-06, the owner, on the laptop, from F5 on main):** steps 1 to 12 pass, with that fix. The owner turned Windows Search off around the retry of step 8, which may be why it passed, so the retry itself is checked only by its unit check.

## Open contract (#22)

Built 2026-11-05 for EDGEhack, in REDcode 0.10.6. F5 with **Run REDcode with Opens Test (no other extensions)**: it loads `tools/test-extensions/opens-test`, a stand-in that claims EDGEhack's two kinds of record (items of type `ItemType.Prt_Program`, object actions with `isQuickHack` true) and shows a notice with what it was given. Checked before: type check, build, `npm test` (46, three for the contract). On game 2.5 the two claims match 92 of 10,203 items and 417 of 2,195 object actions, in under 0.1 s (scratchpad `probe22.mjs`).

| # | Do | Expected |
|---|---|---|
| 1 | TweakDB view: open **Item**, find `Items.BlackWallProgramLvl2`, hover it, then click it | The tooltip ends "Click opens it in Opens Test". The click shows "Opens Test got "Items.BlackWallProgramLvl2"", and REDcode's record page does not open |
| 2 | Filter the view on `Preset_Lexington_Default`, click `Items.Preset_Lexington_Default` (a WeaponItem, no program) | REDcode's record page, as before |
| 3 | Right-click `Items.BlackWallProgramLvl2` | **Open Record**, **Open In...**, New Tweak and Copy Path. **Open Record** opens REDcode's page. **Open In...** lists **Open in Opens Test** and **Open Record** |
| 4 | Filter the view on `AIHackDeath`, click `AIQuickHack.AIHackDeath` (an ObjectAction) | The Opens Test notice with `AIQuickHack.AIHackDeath` |
| 5 | On REDcode's page for `Items.BlackWallProgramLvl2` (from step 3) | An **Open in Opens Test** button beside Copy Path; it shows the notice. On the page of a record no tool claims, such as a link from it to its `ItemType`, the button is gone |
| 6 | Restart with plain **Run REDcode**, without Opens Test | Every record opens REDcode's page on a click again, and no record has **Open In...** |

**Result (2026-11-06, the owner, on the laptop):** steps 1 to 6 pass, with no fixes.

### Game files (#70)

Built 2027-01-01. Same F5: **Run REDcode with Opens Test (no other extensions)**. Opens Test claims `.anims`, `.wem` and `.mesh`. No game, no project.

| Step | Do | Should see |
|---|---|---|
| OF-1 | In **Game Assets** press the magnifying glass, type `t2_064_pwa_jacket` and press Enter. Right-click a `.mesh` of the hits | **Open In...** is in the menu |
| OF-2 | Pick it | A list at the top titled with the file's name: **Look at It in Opens Test**, **Open in Opens Test**, **Open in REDcode** |
| OF-3 | Pick the first, then open the list again and pick the second | `Opens Test got {"path":"base\\..."}`, then `Opens Test got "base\\..."`, both with the whole game path |
| OF-4 | Open the list again and pick **Open in REDcode** | The mesh opens in REDcode's 3D view, as with a click |
| OF-5 | Search `q001_00c_trauma_arrives_male_average` and right-click the `.anims`. Then click it | **Open In...** has **Open in Opens Test** and **Open in REDcode**. The click still opens REDcode's animation view |
| OF-6 | Search `.ent jacket` and right-click a file no one claims, and a folder | No **Open In...** |
| OF-7 | F5 with **Run REDcode and EDGEanim** and right-click the same `.anims`, **Open In...**, **Open in EDGEanim** | It opens in the animation view |

Before release 0.10.6 with `redcode.minBridgeVersion` 0.12.0: the smoke test passes against REDbridge 0.12.0, built from its tag (2026-11-06, game 2.5, in 21.4 s).

## Animations A1

Built 2026-11-06 for REDcode issue #21 ([design](design/animation.html)). F5 with **Run REDcode with Opens Test (no other extensions)**. No game needs to run. Checked before: type check, build, `npm test` (50, three for the clips), the smoke test's new step against REDbridge 0.12.0, and in Chrome with the real bundle and the real bridge (scratchpad `harnessA1.mjs` and `harnessA1e.mjs`, the second with the real editor page and a fake VS Code host): the crew file, the AV and the largest file, every control, Tree and back, `showAnimation` from each state and a name not in the file. That automated tab ran at about one frame a second, so smooth playback has not been seen.

| # | Do | Expected |
|---|---|---|
| 1 | Game Assets: filter on `q001_00c_trauma_arrives_male_average`, click `q001_00c_trauma_arrives_male_average.anims` | It opens on **Animations**. Toolbar: Frame, `Rig man_base.rig`. On the right, 13 animations with their lengths, the first selected. A figure in lines and dots stands on the grid and moves smoothly. Hover a row: its length, frames and 30 fps |
| 2 | **Pause**, then **◀** and **▶** | It holds still, and each press moves one frame (about 0.03 s). The time shows under the view |
| 3 | Drag the scrub bar | The figure follows, and playback stays paused |
| 4 | Press **Play**, then turn **Loop** off and let it reach the end | It stops at the end, and the button says Play. **Play** starts it again from 0. Turn Loop back on: it repeats |
| 5 | Set the speed to 0.25×, then back to 1× | A quarter speed, then normal |
| 6 | Type `soldier point` in the filter, click a row | Three rows are left, and the one clicked plays. Clear the filter: all 13 are back |
| 7 | Orbit and zoom with the mouse, then **Frame** | The view moves as in the 3D mesh view, and Frame fits the rig again |
| 8 | Press **Tree**, then **Animations** | The file's tree and grid, then the view again, playing |
| 9 | Switch to another editor tab for a while, then back | It carries on without jumping far ahead |
| 10 | Command Palette: **Opens Test: Open an Animation** | The crew file opens with `q001_00c_trauma_arrives___med_2_idle__01` selected and playing, whether or not its tab was already open. Run it once with the tab closed and once with it open on another animation |
| 11 | Command Palette: **Opens Test: Open an Animation from a File That Is Not One** | A notice: REDcode refused it, as `openAnimation` takes an `.anims` file |
| 12 | Game Assets: filter on `synced__q001_00c__trauma_av`, click the `.anims` | `Rig av_zetatech_atlus_skeleton.rig`, 6 animations, and a star of lines that moves. It does not fly through the air: that is root motion, in A2 |
| 13 | Filter on `generic_average_male_transitions`, click the `.anims` | "Exporting the animations..." for up to about two minutes, and VS Code stays usable. Then 1,246 animations. Filter on `walk` and pick one: it plays within a moment. Close it and open it again: the export is not repeated. **Say how the wait felt** |
| 14 | Add `q001_00c_trauma_arrives_male_average.anims` to a test project and click it in the Project view | The same view, not read-only. Then delete the project's copy |

Tell me if anything looks wrong about the figure itself: its proportions, or a limb bending the wrong way.

**Result (2026-11-06, the owner, on the laptop):** steps 1 to 14 pass, with no fixes. In step 14 the project's copy showed "Exporting the animations..." on its first open, as expected: it is a separate file with its own export.

## Library view (#23)

Built 2026-11-15 ([design](design/library-view.html)). F5 with **Run REDcode with Opens Test (no other extensions)**. No game needs to run, but REDbridge must be running for Add to Library. Checked before: type check, build, `npm test` (48, six of them for the view's logic: the listing, the note keeping other tools' entries, the clashes, the files an item drops, nothing removed outside the project's `source` folder, Refresh's newer, same and missing). The view's VS Code side has not run yet.

| # | Do | Expected |
|---|---|---|
| 1 | Rename `%APPDATA%\EDGE\library.json` to `library.json.bak`. Open the REDcode sidebar | A **Library** view under Game Assets: "The EDGE Library is one folder of assets that every EDGE tool shares..." and **Set Up the Library...**. Rename the file back and press the view's **Refresh**: your Library shows |
| 2 | Look through the Library view | Your folders, then items by name, then loose `.glb` and other model files. A REDcode mesh says `mesh`; an EDGEfab prop says `prop · EDGEfab`; a Library bake says `bake`. Hover an item: name, kind, version, the tool, the main game path, its folder. Expand it: a line in words with the main path, and its version |
| 3 | Game Assets: **Add to Library...** on a small mesh (a chair or a crate), into a folder `REDcode test` | The Library view shows `REDcode test` with the new item, without pressing Refresh |
| 4 | Open a test project. Click the new item | Its main file opens in REDcode's editor, the mesh on its 3D view |
| 5 | The item's **+** (Add to Project) | "added <name> in <project>: N files", with **Pack and Play**. The Project view shows the files with the mesh selected. `source/library.json` has an entry with `"by": "redcode"`; any other tool's entries in it are still there |
| 6 | **+** on the same item again | No question: the files are its own. The message says "updated" |
| 7 | Game Assets: **Add to Project** on another small mesh. Then **Add to Library...** on that same game file, and **+** on its new Library item | A warning: adding it "would replace N files the project already has, which did not come from it", listing them. **Cancel**: nothing changes. **+** again and **Replace**: they are replaced |
| 8 | The view's title bar: **Refresh Project from Library** (the sync icon) | "everything <project> took from the Library is up to date" |
| 9 | Game Assets: **Add to Library...** on the step 3 mesh again, into the same folder, and choose **Replace**. Then **Refresh Project from Library** | A list with that item ticked, "version 1 → 2". Accept: "refreshed 1 item" |
| 10 | Right-click an EDGEfab prop, then a Library bake, then a folder | Only **Reveal in File Explorer**, and no **+** on the prop or the bake. Reveal opens File Explorer at it |
| 11 | **File > Close Folder**, then **+** on a REDcode item | "open a REDcode project to add Library items to it", with **Open Folder** |
| 12 | Optional, with EDGEfab installed: open the test project in a window with EDGEfab, and its **Refresh Project from Library** | It works as before: REDcode's entries in `source/library.json` do not trouble it |

Afterwards: delete the `REDcode test` folder from the Library in File Explorer, and press Refresh.

Run 1 (2026-11-15, scripted by the EDGEweb session: an EDGEkit trial editor on a267d78, `APPDATA` on a scratch folder with a copy of the owner's Library, an invented EDGEfab prop and a loose `.glb`; the owner's Library untouched), in progress: steps 1 and 2 pass. Step 3 failed: the item was written (`REDcode test/delivery_crate_a.mesh.asset`, 3 files copied, 12 left in the game) but the view showed it only after Refresh. The cause, as EDGEweb read it: the view refreshed after Add to Library's command ended, and the command ends only when its closing message is closed or its button pressed. Fixed: Add to Library tells the view as soon as the item is written (`libraryChanged` in `src/libraryCommand.ts`). Step 3 waits for a rerun.

Run 1, the rest: steps 4 to 8, 10 and 11 pass; step 12 not run yet. A made-up `"by": "edgefab"` entry in the note was kept through steps 6, 7 and 9. Step 7 asked about the one file, Cancel changed nothing, Replace replaced it. Step 9 failed while the item's mesh was still open from step 4: **Replace It** in Add to Library waited about 13 s and said something had a file open, "such as an antivirus" (EPERM), twice; the item stayed whole at version 1. With the editors closed it worked at once, and Refresh Project from Library offered "version 1 → 2" and refreshed 3 files. Fixed: Replace It first closes REDcode's editors on files inside the item (one with unsaved changes asks), and the message names an editor among the causes. Steps 3 and 9 wait for a rerun. Seen, as designed: quickhack items show with Reveal only; `.scene.json` files in the Library are not listed (EDGEbuilder's, as EDGEfab's view does not list them either).

Reruns on 032a635 (2026-11-15, the same setup): steps 3, 9 and 12 pass. Step 3: the new item showed a second later, with the message still up, no Refresh pressed (also on 6709eb5). Step 9 as written, with the step 4 tab open: Replace It took under a second, the tab closed by itself, the item went from version 2 to 3, and Refresh Project from Library offered "version 2 → 3" and refreshed 3 files. The question for a tab with unsaved changes was not tried. Step 12 (on 6709eb5, EDGEfab 0.1.0 loaded, two REDcode entries in the note): EDGEfab's Refresh Project from Library said the project has no props from the Library and left `source/library.json` byte for byte the same; EDGEfab refreshing its own item beside REDcode's was not tried, as the project had none. **The Library view passes.**

## EDGEwave's sounds in the Library view (#45)

Built 2026-12-04 for EDGEwave (REDcode #45, its contract on EDGEwave main since 514c758): with EDGEwave installed, a Library item of kind `sound` has **Add to Project** (inline and on right-click) and **Edit on the Desk** (right-click). They call `edgewave.library.addToProject` and `edgewave.library.editOnDesk` with the item's folder; EDGEwave does the rest. The view refreshes when an extension is installed or removed. Checked before: type check, build, `npm test` (100). **Not run:** anything in VS Code.

F5 with **Run REDcode and EDGEwave (no other extensions)**, EDGEwave's clone at `../EDGEwave` on main at 514c758 or later and built (`npm run build` there). A sound in the Library: in EDGEwave, a sound on its Desk, then **Add to Library**. No game, no key.

| # | Do | Expected |
|---|---|---|
| W1 | REDcode's Library view: hover the sound item | It says `sound · EDGEwave`; the tooltip ends "Add to Project and Edit on the Desk go through EDGEwave." The row has an inline Add to Project button (the project icon) |
| W2 | Right-click it | **Add to Project**, **Edit on the Desk**, **Reveal in File Explorer** |
| W3 | With no folder open, the inline **Add to Project** | EDGEwave says to open a project first |
| W4 | Open a test project, then **Add to Project** | EDGEwave copies the sound into `source\raw\edgewave\sounds\<name>\` and offers **Open the Mix**; `source\library.json` has an entry with `"by": "edgewave"` |
| W5 | **Edit on the Desk**; then again | EDGEwave's Desk opens with the sound; the second time it asks **Open It** or **Replace It** |
| W6 | Run **Run REDcode with Opens Test (no other extensions)** (no EDGEwave) and hover the same item | No buttons but Reveal; the tooltip says "EDGEwave adds it to a project." |

**Result, EDGEweb's session by script, night of 2026-12-04** (REDcode main c403e56, EDGEwave 516037e as dev paths, REDbridge 0.21.0, a scratch Library and project; the sound `night_beep` made on a scratch Desk, then Add to Library): **W1 to W6 pass.**
- W1: the row says "sound · EDGEwave", the tooltip's last line is as written, and there is one inline button.
- W2: the menu is Add to Project, Edit on the Desk, then Reveal in File Explorer.
- W3: with no folder open, "EDGEwave: open a REDcode project first; Add to Project copies the sound into it."
- W4: the sound went into `source\raw\edgewave\sounds\night_beep`, with Open the Mix; `source\library.json` has its entry with `"by": "edgewave"`.
- W5: the first time, the mix opened as a tab (EDGEwave's Desk view was not brought forward, which is EDGEwave's choice). The second time, the question with Open It, Replace It and Cancel.
- W6: without EDGEwave, only Reveal, and "EDGEwave adds it to a project."

Set-up finding: REDcode read the Library's root only from `%APPDATA%\EDGE\library.json`, while EDGEwave also honours `EDGE_LIBRARY_CONFIG`, its own test hook. That is not a fault, since the shared rule names the APPDATA file, but REDcode now honours the variable too (`libraryConfigFile` in `src/library.ts`), so one variable points both tools at a scratch Library.

## Made clips in the Library (#39)

Built 2026-11-28 for EDGEdir (REDcode #39, the shape agreed on EDGEfab #7): Add to Library on a made clip writes `<name>.anim.asset` with the record's id, `kind: "anim"`, the `anim` facts and `main` as the clip's `.glb`. Checked before: type check, build, the unit checks (98, two for this: the clip found from its record, `.glb` or `.anims` and nothing else; the item, its update by id, Add Another, another clip of the same name refused, and Add to Project taking both folders back). **Not run:** anything in VS Code, and EDGEdir reading a real item.

F5 with **Run REDcode** on a project with a made clip, such as `AnimProbeD`'s `man_stands_relaxed_crosses`. Use a scratch Library, or note the item's folder to delete it after.

| # | Do | Expected |
|---|---|---|
| L1 | In the Project view, right-click the clip's `.anims` under `source/archive/<mod>/anims/<name>/`: **Add to Library**, pick a folder | The picker's title says `<name>.anim.asset`. A message: "Added `<folder>/<name>.anim.asset` in the Library: the clip `<name>`, N file(s)". The Library view shows it at once |
| L2 | Show in Explorer, open `asset.json` | `kind` is `anim`, `id` the same as in the project's `<name>.edgefab.json`, `main` `source/raw/<mod>/anims/<name>/<name>.glb`, an `anim` object with `rig`, `seconds`, `fps`, `rootMotion`, `loop` and `name`. The item has the clip's raw folder and its `.anims`; its record has no `draft` |
| L3 | Right-click the clip's `<name>.edgefab.json` under `source/raw`: **Add to Library** | A question: the clip is in the Library already, as that item. **Update It**: no folder picker; the same item, version 2 |
| L4 | The same again, **Add Another** | The picker; a second item `<name>_2.anim.asset` in that folder, with another id (a UUID), named `<name>_2` in the Library view and in EDGEdir |
| L5 | Open another project (or a new one), and in the Library view **Add to Project** on the first item | The clip's folders appear under `source/raw` and `source/archive` at the same paths, and REDcode lists it as a made clip: its `.anims` opens with the Edit tab and the timeline |
| L6 | With EDGEdir (its Animations view), with no project open | The clip is listed from the Library, with its length; a clip of the open project with the same id shows once, the project's |

Result, EDGEweb's session by script on 2026-11-28 (a scratch build of main 59b8115 as a development host, a scratch Library `S:\EDGE Library`, never the owner's, a fresh copy of AnimProbeD's `man_stands_relaxed_crosses`; EDGEdir 0.0.35 for L6): **L1 to L6 as expected**, L6's same-id half not run, two things noted in L4.
- L1: the picker's title "Add to Library: man_stands_relaxed_crosses.anim.asset"; a new folder Night Anims; "Added Night Anims/man_stands_relaxed_crosses.anim.asset in the Library: the clip man_stands_relaxed_crosses, 6 file(s)." The Library view showed it at once.
- L2: `kind` `anim`, `id` `499eb529-…` (the record's), `main` `source/raw/animprobed/anims/man_stands_relaxed_crosses/man_stands_relaxed_crosses.glb`, `anim` with the rig, 4.967 s, 30 fps, no root motion, no loop, and the clip's name; version 1. The raw folder's 5 files and the `.anims`; the item's record has no `draft`.
- L3, with a `draft` of 6 steps in the project's record: the question named the item; Update It: no picker, "Updated …", the same id, version 2, the item's record still without a `draft`.
- L4: the second item, `man_stands_relaxed_crosses_2.anim.asset`, version 1. **Noted:** its id was 16 hex characters, not a UUID like the first, and the Library view (and EDGEdir) listed both under the same name. Changed 2026-11-29 (unit-checked, not run in VS Code): a second item gets a UUID and its folder's name (`<name>_2`, or `<name> (2)` in another folder).
- L5, in a new empty project: "added man_stands_relaxed_crosses in LibTest: 6 files" (the `_2` item, the row clicked); the folders at the same paths and `source/library.json`; the `.anims` opened with the Edit tab (5 steps) and the timeline.
- L4 again, EDGEweb by script on 2026-11-29 (main da96b9c): **as expected.** Add Another wrote `Night Anims/man_stands_relaxed_crosses_2.anim.asset` with a UUID for its id and the name `man_stands_relaxed_crosses_2`; the Library view and EDGEdir 0.0.35 list both items under their own names.
- L6's same-id half, the same run: **as expected in a search** (the clip listed once, the open project's). Without a search EDGEdir's Library group still lists and counts the same-id item beside the project's row, which EDGEdir's own step allows; the step's "shows once" holds for the search only.
- L6 (EDGEdir's T5, a window on a folder that is no project): the Animations view's Library group listed the clip with "4.97 s · man_base"; Add to Track made a 4.967 s clip, and the 3D preview showed the body in the clip's pose. Not run: the same id in an open project and the Library at once. Noted for the step: EDGEdir reads `EDGE_LIBRARY_CONFIG` before `%APPDATA%\EDGE\library.json`.

## Animations A2

Built 2026-11-15 for REDcode issue #21 ([design](design/animation.html#a2-as-built)), on REDbridge 0.13.0. No game needs to run. Checked before: type check, build, `npm test` (42), the smoke test against REDbridge 0.13.0 (23.6 s), and against the game with REDbridge 0.13.0 built from its tag: scratchpad `a2probe.mjs` (each body has all the bones its clips drive), `a2mod.mjs` (8 checks of `src/animsGlb.ts`: bodies, the cache's variants, the entity's account) and `a2harness.mjs` in Chrome with the real bundle (the base male body on the crew's clips, the paramedic with root motion on and off, the AV with bones only; no console errors). That automated tab ran slowly, so smooth playback has not been seen.

| # | Do | Expected |
|---|---|---|
| 1 | F5 with **Run REDcode with Opens Test (no other extensions)**. If REDcode says REDbridge is older than 0.13.0, press **Update REDbridge** | The REDcode output says REDbridge 0.13.0 |
| 2 | Game Assets: filter on `q001_00c_trauma_arrives_male_average`, click `q001_00c_trauma_arrives_male_average.anims` | It opens on **Animations**. Toolbar: Frame, **Body** (on), Bones, Root motion, `Rig man_base.rig`, `On Base male body`. A plain grey male body, with no head (heads are meshes of their own), stands on the grid and plays the first animation smoothly |
| 3 | **Bones** on, then **Body** off, then **Body** on and **Bones** off | Lines and dots over the body, moving with it; then the bones alone, as in A1; then the body again |
| 4 | Pick a few animations: `soldier_2_point_left`, `soldier_1_look_down`, `med_2_idle` | The body points, looks down, idles. **Say if a limb bends the wrong way, or the body tears** |
| 5 | Filter on `synced__q001_00c__male_average`, click the `.anims`. Pick `synced__q001_00c_trauma_arrives_soldiers__land_v1__soldier_01` | The base male body crouches and drops, in place |
| 6 | **Root motion** on. Let it play, then pause and drag the scrub bar | A moment's "Loading…", then the same animation goes on from the same moment. The body travels about 14 m and the view follows it, with the grid passing under it. Dragging moves the body along its path |
| 7 | **Root motion** off. Close the tab, open the file again, turn **Root motion** on, close and open it again | Back in place, and the view fits the body again. The second time it opens with Root motion on: REDcode remembers it. Turn it off again |
| 8 | Command Palette: **Opens Test: Open an Animation on the Paramedic** | The same file switches to the Trauma Team paramedic: helmet, clothes and a head, plain grey, playing `..._land_v1__soldier_01`. Toolbar: `On corpo__ep1_traumateam_ma.ent, corpo__traumateam_ma_paramedic__lvl1_01`; hover it: 22 meshes on 512 joints, and the far proxy left out. A couple of seconds the first time |
| 9 | Close the tab and run the same command again | It opens on the paramedic straight away |
| 10 | Filter on `synced__q001_00c__trauma_av`, click the `.anims`. **Root motion** on | The AV's bones only, with no Body button, as in A1. With Root motion on, its landing moves through the air (it ends about 2 m from where it starts) |
| 11 | Filter on `wa_gang_rifle_exploration`, click the `.anims` | `On Base female body`: a plain grey female body plays the clips |
| 12 | Command Palette: **Opens Test: Open an Animation** (the A1 command) | The crew file at `q001_00c_trauma_arrives___med_2_idle__01`, on the base male body |

Run 1 (2026-11-15, scripted by the EDGEweb session at the owner's request: an EDGEkit 1.140.6 trial editor with a scratch profile, REDcode from daf799c, Opens Test and the theme as development extensions, driven over CDP with screenshots): all 12 steps pass, with one finding. Update REDbridge took 0.12.1 to 0.13.0 (59 MB). The view ran at 60 fps, its longest gap 18 ms. No limb bent the wrong way and nothing tore in step 4. The paramedic opened in 1.8 s, and again in 0.6 s after the tab closed.
- **Finding, step 6:** with Root motion on, the body sat small at the left edge of the view. Frame fitted every bone, and `reference_joint` (a child of Root) stays several metres from the body: 3.9 m in that clip, mid-way. Also, in steps 5, 9 and 11, a clip that starts high (the drop from the AV) or climbs left the view for part of it, since the view was fitted to one moment. Fixed: Frame leaves `reference_joint` and `Trajectory` out (the bones view still draws them). In place it fits the whole animation, sampled at nine moments; with Root motion on it fits the pose of that moment, since the view follows the rig. The first animation shown fits the view to itself. Checked in Chrome with the harness: the soldiers' landing is in view and centred at 0.1 s in place, and at 4 s with Root motion on.
- A reopened file selects its first animation, not the last one picked; that is as in A1.
- Once used, **Open an Animation on the Paramedic** ranks above **Open an Animation** in the Command Palette, so step 12 needs the second row.

Rerun on 9b1f4b8 (2026-11-15, the same setup): steps 2, 5, 9 and 11 pass. The landing, the paramedic and the climb stay in view at every moment checked. Step 6 passes at 3.95 s and 7.74 s, and playing from 3.6 s to 6.4 s keeps the body centred while the grid passes. At 0.16 s, though, the body was still small. The cause: at the landing's start, `Root` (and `Trajectory` under it) stays on the ground 3.1 m below the hips while the body starts up in the AV. Fixed: Frame leaves `Root` out too. Checked in Chrome with the harness: at 0.16 s with Root motion on, the body fills the view; the AV's bones still frame as before. Step 6 waits for a rerun.

Step 6 rerun on 5469a6c (2026-11-15, the same setup): Frame fills the view at 0.16 s, 3.95 s and 7.74 s. But after Frame at 0.16 s, Play lost the body at 1.72 s and 3.37 s: the view followed `Root`, which stays on the ground while the body drops 3 m to it. Fixed: with Root motion on, the view follows `Hips` (a rig with none, such as the AV's, follows `Root`). Checked in Chrome with the harness: Frame at 0.16 s, then on to 1.72 s and 3.37 s, and the body stays in view. Step 6 waits for a rerun.

Step 6 rerun on 75cb474 (2026-11-15, the same setup): pass. With Root motion on, Frame at 0.16 s fills the view, and playing on, the whole body stays in view at 1.72 s, 3.41 s, 5.52 s and 7.42 s, a little right of centre at 3.4 s and 5.5 s. Frame at 3.95 s and 7.74 s centres it. The AV with Root motion on (it follows `Root`): its bones stay in the middle of the view at every moment, with the grid shifting under them. **Animations A2 passes.**

## Animation Probe A

Does a clip imported through REDbridge play in the game? The research's first probe ([report](research/animation-authoring.html), section 8; files and results in `tools/probes/anim-probe-a/README.md`). The offline half ran on 2026-11-20: the unchanged copy is exact, the Blender copy carries its 70-degree arm, and Blender's export drops WolvenKit's clip extras (copied back). The package `anim-probe-a` is installed in the game's REDnode apps folder.

| # | Do | Expected |
|---|---|---|
| 1 | In REDcode, open the folder `C:\Users\VYRAL\Documents\AnimProbeA`, then `source\archive\probe\anims\probe_a.anims`; pick `probe_a__arm`, then `probe_a__same` | The arm copy holds its left arm out; the same copy looks like the game's idle |
| 2 | Start the game with REDnode, load a save, stand somewhere open; in REDcode, **Pack and Play** on the project | REDcode says it swapped the archive through REDnode |
| 3 | In the REDnode overlay, switch on **Animation Probe A** with its bridge and archives permissions | Its window: Write and swap, Spawn, Play, game, same, arm |
| 4 | **Write and swap**, **Spawn**, **Play** | A paramedic 3 m in front of V starts the game's idle, perhaps after a brief T pose |
| 5 | **game**, **same**, **arm**, a few seconds apart | `same` looks exactly like `game`; `arm` holds the left arm out, the rest the same. Note any twitch or snap |
| 6 | **Remove the paramedic**, switch the package off | |

Run 1 (owner, 2026-11-21): step 4 first failed, because the package named its workspot `probe-a` and REDnode's `world.writeWorkspot` takes only a to z, 0 to 9 and `_` (package 0.1.1 uses `probe_a`). Then steps 4 and 5's **game** passed. **same** crashed the game: an access violation reading 0x3F69C, right after the jump (crash report `Cyberpunk2077-20261121-014819`, no stack). The likely cause (**unverified**): each imported clip keeps the game clip's `fallbackFrameIndices` (`[0]`, from WolvenKit's clip extras), but a new set from WolvenKit's import has empty fallback tables (`fallbackDataAddresses`, `fallbackDataAddressIndexes`, `fallbackAnimFrameDescs`, `fallbackAnimDescIndexes`, `fallbackAnimDataBuffer`), which WolvenKit never writes. The game's set fills them for 289 of its 292 clips; the 3 left out are additive clips with empty `fallbackFrameIndices`. Tried next: both probe clips' `fallbackFrameIndices` cleared (the project's copy patched; the first version kept in the scratchpad), packed and swapped in again.

Run 2 (owner, 2026-11-21), after Pack and Play of the patched set: **pass.** `same` plays as `game`, and `arm` raises the left arm, animated, the rest as the game's idle. **Play** put the paramedic in a very brief T pose first, before the first clip, which is the game's own (expected in step 4). So clearing `fallbackFrameIndices` was the fix; `prepare.mjs` now does it (step 3b). REDbridge does it too since 442721a (on its main, unreleased): `project.import` clears them on the clips it writes and says so in its notes. Run with that build and without step 3b, the probe writes a set byte for byte the one that passed here; REDbridge's probe checks it, and it and REDcode's smoke test pass. The comment on WolvenKit's fallback item: https://github.com/WolvenKit/WolvenKit/issues/1425#issuecomment-7059024153.

**Kept clips, checked the same day** (the REDnode session's question: the fix reads and writes the whole set again after WolvenKit's write). The arm clip imported over a copy of the game's 292-clip idle set (`template`, keep), once with REDbridge 0.18.0 and once with the fix, each result turned to WolvenKit JSON, whose buffers carry their bytes: **one difference**, the imported clip's `fallbackFrameIndices` (1 item, then none). The 292 kept clips, all 293 data chunks and the set's fallback tables are the same. Seen on the way, in both builds and so WolvenKit's own: the import puts the new clip first and writes one data chunk per clip (68 in the game's set), while the fallback tables stay as the game's (211 entries). Whether those still match the kept clips in the game is **unverified**. **Animation Probe A passes:** a clip imported through REDbridge, unchanged or edited in Blender, plays in the game.

## Animation Probe D

Can Uthana alone make a clip on the game's skeleton, and does it play, added as a new clip and in place of a game clip? ([report](research/animation-authoring.html), section 8; files and results in `tools/probes/anim-probe-d/README.md`.) The offline half ran on 2026-11-22: the base male body on `man_base.rig` uploaded to Uthana as is (auto-rig off), a 5 s text-to-motion wave generated onto it (`text-to-motion-3.0`), and Uthana's GLB came back on the game's own skeleton: all 71 animated bones by the game's names, the rest pose identical. Fitted by name (no retargeting), imported by REDbridge with no skips: `probe_d__wave` in a new set, and the same motion over `stand__2h_on_sides__01` in a copy of the game's idle set (291 clips kept). The package `anim-probe-d` is installed in the game's REDnode apps folder.

| # | Do | Expected |
|---|---|---|
| 1 | In REDcode, open the folder `C:\Users\VYRAL\Documents\AnimProbeD`, then `source\archive\probe\anims\probe_d.anims`; pick `probe_d__wave` | The base body raises its right hand and waves. Say whether it looks natural |
| 2 | Start the game with REDnode, load a save, stand somewhere open; in REDcode, **Pack and Play** on the project | REDcode says it swapped the archive through REDnode |
| 3 | In the REDnode overlay, switch on **Animation Probe D** with its bridge and archives permissions | Its window: Write and swap, Spawn, Play, kept, added, replaced |
| 4 | **Write and swap**, **Spawn**, **Play** | A paramedic 3 m in front of V starts **kept**: he stretches his arms |
| 5 | **kept**, **added**, **replaced**, a few seconds apart | **kept** stretches (a game clip the rewritten set kept: this also answers Probe A's open point on the kept clips' fallback tables); **added** and **replaced** both wave the right hand. Note any twitch, slide or snap |
| 6 | **Remove the paramedic**, switch the package off | |

If **added** waves but **replaced** shows the game's own idle, the game may still hold the set it loaded before the swap (**unverified**): **Pack and Install**, restart the game, and try **replaced** again.

Run 1 (owner, 2026-11-22): **kept** played (he stretched his arms), but on **Play** the paramedic sank about a foot into the ground. **added** and **replaced** were wild and scattered, the mesh warped; no wave. The cause: the fit wrote rotation on every bone but translation on `Hips` only, and the game reads a bone with no translation keys as not at its rest length, so the skeleton collapsed (REDcode's view falls back on the rest pose, so it looked right there). The game's clip keys translation and rotation on all 71 bones. Fixed the same day: the fit writes every channel the game clip has, Uthana's where it has them (rotation on every bone, translation on `Root` and `Hips`), the rig's rest value otherwise; read back, 71 translation and 71 rotation channels, every bone at its rig length. The sinking is not in the clip: the game's stretch clip holds `Hips` at 0.96 m throughout, as the idle does; where the workspot puts him is the likely cause (**unverified**). Next: run 2, Pack and Play again.

Run 2 (owner, 2026-11-22), after Pack and Play of the refitted sets: **pass** ("It worked now"). **Animation Probe D passes:** a clip Uthana made from a text prompt, on the game's own skeleton, with no Blender and no retargeting of our own, plays in the game, both as a new clip and in place of a game clip, and the rewritten set's kept clip plays too. The paramedic still sank a little, less than in run 1 (the owner). Measured by forward kinematics on the written clips: Uthana puts the heel joints on its floor (the wave's lowest heel -0.9 cm, hips 90.5 cm), where the game's standing clips keep them about 3 cm up, the sole being below the joint (the stretch clip: heels 2.9 cm, toes 2.2 cm, hips 95.9 cm). Fixed the same day: the fit lifts the hips until the clip's lowest heel or toe is as high as the game idle's (3.1 cm here; heels now 2.2 and 3.0 cm, hips 93.8 cm). Uthana's toes stay a little higher than the game's (4 to 5 cm against 2.2 cm): its feet tip up slightly, a cleanup for later. Not yet seen in the game.

## Animation Timeline TL1 (anim-core)

`npm run build` in `packages/anim-core`, then `npm run check:timeline` ([design](design/animation-timeline.html#tl1-as-built-2026-11-25)). No game or REDbridge: made-up rigs, a person's (a swaying, bobbing base, and a clip of the right arm rising) and an AV's (a door on a hinge, a ramp that slides).

| # | Checks |
|---|---|
| 1 | A move touching another starts on its last pose, with no jump; the hand reaches its key within 1 mm |
| 2 | After a gap a move starts from what shows through; a move's end with nothing after it is a jump |
| 3 | What shows through can be a cut piece of another clip on a lower track |
| 4 | A cut piece plays its own frames |
| 5 | A blend after a move: no jump at either end, the spine keeps swaying through it, the base plays as it is after it |
| 6 | A move with a key at 0 s jumps in; a blend before it on its lane, or on a lower track, takes the jump away |
| 7 | With no animation block, the rest pose |
| 8 | A raise and a turn on the same hand both show |
| 9 to 11 | The upper track wins on the same bone; weight 0.5 is halfway; Add puts a change on top |
| 12 | An AV: no arms or legs found; a door turns 70 degrees on the smooth curve, a ramp slides 1 m and is written; a move by IK says why it cannot |
| 13 | A lane turned off; overlapping blocks refused; the end marker |
| 14 | `applyEdits` on a `.glb`: the timeline, then a trim |
| 15 | The browser bundle has no Node imports |

Run 2026-11-25: **pass, 34 of 34**, after four fixes the first runs found: a one-frame stall at a move's start, relative keys measured from the move's start (a blend before it moved them), the elbow flipping as the arm straightened, and a jump test that took a fast start for a jump. Also passed the same day: REDcode's unit checks (91) and the type checks of the extension, its webviews and redcode-mcp. AE1's check against the game was not run again (its steps' code moved to `pose.ts` unchanged).

## Hand poses (TL10, first part)

Built 2026-12-02 ([design](design/animation-timeline.html#the-probe-and-the-first-part-as-built-2026-12-02)): the game's own hands, read from your game, in the grabbed hand's corner: **Pose** (Fist, Relaxed, Open, Phone grip), **Amount**, **Wrist**, and **Curl** on a finger toward the game's fist. They replace the bends by hand that R4 found unnatural (the thumb outward, the middle joints stiff).

**Automated:** `npm run check:hands` in `packages/anim-core` (REDbridge and the game, no Uthana): **pass, 23 of 23** (2026-12-02): every pose read for both bodies and both hands it has (the phone grip only on the right); the fist's middle finger 76, 66 and 67 degrees and the thumb's base 44, as the probe measured; the man's and woman's fists 0.033 degrees apart at most; a fist held by a move on the 19 hand bones plays the game's moment within 0.023 degree over the move, the hand before it and the other hand untouched. Also: the extension's type checks, its unit checks (100) and anim-core's timeline check. **Not run:** in VS Code.

By hand: F5 with **Run REDcode**, AnimProbeD open, a made clip open in its tab (`hands_vw` or `wave_v`), the timeline under the view.

| Step | Do | Expected |
|---|---|---|
| HP1 | Click the right wrist's joint in the view (or **RightHand** in the Bones tab) | The corner shows **Pose** (Fist), **Amount**, **Wrist** beside Move, Turn and Let Go |
| HP2 | Drag **Amount** to the right end | The first time, a moment while REDcode reads the pose from your game (try again if it says so); then the hand closes into the game's fist: the thumb tucked across the fingers, the middle joints well bent, as in a punch. The arm is unchanged. A key at the time marker |
| HP3 | The timeline's **Undo** | The hand as before, and Amount back at 0 |
| HP4 | **Pose** Relaxed, then Amount to the right; the same with Open, then Phone grip (Undo between) | Relaxed: fingers loosely curled, more toward the little finger. Open: a flat hand. Phone grip: a hand round a phone, the index more bent |
| HP5 | Tick **Wrist**, Phone grip, Amount to the right | The wrist turns too, as the crowd's phone clip holds it |
| HP6 | Click a finger's middle joint (`RightHandIndex2`). Drag **Curl** right, then left | Right: that finger closes as in the fist, its knuckle included. Left: it opens flat |
| HP7 | Click the left wrist. **Pose** Phone grip, Amount to the right | The status line: the game has no phone grip for the left hand; nothing changes |
| HP8 | **Apply**; optionally, in the game with EDGEanim, play the clip on V | The posed hand plays as in the view |

**Run by script, 2026-12-03** (EDGEweb's session: a scratch build of main at 8166452, the development host, REDbridge 0.21.0, a fresh copy of AnimProbeE, the made clip `man_stands_relaxed_crosses` on the man's rig; no game, no key). Nothing was marked passed: the looks are the owner's.
- **HP1 to HP3, HP5 to HP7, and HP8's editor part ran as expected.** Undo left the view the same to the pixel. Wrist made the move 20 bones.
- **HP4:** Relaxed and Open as expected. Phone grip's first drag did nothing, because the pose was still being read; a second drag worked. **Fixed:** Amount is now greyed, "Reading the pose from your game…", until the pose is read. Retest HP-R1 below.
- **HP8's game part:** not run.
- **For the owner's eye (described, no verdict):**
  - Fist, from the back of the hand: three or four thin pointed tips at the lower edge. From behind, it reads as closed.
  - Open: fingers slightly curled and close together, not clearly flat.
  - Phone grip: one finger sticks out sideways, the others bent.
- **Seen on the way:**
  - A pose keyed at 4.07 s made the 4.97 s clip 5.57 s long with "1 jump": the blend after a new move ran past the end. Undo put it back.
  - The figure shifts a little when a preview starts (the preview leaves the Steps lane out).
  - A click on the timeline's Apply or Undo shorter than about 80 ms did nothing while a block's number box had focus.

| Retest | Do | Expected |
|---|---|---|
| HP-R1 | On a fresh profile (the pose not read yet), grab the right hand, **Pose** Phone grip | **Amount** greyed for a few seconds, its tooltip "Reading the pose from your game…"; then it works on the first drag |

**Passed (the owner, 2026-12-16, on V's female body, Muscles on):** HP2, HP4 to HP6 and HP8, with three things seen in how the hand is drawn. They are kept for later at the owner's word, as stage B2c of [Bodies](design/bodies.html#b2c-the-hands-skin):
- **HP5:** the palm and fingers look like a relaxed phone grip, but with the wrist turned, the skin at the heel of the hand sticks out in a hard point past the wrist.
- **HP6:** part of the way through **Curl** the index finger looks natural. Near the end its base knuckle stands out as a sharp corner.
- **HP6:** at the end of the curl the finger passes into itself.
- The owner's thought: the muscle layer moves some of the mesh wrongly, which may also be why fists do not look natural in the editor yet. Not checked.

## Choosing bones (TL10)

Built 2026-12-02 ([design](design/animation-timeline.html#choosing-bones-draft-the-owners-decisions-below)): chosen bones in the Bones tab and the view, and the timeline using them. Type checks, the build and the unit checks (100) pass. **Not run:** in VS Code.

By hand: F5 with **Run REDcode**, AnimProbeD open, a made clip in its tab (`hands_vw` or `wave_v`), the timeline shown, the **Bones** tab open.

**Passed (the owner, 2026-12-16):** CB1 and CB2, the looks left to them. Every other step passed by script.

| Step | Do | Expected |
|---|---|---|
| CB1 | Click **RightHand** in the tree | Its row lit yellow, "1 chosen" at the right, a bold yellow dot on the wrist in the view, and the wrist grabbed with its handles, as before |
| CB2 | **Children** | Every finger bone of the right hand chosen too (the tree opens under the hand on a click of its arrow): "20 chosen" on a man's or woman's body (more on V's skeleton, whose control bones under the hand count too), a yellow dot on each joint |
| CB3 | **Only** | The body see-through, only the hand's dots shown; **Only** again: everything back |
| CB4 | **Shrink**, then **Grow** twice | Shrink takes the wrist away (one fewer); Grow puts it back and adds the forearm (one more than at CB2) |
| CB5 | Ctrl+click **RightHandIndex3** in the tree; then Ctrl+click a joint of the left hand in the view | The index tip out of the choice, then the left joint in it. The grabbed bone does not change |
| CB6 | **Clear**; click **LeftArm**, Shift+click **LeftHandPinky3** further down | Every row between them chosen |
| CB7 | **Group…** Right hand | The right hand's 20 bones chosen |
| CB8 | Timeline **Add…** Animation: a game clip…, find `fist` (or type `base\animations\ui\photomode\photomode__male__action.anims`, `action_hook_punch`) | The form has **On 20 chosen bones**, ticked. **Add**: a block on a new track; only the hand closes, the body keeps the clip's motion |
| CB9 | Click that block; in its bar, open **On** | "20 bones, as given", the groups, and no chosen entry (they are the same). Choose a group, then **Group…** Left hand in the tab: **On** offers "20 chosen bones"; pick it and the block plays on the left hand |
| CB10 | **Apply** | The clip rebuilds with the hand as shown |

**Run by script, 2026-12-03** (EDGEweb's session, the same set-up as the hand poses above). Nothing was marked passed: the looks are the owner's.
- **CB1, CB3, CB6 to CB10 ran as expected.**
  - CB6: LeftHand's arrow had to be opened first; the rows under it are hidden until then.
  - CB8: switching the new track off and on changed only the right hand's pixels.
  - CB10: the rebuilt clip's step 6 reads "Animation action_hook_punch on track 2, 0.41 s".
- **CB2 differed:** Children gave 37, the hand's 20 bones plus 17 muscle helper joints of the body under it (`r_*_mscl_JNT`). CB4 and CB5 followed those counts. In CB5, Ctrl+click on the left hand in the view took a helper joint, `l_pinky_knuckle_bot_mscl_JNT`.
- **Fixed:** choosing now takes only the rig's own bones, which a clip moves (Children, Grow, Shift+click, Group, and Ctrl+click in the view, which takes the nearest rig bone). Retests CB-R1 and CB-R2 below.

| Retest | Do | Expected |
|---|---|---|
| CB-R1 | CB1, CB2 and CB4 again on a body | "20 chosen" after Children; Shrink 19, Grow 20 then 21 |
| CB-R2 | Ctrl+click near the left hand's fingers in the view | A finger bone of the rig joins the choice (`LeftHand…`), never a `_mscl_JNT` helper |

**Retests by script, 2026-12-03** (EDGEweb's session, main at 905592f, AnimProbeG, `man_stands_relaxed_crosses`). Nothing was marked passed.
- **CB-R2:** as expected. Six Ctrl+clicks near the left hand took only rig bones.
- **HP-R1:** as expected. Amount was greyed for 3.9 s with its tooltip, then the first drag made a "Move 19 bones" block.
- **CB-R1 differed, twice the same:** 1, 21, 9, 17, 22.
  - **Children: 21.** The helpers were gone. The extra bone is `WeaponRight`, a rig bone under the hand: the weapon and prop slot. That is right for Children, so CB2's count on the man's rig is 21; Group… Right hand stays 20.
  - **Shrink: 9.** It still counted the helper joints, which can't be chosen, as neighbours left out, so every bone with a helper under it counted as an edge.
- **Fixed the same day:** Grow and Shrink look only at the rig's bones.

**Seen, then fixed:** a pose keyed at 4.07 s made a 4.97 s clip 5.57 s long. A new move spans 1 s either side of its key, with a 0.5 s blend after it (decision 9), and that ran past the end. A new move and its blend now stay inside the clip: here, the move ends at 4.47 s and the blend at 4.97 s. At or past the clip's end, the clip grows as before.

| Retest | Do | Expected |
|---|---|---|
| CB-R3 | CB1, **Children**, **Shrink**, **Grow** twice, on the man's rig | 1, 21, 20, 21, 22: Shrink takes the wrist alone, the first Grow puts it back, the second adds `RightForeArm` |
| TL-R1 | On a 4.97 s made clip, the time marker at 4.07 s, grab the right hand, Phone grip, Amount to the right | The clip stays 4.97 s, with no new jump; the move ends at 4.47 s and its blend at 4.97 s. Undo, then the same at 1.0 s: the move runs 0.0 s to 2.0 s with the blend to 2.5 s, as before |

**CB-R3 and TL-R1 by script, 2026-12-03** (EDGEweb's session, main at 46105a5, `man_stands_relaxed_crosses`, REDbridge 0.21.0). Nothing was marked passed.
- **CB-R3: as expected.** 1, 21 (the 19 finger bones plus WeaponRight), 20, 21, 22, with no helper joint at any step.
- **TL-R1: as expected.**
  - At 4.07 s: the move ran 3.07 s to 4.47 s and the blend 4.47 s to 4.97 s. The clip stayed 4.97 s with no jump.
  - Undo: "As applied."
  - At 1.00 s: the move ran 0.00 s to 2.00 s and the blend to 2.50 s.
  - Phone grip was read anew: Amount greyed about 5.9 s, then the first drag worked.
- **What is left of TL10's tests is the owner's:** the hands' looks, and HP8 in the game.

## Copy and paste across clips (TL10)

Built 2026-12-04 ([design](design/animation-timeline.html#copy-and-paste-proposed-2026-12-02), decisions 11 to 13): Ctrl+C in any animation tab copies what was selected last; the host keeps the copy for every tab; Ctrl+V on a made clip's timeline puts it at the time marker. A pose is a move with one key, held 1 s, with a 0.25 s blend in and out, kept inside the clip; a motion is an animation block of the source (`{ game: { set, clip } }` from a game clip, `{ made }` from a made clip) from the range's start, on the bones only. The range: **I** and **O** at the time marker (the view, the transport or the Bones tab with the keyboard), Shift+drag on the timeline's ruler, shown cyan on the ruler and as a chip in the transport (a click clears it).

**Checks, passed 2026-12-04:**
- anim-core's `npm run check:timeline`, 41 of 41, with two new: a pasted pose holds on its bones within 0.0000° from its start to its end (the frame at its end is the blend out's), the other bones play the base, no jump in or out; a pasted motion plays the source's frames on its bone (0.0000° off) and nothing on the bones not copied, though the source moves them.
- In Chrome, the animation page over two harness tabs sharing the copy, as VS Code's tabs share the host (a game clip `stand__2h_fists__01` and a made clip, man_base): in the game tab, RightHand and Children gave 21; Ctrl+C took "a pose of RightHand and 20 more"; I at 1.2 s and O at 2.4 s showed "1.20 to 2.40 s ×"; Ctrl+C then took the motion, named by the set; Ctrl+V there said paste goes on a made clip's timeline. In the made tab: Ctrl+V at 0.5 s put an animation block of the game clip on a new track (from 1.2, 1.2 s long, 21 bones) and the timeline read that clip; a pose of the left hand copied at 2 s and pasted at 3 s made a move 3 to 4 s with blends 2.75 to 3 and 4 to 4.25; pasted at 6.2 s on the 6.533 s clip, the move and its blend were cut to end at 6.533; a click on a block after choosing bones made Ctrl+C copy the block, and Ctrl+V pasted it at the time marker. No page error.
- Type checks and the build.

**By hand** (no game needed): F5 with **Run REDcode**, AnimProbeD open, a made clip on a man's or woman's body in its tab (`hands_vw` or `wave_v`) with its timeline. A game clip in another tab: `base\animations\ui\photomode\photomode__male__action.anims`, `action_hook_punch` (Game Assets, or the timeline's game clip search and its open button).

| Step | Do | Expected |
|---|---|---|
| CP1 | In the game clip's tab: **Bones** tab, click **RightHand**, **Children**, then Ctrl+C | The status line: "Copied: a pose of RightHand and 20 more, at … s, from action_hook_punch" |
| CP2 | In the made clip's tab: put the time marker at 1 s, click the 3D view, Ctrl+V | A move on a new track from 1 s to 2 s with a short blend on either side; the right hand closes into the fist there and opens again after. The status line names the pose and no missing bones (on V's skeleton: none either, by name) |
| CP3 | Drag the move's right edge to 3 s | The fist holds to 3 s |
| CP4 | Back in the game clip's tab: put the time marker near the start, press **I**; near the end, **O** | A cyan chip in the transport, "a to b s ×", and the status line says what the range does |
| CP5 | With the hand still chosen, Ctrl+C | "Copied: the motion of RightHand and 20 more, a to b s, from action_hook_punch" |
| CP6 | In the made clip's tab, the time marker at 3.5 s, Ctrl+V | An animation block of `action_hook_punch` on a new track at 3.5 s, as long as the range, on the hand only; the hand moves as in the game clip there, the rest of the body as before |
| CP7 | In the made clip's tab: click the pasted move (CP2) on the timeline, Ctrl+C; move the time marker, Ctrl+V | "Copied: the move …"; the same move again at the time marker, on a free track (a block is taken because it was clicked last, though bones are chosen) |
| CP8 | Shift+drag along the made clip's ruler | A cyan band on the ruler and the chip in the transport; a click on the chip clears both |
| CP9 | **Apply** | The clip rebuilds with the pasted blocks; Ctrl+Z on the timeline undoes a paste before Apply |

**CP1 to CP9 by script, 2026-12-04** (EDGEweb's session, eb80c2a, REDbridge 0.21.0, no key, no game, a fresh copy of AnimProbeD with the made clip `man_stands_relaxed_crosses`, 4.97 s, since it has no `hands_vw` or `wave_v`; the game clip `action_hook_punch`). Nothing marked passed. **All nine as expected**, with four findings:
- CP1 to CP3: "21 chosen"; the pose copied at 0.00 s and pasted at 1.00 s as a move 1.00 to 2.00 s with blends 0.75 to 1.00 and 2.00 to 2.25; the right fingers curled with the track on, open with it off; the right edge dragged to 3 s held the hand to 3 s.
- CP4 to CP6: the range chip said "0.00 to 0.03 s ×", the motion copied and pasted as a 0.03 s block at 3.5 s on the hand only.
- CP7: the move copied with LeftHand chosen (the click on the block was last), pasted at 3.90 s on a free track.
- CP8: Shift+drag drew the band 0.53 to 1.53 s and the chip; a click on the chip cleared both. CP9: Ctrl+Z and Ctrl+Y on the last paste; Apply rebuilt the clip, 10 steps, no error.
- **Finding 1:** Ctrl+C straight after a click on the **Bones** tab did nothing (a click in the 3D view first made it work). Fixed: a click on a side tab gives its pane the keyboard.
- **Finding 2:** a pasted block could lengthen the clip: the 2 s move pasted at 3.90 s ran to 5.90 s, the clip grew from 4.97 s with three jumps. A pasted pose stayed inside; a block did not. Fixed: a pasted block or motion stays inside the clip too, cut to end with it (a move's keys past the cut left out), and the status says so: drag the end marker (▼) later, then the block's edge, for the rest.
- **Finding 3:** every clip in `photomode__male__action.anims` is one frame (0.03 s), so the range could not be tested. CP4 to CP6 now use a longer clip (below).
- **Finding 4:** the range chip was near white on a dark border, only the ruler's band cyan. Fixed: the chip is cyan, as the band.

Fixed the same day: type check, build and anim-core's `check:timeline` (41 of 41) pass. Retests, on the same set-up, with the game clip `base\animations\npc\generic_characters\male_average\interactive_scene\generic_male_average__stand__2h_fists__01.anims`, `stand__2h_fists__01` (6.53 s, `man_base.rig`):

| # | Retest | Expected |
|---|---|---|
| CP-R1 | In the game clip's tab: click the **Bones** side tab, **RightHand**, **Children**; click the **Bones** tab again, then Ctrl+C at once | "Copied: a pose of RightHand and 20 more, …" with no click in the view first |
| CP-R2 | CP4 to CP6 on `stand__2h_fists__01`: I at 1.2 s, O at 2.4 s, Ctrl+C; in the made clip's tab, the time marker at 1 s, Ctrl+V | The chip "1.20 to 2.40 s ×" in cyan with a cyan border; "Copied: the motion of RightHand and 20 more, 1.20 to 2.40 s, …"; a 1.20 s block on the hand at 1 s, the hand moving as in the game clip there |
| CP-R3 | CP7 again: copy the 2 s pasted move, paste it at 3.90 s on the 4.97 s clip | The move ends at 4.97 s; the clip stays 4.97 s with no new jump; the status ends "Cut to 1.07 s to end with the clip: drag the end marker (▼) later, then the block's edge, for the rest." |
| CP-R4 | The motion of CP-R2 pasted at 4.5 s | Cut to 0.47 s, the clip still 4.97 s, the status says it was cut |

**CP-R1 to CP-R4 by script, night of 2026-12-04** (EDGEweb's session, c403e56, a fresh copy of AnimProbeD, no game, no key): **all four pass.**
- CP-R1: Ctrl+C straight after the Bones tab copied "a pose of RightHand and 20 more, at 4.42 s, from stand__2h_fists__01", with no click in the view.
- CP-R2: the chip "1.20 to 2.40 s ×" is cyan: text and 1 px border rgb(25, 243, 255), background at 0.12. The motion was copied and pasted at 1 s as a block 1.00 to 2.20 s, from 1.20 s, on the 21 bones.
- CP-R3: the clip's own 2 s move pasted at 3.90 s ran 3.90 to 4.97 s, and the status ended "Cut to 1.07 s to end with the clip: …". The clip stayed 4.97 s, and the jumps stayed at 2.
- CP-R4: the motion pasted at 4.5 s was cut to 0.47 s (4.50 to 4.97 s), and the clip stayed 4.97 s. The block made one more jump (3), which is a block's own start: as meant.

CP4 to CP6 ran as CP-R2 on the longer clip. **Every step as expected by script.** Left for the owner: whether the hand moves as in the game clip (CP2, CP6, CP-R2), which a script reads only as the block's fields.

**CP6 and CP-R2's look is covered by W7 (the owner, 2026-12-15):** the same copy of chosen bones' motion over a range, from a workspot's clip (RightArm and its children) into `phone_walk_v`, and it worked. **CP2 passes (the owner, 2026-12-16)**, so copy and paste across clips passes.

**Seen by the owner on the way, 2026-12-16:** on `action_hook_punch`, **Children** on the right hand showed a yellow dot far from the body. It was `WeaponRight`, the slot for a held weapon, drawn where the clip has it: 1.9 m from the hand. Six of that file's 72 clips park the slot away from the hand, one by 7 m. Motion copied with it would carry a held item off there.
- **Changed the same day:** Children, Grow and Shrink leave a weapon slot out while the clip keeps it more than 25 cm from its hand, and Children says so under the view. Ctrl+click in the list still adds it.
- **Checked** in Chrome on that file: 20 chosen on `action_hook_punch`, no stray dot, with the note; 21 after Ctrl+click on `WeaponRight`; Grow 21 and Shrink back to 20; 21 on `action_walk`, whose slot is in the hand.

**Not built:** Save as hand pose, and the MCP `pose` step (TL10's last part). On hold (the owner agreed, 2026-12-05, decision 17): the phone scene does not need them.

## Phone probe (the phone scene)

Made 2026-12-05 for the [phone scene](design/animation-timeline.html#the-phone-scene-the-owner-2026-12-02): two ways to a first person V looking at a phone in her hand, tried side by side in the game, before TL9 and TL8 are designed. The project is `e:\Modding\Cyberpunk 2077\Projects\PhoneProbe` (not in this repo), packed as `PhoneProbe.archive` with two files, for a feminine V only.

| | Phone in the shard clip (P1) | The crowd's phone clip on V (P2) |
|---|---|---|
| What | V's own `mq061_00__stand__2h_on_sides__01__take_shard__01` (5.07 s, V's skeleton), its one event's item changed from `Items.crowd_shard_a` to `Items.crowd_cellphone` (`phone_on`, frame 37, `AttachmentSlots.WeaponRight`) | The crowd's `stand__2h_on_sides__01__wait_long__01` (woman, 32.17 s) fitted onto `player_woman_skeleton.rig` by anim-core's `fitFor`, as the made clip `phone_v`, with the crowd clip's two events added after the import (`phone_on` at frame 124, about 4.1 s, `phone_off` at 660, 22 s) |
| Where | `base\animations\player\interactive_scene\mq061_00_take_shard__player_female.anims`, **replacing the game's** (mq061 shows a phone too while it is in) | `phoneprobe\anims\phone_v\phone_v.anims`, a made clip with its record |
| Asks | Does an item event fire through `world.useWorkspot("player")`; does a phone sit in a grip shaped for a shard; is the shard clip's look down a start for TL9 | Does a retargeted NPC clip give the phone scene without making an animation |

**Found before the game:** in `phone_v`, V's first person camera **does not look down**: its two joints (`Torso_fppCamera_Aim_JNT`, `Torso_fppCamera_Target_JNT`) are among the 32 control bones anim-core holds (V's own clips keep them still), so they look 4.1° down from start to end while the head moves and drops 4 cm. REDnode's test of the same clip on the NPC rig never looked down either. Also found: a patch cannot add a handle to an array of handles (`cr2w.patch` with `{ Data: … }` or `{ HandleId, Data }` into `events.Data.events` fails in WolvenKit's JSON reader), so the events went in through the file's JSON and `cr2w.fromJson`. **`phone_v`'s events are lost if it is edited and applied in REDcode**: made clips write no events (TL8).

**By hand** (the owner, with the game, REDnode and the EDGEanim pack; a feminine V):

| Step | Do | Expected |
|---|---|---|
| PP1 | Open the folder `PhoneProbe` in REDcode, so the EDGEanim pack makes and plays clips there | The pack's window says "Clips go into REDcode's project PhoneProbe." |
| PP2 | In the game, EDGEanim: Character **V (woman's body)**, clip **phone_v**, **Play** | The pack packs and swaps PhoneProbe in. V stands, then her right arm brings a phone up at about 4 s; the phone goes at about 22 s. To see: does the phone show, does it sit in the hand, what does the view show (expected: it stays ahead, so the phone is low or out of view) |
| PP3 | **Stop**, then REDnode's **V phone test** app: the feminine body, "V's own: take a shard and look at it (mq061, V's skeleton)", **Play on V** | The view looks down at the hand as before, and at about 1.2 s a **phone** shows in it in place of the shard. If the shard still shows, the swap did not reach a set the game had already loaded: say so, and try again after Pack and Install and a restart |
| PP4 | After the test: close the game, or Uninstall if PhoneProbe was installed | mq061's shard is back |

**PP1 to PP4 pass (the owner, 2026-12-05): each as described.** So an item event fires through `world.useWorkspot("player")`, and a retargeted NPC clip plays on V with its phone. Neither clip is usable for EDGEmobile as it is. The owner's way forward: build the scene in EDGEanim, with the NPC clip's arm and hand pasted over a stretch of V's standing clip, the head and camera posed to look down, and the phone spawned in the right hand. That needs V's first person view and the phone in REDcode's animation view (TL9 and TL8).

## Camera probes (V looking down, and seen from behind)

Made 2026-12-05 ([design](design/animation-timeline.html#the-phone-scenes-plan-agreed-2026-12-05-after-the-phone-probe), decision 18). The owner's meaning of "a camera that can show V's body": in a made clip played in first person, the view animated to look down at V's own body (chest, legs, feet), as the player can already do while controlling V. Does the game still draw that body during a workspot? Two made clips in the PhoneProbe project (`e:\Modding\Cyberpunk 2077\Projects\PhoneProbe`, feminine V), both V's own `stand__2h_on_sides__01__show_chip_pass_badge_thin_item__01` (4.83 s, a hand shows a chip) fitted onto V's skeleton, changing only `Torso_fppCamera_Control_GRP`, the parent of both camera joints:
- `cam_down_v`: turned down and back. Read back before the game: the view looks 4.1° down at the start, 69.1° down at 2.5 s, 4.1° at the end (ahead to 0.5 s, down by 1.5 s, held, up over the last second).
- `cam_back_v` (optional, from the first reading of the ask): moved 2 m behind and 0.3 m up. Read back: the view sits 1.8 m behind the head and 0.3 m above it, looking the way V faces.

**By hand** (the owner, with the game, REDnode and the EDGEanim pack; a feminine V; PhoneProbe open in REDcode as for PP1):

| Step | Do | Expected (unknown: this is the question) |
|---|---|---|
| CD1 | EDGEanim: Character **V (woman's body)**, clip **cam_down_v**, **Play** | The view tilts down at V's body after half a second and comes back up. Say what shows when it is down: V's chest, legs and feet as while controlling V, only the arms, or nothing |
| CD2 | Turn the mouse while it plays | Whether the player's look still turns the view |
| CB1 | (Optional) clip **cam_back_v**, **Play** | The view jumps back behind V. Say what shows: V's whole body, a body without a head, only arms, or nothing |
| CB2 | **Stop** | The view goes back to first person as before |

**Seen before (the owner, 2026-12-05):** EDGEbuilder's free camera shows V's body during a workspot; V's head could not be moved in one, so the first person view down at the body was never seen. The owner expects it to draw.

**CD1 passes (the owner, 2026-12-05):** with `cam_down_v` playing, V looks down and sees her body during the workspot. So a clip's camera keys alone give the first person look down at V's body: PS2 and PS4 rest on it. Not reported yet: CD2 (the mouse while it plays); CB1 and CB2 are optional.

**CD2, CB1 and CB2 answered (the owner, 2026-12-21, after the game folder's repair; with that the test is done):**
- **CD2:** while `cam_down_v` plays, the mouse does not turn the view. A clip with camera keys holds the player's look for as long as it plays, which the owner expected.
- **CB1:** with `cam_back_v`, the view goes behind V and shows **a body without a head**: in first person the game draws V's first person body, which has no head. A clip can move the camera out of V's head, but a view from outside V needs V's head drawn, as the pair's Action Camera does (a camera of its own, not V's view moved).
- **CB2:** Stop puts the view back in first person as before.
- PhoneProbe.archive, which this test used, is still in `archive\pc\mod`: take it out when the owner says.

## Workspots in the animation view (PS0)

Built 2026-12-05 ([design](design/animation-timeline.html#the-phone-scenes-plan-agreed-2026-12-05-after-the-phone-probe), PS0): `src/workspot.ts` (the entry tree and the sets per rig from the workspot's JSON, the walk as the game plays it, the bodies, `loadWorkspot` with V's clips fitted by anim-core's `fitFor` as they load, the workspot index and its search), `workspotPayload` and `findWorkspots` in `src/cr2wEditor.ts`, the workspot part of `webview/animViewer.ts` (the tree in place of the list, the body picker, **Play Through**), **REDcode: Find Workspots...**.

**Checks, passed 2026-12-05:**
- `npm test`, 101 of 101, with a new one: a made-up workspot read into its tree (13 rows, placeholders and None read as nothing, a sequence shown by its idle), its sets per rig, the walk (the standing entry, its idle, each clip back to the idle, the exit from that idle; reactions and turns left out), the bodies (V's woman's body first), the search (a word in the path before one only in a clip's name; without the index, paths alone), and the index built, kept and cancelled.
- Against REDbridge (scratch scripts): `generic__stand_ground_cellphone__check_phone__01.workspot` read into 46 rows, 35 clips, 3 rigs; on V's woman's body all 35 found, none missing, loaded in 23 s the first time; the first clip fitted to V in 6.6 s, later ones in 0.1 to 0.2 s. Reading 50 workspots took 44 ms each: all 3,927 about 3 minutes.
- In Chrome, the built viewer mounted on that workspot with a real REDbridge behind it: the body picker (V's woman's body, V's man's body, man_base, man_big, woman_base), the 46-row tree, V's female body playing the NPC's two-handed phone clips; **Play Through** went 1, 2, 3 of 17 (the entry to the phone, its idle, the tap) with Loop off; woman_base loaded on the base female body (about 40 s the first time, exporting its sets). No page error.
- Type checks and the build. Not run in VS Code.

**By hand** (no game needed: F5 with **Run REDcode**):

| Step | Do | Expected |
|---|---|---|
| W1 | Command palette: **REDcode: Find Workspots...**, type `cellphone` | Workspots with cellphone in their path, the first line **Read Clip Names** |
| W2 | Pick `generic__stand_ground_cellphone__check_phone__01` | It opens on the animation view (half a minute the first time) on **V (woman's body)**, its entries as a tree on the right, playing the entry into the phone |
| W3 | **Play Through** | The status line counts 1 of 17, 2 of 17 and on: V brings a phone up in both hands, plays with it, scratches her nose, and puts it away |
| W4 | Click a row (a **Clip** under **Random**) | That clip plays alone and Play Through stops |
| W5 | The picker: **woman_base** | The view is built again on the base female body, the same tree |
| W6 | Find Workspots again, **Read Clip Names** | A notification counts the workspots (about 3 minutes); then the search finds by clip names too, naming the clip under each result (try `scratch nose`) |
| W7 | With a made clip for V open in another tab: in the workspot, click a clip, chosen bones, I and O, Ctrl+C; paste into the made clip | The motion pastes as a block of that clip's own `.anims`, as from a game clip |

**W1 to W7 by script, night of 2026-12-05** (EDGEweb's session, 6cfae3e, REDbridge 0.23.0): **all as expected,** with three notes. Nothing was marked passed.
- W1: `cellphone` found 31 of 3,927 workspots. **Read Clip Names** is the first line only while the box is empty.
- W2: the workspot opened on V's woman's body with a 46-row tree, playing the entry into the phone (2.53 s).
- W3: the status went from "Play Through: 1 of 17" to "17 of 17", then "Play Through: the end", and Loop went off.
- W4: `shuffle__01` played alone. **Note:** the status line kept "Play Through: 2 of 17". Fixed 2026-12-06: it now says the clip plays alone.
- W5: woman_base was built again in about 20 s, with the same 46 rows.
- W6: about 15 s, not 3 minutes. `scratch nose` gave 28 results, each naming its clips. **Note:** one row read "1 clips". Fixed.
- W7: copied RightForeArm from 0.28 to 1.82 s and pasted it as a block of `generic_female_average__stand__2h_phone__03.anims` on a new track. **Note:** its tooltip said "on 1 bones". Fixed.

**W1 to W7 pass (the owner, 2026-12-15).** W7's step was too short to follow; with the bones, the range and the paste spelled out (RightArm and Children, I and O, Ctrl+C, then Ctrl+V in `phone_walk_v`) it worked.

**A sign of work while it loads (the owner, the same day):** "Finding the workspot's clips in its sets" stood still for up to half a minute. The waiting note of every 3D view now has a spinner, a moving bar and the seconds so far (`waitNote` in `media/cr2w/editor.js`), and a workspot's names its step: the sets read one by one, V's skeleton or the export, the body. A clip being read says so beside a spinner. Checked: the note pictured in Chrome with the editor's own CSS and code; the sets read one by one give the same clips as one call, as fast, on `generic__stand_ground_cellphone__check_phone__01`'s three rigs; the unit checks (103). **W8, not run:** open a workspot not opened before (Find Workspots): the spinner turns, the bar moves, the step and the seconds change until the view is up. **W8 passes, EDGEweb by script, 2026-12-15:** the steps as written, 1 s to 15 s counted, the spinner and bar moving throughout, then the 46-row tree on V's woman's body. The tab's note was up within about a second of the pick, in a fresh profile too. (A first report of 9 s with nothing on screen was the script's own clock, corrected the same night; a notification built for it was taken out again.)

## Make for V (PS1)

Built 2026-12-05 ([design](design/animation-timeline.html#the-phone-scenes-plan-agreed-2026-12-05-after-the-phone-probe), PS1, the owner's option 1: one clip joined in REDcode): anim-core's `makeFromGame` (the first piece fitted onto V's skeleton is the clip as made; each piece an animation block of its game clip on track 0, back to back, a 0.4 s blend from each join on track 1, applied at once), the make's `game` action in `src/animMake.ts`, `animsMakeForV` in `src/cr2wEditor.ts`, the **Make for V** button in the animation view (a workspot: the walk, each idle cut to 2 s, or the clip shown; a game clip on man_base, woman_base or V's skeleton: that clip). Found and fixed on the way: a blend over a cut between two blocks did nothing (its starting offset was measured against the frame before the cut, so it was zero); measured against the first frame after a cut when a lower track changes blocks there, unchanged over continuous motion.

**Checks, passed 2026-12-05:**
- anim-core's `npm run check:timeline`, 45 of 45, with four new: two blocks back to back jump at the join; a blend from the join on takes the jump away; its first frame stays near the pose before the join (0.79°); after it the second clip plays as it is (0.0000°). The 41 before pass unchanged.
- Against REDbridge, into the PhoneProbe project as `phone_ws_v` for V's woman's body: the check-phone workspot's entry into the phone, its idle cut to 1.5 s, the tap, the idle, the exit: 12.17 s, nine blocks, made in 11 s (2 s once cached). Before the fix the timeline reported the pose jumping at 4.03 s and 8.60 s (the idle's cut ends); after it, none.
- `npm test` 101 of 101, type checks and the build. Not run in VS Code; the button's pickers are VS Code's.

**By hand** (F5 with **Run REDcode**, a project open, such as PhoneProbe; for G1 the game, REDnode and the EDGEanim pack):

| Step | Do | Expected |
|---|---|---|
| V1 | Find Workspots, open `generic__stand_ground_cellphone__check_phone__01` on V's woman's body, **Make for V**, **The walk**, name `phone_walk_v` | A notification while it is made (seconds, longer the first time), then `phone_walk_v` opens in its own tab with its timeline: the game clips as blocks on Game clips, a blend at each join on Joins |
| V2 | Play it | V brings the phone up in both hands, taps, scratches her nose and so on, and puts it away, with no jump where the clips meet |
| V3 | Trim: drag the end marker or remove blocks you do not want, **Apply** | The clip rebuilds shorter |
| V4 | In the workspot, click one clip, **Make for V**, **This clip** | A clip of that one game clip for V |
| V5 | Open V's own `base\animations\player\interactive_scene\player_female__stand__2h_on_sides.anims` (Game Assets or Search Game Files), **Make for V** on a clip | A clip for V from V's own clip, ready to paste an NPC's arm onto (CP4 to CP6's range and paste) |
| V6 | On a vehicle's or a prop's `.anims`, such as `q113_03a_haru_kasai_drive__chevalier_thrax.anims` (a car; its skeleton stands still, see below) | No **Make for V** button |
| G1 | In the game, EDGEanim: **V (woman's body)**, the clip made in V1, **Play** | V plays the walk in first person: the arms bring the phone up into view (the view itself stays level until PS4) |

**V1 and V2 run (the owner, 2026-12-05):** the walk was made and played. Four things raised, all built the same day:
- The blocks' names ran over each other (17 clips back to back). Now each name stays inside its block and shortens to fit (the whole name, then the clip's last parts after `__`), and the tooltip has it all.
- A step clicked in the Edit tab did not select its block on the timeline, or the other way. Now it does both ways, and other blocks of the same clip get a dashed outline.
- A long walk needs going block by block: **|◂** and **▸|** (`[` and `]`) to the block edges, **Play Block** (`B`) to loop the selected block (another block selected: that one).
- A tooltip on a block: its clip, set, track, times, the stretch it plays, how many blocks play the same clip.

Checked in Chrome on `phone_ws_v` (the made clip's view with its timeline, anim-core against the real REDbridge, Apply left out): the names fit; Edit step 2 selected the first idle on the timeline and outlined the second; Play Block looped 2.53 s to 4.03 s twelve samples running, Stop Block stopped it; ▸| went 3.35 → 4.03 → 7.10 s, |◂ back to 4.03 s; a click on the tap block marked Edit step 4; the tooltip named the second idle, its set, 7.10 to 8.60 s and "2 blocks play this clip". Not run in VS Code.

| Retest | Do | Expected |
|---|---|---|
| V-R1 | Open the walk made in V1 | Each block's name inside it, shortened where the block is short, none over another |
| V-R2 | Click an idle step in the Edit tab, then a block on the timeline | The step's block selected on the timeline (the other uses of its clip dashed); the clicked block's step marked in the Edit tab |
| V-R3 | Select a block, **Play Block**; select another block; **Stop Block** | The first loops alone, then the second, then it stops |
| V-R4 | `]` and `[` with the timeline in focus | The time marker from block edge to block edge |
| V-R5 | Hover a block | Its clip, set, track, times and stretch |

**Trim and Duplicate Track** (the owner asked, 2026-12-05; built the same day): a track's right-click menu has **Trim Left** and **Trim Right** at the time marker (that track; a block under the marker is cut there, an animation block's second part keeping its frames), **Trim Left, All Tracks** and **Trim Right, All Tracks** (Trim Right on every track also brings the end marker to the time marker), and **Duplicate Track** (a copy of the track and its blocks just above it, turned off, named "… (copy)"). After a Trim Left the bar asks **Move to Start** or **Leave It**; Move to Start moves what is left on the trimmed tracks earlier by the time trimmed (a second Undo step). Found and fixed in the check: the question was wiped by the Edit tab's redraw straight after the trim; it now stays in the bar until answered or the next change. Checked in Chrome on `phone_ws_v` (the page only, nothing applied): Trim Left on Game clips at 5.50 s cut the tap to 5.50 s and left Joins as it was; Trim Left, All Tracks at 5.50 s, then Move to Start, put the tap at 0.00 to 1.60 s and everything after it 5.50 s earlier; Trim Right on Game clips at 3.00 s cut the idle at 3.00 s and took the exit out, Joins untouched; Duplicate Track put "Game clips (copy)" above it, off, with the same two blocks.

| Retest | Do | Expected |
|---|---|---|
| T-R1 | The time marker inside a block, right-click its track, **Trim Left (before …)** | Everything on that track before the marker goes, the block cut at the marker; other tracks as they were; the bar asks Move to Start |
| T-R2 | **Move to Start** | What is left on the track starts at 0 s; Ctrl+Z puts it back where it was, a second Ctrl+Z undoes the trim |
| T-R3 | **Trim Right, All Tracks** | Everything after the marker goes on every track, and the clip ends at the marker |
| T-R4 | **Duplicate Track**, cut the original, then tick the copy's box | The copy above it, off, keeps the uncut blocks; ticked, it plays over the original |
| T-R5 | **Apply** | The clip rebuilds as the timeline shows it |

**Loop and Repeat on a clip** (the owner asked, 2026-12-05: a phone pulled out, then looked at while it lasts; an idle three times before walking on; built the same day). **Loop** on one animation block: REDcode plays up to its end, then it again and again, and what comes after it is dimmed. Apply cuts the clip at its end and writes the block as `<name>_loop` in the same `.anims`. The record keeps `anim.loopFrom` and `anim.loopClip`, and the EDGEanim pack's workspot writes the clip not looping, then its loop. **Repeat** n: the block spans n passes, written into the clip, and what starts at or after its end on every track moves along. Dragging a repeated block's right edge sets n; its left edge stays. Split and Trim cut only the pass under the marker. A looping clip takes no Repeat. A made clip's tab opens on the clip itself, not on its `_loop` (which comes first in the set).

**Checks, passed 2026-12-05:**
- Blend back (built after the owner's L1): anim-core's `check:timeline` 51 of 51, three new (the looping clip's last frame is its first frame's pose, 0.0000°; before the blend back it plays as it is; without one its end stays its own); in Chrome, 0.4 s set on `phone_loop_v`'s idle drew the hatched end inside it.
- anim-core's `check:timeline`, 48 of 48, with three new: each of three passes plays the same stretch (0.0000°); the last frame is the last pass's last frame (0.0000°); after the passes the base plays again.
- Against REDbridge, into PhoneProbe as `phone_loop_v` (the pull-out, the idle marked loop, then the walk-off): 10.9 s without the loop. With it, the clip is cut at 7.33 s (the walk-off left out), and the set holds `phone_loop_v` (7.33 s) and `phone_loop_v_loop` (4.80 s, the idle).
- In Chrome on `phone_loop_v` (the page only): played from 6.90 s, it reached 7.1 s and jumped back to 2.53 s, then went on round. Repeat 2 on the pull-out made it 0 to 5.07 s with a pass line, and moved the idle, its blend and the walk-off 2.53 s later, with no overlap.

| Step | Do | Expected |
|---|---|---|
| L1 (passed, the owner, 2026-12-05) | On a made clip for V with the pull-out and the phone idle: select the idle, **Loop** (or right-click it, **Loop This Clip**) | ↻ on the idle, its stretch marked on the ruler, anything after it dimmed |
| L2 | Play from the start | The pull-out once, then the idle again and again |
| L3 | **Apply** | The clip rebuilds; its Animations tab lists the clip and `<name>_loop` |
| L4 | Another clip: **Repeat** 3 on a block, then drag its right edge | ×3 on it, two pass lines; what came after it 2 passes later; the drag changes the count by whole passes |
| L5 | **Look:** a short recording over two turns of the loop: "It goes round with no jump or snap where the end meets the start. Right?" (Raised by the owner's L1, 2026-12-05: a blend added after the looping clip blended into the rest pose, since nothing comes after it.) On the looping clip: **Blend back** (0.4 s when Loop is turned on; type a value on a clip looped before this change) | Its last 0.4 s hatched inside its end; played, it goes round with no jump. A blend after it stays in the dimmed part and does nothing |
| G2 | In the game, EDGEanim (rebuilt and installed): play the looping clip on V | The pull-out once, then the idle on and on (REDnode's writer plays a clip that does not loop once, then the next: unverified in the game). If it stops or loops the whole clip instead, say so: the pack then jumps to the loop when the clip ends |

**L5, 2026-12-07:**
- **The owner on EDGEweb's results page:** "All the frames are the same image, so I will need to check this myself." No answer yet.
- **Why the frames looked the same:** the phone idle `stand__2h_phone__03` hardly moves, a median 0.3 mm per frame. So the seam was measured instead (scratch `loop-seam.mjs`, the game's set exported through REDbridge):
  - The owner's `phone_loop_v` has no Blend back on its loop. Its seam jumps 3.1 mm on the phone's slot and 2.1 mm on the head, against at most 1.2 mm between two frames anywhere else in the loop.
- **Found:** on a copy with Blend back 0.4 s, the seam was still 3.1 mm. The blend ended a frame early (on the block's end frame minus one), while the applied loop `<name>_loop` runs from its start to its end frame inclusive. So the loop's last frame was never blended, and the jump moved there.
- **Fixed the same day:** the blend now ends on the block's end frame, so the loop's last frame is its first. On the copy, the seam is now 0.0 mm on every joint measured, and no step in the loop is larger than the idle's own (1.2 mm). `check:timeline` passes (its blend back check moved to the end frame), as do `check:events` and the unit checks (102). The clip before the loop now also ends on the loop's first pose.
- **For the owner:** turn on **Blend back** on `phone_loop_v`'s looping block (0.4 s), **Apply**, then watch it go round in REDcode, or in the game on V. **L5 passes (the owner, 2026-12-15).**

**The owner's run, 2026-12-16: V-R1 to V-R5, T-R1 to T-R5 (V3 with them), V4 to V6 and L2 to L4 pass, then G1 and G2 in the game. Make for V passes.**
- **Raised on V6:** the car's skeleton stood still while the timeline played. That is what the file holds: none of its five clips moves a bone. Three hold one pose, and the two `arriving_estate` ones (gate and square) only carry the whole car, which shows with **Root motion** on. The step called it "a car's doors", which was wrong: `standard_doors` is the car's body type.
- **A vehicle whose parts do move:** `base\animations\quest\main_quests\part1\q113\q113_04_hanako_estate\vehicles\q113_04_hanako_estate__av_rayfield_excalibur.anims`, an AV's doors, hinges and steps.
- **Added the same day:** picking a clip that moves no bones now says why under the view. Checked by script with the page's own test on both files (the car's five clips still with Root motion off, the two arrivals moving with it on, the AV's two moving either way); not run in VS Code.

**V3 to V6, V-R1 to V-R5, T-R1 to T-R5 and L2 to L5 by script, night of 2026-12-05** (EDGEweb's session, 6cfae3e, REDbridge 0.23.0, a copy of PhoneProbe that left the original untouched). **All as expected but T-R2 and T-R4,** with two notes. Nothing was marked passed: the looks, such as whether a loop jumps, are the owner's.

Make for V:
- V3: a block was removed, then Apply rebuilt the clip from its steps.
- V4: **This clip** on scratch_nose made `nose_v_1205` (1.87 s) in under 4 s, in its own tab.
- V5: V's own `knock_door` made `knock_v_1205` (3.33 s), asking only for a name.
- V6: there is no Make for V on a vehicle's or a prop's `.anims`.

Retests:
- V-R1 to V-R5 as expected. **Note** on V-R1: a new 56.17 s walk opened zoomed out to about 100 s.
- T-R1, T-R3 and T-R5 as expected. Apply took about 1 s, and the `.anims` went from 250,776 to 118,984 bytes.
- **T-R2 differs:** Move to Start worked, but Ctrl+Z straight after it did nothing until the timeline was clicked.
- **T-R4 fault:** in a 1920×1032 window the track's menu ran 421 px from y 728 in a 909 px view. Everything from Duplicate Track down was off the bottom. Duplicate Track itself, pressed by a script call, was as expected.

Loop and Repeat:
- L2: the clip played to about 7.3 s, then went round from 2.6 s.
- L3: the set listed `phone_loop_v` (7.33 s) and `phone_loop_v_loop` (4.80 s).
- L4: Repeat showed ×3 with two pass lines, and a drag gave ×2, then ×3. **Note:** the view did not fit the clip again when it grew.
- L5: Blend back read 0. Typed 0.4, it drew the hatched end, and Repeat was greyed on the looping block.

Fixed 2026-12-06. Checked in Chrome on `phone_ws_v` with a 1409×808 window: the menu sat from 417 to 804 px, with Remove Track last, all in view. After Move to Start the focus was on the timeline, the first Ctrl+Z undid the move and the second the trim, back to "As applied". Type check, build and unit checks (101) also pass.
- **T-R2:** after any button on the timeline's bar, the focus goes back to the timeline, unless the button put it in a field.
- **T-R4:** the track's menu is moved up or left to stay in the window, and scrolls when it is taller than the window.
- **Fit:** until the time is zoomed or scrolled by hand, the timeline fits again when its panel is resized and when the clip grows past the view (V-R1 and L4). **Fit** hands it back.
- The words "1 clips" and "1 bones" are fixed, and so is W4's status line.

| Retest | Do | Expected |
|---|---|---|
| T-R6 | T-R1 then **Move to Start** with the mouse; Ctrl+Z twice with no click between | The first undoes the move, the second the trim |
| T-R7 | In a window about 1920×1032, right-click a track low in the timeline | The whole menu shows, down to Remove Track, each item clickable |
| V-R6 | Make a new 17-clip walk (V1), and play it in its tab | The timeline fits the whole clip when it opens. After Ctrl+wheel it stays as zoomed until **Fit** |
| L6 | Repeat 3 on a block near the end | The view grows to show the whole clip |

**T-R6, T-R7, V-R6, L6 and W4 again, by script on the night of 2026-12-05** (EDGEweb's session, ed716a8, a fresh copy of PhoneProbe, 1920×1032): **all as expected.**
- **T-R6:** Move to Start by a real click left the focus on the timeline. Ctrl+Z, then Ctrl+Z again, gave 5.63 to 7.10 s and then "As applied", with no click between.
- **T-R7:** the menu sat from 484 to 905 px, 17 items, and Remove Track was clickable by a real click.
- **V-R6:** the new 56.17 s walk opened at 0 to 60 s. After Ctrl+wheel it stayed zoomed, and Fit gave 0 to 60 s.
- **L6:** Repeat 3 on the last block took the ruler from 13 s to 20 s.
- **W4:** "Plays … alone", and the rows read "1 clip".

**Seen on the way, fixed 2026-12-06** (retests T-R8 and T-R9 under Eyes (PS2)):
- After a track menu item, the focus was on the page, so Ctrl+Z did nothing until the timeline was clicked.
- Escape did not close the menu, and a right-click on the menu showed VS Code's Cut, Copy and Paste.

## Eyes (PS2)

Built 2026-12-06 ([design](design/animation-timeline.html#the-phone-scenes-plan-agreed-2026-12-05-after-the-phone-probe), PS2's first view). **Eyes** in the animation view's bar shows a clip for V from V's first person camera (the camera joints `Torso_fppCamera_Aim_JNT` towards `Torso_fppCamera_Target_JNT`), with the head hidden and the body below. A field of view box sits beside it (80° to start).

**Checks:**
- In Chrome on `phone_ws_v` (the harness over the real REDbridge 0.23.0), the camera stood at 1.60 m, at the head, looking ahead and 4° down. At 80° the view showed nothing of the body: the hands hold the phone about 53° below. At 120° the hands and phone showed at the bottom, with the floor. Orbit came back to where it was.
- The webview type check, the build and the unit checks (101) pass.

Not run in VS Code.

**Shot** was built the same day: a camera of the modder's own, keyed on the timeline's **Shot camera** lane by **Key Shot** in Orbit, for watching only. Checked in Chrome on `phone_ws_v`: two keys, at 0 s and 10.10 s with the camera orbited between them, showed on the lane, and the Edit tab listed "Shot camera, 2 keys". The Shot view moved from the first key's camera to the second as the marker went 0, 5 and 11 s, and Key Shot hid in Shot. anim-core's `check:timeline` passes 53 of 53, with two new: a Shot step changes no frame, and it counts as a timeline step.

By hand (F5 with **Run REDcode**, a project with a clip for V, such as a copy of PhoneProbe):

| Step | Do | Expected |
|---|---|---|
| E1 | Open `phone_ws_v` (or any clip for V). In the bar, the picker beside the rig's name | **Orbit** and **Eyes**. On a clip that is not on V's skeleton (a woman_base clip), no picker |
| E2 | **Eyes**, play | The view moves with V's camera: level, so the phone held at the chest is out of view at 80°. No head or hair in front of the camera. Frame is greyed, and dragging does not orbit |
| E3 | Field of view 120 | The hands and the phone come into the bottom of the view, with the floor |
| E4 | **Orbit** | The orbit camera is back where it was, and dragging orbits again |
| E5 | In Eyes, change something on the timeline and **Apply** | The view comes back in Eyes, at the same field of view |
| S1 | Orbit, the time marker at 0, **Key Shot**. Orbit round to another side, the marker near the end, **Key Shot** | A **Shot camera** lane under the tracks with two diamonds. The Edit tab lists "Shot camera, 2 keys (for watching only)" |
| S2 | The picker: **Shot**, play | The view moves from the first key's camera to the second as the clip plays, easing at both ends. Key Shot is hidden |
| S3 | Drag a diamond in time; click one and press Delete; Ctrl+Z | The view follows the moved key. The key goes, then comes back |
| S4 | **Apply**, then reopen the clip's tab | The clip is unchanged by the keys, and the keys are still on the lane |
| S5 | Right-click the lane, **Remove the Shot Camera** | The lane and its step go; Undo brings them back |

Retests from EDGEweb's retest night (2026-12-05), built 2026-12-06 and checked in Chrome: Escape closed the menu with the focus on the timeline, and after Duplicate Track the focus was on the timeline.
- **T-R8:** right-click a track, **Duplicate Track**, then Ctrl+Z with no click between. Expected: the copy goes.
- **T-R9:** right-click a track, then Escape. Expected: the menu closes. A right-click on an open menu shows no Cut, Copy and Paste menu over it.

**T-R8, T-R9, E1 to E5 and S1 to S5 by script, night of 2026-12-05** (EDGEweb's session, f7edbda, REDbridge 0.23.0, a fresh copy of PhoneProbe, `phone_ws_v`, 1920×1032): **all as expected in what can be measured.** Nothing was marked passed, and the looks are the owner's.
- **T-R8:** Ctrl+Z after Duplicate Track undid it, with no click between. **T-R9:** Escape closed the menu, and a right-click on it showed no page menu.
- **E1:** the picker has Orbit, Eyes and Shot. On a woman_base clip there is no picker and no Key Shot.
- **E2:** at 80° the whole view is the background while playing, so no head or hair shows. Frame is off, and a drag changes nothing.
- **E3:** at 120° the bottom quarter changes (2.2 to 2.5% of pixels).
- **E4:** back in Orbit the picture matches the one before Eyes.
- **E5:** after Apply it is back in Eyes at 120°.
- **S1:** two keys, at 0 s and 11.50 s.
- **S2:** the view matches each key's picture at its time, and lies between them at 5.75 s.
- **S3:** the view followed a key dragged to 9.00 s, and Delete and Ctrl+Z worked.
- **S4:** Apply rewrote the `.anims` with the same size and SHA-256, and both keys were back after the tab was reopened.
- **S5:** Remove the Shot Camera and its Undo worked.

Seen on the way:
- The line under the view kept the last Key Shot's words after a key was moved, deleted or clicked. **Fixed 2026-12-06:** a click names the key ("Shot key 2 of 2, at 9.00 s: …"), a drag says where it went, and Delete says how many are left. Retest S6 (optional): click a key, drag it, delete it, and read the line each time.
- A reopened tab starts in Orbit at 80°. **Kept:** only a rebuild in the same tab (Apply) keeps the view.
- The picker offers Shot before any key exists. **Kept:** choosing it shows the empty lane and says how to add a key.

**E1 to E5 and S1 to S5 pass (the owner, 2026-12-06),** after EDGEweb's script run and its first looks dossier. So Eyes and Shot (PS2) have passed, looks included.

**Looks, for the owner's dossier** (asked of EDGEweb on 2026-12-06: a screenshot or a few frames for each, with its question, gathered on one page per run; the owner answers yes or no):

| Look | Picture | Question |
|---|---|---|
| L-E2 | Eyes at 80°, playing, two frames | V's own view: level, nothing of the head or hair in front, nothing odd at the edges. Right? |
| L-E3 | Eyes at 120°, the frame where the phone is held | The hands and phone at the bottom with the floor, the way V would see them looking ahead. Right? |
| L-E3b | Eyes at 120°, a frame where V looks down, if the clip has one | The phone fills the middle of the view and the head never shows. Right? |
| L-S2 | Shot, three frames: at the first key, midway, at the second | The camera moves smoothly from one key's view to the other, slow at both ends, with no jump. Right? |

## Props (PS3)

Built 2026-12-06 ([design](design/animation-timeline.html), PS3's Props lane as built). The timeline gets a **Props** lane of Equip and Unequip marks. They are written into the clip on Apply as the game's item events, and the 3D view hangs the item on its slot's bone between the marks.

**Checks (2026-12-06):**
- anim-core's `check:events` (`node scripts/check-events.mjs <REDbridge.exe> <game> <PhoneProbe>`) passes 14 of 14 against REDbridge 0.23.0. It reads `phone_v`'s two events, writes, rewrites and clears events on a copy of a set with its motion unchanged, and runs a real Apply (`editClip`) on a copy of the project: an Equip at frame 96, an Unequip at 270, and both marks kept in the record.
- `check:timeline` passes 55 of 55: a mark changes no frame.
- In Chrome on `phone_ws_v` (the harness over the real REDbridge; its item picker answered with the crowd's phone): Equip an Item at the Marker… made the lane and the mark, and the Edit tab listed it. The phone hung in V's hands at chest height after the mark, and showed at the bottom of the view in Eyes at 120°. A first try drew it at V's feet (a skinned copy bound to bones outside the view), fixed the same day.
- The type checks, the build and the unit checks (101) pass. Not run in VS Code: the item picker is VS Code's own list.

By hand (F5 with **Run REDcode**, a copy of PhoneProbe, `phone_ws_v`; steps P1 to P7 need no game):

| Step | Do | Expected |
|---|---|---|
| P1 | Put the time marker at about 1 s (the owner's `phone_ws_v` ends at about 3.7 s since 2026-12-06). Right-click a track, **Equip an Item at the Marker…**; type `cellphone`, pick `crowd_cellphone`; then the slot | The list fills as you type. The slot list has WeaponRight first ("the item's own"). A **Props** lane appears under the tracks with a flag at the marker, "crowd_cellphone › WeaponRight", and a bar to the end. The Edit tab lists "Equip crowd_cellphone on WeaponRight at …" |
| P2 | **Look:** play from the start | No phone before the mark; from the mark on the phone is in V's right hand and moves with it. Question: "The phone sits in the hand the way a held phone would (not floating, not through the fingers). Right?" (a picture at the mark and one a second later) |
| P3 | **Look:** Eyes at 120°, at a moment V holds the phone | The phone at the bottom of V's view. Question: "The phone shows where V's hands are, from V's own eyes. Right?" |
| P4 | Right-click the Props lane near 3.4 s (inside the clip), **Unequip WeaponRight Here (crowd_cellphone)** | A hollow flag there; the bar ends at it, and the phone is gone after it in the view |
| P5 | Click a flag, drag it in time, then Delete, then Ctrl+Z | The line under the view names the mark ("Equip crowd_cellphone on WeaponRight at 3.23 s: …"), then where it went, then that it was deleted; Ctrl+Z puts it back |
| P6 | Right-click the Equip flag, **Change the Item…**, pick `crowd_shard_a` | The flag's name changes and the phone is gone from the hand (the shard is about 2 × 5 cm and sits inside the fingers, so it may not show) |
| P7 | Change it back, **Apply**, then close and reopen the tab | Apply's report says "2 item events written into the clip". The marks are on the lane again after the reopen. In the CR2W editor's Tree of `phone_ws_v.anims`, the `phone_ws_v` entry under `animations` (not always the first: a loop or hold adds `phone_ws_v_loop`) holds in its `events` two `animAnimEvent_WorkspotItem` events, the first with `workEquipItemToSlotAction` (`Items.crowd_cellphone`, `AttachmentSlots.WeaponRight`) |
| P8 | In the game (the owner; the EDGEanim pack rebuilt and installed with the game closed): play `phone_ws_v` on V | The phone appears in V's hand at the Equip mark and goes at the Unequip mark |

**P1 to P7, EDGEweb by script, night of 2026-12-06** (39a410b, a copy of PhoneProbe with the owner's prop marks taken out first): **as expected, but for three things.** P2 and P3's pictures go to the owner as looks.
- **P5:** after Ctrl+Z the mark came back, but the line still read "deleted". **Fixed 2026-12-07:** Undo and Redo on the timeline say "Undone" or "Redone" and how many more there are. Checked in Chrome.
- **P6:** the flag and the Edit tab changed to `crowd_shard_a` and the phone went, but no shard could be seen in the hand. **Not a fault:** the item resolves to `shard_a.mesh`, a data shard about 2 × 5 cm and 4 mm thick, which sits inside the fingers. The step expected too much.
- **P7:** the two events were under `animations.1`, not `animations.0`. **The step was wrong:** with a loop or a frozen hold, the set holds `<name>_loop` too, and the clip is not always first.

**Not built yet:** Paste carrying a game clip's item events in the copied range; weapons made of parts.

**The item's materials, built 2026-12-07:** the item in the hand is drawn with its own materials, rendered as the sector view renders a picked thing's. They come from EDGEmat when it is installed, else from the edgemat-core REDcode bundles. A part with no render stays plain grey.
- **Checks:** the type checks, the build and the unit checks (101) pass.
- **In Chrome** (the harness over REDbridge, with the bundled renderer): `crowd_cellphone` names `ml_int_accessories_001__cellphone_masksset` and `display`. The first was rendered and drawn on the phone's body; `display` has no render and stayed grey. The bundled renderer draws a layered material as one flat colour (edgemat-core 0.3.2), so the phone's real layers need EDGEmat. Not run in VS Code.

| Step | Do | Expected |
|---|---|---|
| PM1 | With EDGEmat installed, open `phone_ws_v`, play past the Equip mark; Orbit close to the phone, then Eyes | The phone in V's hand has its own colours and wear, not the plain grey of before. The screen may stay plain grey (its `display` material is a screen, not a surface EDGEmat renders) |
| PM2 | **Look:** the phone close up in Orbit | Question: "The phone in V's hand looks like the game's phone (its case colours and finish). Right?" |

**PM1 as expected, EDGEweb by script, 2026-12-07** (cdb0ff3, EDGEmat main c5c3a3c, REDbridge 0.23.0, a fresh copy of PhoneProbe): the case and edges dark, with the lens rings, side slots and small markings drawn; the face plain light grey (the display). No render error in the output channel, the same materials in Eyes at 120° and 80°. PM2's picture and P2 and P3 re-shot with materials go to the owner (RC27).
- **The looks, the owner on EDGEweb's results page (2026-12-07):** P2 "Yes, looks fine.", P3 "Yes", PM2 "Yes". With P1 to P8 from the owner's own run and PM1 by script, **Props (PS3) passes.**
- **Seen:** with the marker at 0.83 s the phone is not drawn yet, at 0.87 s it is. **Not a fault:** the owner's Equip mark is at frame 25 (0.833 s), which the timeline shows rounded to 0.83 s, so at 0.830 s the mark is still ahead.

## Freeze

Asked by the owner on 2026-12-06, from their own edit of `phone_ws_v`: "the looping clip at the end creates a swaying effect", while the phone and its UI must stay still as the player works its apps. Built the same day. **Freeze** on an animation block, beside Loop, or **Freeze at This Clip's End** on its right-click menu: the clip plays up to that block's end, then holds the block's last pose still, and nothing after it plays. Apply writes the held pose as `<name>_loop`, one second of the same frame, which a workspot repeats as it does a loop. One block loops or freezes at most.

**Checks (2026-12-06):**
- anim-core's `check:events` passes 21 of 21 against REDbridge 0.23.0, with a real Apply of a frozen block on a copy of PhoneProbe:
  - The record names the hold, and the report says "the pose at 12.17 s held still".
  - The set has the clip and `phone_ws_v_loop`. The hold is one pose (31 frames, within 0.04° after the game's own compression of the keys) and it is the clip's last pose (0.03°).
  - The hold has no item events, so the phone stays in the hand, and the clip itself still puts it there.
- The type checks, the build, the unit checks (101) and `check:timeline` pass. Not run in VS Code.

By hand (F5 with **Run REDcode** on the new build, PhoneProbe):

| Step | Do | Expected |
|---|---|---|
| F1 | On `phone_ws_v`, select its last animation block (the one that loops now) and press **Freeze** | **Loop** goes off and **❚❚ Frozen** lights; the block's name starts with ❚❚; the ruler shows ❚❚ at its end; the line under the view says it freezes |
| F2 | Play from the start | The clip plays to the frozen block's end and stops there, holding the pose |
| F3 | **Apply** | The report says "…_loop: the pose at … s held still" |
| F4 | In the game, EDGEanim, V (woman's body), `phone_ws_v`, Play | The pull-out once, then V holds the phone completely still, with the view still too, for as long as it plays |

**F4 in the game, the owner's own run (2026-12-06):** the freeze works, but the phone disappears at the end of the first round, when the workspot hands over to the hold.
- **Likely cause (unverified in the game):** the game takes a workspot's items away when one animation hands over to the next, and each animation that shows an item puts it back at its own start. The crowd's own idle `stand__2h_phone__03` equips its phone at its first frame. The hold `phone_ws_v_loop` had no item events.
- **Fixed the same day:** a loop or a frozen hold starts with an Equip for each item the hands hold at that moment (`heldEvents` in anim-core's `events.ts`). A loop keeps its own marks after that. `check:events` passes 22 of 22; the hold now has one Equip at frame 0.

| Retest | Do | Expected |
|---|---|---|
| F-R1 | Reload REDcode, **Apply** `phone_ws_v` again (the fix is written on Apply), then in the game play it on V | The phone stays in V's hand through the freeze, for as long as it plays. The same for a looping clip with a phone |

**F-R1 passes (the owner, 2026-12-06):** the phone stays in her hand. **Found in REDcode with Freeze set:** after playback reached the frozen end, Stop and Play no longer played from the start, and the view stopped answering. The cause: the timeline's Freeze stopped playback with a seek, which already pauses, and then a togglePlay that started it again. At the end it paused and restarted every frame. Also, Stop then Play was taken for the view looping round, which threw the marker back to the end. Fixed the same day and checked in Chrome on the owner's applied `phone_ws_v` (frozen from 2.53 to 3.67 s): played from 0, held at 3.63 s and stayed there; Stop and Play played from 0; Play pressed while parked on the end started from 0. Retest F-R2: in REDcode, play into the freeze, then Stop and Play, and Play again from the end.

**F1 to F3 and F-R2 as expected, EDGEweb by script, night of 2026-12-06** (39a410b, a copy of PhoneProbe): F1's words and marks, F2 played 0 to 3.63 s and held, F3's report "phone_ws_v_loop: the pose at 3.67 s held still", and F-R2's Stop, Play and Play from the end each ran from 0 with the view answering. With the owner's F4 and F-R1, **Freeze passes.**

**Found by the owner, 2026-12-16: the frozen view stopped one frame early.** They posed the phone in the middle of Eyes at the frozen end of `phone_ws_v`, and in the game it stood off the top of the view.
- **Cause:** playback parked on 3.63 s, one frame before the frame Apply holds (3.67 s; F2 and F3 above show both numbers, and nobody saw it). The new key went on 3.633 s. An older key on 3.667 s still pulled the hand 17 cm away, so the game held that: the phone's slot 12 cm above the middle of the view, against 1 cm below it a frame earlier.
- **Fixed the same day:** the view parks on the end frame itself. **Key View** there keys the camera block that ends on it, where it would have started a new block past the end.
- **Checked** in Chrome, the real page on the owner's clip (read only): it parks at 3.67 s and shows the phone out of view, as the game did; a frame back shows the owner's picture; Play from the end starts from 0 and parks at 3.67 s again; Key View there says 3 keys in the same block. On a scratch copy applied without the old key, the last frame has the phone where the frame before it does.

| Retest | Do | Expected |
|---|---|---|
| F-R3 | Reload REDcode's window, open `phone_ws_v`, **Eyes**, and play into the freeze | It stops at 3.67 s of 3.67 s, with the phone out of view as in the game |
| F-R4 | On the RightHand track, click the last diamond (3.67 s), **Delete Key**, **Apply**, then **Make Exit Clip Again** | At 3.67 s the phone is back in the middle of the view |
| F-R5 | In the game, look level, then play `phone_ws_v` on V from EDGEanim | **Look:** the phone sits in the middle of the view, as in Eyes (up to about 5° higher until REDnode levels the start) |

**F-R3 to F-R5 pass (the owner, 2026-12-16):** they took the old key out themselves, and the phone is where Eyes shows it, in the game too. **Freeze passes again.**

## The Camera track

Built 2026-12-06 at the owner's ask ([design](design/animation-timeline.html), The Camera track as built): a track whose blocks move V's first person camera only, with Look blocks (keys of a look and a place), Follow Head blocks (an amount and smoothing) and blends. It replaces the V's view lane and **Head**. In Orbit, V's eye camera is drawn.

**Checks (2026-12-06):**
- anim-core's `check:view` passes 17 of 17 against REDbridge 0.23.0 on `phone_ws_v`:
  - Follow Head at 100% is the camera on the head (1e-6°), and at 40% it lies between.
  - Smoothing over 0.6 s cuts the turning from 267° to 215° in all.
  - A Look key gives 40.00° down, and 0.2 m forward moves the eye 0.200 m along the new look.
  - A blend eases 40°, 20°, 0°.
  - A camera step changes no body bone.
- In Chrome on the owner's draft of `phone_ws_v`:
  - New Camera Track, then Add Follow Head Here, made "Follow head 40%" with **Follow head %** and **Smooth** in its bar.
  - In Eyes, a drag and three wheel notches read "28° down, 0.03 m closer" on the line, and Key View keyed "Camera key at 1.53 s: 28° down, 0.03 m closer".
  - The eye frustum followed in Orbit.
- The type checks, the build and the unit checks (101) pass. Not run in VS Code.

By hand (reload the REDcode window first; `phone_ws_v` in PhoneProbe):

| Step | Do | Expected |
|---|---|---|
| C1 | Right-click any track, **New Camera Track** | A **Camera** lane on top. Its right-click menu has **Add Look Here** and **Add Follow Head Here** |
| C2 | **Look:** Orbit, play | V's eye camera is drawn at her head (a frustum and a line along the look) and follows the clip. Question: "The drawn camera sits at V's eyes and points where she would look. Right?" |
| C3 | Aiming at the phone with a **Look** block. Marker where the camera should start moving; right-click the Camera lane, **Add Look Here**; drag its right edge to the clip's end. In **Eyes**, press **Key View** without dragging (the start: straight ahead). Marker where the phone is up by the face; drag down onto the phone, wheel toward you to come closer, **Key View** | Two diamonds on the block; the line says each key ("… ° down, … m closer"). Played in Eyes, the view eases from ahead down and in onto the phone |
| C4 | Optional, **Follow Head** (since 2026-12-07 Eyes shows the smoothing before Apply too) (the camera copies part of the head's own movement in the animation; it aims at nothing by itself): **Add Follow Head Here** on a stretch with no Look block; set **Follow head %** to 100, then 0, then 40 | At 100 the view turns with the head as the animation moves it; at 0 it holds as made; 40 is in between, steadier with **Smooth** after Apply |
| C5 | Click a diamond, drag or wheel in the view, **Key View** | The key at that moment is replaced by the new look ("Camera key at …") |
| C6 | A second camera block later; **Add Blend Here** between them | The view eases from one into the other over the blend |
| C7 | **Apply**; close and reopen the tab; Eyes | The same view as before Apply, Follow Head's smoothing included |
| C7b | (Found by the owner, 2026-12-06, fixed the same day.) Orbit, a Camera track applied; grab V's hand and drag it | The drawn eye camera stays where the Camera track puts it. Before the fix it jumped: the timeline's preview plays the body without the Camera track, and the marker read the camera's joints from it. Checked in Chrome on the owner's `phone_ws_v` at 3.03 s: the hand dragged, the camera stayed looking down at the phone |
| C8 | **Look:** in the game, EDGEanim, play `phone_ws_v` on V | The view does what Eyes showed: the look down, closer to the phone, steady. Question: "The game's view matches Eyes: closer to the phone, steady. Right?" |

**C1 to C7b, EDGEweb by script, night of 2026-12-06** (39a410b, a copy of PhoneProbe, REDbridge 0.23.0): C1 to C5 and C7b as expected, **C6 and C7 not.**
- **C6:** Add Blend Here on the Camera lane, where the two camera blocks met, put the blend on the body track below ("Blend on track 7"), and Eyes was the same with and without it. **The cause:** a new blend goes on the first track free at that time, and the Camera lane was not free there, since the next block starts where the blend does. A blend on a body track changes nothing of the camera.
- **C7:** after Apply and a reopen, Eyes was not the same view: 0.55% of the pixels differed at 0.8 s, 9.1% at 2.37 s and 20.6% at 3.03 s, where the phone was smaller and higher and V's shoulders showed. **The cause:** before Apply, the view plays the timeline's preview, which had no control rig. So the camera's parents (V's COG and chest controls) sat 12.4 cm and 3° from where Apply puts them (measured on `phone_ws_v`, scratch `c7-compare.mjs`). Looking ahead that hardly shows; looking down at a phone 20 cm away it shows a lot. Given the same frames, the eye worked out live and the applied clip's joints agree exactly.
- **Fixed 2026-12-07:**
  - The preview works V's control bones out as Apply does, the Camera track with them (its smoothing too), and Eyes reads the joints of whatever plays. A drag not keyed yet goes on top.
  - Add Blend Here on the Camera lane stays on it. Where two camera blocks meet within 0.25 s of the marker, the blend takes up to 0.5 s from the end of the earlier block and eases into the later one. In a gap it starts at the marker. Inside a block it says where to put the marker.
  - anim-core's `check:view` passes 18 of 18, with a blend between two blocks (40°, 20°, 0.3°, 0°). Its times now scale to the clip, since the owner's `phone_ws_v` is now 3.67 s long. `check:events` passes 22 of 22. The unit checks (101) pass.
  - In Chrome on the owner's `phone_ws_v` (the harness over REDbridge):
    - At 3.03 s in Eyes, the view as applied and the view of the timeline's preview after a body blend was added were the same picture.
    - Two camera blocks meeting at 2.60 s, then Add Blend Here on the Camera lane, made "Blend on track 6, 2.10 s–2.60 s" with the first block ending at 2.10. Eyes eased from looking down (2.0 s) through halfway (2.35 s) to ahead (2.62 s).

| Retest | Do | Expected |
|---|---|---|
| C-R1 | Two camera blocks that meet; marker where they meet; right-click the Camera lane, **Add Blend Here** | The blend is on the Camera lane, ending where the second block starts; the first block ends where the blend starts. In Eyes the view eases across it |
| C-R2 | With a Look block keyed down onto the phone, change a body block (or add a blend on a body track) so the timeline plays as changed; Eyes at the phone moment; **Apply**, reopen, Eyes at the same moment | The same view before and after Apply |

**C6, C7, C-R1, C-R2 and P5's line as expected, EDGEweb by script, 2026-12-07** (ab1984e, a fresh build and a fresh copy of PhoneProbe, REDbridge 0.23.0):
- **C6 and C-R1:** where a Follow Head block (0.30 to 1.03 s) met a Look block, the blend was "Blend on track 8, 0.53 s–1.03 s" on the Camera lane, and the first block ended at 0.53 s. Inside a block it said where to put the marker and added nothing. In the gap before the first block it made a blend from 0.17 s to 0.30 s. In Eyes the floor grid's top edge climbed steadily across the blend.
- **C7 and C-R2:** with a body blend making the timeline play as changed, Eyes before Apply and after Apply and a reopen differed by 0.00%, 0.03%, 0.01% and 0.06% of the pixels at 0.8, 1.15, 2.37 and 3.03 s (0.55%, 0.26%, 9.1% and 20.6% before the fix).
- **P5:** "Undone (0 more to undo)" after Ctrl+Z, "Redone (0 more to redo)" after Ctrl+Y.
- **Seen:** in the same tab right after Apply, before a reopen, Eyes differed from before Apply by about 1% (0.71% to 1.29%); after the reopen it matched. **Found from EDGEweb's pictures (2026-12-07):** V, the phone and the view were the same; the floor grid was larger and sat elsewhere. The tab built again after Apply kept its camera and skipped fitting the view, so the grid kept its default size and height. **Fixed the same day:** it fits the grid to the clip again, without moving the camera. Type checks, the build and the unit checks pass; not run in VS Code. Retest C-R3: Apply, then in the same tab Eyes at 3.03 s against before Apply: the same picture, the grid included.
- **C-R3 passes, EDGEweb by script, 2026-12-07** (c2689f4, EDGEmat loaded): the same tab after Apply is pixel-identical to a reopened tab at 0.8 and 3.03 s. Against before Apply, every edge differs by under a pixel at once (at 3.03 s, 183 pixels by more than 8 grey levels; at 0.8 s, 15). That is the game's compression of the clip's keys (a few hundredths of a degree, as `check:events` measures), which the timeline's preview does not have, not a fault.

So **C1 to C7b pass by script**; left were the look C2 (passed 2026-12-12, below) and C8 in the game, the owner's.

**C2, the owner on EDGEweb's results page (2026-12-07):** "In these views, the camera is pointing straight ahead, not looking down at the phone." Not a yes. The pictures were Orbit views of the night of 2026-12-06, on the build before the 16:9 box and before the owner's latest Camera track. On the owner's `phone_ws_v`, the look eases from 4° down at 0 s through 20° at 1.07 s and 34° at 1.6 s, to 47° down from 2.4 s on (scratch `phone-in-view.mjs`). So a picture before about 1.3 s shows the camera nearly straight ahead, as it should. **Retake asked:** Orbit at 2.4 s and 3.0 s, on 29d0f0e or later, where the camera should point down at the phone. Separate from C2: the eye's place against the game (C-R4, above) is a probe of its own.

**C2 retake, EDGEweb's script (2026-12-08, ea60d2f, REDbridge 0.23.0, a copy of PhoneProbe):** Orbit at 2.40 s and 3.00 s. The drawn eye camera sits at V's head and points clearly down at the phone in her raised hand, about 45° to 50° by eye. Measured on the applied clip: 46.7° down at 2.40 s and 47.2° at 3.00 s. The pictures are on the owner's page as `n1207-look-c2`.

**C2 passes: the owner on EDGEweb's results page (2026-12-12), on the retake: "Yes".**

**The owner's run in the game, 2026-12-07:** P1 to P8 work (the phone appears at the Equip mark and goes at the Unequip mark in the game). **C8 does not match.** The game's view is closer in on the phone, with the phone inside the picture. In REDcode, Eyes shows a wider picture, and in Orbit the phone pokes out of the drawn eye camera's box. Also found, unrelated to Eyes:
- V could swap weapons during the phone's loop, which broke the workspot.
- Stop drops the phone instead of putting it away.
- **The cause, measured the same day:**
  - The game was running, read through REDnode, read-only. At idle, the game's camera sits exactly on `Torso_fppCamera_Aim_JNT`: 1.600 m above V, the same point. It looks 15.0° down, along the line to `Torso_fppCamera_Target_JNT`, so the place and the look are the model Eyes uses.
  - The field of view is not. The player's setting is 80, the game's default. `GetActiveCameraFOV` says 51.0° on a 16:9 picture (`GetAspectRatio` 1.778), so the game's setting counts degrees across the picture. Eyes used 80° top to bottom (about 112° across a 16:9 picture), and on a wider tab more still.
  - The box: scratch `phone-in-view.mjs` on the applied `phone_ws_v` puts the phone's slot (`WeaponRight`) 36 to 43 cm in front of the eye, near the middle of the view, while V holds it (2.1 to 2.9 s). The drawn box ended at 30 cm, so the phone stuck out of its far end.
- **Fixed the same day:**
  - Eyes takes the player's own Field of View setting from the game's `UserSettings.json` (80 without one). It turns it into degrees top to bottom for a 16:9 picture: 50.55° at 80, against the game's 51.0°. The half degree is unexplained.
  - Eyes shows the game's 16:9 picture inside the tab, with what lies outside it dimmed.
  - The field of view box takes the game's number (50 to 120).
  - In Orbit, the eye camera's box is the 16:9 picture and reaches 60 cm.
  - The EDGEanim pack plays V's clips at scene tier 3. REDnode's retest of 2026-11-30 found that tier keeps V from walking and drawing a weapon, while the player can still look round. REDnode gives tier 1 back when the workspot ends or stops. The pack's `check.mjs` shows `useWorkspot player … tier 3`.
  - Type checks and builds pass. Not run in VS Code or the game.
- **Seen in the game's numbers:** at tier 3 the player can still turn the view with the mouse during the workspot, so the game's view can differ from Eyes by however far the player looked.

| Retest | Do | Expected |
|---|---|---|
| C-R4 | Reload REDcode. `phone_ws_v`, Eyes, at the moment V holds the phone | A 16:9 frame with the outside dimmed; the field of view box says 80 (your game's setting). **Look:** "The phone sits in Eyes' frame where the game shows it, at the same size. Right?" (a picture of each) |
| C-R5 | Orbit at the same moment | The eye camera's box is 16:9 and the phone lies inside it, not through its end |
| C-R6 | In the game (the pack rebuilt and installed with the game closed), play `phone_ws_v` on V; during the hold try to switch or draw a weapon and to walk; then **Stop** | No weapon comes out and V stays put. After Stop, V walks and draws a weapon again |

Open: a proper end, where V puts the phone away before the workspot ends. Today's Stop is the game's fast exit, which takes the item out of the hand at once. Built the same day as the exit clip (below).

**EDGEweb's script (2026-12-08, ea60d2f, REDbridge 0.23.0, a copy of PhoneProbe):**
- **C-R5 passes.** At 3.00 s the phone lies inside the eye camera's box, well short of its far end (picture `c-r5-hold.png`). The 16:9 shape was not measured on the page. It is fixed in the code: the eye camera's aspect is `GameAspect`, 16/9 (`webview/animViewer.ts`). A 16:9 box looks wide.
- **C-R4 held back** until the camera composition probe (below) settles where the game puts the eye.

**C-R6, the owner in the game (2026-12-14, REDnode 0.97.0, game 2.51): void, run again.** Switching and drawing a weapon stayed blocked and V stayed put, and after Stop V walked and drew a weapon again. But **aiming was not blocked**: the left trigger during the hold zoomed the camera as for aiming, and the phone left V's hand. Found after, at X6: the pack in the game was the build of 2026-12-06 (`red4ext/plugins/REDnode/apps/edgeanim/mod.mjs`), before scene tier 3 and the exit clip (2026-12-07), so this ran without tier 3. If aiming still breaks the clip on a current pack, the game's own `GameplayRestriction.NoCombat` on V while a clip plays is the fix, asked of REDnode (https://github.com/Edgemodders/REDnode/issues/70, on hold until the retest).

**C-R6 again, ready 2026-12-15:** REDnode 0.98.1 (released 2026-12-15) has what #70 asked: `restrictions` and `blockAim` on `useWorkspot('player')`, given back however the clip ends and never saved. The pack uses them for every clip on V: `NoCombat`, `NoCameraControl` and the aim block, with no raised scene tier, and needs REDnode 0.98.1. Its own check passes outside the game. The pack was rebuilt and installed with the game closed; the game has REDnode 0.99.0. Unverified: whether `NoCameraControl` leaves the view with the clip. If it does not, the view step below says so.

| Step | Do | Expected |
|---|---|---|
| C-R6a | Play `phone_ws_v` on V. During the hold: aim (left trigger or right mouse), draw a weapon, swap it, fire, and walk | Nothing happens: the phone stays in V's hand and V stays put |
| C-R6b | During the hold, look at the view, then move the mouse or the right stick | The view still looks down at the phone, as the clip has it, and does not turn |
| C-R6c | **Stop** | V puts the phone away, then walks, looks round, aims and draws a weapon again |

**C-R6a to C-R6c pass (the owner in the game, 2026-12-16, REDnode 0.100.0).** Measured at the hold with `world_bones` and the camera system: the view stays with the clip under `NoCameraControl` (the camera system's own direction and the clip's camera joints both read 52° down), and V's eye is 0.5 cm from where the file puts it. **What is left:** the pitch V's view had before Play stays in it. The clip looks 47.2° down and the game 52.0°, 4.8° more, with the hand 3.8 cm off. Said on REDnode #70, which offered a levelled start as an option. Until then, look level before Play.


**X6 (2026-12-14): not run.** The owner's PhoneProbe has no `phone_ws_v_out` (X1 to X5 were EDGEweb's, on a copy), and the pack in the game was the build of 2026-12-06, which plays no exit clip. Before X6: X1 in the owner's project, and the pack rebuilt and installed with the game closed.

**The same afternoon, on the current pack (the owner and this session, 2026-12-14, REDnode 0.97.0, game 2.51):**
- **X1 passes** in the owner's PhoneProbe: `phone_ws_v_out`, 3.67 s, 2 prop marks.
- **Scene tier 3 and 4 take the camera from the clip:** with the pack's tier 3, then a trial at tier 4, V's view did not follow `phone_ws_v`'s Camera track; with no tier (as before 2026-12-07) it did. So the pack sets no tier any more (9aab134). At tier 1 V stays put, but can aim, draw (right trigger) and swap weapons, and aiming takes the phone out of her hand.
- **The game's restrictions, tried by hand** (`StatusEffectHelper.ApplyStatusEffect` through REDnode's `api_call`, removed after): `GameplayRestriction.NoCombat` blocks drawing, swapping and firing and leaves the camera with the clip, but not aiming; `NoZooming` added to it does not block aiming either. Asked of REDnode in #70, with the restrictions as an option on `useWorkspot('player')`.
- **X6, the exit:** the exit clip played twice on the pack's Stop: REDnode's fast exit does not take on V, so the 2 s before `StopInDevice` replayed the looping exit (Stop took 6.3 s for a 3.67 s exit). With the game's own stop (`fast: false`) after the exit clip it plays once (9aab134), but a small hitch remains at its very end, as if an animation starts again; starting the stop 0.3 s before the end (in place of 66 ms) did not change it. Asked of REDnode in #70. **X6 not passed** until the hitch is gone.
- **The hitch, found (the owner, 2026-12-15: "as if it's starting again from the beginning"):** the pack writes a clip with no loop of its own to loop whole, so the exit started over before the game's stop took. **Fixed the same day in REDcode:** an exit clip now ends on a still hold of its last pose, `<name>_out_loop`, one second of the same frame, as Freeze does (`editClip` in anim-core; `makeExitClip` goes through it even with no marks). The pack plays the exit once, then the hold, and waits until 0.15 s into the hold before the game's own stop. `check-exit.mjs` passes all its checks: the set holds the exit and its hold from 3.667 s, the hold puts nothing in V's hands, and an Apply on the exit keeps the hold. The owner's `phone_ws_v_out` was made again by script (backed up first), and the pack rebuilt, installed and restarted in the game. **X6-R1:** play `phone_ws_v`, wait for the hold, Stop: V lowers the phone and stands still, with no restart at the end. **Passed (the owner, 2026-12-15): no restart at the end. So X6 passes, and with it the exit clip's test.**
- **Then, the hand-over (the owner, the same day: "a slight shimmy in the camera when it exits the workspot and returns back to V's camera"):** measured with `world_bones` after the stop, V's free camera puts the eye 1.2 cm from the exit's last frame, but the exit's view ended 4.1° down and 2.4° to the side of V's own camera, which looks dead ahead with the mouse pitch on top. Those angles are the start pose of the game clip `phone_ws_v` began from. **Fixed the same day in anim-core:** `makeExitClip` eases the exit's view over its last 0.5 s to dead ahead and level (`easeExitCamera`, turned about the eye as the Camera track turns it, in the frames themselves, so an Apply on the exit keeps it). It also writes the exit's `.base.glb` each time, where an older exit's base was left behind. `check-exit.mjs` passes all its checks: the view ends 0.0° up and 0.0° to the side, it follows the clip's until the ease, and V's eye and hand follow the clip backwards within 0.06 mm. The owner's `phone_ws_v_out` was made again by script (backed up first): it ends dead ahead, with the eye 1.2 cm from V's free camera. A blend at the hand-over itself, for every clip and any mouse movement, is asked of REDnode in #70. **X6-R2:** play `phone_ws_v`, Stop: the view settles ahead at the end and V's camera takes over with no visible jump (keep the mouse still). **Passed (the owner, 2026-12-15): no shimmy at the hand-over.**

## Exit clip

Asked by the owner on 2026-12-07 ([design](design/animation-timeline.html), The exit clip as built). **Exit Clip** in the Edit tab makes `<name>_out`: the clip as applied played backwards. That is every checked track together, up to a loop or freeze, with the prop marks reversed and the camera kept. EDGEanim's Stop on V plays a clip's exit before it lets V go.

**Checks (2026-12-07):**
- anim-core's `check:exit` (`node scripts/check-exit.mjs <REDbridge.exe> <game> <PhoneProbe>`) passes 15 of 15 against REDbridge 0.23.0, on a copy of PhoneProbe's `phone_ws_v` (3.667 s as applied, frozen from 2.533 s):
  - `phone_ws_v_out` is 3.667 s, and its frames are the clip's reversed, every bone.
  - In the game's own sets, V's eye and right hand follow the clip backwards within 0.06 mm. The view starts at −47.2° and ends at −4.1°, as the clip ends and starts.
  - The phone is equipped at frame 0 and unequipped at 2.833 s (3.667 − 0.833). The Unequip at 9.467 s, past the clip's end, is left out.
  - An Apply with a trim on the exit keeps its camera group (0.0000°). The camera rule alone would move it by up to 43.1°.
  - Made again over the modder's trim it asks (EditedClipError). With their word the trim goes and the id stays. Over its own marks alone it does not ask.
- `check:events`, `check:view`, `check:timeline`, `check:draft` and the unit checks (102) still pass.
- The pack's `check.mjs`: with an exit made for V's clip, Stop played `jumpWorkspot player …_out`, then `stopWorkspot player`.
- Type checks and builds pass. Not run in VS Code (the button, the notices, the tab) or in the game.

By hand (reload REDcode; PhoneProbe, `phone_ws_v` applied):

| Step | Do | Expected |
|---|---|---|
| X1 | In `phone_ws_v`'s Edit tab, press **Exit Clip** | A progress notice, then `phone_ws_v_out` opens in its own tab. A message says it is `phone_ws_v` played backwards, 3.67 s, with its prop marks reversed (2) |
| X2 | Play `phone_ws_v_out` in Orbit, then in Eyes | V starts holding the phone as in the freeze and brings it back down the way it came. The view rises from the phone to ahead. The phone goes from the hand at about 2.83 s. The Props lane shows an Equip at 0 and an Unequip at 2.83 s |
| X3 | **Look:** the exit in Eyes | Question: "Putting the phone away looks natural enough as the pull-out backwards. Right?" |
| X4 | Change something small in `phone_ws_v` (a blend's length), **Apply** | A notice: "phone_ws_v_out still plays phone_ws_v as it was before this Apply", with **Make Exit Clip Again**. Pressing it makes the exit again and refreshes its tab |
| X5 | Change a step in `phone_ws_v` without applying, press **Exit Clip** | The line says to Apply or Revert first; nothing is made |
| X6 | In the game (the EDGEanim pack rebuilt and installed with the game closed), play `phone_ws_v` on V, wait for the hold, then **Stop** | V brings the phone down and it leaves the hand, then V is free. The line says "Stopped after phone_ws_v_out" |

**EDGEweb's script (2026-12-08, ea60d2f, REDbridge 0.23.0, a copy of PhoneProbe; the owner's project untouched):** X1, X2, X4 and X5 pass. X3 is on the owner's page as a Look.
- **X1:** "Making the exit clip of phone_ws_v", then "Made phone_ws_v_out: phone_ws_v played backwards, 3.67 s, its prop marks reversed (2). Play it before ending the workspot, so V puts things away." It opened in its own tab.
- **X2:** checked frame by frame, not by Play. The steps read "Equip crowd_cellphone on WeaponRight at 0.00 s" and "Unequip WeaponRight at 2.83 s". The phone is in the hand at 2.70 s and gone at 2.90 s. The camera rises from down to straight ahead.
- **X3 (Look):** an eight-frame sheet and a 19-frame GIF from Eyes, and an Orbit sheet. **Passes: the owner on EDGEweb's results page (2026-12-12, `n1207-look-x3`): "Yes".**
- **X4:** the blend on track 5 shortened from 0.467 s to 0.4 s, then Apply ("Rebuilt from its steps"). Then "phone_ws_v_out still plays phone_ws_v as it was before this Apply." with **Make Exit Clip Again**, which rewrote the file and showed its tab. The notice was found in the Notifications list; whether it popped up was not seen.
- **X5:** "Apply or Revert the steps first: the exit clip plays the clip as applied". The exit file was not rewritten.
- **Found (X2, X3):** in Eyes, the exit's first 0.2 s show neither the phone nor the hand. They mirror the end of `phone_ws_v`, where the phone fills the frame at 3.60 s and is out at 3.67 s. The cause is the owner's Camera track:
  - Its second key (3.633 s) adds `forward 0.22` to the 43° look down, so from 2.57 s the eye eases 22 cm forward along the turned view, onto the phone.
  - Measured on the applied clip (scratch `phone-in-view.mjs`), the phone's slot is 36 cm in front of the eye at 2.67 s, 18 cm at 3.20 s and 9 cm at 3.47 s, where it leaves the game's picture.
  - So the exit clip is right to mirror it. The key was set to match the game's view, and how the game applies a forward move at a look down is what the camera composition probe (below) is measuring.
  - Once REDcode composes the eye the game's way, apply `phone_ws_v` again and press **Make Exit Clip Again**. The exit's start should then hold the phone in the frame.

## Camera composition probe

Asked for by the owner on 2026-12-07, after C-R4. The game placed V's eye 15 cm from where REDcode puts it for the Camera track's key `forward 0.22` at a 43° look down. One reading fits the game moving the eye along the view *before* turning it (within 2 cm); REDcode moves it along the turned view. These clips find out how the game combines the camera group's turn and place, so Eyes, the box and Apply can do it the game's way.

**The clips**, made 2026-12-07 in PhoneProbe by scratch `cam-probe-make.mjs`, each applied by anim-core as REDcode applies a Camera track. Each is V's (woman's) own `stand__2h_on_sides__01__rh_on_bar_scanning_hold__01` (1.83 s) with one Camera track block holding one key for the whole clip:

| Clip | The key | REDcode's look |
|---|---|---|
| `camprobe_0_none_v` | none: the game's starting point | 4.1° down |
| `camprobe_1_fwd_v` | 20 cm forward along the view | 4.1° down |
| `camprobe_2_down_v` | 45° down, about the eye | 49.1° down |
| `camprobe_3_both_v` | 45° down and 20 cm forward | 49.1° down |
| `camprobe_4_up_v` | 20 cm up | 4.1° down |

**Found while making them, and fixed:** a Camera track block that ends at the clip's end missed the clip's last frame by a fraction of a millisecond (1.833 s against 1.8333 s), because times are kept to the millisecond. So the camera snapped back to as made on that one frame. A frozen hold keeps the last frame, so its view would have lost the Camera track. The owner's `phone_ws_v` escaped only by rounding. A block now holds its end frame (`cameraBlockAt` in `camera.ts`), and where two blocks meet the later one plays, as before. `check:view` and `check:timeline` pass. Each probe clip now holds its key on every frame (0.0 mm apart).

In the game (the owner, with Claude reading the eye joint through REDnode's `world_bones`):

| Step | Do | Expected |
|---|---|---|
| K0 | REDcode open on PhoneProbe. In the game, EDGEanim, V (woman's body), play `camprobe_0_none_v`. Hands off the mouse. Tell Claude "0" | Claude reads V's camera joints |
| K1 to K4 | The same with `camprobe_1_fwd_v`, `camprobe_2_down_v`, `camprobe_3_both_v`, `camprobe_4_up_v`, telling Claude each number | Claude reads each, then **Stop** |

The comparison is the camera group and eye relative to V's chest, which hold steady through each clip, so the moment of a reading does not matter.

**K0 to K4 run (the owner and this session, 2026-12-14, REDnode 0.97.0, game 2.51):** each clip read with `world_bones` on V (entity 1) while it played, the readings compared with what each clip holds (scratch `camprobe/compare.mjs` and `pivot.mjs` over `cam-probe-expect.json`).

| Clip | The game's camera group against the clip's (in the chest's frame) | The eye against REDcode's |
|---|---|---|
| `camprobe_0_none_v` | 3.0 cm up the chest, turned 8.7° more down | 0.9 cm |
| `camprobe_1_fwd_v` | the same | 1.3 cm |
| `camprobe_2_down_v` | 16.1 cm and 8.2 cm, turned 8.7° more down | **16.5 cm** (higher and ahead) |
| `camprobe_3_both_v` | the same as K2 | **16.3 cm** |
| `camprobe_4_up_v` | the same as K0 | 0.9 cm |

- **What the game does:** the clip's place keys (K1's forward, K4's up) come through exactly, and the turn comes through as keyed (K2's look 57.8° down, K0's 12.8° plus 45°). But the game turns the camera group about a point **20 cm in front of the group's own place** (the chest's +Z: −0.34, −0.01, 20.00 cm), not about the group's origin: it writes `t + (I − R) p`. That one rule gives all five readings to 0.00 cm (a least-squares fit of `p` over the five; the x part is weakly fixed, since every turn here is about x).
- **Why REDcode's eye is off:** REDcode turns the group about the eye (`lookTurn` in `controls.ts`, the eye 13 cm ahead), and the game then turns it again about its own 20 cm point. With no turn in the clip only the game's own 8.7° moves it (about 1 cm). With K2's 45° the eye lands 16.5 cm off, as C8 and C-R4 found (15 cm).
- **The game's extra 8.7° down** is in every reading, the same with the mouse untouched. Whether it is the player's look pitch or a fixed part of the game's first-person camera is unverified; it is turned about the same point.
- **The fix, built the same day** ([design](design/animation-timeline.html), the Camera track, "Where the game turns the camera"): Apply writes the group's place as the game reads it (`t − (I − R) p`), and the animation view reads a clip's group the game's way (`t + (I − R) p`), with `p` 20 cm ahead (`CameraPivot` in anim-core's `camera.ts`).
  - Checked: `check:view` passes all its checks with the eye measured as the game shows it (a 60° turn leaves the eye where it was, 0.00 mm; 0.2 m forward moves it 0.200 m along the new look). `check:timeline`, `check:draft`, `check:exit`, `check:events`, `check-v` and the extension's unit checks (103) pass. The type checks and the build pass. Not run in VS Code or the game.
  - Found while checking, not from this change (the same two fail on the code before it): anim-core's `check.mjs` on Probe D's project fails two byte-for-byte comparisons (`probe_d.anims`, `generic_male_average__stand__2h_on_sides__01.anims`) on REDbridge 0.24.0, NPC sets with no camera group. **Explained 2026-12-15: the check was out of date, not the clips.** Since b6d995e (2026-12-01) a made clip's Root starts as the game clip's, its turn moved onto the hips, so the bytes differ from the older probe script's while every bone is in the same place (within 0.20 mm over 150 frames). REDbridge has no part in it: both files are written in the same run. The check now compares the motion and the Root's start, and passes whole (31 of 31, REDbridge 0.24.0).

By hand (the owner; REDcode reloaded on main, PhoneProbe open):

| Step | Do | Expected |
|---|---|---|
| CP1 | `phone_ws_v`, Eyes, the time marker at 3.0 s | **Look:** the view as the game showed it in C8, closer in on the phone than Eyes showed before (the clip was applied before the fix, and Eyes now shows it the game's way). Question: "Eyes at 3.0 s now looks like the game's view of 2026-12-07, closer in on the phone. Right?" |
| CP2 | Apply `phone_ws_v` again (any small change, such as a camera key nudged and keyed back, or ask Claude to apply it by script), then **Make Exit Clip Again** when the notice offers it | Eyes at 3.0 s goes back to the view you keyed in the Camera track |
| CP3 | In the game (EDGEanim, V, feminine), play `phone_ws_v`, pause at the hold, and take a picture; the same moment in Eyes | **Look:** "The game's view matches Eyes: the phone in the same place and size. Right?" (this is C-R4) |

**CP2 by script (this session at the owner's word, 2026-12-14, scratch `reapply-cp2.mjs` and `verify-cp2.mjs`):** `phone_ws_v` in the owner's PhoneProbe applied again from its own 17 steps with the fix (3.67 s), and `phone_ws_v_out` made again (3.67 s, 2 prop marks); both clips' folders backed up first. Measured: the new clip, as the game shows it, puts the eye 0.00 cm from the view the owner keyed at 0, 1, 2, 2.5, 3 and 3.6 s, with the same look (47.2° down at 3 s); the old clip put it 14.7 cm off during the hold, which is C8's 15 cm. **CP1 not run:** it needed the clip as applied before the fix. Left: CP3 in the game.

**CP3 passes for REDcode's camera (the owner, 2026-12-15, game 2.51; measured with `world_bones` at the hold, scratch `cp3-compare.mjs`):** V's eye in the game is **0.5 cm** from where REDcode puts it (15 cm before the fix), and the game's field of view is 51.0° top to bottom, as Eyes uses for the setting 80. The clip's "zoom" is the Camera track's forward 0.22 m, which the game applies in full. What still differs comes from the player's look at scene tier 1. The mouse pitch adds to the clip's view: the owner's first picture, from an arbitrary start, had the phone at the top edge, and starting level brought it down, leaving 2.5° (49.8° down against 47.2°). V's right hand sat 2.2 cm further from the eye (16.2 against 14.0 cm), probably the first-person arms following that pitch. Together these make the phone sit higher and about 14% smaller in the game. Holding the player's look still during V's clip is asked of REDnode in #70. The owner then re-keys the Camera track in Eyes. Also seen: at the hold V looks at the phone's back (three lens rings toward the eye), to check against the screen face measured on 2026-12-08.

## V's view (PS4)

**Replaced the same day by the Camera track (above):** **Head** and the V's view lane are gone, and a clip's older View step opens as a camera block. So V1 to V6 are not run; C1 to C8 cover the same ground. V7 (the game) was run by the owner before the change.

Built 2026-12-06 ([design](design/animation-timeline.html), PS4's view as built). **Head** puts V's first person view on the head, so a move on the head and neck turns it. In Eyes, a drag looks around and **Key View** keys that look on a **V's view** lane. Apply writes both into the clip as keys on V's camera group.

**Checks (2026-12-06):**
- anim-core's `check:view` (`node scripts/check-view.mjs <REDbridge.exe> <game> <PhoneProbe>`) passes 10 of 10 against REDbridge 0.23.0 on `phone_ws_v`:
  - On the head, the camera keeps its turn from the head on every frame, up to 41° against the chest.
  - Without the step, the camera is as before.
  - A pitch key of -60 turns the view 60.00° down about the eye, and is half way at the halfway time.
- In Chrome on `phone_ws_v` (the harness over the real REDbridge):
  - At 5 s Eyes looked level with nothing in view. With **Head** on it looked down at the hands on the phone.
  - A drag up and **Key View** made "View key at 5.10 s: 15° up", a diamond on the lane, "V's view on the head, 1 look key" in the Edit tab, and a higher view.
- The type checks, the build and the unit checks (101) pass. Not run in VS Code.

By hand (F5 with **Run REDcode**, a copy of PhoneProbe, `phone_ws_v`; V1 to V6 need no game):

| Step | Do | Expected |
|---|---|---|
| V1 | Eyes (80°), the time marker at about 5 s | The view is level: the hands and phone are below it, out of view. **Head** and **Key View** are in the bar |
| V2 | **Look:** **Head** | Head lights; a **V's view: on the head** lane appears; the view now looks down at the hands. Question: "With Head on, V looks where her head looks: down at the phone at 5 s. Right?" (a picture before and after) |
| V3 | **Look:** play from the start with Head on | The view moves with the head as she pulls the phone up and looks at it. Question: "The view follows the head smoothly, with no jumps or shaking. Right?" (a short recording, or three pictures at 2, 4 and 8 s) |
| V4 | Drag up in the view a little, **Key View**; move the marker to 8 s, drag down, **Key View** | Two diamonds on the lane; the line under the view says each key's look ("15° up", "20° down"); played, the view eases from one look to the other on top of the head's move. A double-click in the view looks ahead again before a key |
| V5 | Click a diamond, drag it, Delete, Ctrl+Z; right-click the lane, **View Not on the Head** | The line names the key, then where it went, then how many are left; Ctrl+Z brings it back. The lane's name loses "on the head" and the view goes back to the clip's own camera, with the looks on top |
| V6 | **Head** on again, **Apply**, close and reopen the tab, Eyes | Apply rebuilds the clip; after the reopen, Eyes shows the same view as before Apply (the look is not doubled) |
| V7 | In the game (the owner; the EDGEanim pack rebuilt and installed): play `phone_ws_v` on V | V's view looks down at the phone as her head does, and the keyed looks on top |

The EDGEanim pack was rebuilt from 0ba1e98 and installed in the game's REDnode apps folder on 2026-12-06, with the game closed. So G2, P8 and V7 can run in the game after their editor steps have been applied in REDcode.

**P8 and V7 in the game (the owner, 2026-12-06).** This session prepared `phone_ws_v` in the owner's PhoneProbe project by script (scratch `prep-ps34.mjs`, as Apply does). It placed an Equip of `Items.crowd_cellphone` at 0.83 s and an Unequip at 9.47 s, at the same moments as the game clips inside it, and turned Head on.
- **P8 passes:** the phone appears in V's hand.
- **V7, the view on the head:** works, but not as wanted. "The head camera is moving around too much because it's attached to the head", which moves too much for a first person view in an NPC's clip. And it "doesn't look down, so it can't see the phone or V's arms".
- **Then Head off,** with looks keyed: ahead at 0 s, 50° down from 1.5 s to 9 s, ahead again by 10.3 s. "It works much better now": the keyed look proves the concept.
- **Learnt:**
  - On an NPC's clip, a view fixed to the head sways too much. A follow amount with smoothing would take the head's big turns without its small moves (not built).
  - The keyed look, on a view held to the chest, is the way for now.

The owner's next steps for the phone scene, from this run:
- Only the right hand brings the phone up close to the face. **Done by the owner the same day**, in their own edit of `phone_ws_v` in REDcode, and played in the game; it raised Freeze (above).
- The view closes in on the phone, so its UI is large and clear. **Done by the owner** with the Camera track (2026-12-06; C2 passed 2026-12-12). C8 found the game's view closer in than Eyes; the field of view was fixed, and the eye's place is the Camera composition probe (K0 to K4, RC28).
- EDGEphone's content, without the window border, is drawn on the phone's screen. Not REDcode's: REDnode's `world.surface` (#67, R67-1 passed 2026-12-05) with EDGEmobile; the screen's place on the phone is measured in the [design page](design/animation-timeline.html). No test for it yet.

### Unapplied changes after a save (the owner, 2026-12-24)

Found by the owner in EDGEanim: a Camera track with a Look clip played in Eyes, and after Ctrl+S the view was fixed ahead again, its steps still on the timeline. The view reads the applied animation and works out the unapplied timeline at the same time; the applied one, exported again after a save, came last and took the preview's place (`pick` in `webview/animViewer.ts`). Now the timeline's frames are put back when the edited animation has been read.

Checked in Chrome on a harness page with a copy of the owner's animation at 1.50 s in Eyes: the old build showed the fixed view when the applied animation was slow to read; the new one shows the Look in both orders, and after going to another animation and back. Not yet run in VS Code.

### Ctrl+S applies, and Pack and Play asks (the owner, 2026-12-24)

Asked by the owner: Ctrl+S on an animation applies what waits on its timeline, as Apply does; and EDGEanim's Project view has a **Pack and Play** button (REDcode's own command). Pack and Play and Pack and Install ask first when an animation in the project has changes not applied, since the game gets it as last applied.

Checked by script against REDbridge (`node scripts/anim-edits.mjs` in `extensions/redcode`): a save applies what waits, once; with nothing waiting it rebuilds nothing; Undo takes it back; Cancel, **Pack Without Them** and **Apply First** each do what they say; unsaved changes in the file's tree are not written over. EDGEanim's `npm test`: the button runs REDcode's command. Not yet run in VS Code.

### The words animation, clip and track, and the Add dropdown (the owner, 2026-12-24)

Agreed with the owner: an **animation** is the whole thing you open, play and save, a **clip** is a piece on a track, a **track** is a row of clips. The animation view, its messages and the pair tab said "clip" for both, "block" for a piece, and "as made" for what is now **unedited**. The Clip tab is **Make**, Exit Clip is **Exit Animation**. Files, record fields and the MCP tools keep their names. The timeline's **Add** dropdown is in two groups, names the track a blend goes on, and says so when that track has no room and the blend goes on another.

Checked: type check, both builds, the unit checks, anim-core's checks and `anim-edits.mjs`; the page in Chrome on a copy of the owner's animation (the words, the dropdown, "Track 3 has no room at 2.30 s: the blend went on Track 2"). Not yet run in VS Code.

By hand, with the four changes above it (RC54). In VS Code open the folder E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode and EDGEanim** in Run and Debug (the list at the top of that view) and press F5. If that window is open already, close it and press F5 again: Ctrl+S and the new button need a fresh start. Do every step in the new window. The game is not needed, and nothing goes into it.

| # | Do | Expected |
|---|---|---|
| EA-1 | **Look:** Click the EDGEanim icon at the far left. In the **Create** view press **New**, then look at the tab that opens: the tabs of its side panel, the timeline and its tooltips | A new standing animation opens. The side tabs are **Make**, **Edit**, **Pair**, **Animations** and **Bones**. The whole thing is called an animation, and a piece on a track is a clip: nothing says "block" or "as made" Is it clear from the words what is the whole animation and what is a clip? |
| EA-2 | **Look:** At the bottom left of the timeline, open the **Add...** dropdown | Two groups. **Pose**: `Move a Bone` and `Blend`. **Add a clip from**: `Another Animation in My Project...`, `A Game Animation...` and `This Animation, Unedited` Can you tell what each entry does without the tooltip? |
| EA-3 | Pick **Move a Bone** in that dropdown, then press Ctrl+S | The yellow line in the Edit tab (`Not applied yet: ...`) goes away by itself after a moment, as if you had pressed **Apply**. The timeline keeps its clips, and **Undo** in the Edit tab is lit |
| EA-4 | Pick **Move a Bone** once more and do not save. Close the animation's tab, then click the animation in the **Desk** view to open it again | It opens on the Edit tab with the yellow `Not applied yet` line and the new clip still on the timeline. No yellow square is on the left foot or anywhere else on the figure |
| EA-5 | File > Open Folder..., C:\Users\VYRAL\Documents\PairGame. Click the EDGEanim icon, and in the **Project** view click any animation. Pick **Move a Bone** in its Add dropdown and do not save. Then press the flame button (**Pack and Play**) at the top of EDGEanim's **Project** view | A question names the animation and says it has changes you have not applied, with **Apply First**, **Pack Without Them** and Cancel. Press **Cancel**: nothing is packed. Press **Revert** in the Edit tab to take the change out |

2026-12-28, by EDGEweb's script (edgeanim e623f85, redcode 9616ed3, theme 7e14725, EDGEkit 1.143.4, REDbridge 0.24.0, a copy of PairGame, a scratch Desk, no game): **EA-1 to EA-5 as expected**, EA-5 up to Cancel, with nothing packed. The Looks of EA-1 and EA-2 are open, with pictures on EDGEweb's results page.

The Looks of EA-1 and EA-2 passed, the owner, 2026-12-28, on EDGEweb's results page: "Yes" to both. That closes the test.

### Positions in numbers, Hold Here and Auto Key (the owner, 2026-12-24)

Asked by the owner for paired animations and fights: the position of a bone in numbers, copied and pasted, so a hand can press the same button from several animations, or a punch can land on the other person's chest. With it: **Hold Here**, **Auto Key**, camera clips that ease in and out by themselves, and **H** to hide the tracks ([as built](design/animation-timeline.html#positions-hold-here-and-auto-key-as-built-2026-12-24)).

Checked by script (`npm run check:timeline` in `packages/anim-core`): a held hand is 0.00 mm off its spot while the body moves, also with the hips moved 13 cm by a clip on a track above and with both hands held; a clip above that moves the same arm still wins; one arm no longer jumps (11 cm in one frame before) when the other arm's clip blends out. The pair, phone scene and Undo checks pass against the game's files. In Chrome on a harness page with a copy of the owner's animation: a spot copied from the other person and pasted in both tabs landed on the same place to the millimetre; an arm too short said how far short, and reached further as the hips came closer; the hold kept its numbers over its whole clip. Not yet run in VS Code.

By hand (RC55). In VS Code open the folder E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode and EDGEanim** in Run and Debug (the list at the top of that view) and press F5. If that window is open already, close it and press F5 again: copying between tabs needs a fresh start. Do every step in the new window. The game is not needed, and nothing goes into it.

| # | Do | Expected |
|---|---|---|
| NP-1 | File > Open Folder..., C:\Users\VYRAL\Documents\PairGame. Click the EDGEanim icon at the far left, and in its **Project** view click **stand_v**. In the tab that opens click **Pair** at the top right, then the pause button under the view, and drag the slider under the view to about 6.00 s | V and a woman stand facing each other, half a metre apart, not moving |
| NP-2 | Point at the woman's chest: a bone's name shows beside the pointer. Click it | A box at the top left of the view names the bone and `stand_woman`, with X, Y and Z in red, green and blue, and a **Copy Position** button. Press **Copy Position**: a message says it copied the position, with three numbers |
| NP-3 | **Look:** Click V's left hand (the box now says `LeftHand`; if it names a finger, click nearer the wrist). Press **Paste Position** | V's left hand goes to the woman's chest. A message says `Pasted LeftHand at 6.00 s`, or how many centimetres short it stops and to move the hips closer. A new clip named `LeftHand (by IK)` is on the timeline Is the hand where you clicked on her chest? |
| NP-4 | Click in the **Y** box, type a number 0.10 higher than the one there, and press Enter. Then drag one of the arrows on the hand a little | The hand goes up 10 cm, then follows the arrow. The three numbers follow it |
| NP-5 | **Look:** Drag the slider to about 2.00 s. Click V's left hand and press **Hold Here**. Drag the slider to about 2.50 s, click V's hips, press **Move** above the timeline if no arrows show, and drag the green arrow down until the knees or the body are clearly lower. Then drag the slider slowly from 2.00 s to 3.00 s and back | A clip named `Hold LeftHand` runs from 2 to 3 s on the timeline. While the marker is inside it, the hand stays at one spot in the air and its numbers do not change, though the body goes down. A red mark on the ruler at 2.00 s says the hand jumps as the hold begins, since the hips start down before it: click the mark and a blend smooths it Does the hand look pinned in the air while the body moves under it? |
| NP-6 | **Look:** Drag the slider back to about 6.00 s. Double-click the woman. In her tab drag the slider to about 6.00 s, click her left hand and press **Paste Position** | Her animation opens in its own tab. Her left hand lies flat on her own chest, on the spot you clicked in V's tab, with the elbow out to her side. Nothing comes in through her back Is her hand on the spot of her chest that you clicked in step NP-2? |
| NP-7 | **Look:** Go back to the stand_v tab. In the list that says **Orbit** above the view pick **Eyes**, and press **Auto Key** at the right end of that row. Drag the slider to about 4.00 s, drag the view down with the left mouse button and let go. Then press play and watch from 3 to 7 s | As you let go, a Look clip appears on the **Camera** track, with a striped ease before and after it. You press no key button Does the view glide down and back up, with no jump? |
| NP-8 | Press **Auto Key** again to switch it off. Click an empty part of the timeline and press **H** twice. Then press **Revert** in the **Edit** tab, here and in the woman's tab | The first H hides the tracks and the view grows; the second shows them again. Revert takes out every change made in this test |

2026-12-28, by EDGEweb's script (edgeanim e623f85, redcode 9616ed3, theme 7e14725, EDGEkit 1.143.4, REDbridge 0.24.0, a copy of PairGame, a scratch Desk, no game): **NP-1 to NP-7 as expected**; the Looks of NP-3, NP-5, NP-6 and NP-7 are open, with pictures on EDGEweb's results page. A copied point is the bone's joint inside the body, so in NP-3 and NP-6 the hand sinks into the chest. A held hand, dragged at 3.67 s: as expected, three times. **NP-8 failed**: the second H did nothing, since the keyboard was on the tracks the first H hid. Fixed the same day: the keyboard goes to **Show** and back (four presses and one after a click on Hide, in a test copy of VS Code). Also from the run, fixed and checked there: Esc right after the time slider lets go of a grabbed bone; Undo brings back what Revert took out, changes left from an earlier day too (it could not in a tab just opened); the whole head shows in a new animation. By type check and build only: a held hand's message is short enough for the bottom line, whose tooltip has it whole, and goes with a later click; "playhead" is "time marker" everywhere.

The Looks, the owner, 2026-12-28, on EDGEweb's results page: NP-3 and NP-7 passed ("Yes"). NP-5: "It looks pinned properly on the other person", which names another person where the step has only V, so it was asked again, and passed the same day ("NP-5 yes", in REDcode's chat). NP-6: "This one is hard to tell, I will have to do the test myself." It stays on the Current Tests page.

NP-6 run again by EDGEweb's script on 0edae28, 2026-12-28: **not as expected**. The numbers were right, but her elbow bent behind her, the forearm went in through her back and the hand was inside her chest. Two causes, both fixed the same day: Copy Position took the chest's joint, near the back, where it now takes the spot of skin that was clicked (a hand pasted there lies flat on it; a hand, a foot or the hips still copy their joint, so a button's position is exact), and the elbow pointed for the whole move where it did at its start, where it now goes out and down as the hand comes close in front of its own body. Seen in a test copy of VS Code on a copy of PairGame, from the front, both sides and behind: the palm on the chest, the elbow at her side, nothing through the back. `check:timeline` has the elbow's rules (both arms; no jump on the way; a hand beside the body keeps its elbow). A foot pasted on skin stops 8 cm off by its ankle, and a fist by its knuckles: neither looked at yet.

NP-6 on ec948d7, 2026-12-28: **passed by EDGEweb's run** (a copy of PairGame, no game; its pictures looked at from the front, both sides and behind). With the two 0.5 m and 1.8 m apart alike: her palm lies on her chest at the clicked spot, the wrist about 6.8 cm from it, the elbow out to her side, nothing through her back. NP-3 run again there too, as expected: V's left hand on her chest (the owner's own pass stands). So NP-1 to NP-8 have all passed.

2026-12-28, by EDGEweb's script on 9df36a9: **NP-8 as expected**, with Esc, W and E after the slider and the whole head in view. Not yet: Ctrl+Z straight after a click on Revert, since Revert goes grey and the keyboard is then nowhere, and the held hand's message was still cut in a 1439 pixel window. Both fixed the same day: the page's keys go to the view when the keyboard is nowhere or on a button, and the message is "RightHand is held to 5.00 s: move it in the Pair tab", with the place in its tooltip. Tried with real clicks and key presses in a test copy of VS Code: Revert, Ctrl+Z, Ctrl+Y, H twice, and Ctrl+Z after a track's checkbox. The message was not looked at. "Rebuilt from its steps" goes with a later click too.

2026-12-28, by EDGEweb's script on 95ecbed: Ctrl+Z straight after Revert, the held hand's message (whole in a 1439 pixel window) and "Rebuilt from its steps" **as expected**. Not as expected, and new in 95ecbed: while the **Tree** view shows, H, Delete, Ctrl+Z and Ctrl+Y changed the timeline hidden behind it. Also found: Ctrl+Z in a text box left the typed text there, except in the position's numbers. Both fixed the same day and tried with real clicks and key presses in a test copy of VS Code: with a clip selected, H, Delete, S, Esc, Ctrl+Z and Ctrl+Y on the tree change nothing in the timeline, while Delete in the view still works; the search box, the Bones filter and the Make tab's text take back what was typed (the Bones filter a letter at a time). EDGEanim's Create boxes have the same fix, not tried.

2026-12-28, by EDGEweb's script on 967f5bd: the Tree view's keys and Ctrl+Z while typing **as expected**, EDGEanim's Create boxes among them. Not as expected, and older than these builds: a value set with **Enter** in the tree's property grid took two Ctrl+Z, and after an undone tree edit the first Ctrl+S did not apply the timeline's changes. One Ctrl+Z more than the typing went on to another box's words. All three fixed the same day and tried with real clicks and key presses in a test copy of VS Code on a copy of PairGame's `stand_v`: `version` set with Enter and with Tab goes back with one Ctrl+Z, the tab reads as saved, Ctrl+Y sets it again; then one Ctrl+S applies the timeline; four Ctrl+Z in the search box leave the Make tab's words alone. The atlas view's rectangle and a place in metres have the same fix for Enter, not tried.

2026-12-28, by EDGEweb's script on 93f2e9e: the three fixes **as expected**, the atlas rectangle, a text value and a place in metres among them. Found, and fixed the same day:

| Found | Now |
|---|---|
| A change saved in an animation's tree was lost, without a word, by the next Apply or Ctrl+S on the timeline | The animation's record marks it (`treeEdited`), and Apply, Undo, Redo and a save from Blender ask first; `anim_edit` refuses it unless told (`overTree`) |
| Ctrl+Z on the timeline or in the 3D view also took back the last edit in the tree | It takes back the timeline's step only |
| Ctrl+Z past the typing in a position box went on to the search box | It stops at the box |
| A refused undo after a rebuild left the tab unsaved | The tab reads as saved again |
| Apply with an unsaved tree edit did nothing and gave no reason | It says why |

Tried with real clicks and key presses in a test copy of VS Code on a copy of PairGame's `stand_v`: all five, the question with both Cancel (the steps go on waiting) and Rebuild. Not tried: Undo, Redo and a Blender save with a tree change, and Match in the Pair tab. A tree change saved before this build has no mark, so it is not asked about.

By script, on f75fabf or later, in a copy of PairGame with no game:

| Step | Do | Expected |
|---|---|---|
| TA-1 | Open `stand_v`, press **Tree**, change `version` and press Ctrl+S. Press **Animations**, add a clip on the timeline and press **Apply**. In the question press Cancel, then **Apply** again and **Rebuild** | The question says the animation has changes saved in its tree, and that rebuilding loses them. After Cancel the timeline still says it is not applied, and `version` keeps its new value. After Rebuild the clip is applied and `version` is back |
| TA-2 | The same change in the tree, saved. Then **Undo** in the **Edit** tab, and after it **Redo** | Undo asks the same question first. Redo asks it only if the tree was changed and saved again after the Undo. Cancel changes nothing |

2026-12-28, **passed by EDGEweb's run on 01402c9**: TA-1 (twice) and TA-2. Cancel left the files byte for byte the same.

2026-12-24, by EDGEweb's script on 144734e: at 3.67 s a number typed for V's right hand left the hand where it was, said it had moved and added a clip. stand_v's pair holds that hand on the woman's shoulder from 0.73 to 5.00 s, and a hold comes after every clip, so the hand is right and the words were not. Since then a held hand says it is held, by whom and until when, and no clip is added: for a number, Paste Position, Hold Here and a drag. By script in a test copy of VS Code: the right hand at 3.67 s is refused with that message, also for Hold Here; the left hand there and the right hand at 6.00 s move by the 5 cm typed. The drag and Paste Position were not tried.

### Two or four views at once (the owner, 2026-12-24)

Built 2026-12-24 ([design](design/animation-timeline.html#more-than-one-view-as-built-2026-12-24)): **1 View**, **2 Views** or **4 Views** above the 3D view of an animation. The main view is unchanged; each other view picks Orbit, Eyes, Action, Front, Side or Top.

Checked on 2026-12-24 in Chrome on a harness page with a copy of the owner's animation and a second person, both with bodies and heads: every kind draws the same moment; V's head is gone through V's eyes and there from outside, whichever of the two the main view is; the Action view is black with a note until there is a key; Front, Side and Top slide and zoom and an Orbit turns; Swap in Top, Eyes and Orbit; a bone picked and its handles in the main view only; the kinds kept after a reload and the cameras after a rebuild; two views side by side, and stacked when tall; one view the same size as before. A frame took 7 ms with one view, 10 ms with two and 12 ms with four (2320 x 976 pixels in all, on this PC). No page errors. Typecheck, build, unit checks, `anim-edits` and EDGEanim's checks pass. Not yet run in VS Code.

By hand (RC56). In VS Code open the folder E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode and EDGEanim** in Run and Debug (the list at the top of that view) and press F5. If that window is open already, close it and press F5 again. Do every step in the new window. The game is not needed, and nothing goes into it.

| # | Do | Expected |
|---|---|---|
| MV-1 | File > Open Folder..., C:\Users\VYRAL\Documents\PairGame. Click the EDGEanim icon at the far left, and in its **Project** view click **stand_v**. In the row above the 3D view, in the list that says **1 View**, pick **4 Views** | Four views in a square. The top left one has a yellow border and says **Main view** in its bottom corner; the other three say Eyes, Front and Side in lists of their own |
| MV-2 | **Look:** Press play under the views and watch all four for one round | All four show the same moment. In Eyes, V's own head is not in the way; in the others V has a head. Do all four move smoothly? |
| MV-3 | **Look:** Press pause. In the main view click V's left hand. If rings show and not arrows, press **Move** in the box at the top left. Then drag one of the arrows | The arrows show in the main view only. The hand moves in all four views while you drag, before any **Apply**. Is it easy to see in Front and Side where the hand is going? |
| MV-4 | In the Front view drag with the left mouse button, then turn the wheel. Then pick **Orbit** in that view's own list and drag again | Front slides and zooms but never turns. As Orbit it turns. The main view does not move with either |
| MV-5 | In the view that says Side, pick **Action** in its list. Then drag the slider under the views slowly from 1.00 s to 4.50 s | That view goes round the two people, along the animation's own Action Camera. The other views stay where they are |
| MV-6 | In the view that says Eyes, press **Swap**. Then press **Swap** in that same view again | V's eyes become the main view, with **Key View** and **Auto Key** in the row above, and the main view's Orbit goes to the small one. The second press puts both back as they were |
| MV-7 | Press **Apply** on the timeline and wait until the views are back. Then close the stand_v tab and click **stand_v** in the Project view again | After Apply each view has the same kind and the same camera as before. After opening it again there are four views of the same kinds, each fitted afresh |
| MV-8 | Pick **2 Views**, then drag the edge of the side bar or the window until the 3D part is taller than wide. Then pick **1 View**, and press **Undo** in the **Edit** tab once | Two views stand side by side, and one over the other when it is tall. With 1 View the view fills the whole space again, and Undo takes V's left hand back to where it was before this test |
| MV-9 | **Look:** Close the stand_v tab and click **stand_v** in EDGEanim's **Project** view again. Click the small arrow in the middle of the divider between the 3D view and the panel on its right (Make, Edit, Pair, Animations, Bones). Then click **Pair** in the narrow strip that is left at the right edge | The panel slides away and the 3D view takes its space. The strip has the five tab names, one under the other. A click on **Pair** brings the panel back on the Pair tab, as wide as before. Does it feel like a drawer? |
| MV-10 | Click an empty part of the timeline and press **P** twice. Then drag the divider to the right edge of the view and let go. Then close the stand_v tab and open it again from the Project view | The first P hides the panel, the second shows it. The drag hides it too. The tab opens again with the panel still hidden; press **P** to have it back |

2026-12-28, by EDGEweb's script (edgeanim e623f85, redcode 9616ed3, theme 7e14725, EDGEkit 1.143.4, REDbridge 0.24.0, a copy of PairGame, a scratch Desk, no game): **MV-9 as expected** (the 3D view 757, 991 and 757 pixels wide). Its Look is open, with a picture on EDGEweb's results page.

MV-9's Look passed, the owner, 2026-12-28, on EDGEweb's results page: "Yes", it feels like a drawer. That closes the test.

Results: MV-1 and MV-2 passed, the owner, 2026-12-24 (the views play smoothly together).

MV-3's Look passed, the owner, 2026-12-25 ("Yes": it is easy to see in Front and Side where the hand is going). MV-9 is left.

2026-12-24, by EDGEweb's script on fd9f324, in EDGEkit 1.143.4 with scratch projects, no game: **MV-4, MV-5, MV-7, MV-8 and MV-10 as expected.** MV-6 not: after **Swap** to Eyes, **Key View** and **Auto Key** came only when the time moved, and stayed after the swap back. MV-3's Look is the owner's; MV-9 not run.

**MV-6 rerun by EDGEweb's script on 144734e: as expected**, the header's size and the narrow tabs too.

**MV-6 fixed the same day**, by script in a test copy of VS Code (PairGame's stand_v): Swap to Eyes shows both buttons at once, Swap back hides them at once, and the main view's own list does as before. Also from the run: the side panel's tabs go on a second row when they do not fit (**Bones** was cut off), and the size in the header follows a save, Apply and Undo.

The drawer in the sector view, by EDGEweb's script the same day: the arrow, P, the drag and the strip work. The panel's width was not kept when the file was opened again, fixed the same day (it is kept with the mesh and animation views' width; type checks and build only), and its Properties tab, cut off at 180 pixels, goes on a second row since 144734e. On 2026-12-28 its script saw the width kept in the sector view (364, 284 and 224 pixels), a hidden panel stay hidden, and a mesh opened alone get the same (redcode 9616ed3).

MV-9 and MV-10 are the side panel's drawer, built the same day at the owner's word. Checked in Chrome on harness pages: the arrow, P (not in a text box, not with Ctrl), a drag to the edge and back, a click on the strip and on a name; the width kept; hidden still after a reload, with four views too; in the mesh view a tool's own tab that comes while the drawer is closed is named on the strip, and that view's 28 selection checks and its tab checks pass. The sector view has the same drawer, not opened yet.

## Animation Timeline TL2 to TL4

Built 2026-11-25 ([design](design/animation-timeline.html#tl2-to-tl4-as-built-2026-11-25)): the timeline under the animation view on a made clip, its live preview, editing blocks, and grabbing a joint.

Checked on 2026-11-25 in Chrome, by script and real clicks, on a harness page that mounts the bundled view (`media/mesh/viewer.js`) with Probe D's made clip `man_stands_relaxed_crosses` (its clip as made, its Pin and Head key) and `crossed_arms_copy` as another made clip, the host faked: the timeline drew the clip as made as a block and the two steps as marks; Add Move made a right hand move around the playhead with its blend; a click on the left wrist grabbed it and a drag up on the handle made a left hand move with a key at the playhead, the arm bent by IK in the preview; a drag past a neighbour stopped, a drag back moved the block, Ctrl+Z and Ctrl+Y undid and redid it; S split a move and Delete took the second piece out; Apply sent the whole list with the clip as made in it; Add, a made clip, read `crossed_arms_copy` through the host and placed it; its lane's checkbox turned the track off and on; a click on its jump tick added a blend before it and the jump went; the end marker dragged to 4.70 s made the clip 4.70 s long; the lane menu's Move Down swapped two tracks. No page errors. It found one fault, fixed in anim-core the same day (a step in the motion below a block's edge was taken for a jump), and one in the page (the Edit tab's form took every joint click).

By hand, with F5 **Run REDcode** on a project with a made clip (Probe D's project: `C:\Users\VYRAL\Documents\AnimProbeD`), its own set open on the animation view:

| # | Do | Expected |
|---|---|---|
| T1 | Look under the view | The **Timeline**: the clip as made on Track 0, the clip's other steps in a Steps lane, the playhead moving as it plays |
| T2 | Stop at about 2 s. Click the right wrist joint, then drag its green handle up | A Right Hand move appears around the playhead with a blend after it; the hand goes up and the arm bends; the status says it plays the timeline as changed |
| T3 | Play | The hand rises into the key, holds, and the blend carries it back into the motion with no snap |
| T4 | **Turn** (or E), drag a ring | The hand turns; the same key holds the turn |
| T5 | Drag the move sideways, its right edge, a diamond; then Ctrl+Z | Each changes it and the preview follows; Undo puts it back (or ↶ if VS Code takes Ctrl+Z) |
| T6 | Put the playhead in the move, press S, then Delete | It splits in two; the second piece goes |
| T7 | Add, a made clip; then click its red jump tick | A block of that clip at the playhead on a new track; the tick adds a blend and goes |
| T8 | Uncheck that lane; right-click a lane, Move Down | The track leaves the clip; the lanes swap and the upper one wins |
| T9 | Drag the end marker (▼) earlier | The clip shortens; the time shows the new length |
| T10 | **Apply** | The clip rebuilds with the timeline and the other steps; the view reopens on it, as applied |
| T11 | In the game (the pack's Swap or Pack and Play) | The clip plays as it did in the view after Apply |

Result, EDGEweb's session by script on 2026-11-25 (EDGEkit 1.143.1 trial on a scratch profile, the checkout at 29bb383, REDbridge 0.19.0, a copy of AnimProbeD, real clicks, drags and keys over CDP at 1920x1032): **T1 to T10 pass** on what a script can read, after one finding in T7. **Not judged** (the owner's): whether T3 is smooth with no snap, how the arm and hand look in T2 and T4. **T11 not run** (the game).

- T1: Track 0 "as made 0.00 s-4.97 s", the Steps lane with the Pin and the Head key. T2: at 2.00 s a click on the right wrist grabbed RightHand; a drag up made "Move RightHand (by IK) on track 1, 1.00 s-3.00 s, 1 key" with its blend at 3.00 s; the hand up beside the head in the picture. T3: Play ran and looped. T4: Turn and a ring drag changed the hand, still one key.
- T5: a sideways drag, the right edge and a diamond each changed it; **Ctrl+Z and Ctrl+Y went to the timeline, not to VS Code**, one change each. T6: S split the move at 1.50 s, Delete took the second piece. T8: the checkbox off and on; Move Down swapped the tracks. T9: the end marker to 4.70 s. T10: Apply in under 6 s, the same tab, the record's `edits` with the anim, pin, key, both blends, the move, the added clip and `end` 4.70.
- **T7, found:** with the playhead at the end of the move, Add put `crossed_arms_copy` on the move's track (a clip's length is not known until it is read, so it was taken as 1 s), over the blend there. With the playhead inside the move it went on a new track, with its jump tick; a click on the tick added a blend.
- Noted: a move's blend stayed where it was when the move was dragged or trimmed, leaving a gap; the red line "RightHandRing3 cannot be used here" (the Edit form, from clicks on finger joints) stayed for the whole test; the right wrist was hard to hit among the helper joints round it (RightHand answered at one point of a 4 px grid). As meant: T6's Delete took the piece with the only key, so the applied move has no keys.

Fixed the same day (not run again in VS Code or Chrome): Add, an animation goes on a new track above the others, as its button says; a move's or an animation's blend (the one starting where it ends) follows its end when it is dragged or its end trimmed, and stops it at a neighbour too; a click near a hand or a foot takes it over the helper joints within reach; and when the timeline takes the joint, the Edit form says nothing about a bone it cannot use.

**The owner, 2026-11-26** (F5 on main, AnimProbeD's `man_stands_relaxed_crosses`): **T2 and T3 pass** (the arm bends after the hand; Play rises into the key and blends back with no snap). **T4 not passed: Turn was not found**, since Move, Turn and Let Go were only in the timeline's own bar. Fingers took the ring handles, but there was no way to move a finger as the arm moves. Asked the same day, built and checked in Chrome on the timeline harness, not yet run by the owner:

- **The grabbed joint's buttons in the 3D view**, top left: its name, **Move** (only for a hand or foot, the root or hips, or any bone of a rig that is not a person), **Turn** and **Let Go**. A finger, the spine, a forearm or the head only turns, and W leaves them on Turn. Checked: LeftHand showed Move lit, Turn and Let Go, and Turn lit Turn in both places; RightForeArm showed Turn only, and W kept it there.
- **The timeline's tracks scroll up and down** when they do not all show: the wheel scrolls them (Shift+wheel scrolls time, Ctrl+wheel zooms; with every track in view the wheel scrolls time as before). The ruler and each checkbox stay lined up. Checked: 7 lanes in the 150 px box, a real wheel scrolled them 125 px, the ruler stayed on top.
- **Play and Play Backward become Pause** while they play, and pause where they are. **Stop** stops and goes back to the start. Checked: Pause held the frame, Play went on, Stop showed 0.00 s, and each button turned back to Play.

Retest (owner): R1 grab the right wrist, click **Turn** in the view's corner, drag a ring (T4 again); R2 add tracks past the box's height (Add, Animation: this clip as made, several times) and scroll them with the wheel; R3 Play, Pause, Play, Stop, then Play Backward and Pause.

Asked the same day after R1 to R3 were given, built and checked, not yet run by the owner:

- **Curl and Fist** (in the view's corner, on a person's hand or finger): Curl bends the grabbed finger's joints together, Fist every finger and the thumb; right closes, left opens; one move on those bones at the playhead, keyed with each joint's turn, one Undo a drag. Checked: in Chrome, Fist on LeftHand made "Move 14 bones" with one key; in Node with three.js on man_base's rig (a scratch script), each joint alone bends its fingertip toward the palm, the palm side confirmed by the rig's own relaxed fingers leaning to it, and a full curl brings the index tip back to its knuckle, tucked in (the bends then lowered to 70, 90 and 60 degrees, the thumb's 30, 50, 40).
- **Delete Track**: in a lane's right-click menu, as a button in the bar when a track is selected with no block, and Delete with the track selected (a click on an empty part of its lane). Undo brings it back. Checked in Chrome: 3 lanes, the menu took one, Delete took another.

Retests: R4 grab the right hand, drag **Fist** right and back; grab a finger joint, drag **Curl**; Undo once a drag. R5 right-click a lane, **Remove Track** (it was Delete Track); click an empty part of another lane, press Delete; Undo.

Asked the same day after R4 and R5 were given, built and checked in Chrome on the timeline harness, not yet run by the owner:

- **Bones tab** beside Edit and Animations: every bone as an indented tree, a filter (words in any order, the list flat while filtered), a click selects the bone in the view (grabbed with the timeline, marked without it), and the row of the bone selected in the view lit. Checked: 71 bones; "right index" left RightInHandIndex and RightHandIndex1 to 3; a click grabbed RightHandIndex2.
- **A click on a move's block selects its bone** in the view (a hand or foot's move its hand or foot, a move on several bones its first). Checked: the Curl's 3-bone move grabbed RightHandIndex1, and its row lit.
- **The track menu:** New Track Above, New Track Below (an empty track kept until removed), and Remove Track. On a clip, Move Clip Up and Move Clip Down first: to the next track that way when it has room at the clip's time, else a new track made next to it; its blend goes along. Checked: down to a free track, down with none below (a new track), up to a free track.
- **Tracks stay** when a clip moves off them or is deleted, until removed (found in the check: a track the clip left vanished, and the lanes shifted).
- **Dragging empty track space** (a grab cursor) moves the track up or down the order; a click there still moves the playhead. Checked: the top track dragged to the bottom, the grabbing cursor while dragged.
- **Dragging a clip up or down** moves only the clip (and its blend), onto a track with room at its time; no track is made by a drag. Checked: onto a track with an overlapping clip it stayed; onto a free track it moved.

Retests: R6 the Bones tab, its filter, a click on a bone; R7 click a move's block; R8 New Track Above and Below, Move Clip Up and Down (to a free track, and with none: a new one), Remove Track; R9 drag a track by its empty space; drag a clip up and down onto a free track and onto one with no room.

Asked the same day after R6 to R9 were given, built and checked in Chrome on the timeline harness, not yet run by the owner:

- **The Bones tab as a tree**, with the CR2W tree's rows and twisties: each bone with children folds; at first every bone is open but the hands, so the fingers wait under them; selecting a bone in the view opens its parents. A thin yellow scrollbar (Chromium ignores the `::-webkit-scrollbar` styles when `scrollbar-width` or `scrollbar-color` is set, and drew its arrows: found in the check), and a × at the filter's end (Esc clears it too). Checked: 31 of 71 rows at first, the root's twisty folded all to 1 and back, "pinky" left 8, × cleared it.
- **Add Clip** under the list: a move for the selected bone (1 s, its hand or foot by IK, else the bone) and a 0.5 s blend after it, on the selected track at the time marker, shorter when the next clip there is nearer; the bone stays grabbed to pose it. Greyed, with why in its tooltip: no bone, no track, the marker inside a clip there, or the next clip right after it. Checked: greyed with each reason; on a new empty track at 0 s it added "Move RightHand (by IK) 0.00 s to 1.00 s" and its blend to 1.50 s, then greyed (the marker now inside it). Found in the check: at the clip's very end (4.967 s against frame 149, 4.9667 s) it counted the marker inside the clip; half a frame's slack now.
- **The time marker on the ruler** shows a grab cursor, grabbing while dragged. Checked: grab at the marker, the plain cursor 600 px away.

Retests: R10 the Bones tree (fold and open, the filter's ×, a bone selected in the view opening its parents, the yellow scrollbar); R11 Add Clip greyed with no track selected and with the marker inside a clip, then on an empty track; R12 the ruler's grab cursor on the time marker.

Result of R1 to R13 and the trim, EDGEweb's session by script on 2026-11-27 (EDGEkit 1.143.2 trial, the VSIX of main 942e29e, REDbridge 0.19.0, a copy of AnimProbeD; real clicks, drags and keys over CDP): **as expected on what a script reads**; the looks are the owner's. Nothing was applied, and T11 needs the game.

- R1 (T4): RightHand grabbed from the Bones tab; the view's corner showed Move, Turn, Fist, Let Go; Turn lit in both places; a ring drag made a move with one key and its blend, the rings turned.
- R2: 8 lanes in the 150 px box; the wheel scrolled them, the ruler stayed on top. R3: Play and Play Backward became Pause and held; Stop went to 0.00 s.
- R4: Fist on RightHand made one 14-bone move, Curl on RightHandIndex1 a 3-bone one; one Undo took each. Dragging back toward open not tried. **Found:** the Fist slider stayed at 0.93 after its Undo, and on the next bone grabbed. Fixed the same day (not run again): the slider keeps its value only while the joints are still in that bend, and goes back to 0 after an Undo.
- R5: Remove Track in the lane menu, and Delete on a selected empty lane, each took a track; Undo twice brought both. The bar's own button for a selected empty track not looked for.
- R6 and R10: the Bones tree, its filter (`right index`), a click grabbing the bone and lighting its row, parents opened, the root folding all, Esc and × clearing the filter, the 6 px yellow scrollbar. The counts differ from the notes: 115 rows at first and `pinky` 16, since this body's helper joints (`mscl_JNT`) are in the tree, with Muscles on or off.
- R7: a click on a move's block grabbed its bone. R13: the bar's segment text before and after the key, with its tooltip.
- R8, R9: New Track Above and Below, Move Clip Up and Down (to a free track, else a new one), Remove Track; a track dragged by its empty space; a clip dragged onto a free track moved with its blend, onto a busy one stayed.
- R11: Add Clip off with no bone and with the marker inside a clip, each saying why; on an empty track it added a 1 s move and its blend. "No track selected" not seen: a track was always selected. R12: the grab cursor on the ruler at the marker only.
- The trim: a drag from just inside a move's right edge (the ew-resize cursor) shortened it, and its blend followed.
- Noted: the Edit list keeps a "Track 2" line for a kept empty track beside a clip now on track 2, after tracks were reordered.

Retest: R4's Fist and Curl Undo (the slider back to 0).

**Use in Timeline** (the owner asked, 2026-11-26; built, type-checked and unit-checked, not run in VS Code: it crosses two tabs, which the harness has not): U1 open AnimProbeD's `man_stands_relaxed_crosses.anims` (a made clip, with its timeline) and put the marker at 1 s; U2 from Game Assets open `base\animations\npc\generic_characters\male_average\interactive_scene\generic_male_average__stand__2h_fists__01.anims` in its own tab; U3 on its clip's row in the Animations tab, click **Use**: the made clip's tab comes forward with `stand__2h_fists__01` on a new track at 1 s, and the game file's tab says so; U4 set the block's **On** to `rightFingers`: the fist on the right hand only, as G3; U5 close the made clip's tab and click Use again: it says to open a made clip first.

**Clip search** (the owner asked, 2026-11-26; built, `scripts/unit.mjs`'s clip index check passes (96 in all), the search over the real index measured at 10 to 30 ms, and the form run in Chrome on the timeline harness with canned answers from the real index: Read Clips, hits, a click filling the form, Open, Add from a row, the form kept through a redraw; not run in VS Code): S1 on the made clip's timeline, **Add…**, **Animation: a game clip…**: a row opens under the bar with the search box focused; S2 type `fist`: it says the clips are not read yet, with **Read Clips**; S3 click it: a notification counts the files, and after about two minutes the list shows `fists_idle`, `idle__fists` and the rest, "this rig" in yellow first, with "528" in the count line; S4 type `fist idle`: fewer rows; click `idle__fists`: the set and clip boxes fill; S5 **Open** on it: `photomode__male__idle.anims` opens beside, at `idle__fists`; S6 back on the made clip, move the time marker, then **Add** on the row: a block at the marker on a new track, the form closed; set its **On** to `rightFingers` (a fist on the right hand); S7 close and reopen VS Code, search again: no Read Clips, the list at once (kept in the cache); S8 Read Clips and Cancel in the notification: nothing kept, Read Clips offered again.

Result, EDGEweb's session by script on 2026-11-27 (EDGEkit 1.143.2 trial on a scratch profile, the VSIX of main 942e29e, REDbridge 0.19.0, game 2.5 read only, a fresh copy of AnimProbeD whose made clip already had a LeftHand move; real clicks, drags and keys over CDP at 1920x1032):

- **Clip search S1 to S8 as expected.** S3: the notification counted to 14,016 files and the list came after 138 s, "this rig" rows first, "60 of 528 shown". S4: `fist idle` 87; a click on `idle__fists` filled the set and clip boxes. S5: Open opened `photomode__male__idle.anims` beside, at `idle__fists`. S6: "Animation idle__fists on track 2, 0.50 s", On set to `rightFingers`. S7: after a restart, the list at once. S8 (run before S3): Cancel at 1,300 files; nothing kept.
  - **Found in S8:** the form still said Reading… 8 s after Cancel. Fixed the same day (not run again): Cancel answers the page at once, and a batch read again file by file stops at Cancel too.
  - **Found after S3:** "Read 146,814 clips in 14,016 files" showed in the error colour. Fixed the same day (not run again): it shows as plain news.
  - Noted, not judged: with On "every bone", `idle__fists` (0.03 s) bends the body forward about 90 degrees, the same in the game file's own tab, so it is the clip (a photo mode hand pose, meant for the fingers).
- **Use in Timeline U1 to U4 as expected; U5 different.** U3: the made clip's tab came forward with "Animation stand__2h_fists__01 on track 2, 1.00 s", and the game tab said so. U4: On `rightFingers`.
  - **U5, found:** with the made clip's tab closed, Use said "Webview is disposed", not to open a made clip first. The cause: once a tab is closed, VS Code's `panel.webview` throws, and the clean-up read it, so a closed tab stayed listed as a timeline. Fixed the same day (not run again): the clean-up keeps its own reference.
  - **Noted, for the owner:** closing the made clip's tab with timeline changes not applied asks nothing, and the changes are lost (they live only in the page until Apply).

Retest: U5 again; S8's Cancel (the form goes back to Read Clips at once); the line after Read Clips in the plain colour.

**Saved as you go** (the owner's answer to the note above, 2026-11-28: keep the unapplied steps in the clip's record; built, type-checked, `npm run check:draft` in `packages/anim-core` passes 10 of 10 on a made-up project; the page and host not run): D1 on AnimProbeD's made clip, add a move on the timeline and add a Pin in the Edit tab, without Apply: the status says the steps wait for Apply and are kept if the tab closes; D2 within a second of the last change, close the tab: no question; the record `man_stands_relaxed_crosses.edgefab.json` has a `draft` with both, and `edits` as before; D3 open the set again: it opens on the Edit tab, the move and the Pin back, the timeline playing them, Apply lit; D4 **Revert**: the record's `draft` goes; D5 make a change again, then **Apply**: the clip rebuilds and the record has no `draft`; D6 make a change, then **Undo**: the record has no `draft` (Undo drops unapplied steps, as before); D7 with a `draft` in the record, an assistant's `anim_edit` stops and names it; `anim_edit_info` shows it.

Result, EDGEweb's session by script on 2026-11-28 (a trial EDGEkit on a scratch profile, real clicks and keys over CDP, the VSIX of main 074a51d, REDbridge 0.19.0, game 2.5 read only, a fresh copy of AnimProbeD; nothing used a key): **D1 to D7 as expected, D2 twice; one finding in D4.**

- D1: a timeline move (RightHand by IK, with its blend) and an Edit tab Pin (RightFoot 1 to 2 s), no Apply. The record had a `draft` (7 steps) right after the move, before the Pin. Noted: the status said "8 steps wait for Apply", counting the 5 applied ones too.
- D2, quick: a third change and Ctrl+F4 2 ms after the Add Step click returned. No question; the record's `draft` had 9 steps ending with the new Pin, `edits` the same 5. Slow (5 s): `draft` 10, `edits` 5.
- D3: it opened again on the Edit tab with the steps, the timeline showing the move, its blend and the pins, playing them, both Apply buttons lit. Noted: a clip with no draft also opens on Edit, so this does not tell the two apart.
- D4: **Revert** put 5 steps back and the record's `draft` went. **Found:** the status still said "Not applied yet: 10 steps wait for Apply…", with Apply and Revert off, until the next change.
- D5: Pin, Apply: the `.anims` rewritten (40,543 to 40,559 bytes); the record `edits` 6, no `draft`. D6: Pin (`draft` 7), then Undo: 5 steps, the `.anims` back to 40,543 bytes, no `draft`, Redo lit.
- D7 (redcode-mcp from the same commit): with no draft, `anim_edit_info` has no `draft` key. With one (6 steps), `anim_edit_info` gave it and its `draftNote`; `anim_edit` stopped with "…has 6 step(s) the modder changed in REDcode and has not applied…, pass overDraft: true to edit anyway"; `anim_edit_info` after it gave the same draft, and the record was unchanged. `overDraft: true` not run.

Fixed 2026-11-29 (not run): the status line clears when the steps are back as applied (Revert, or changed back by hand), and it counts what changed: "Not applied yet: 3 steps added or changed, 8 steps in all…", with steps taken out counted too. Retest D-R1: a Pin, then Revert: the line clears; D-R2: a Pin and × on an applied step: "1 step added or changed, 1 taken out".

Retests of the night before's fixes, the same run:
- R4's Fist after Undo: **different.** The carry-over to the next bone is gone (LeftHand read 0, and RightHand again 0), but at the Undo itself the slider stayed at 1 while RightHand stayed grabbed. EDGEweb's guess from the bundle was right: with no timeline preview left, the page returned before the sliders were set again. Fixed 2026-11-29 (not run): they are set from the applied clip's pose. Retest R4 again.
- S8's Cancel: **different.** The form said Reading… and offered Read Clips again 11.6 s after Cancel (in an earlier run, not within 9 s). The cause: after Cancel the page searched again, and that search waited on REDbridge, still on the batch it was reading. Fixed 2026-11-29 (not run): Cancel puts the Read Clips button back at once, with no search. Retest S8 again.
- The line after Read Clips: as expected, "Read 146,814 clips in 14,016 files" in the body's colour after a full read (136 s).
- Retests by EDGEweb's script on 2026-11-29 (main da96b9c, REDbridge 0.21.0, the scratch project AnimProbeD), **all as expected:**
  - D-R1: a Pin, then Revert: no line at all, Apply and Revert off, the record with its 5 edits and no draft.
  - D-R2: a Pin and × on an applied step: "Not applied yet: 1 step added or changed, 1 taken out, 5 steps in all…"; Revert put the 5 applied steps back and cleared the line.
  - R4's Fist after Undo: dragged to 1, then Undo on the timeline: the slider read 0 at 150 ms and stayed 0, RightHand still grabbed, the two steps gone.
  - S8's Cancel: Cancel at "1300 of 14016 files": Read Clips offered again 159 ms later, and no clip index written.
  - D7 with `overDraft: true` (redcode-mcp from the same commit, a scratch copy of the project with a draft of 6): `anim_edit` answered the 5 applied steps and the new pin with no draft; the record then has 6 edits and no draft, so the modder's unapplied step is dropped, as the flag says. Noted: redcode-mcp with no bridge setting of its own started the REDbridge in the owner's VS Code storage (read only, ended with the server), as it is made to.
- **The owner, 2026-12-02** (the laptop, the vsix of main 2c3b788, a copy of AnimProbeD): **T4 passes** (R1: Turn in the view's corner, the hand turns, one key). **R4:** the Fist slider's Undo goes back to 0 and dragging it back opens the hand (R4.2, R4.3 pass), and Curl's Undo straightens the finger (R4.5 passes). **Not yet natural:** at full Fist the **thumb curls outward**, not in across the fingers, and in each finger the **second bone from the tip (the middle joint) bends too little**, stiff, in Fist and in Curl alike (R4.1, R4.4). The cause, read from the rig and the code: Curl bends each joint about its own direction crossed with the palm's normal, by 70, 90 and 60 degrees (the thumb 30 and 50; man_base's thumb has two joints, `Thumb1` and `Thumb2`, under `InHandThumb`, which carries no weight and is not bent). A real fist bends the thumb across the palm, from its base, which that axis does not give.
- **T11 passes** (the owner, 2026-12-02, on the dev PC): the timeline's clip plays in the game as it did in the view after Apply. With it, every step of the test has passed; what is left are the fist's looks above, for TL10.
- U5: as expected. With the made clip's tab closed, Use said in the game file's tab: "Open a made clip in the animation view first: its timeline takes the clip". No error.

Found by the owner the same day: on a move with one key in its middle, a click after the key seemed to do nothing, and the ease's label did not read "Into key 1". The click did select the move, but after its last key a move holds, so there was no ease to show, only the "1 key" count; and "Into key 1" was there in the dim text, easy to miss beside the count. Changed: after the last key, the click lights that stretch and the bar says "After key 1: holds it to the clip's end" (its tooltip: the blend after the clip carries it back, and has its own ease); before a key, the bar says "Ease into key N" in plain text, the first stretch's tooltip naming the clip's left edge. Checked in Chrome on the harness: both halves of a 2 s move with its key at 1 s. Then, the owner's word: the stretches between a move's keys are **segments**; the bar reads "Segment into key N", then **Ease** before its list as a blend's bar has it, and "Segment after key N: holds it to the clip's end". Retest R13: click before and after a key.

**A game clip on the fingers only** (G1 to G6, the owner's test of laying a game clip on some bones): the game's `base\animations\npc\generic_characters\male_average\interactive_scene\generic_male_average__stand__2h_fists__01.anims` holds one clip, `stand__2h_fists__01` (6.53 s, on `man_base.rig`, as Probe D's made clip). G1 Stop, so the playhead is at 0. G2 Add, Animation: a game clip…, that set path and clip name, Add: a block on a new track, its jump marks red. G3 in its bar, **On**: `rightFingers`: the right hand closes into the game clip's fist, the arms still crossed as made. G4 Play: the fist holds through the clip; the block runs past 4.97 s, so drag its right edge (or the end marker) back to the clip's end. G5 a second block for `leftFingers`, or the first set to `rightHand` to take the wrist's turn too. G6 Apply: the clip rebuilds with the fist; Undo or Revert puts it back.

Retest of those fixes, EDGEweb's session by script on 2026-11-25 (e3fd0b8, a fresh copy of AnimProbeD): T7 passes (Add at the end of the move went on track 2, with its jump); the move dragged sideways took its blend along (3.00-3.50 s to 2.80-3.30 s); five clicks round the right wrist each grabbed RightHand, with no red line. **Not confirmed:** trimming the move's end, since its edge now meets the blend's and a drag 2 px inside the move took the blend's edge, which stopped at the move. Fixed the same day: where two blocks meet, the one the pointer is inside takes the drag. Not run again.

## anim-core check

`node packages/anim-core/scripts/check.mjs <REDbridge.exe> <game folder> <Probe D's project folder>` ([design](design/animation-tools.html#at1-as-built-2026-11-22)). It needs the game, the Uthana key in the shared store and Probe D's project; it starts no paid job and writes only into a scratch folder.

| # | Checks |
|---|---|
| 1 | The probe's own fit and replace, into a fresh project from Probe D's downloaded motion |
| 2 | The library's fit: every channel, on the game's own skeleton (rest pose within 0.04 degrees) |
| 3 | The library's add and replace into another fresh project; both sets byte for byte the probe's; the replaced set keeps its 292 clips |
| 4 | Uthana: the key works; the stand-in uploads to Probe D's character; a second ask uses the record; the record holds no key; the download matches the probe's file |
| 5 | A made clip in its own set with its `.glb` and record (EDGEfab #7's layout); made again, its id stays |
| 6 | The woman's rig: her reference clip's 71 bones, all in her stand-in |
| 7 | `rigFor`, clip names, costs |

Run 2026-11-22 with REDbridge main (0.18.0 and the fallback frames fix): **pass, 18 of 18**, after two fixes found by the first run (the woman's reference clip, `-0` in rest translations). Then **20 of 20** with EDGEfab #7's layout, and EDGEdir's own reader (`projectAnims`) found both made clips in the check's project.

## Animation Tools AT2

Making clips in REDcode ([design](design/animation-tools.html#at2-as-built-2026-11-22)): the Make panel in the animation view, the commands, and the first paid Generate through REDcode. Two Generates, about $1 on the owner's Uthana account; the rest is free. REDbridge 0.18.0 is enough, and is the release's minimum (2026-11-22: 0.18.0 reads any service id, and the fit clears fallback frames itself); on 0.18.0 step 1's row reads `uthana`, where REDbridge 0.19.0 names it Uthana.

| # | Do | Expected |
|---|---|---|
| 1 | F5 with **Run REDcode with Opens Test (no other extensions)**, the folder `C:\Users\VYRAL\Documents\AnimProbeD` open. Look at the Keys view | Uthana is listed, set |
| 2 | In Game Assets, open `base\animations\npc\generic_characters\male_average\interactive_scene\generic_male_average__stand__2h_on_sides__01.anims`; press **Make** in the animation view's bar | A panel above the clip list: the words, the model (3.0, $0.10/s), the length (5 s), In place, As written, a name, **As a new clip in the project**, **Generate, $0.50** and **From a GLB…** |
| 3 | Words: "a man stands relaxed, then crosses his arms and taps his right foot". **Generate** | The stages show under the panel; in a minute or two the new clip opens in a new tab on the base body and plays. The Project view shows `animprobed\anims\man_stands_relaxed_crosses\` with the set, and under source/raw the clip's `.glb`, `.source.glb` and `.edgefab.json` |
| 3b | Look at the new clip's tab | Its Make panel is open: a line says how it was made (Uthana 3.0, 5 s, about $0.50, when, with the grounding rule), and the words, model, length and switches are the ones used |
| 4 | Back in the game set's tab, **Generate** again with the same words and no name | It is made as `man_stands_relaxed_crosses_2`, beside the first |
| 5 | Type the first clip's name (`man_stands_relaxed_crosses`) in Name and press **Generate**; at the question, press Escape | Before anything is paid, a question: **Make It Again** (it keeps its id) or **Keep Both**. Escape makes nothing and the panel is quiet |
| 6 | In the game set's tab, pick `stand__2h_on_sides__01__stretch_arms__01` in the clip list. Press **Make** if its panel is shut. Under **Make a Clip** the picked clip's name shows in yellow; choose **Replace Clip** (beside **New Clip**; Name greys out), then **From a GLB…** and pick `C:\Users\VYRAL\Documents\AnimProbeD\uthana\mz78xjkXMWPK-inplace.glb` | Free. The project's copy of the set opens at that clip, and it waves (Probe D's motion). The note says the copy replaces the game's whole set |
| 7 | In the Project view, right-click `source/raw/animprobed/anims/man_stands_relaxed_crosses/man_stands_relaxed_crosses.glb` and **Add a Clip from GLB**, man's rig, name `crossed_arms_copy` | Free. A new clip `crossed_arms_copy` opens and plays the same motion as step 3's |
| 8 | Start the game with REDnode; **Pack and Play** the project; in the overlay, **Animation Probe D**: **Write and swap**, **Spawn**, **Play**, then **kept** | **kept** now waves (its clip was replaced in step 6); **replaced** waves too (Probe D's replacement) |
| 9 | Optional: the Command Palette's **Generate an Animation with Uthana** (a third $0.50) | It asks the rig, the words and the length, shows the stages in a notification, and opens the clip |

Run 1 (owner, 2026-11-22), in progress: step 3 made the clip with Name empty, as meant (the name comes from the words). Found: nothing showed that Generate was working, and the panel's inputs could still be changed. Step 6 at first made a new clip (`man_stands_relaxed_crosses_3a`), since Replace sat out of sight in a dropdown, so step 8's **kept** still stretched: the choice is now two radio buttons in sight, **New Clip** and **Replace Clip**, with the picked clip's name in yellow under the heading (the owner: short labels, the detail in tooltips), and Name is cleared after each make. Step 6 again, then step 8: **pass**, **kept** waves in the game. Seen in step 8: a brief T pose and a drop before the wave, and the medic about 45 degrees from where he was spawned once it plays. Measured the same day: the fitted wave's heels and toes sit at the game idle's 2.2 cm in all 150 frames (hips 2 cm lower), and its facing matches the idle's within 4 degrees by feet, thighs and shoulders, with no drift; so both look like the game's side (the T pose and settle of a first workspot play; the facing he was spawned with, which his AI idle turns to V before Play), **unverified**, with a check in the game to tell (spawn facing along a street, then at 45 degrees to it). Fixed the same day: while a make runs, every input in the panel is off, the button shows a spinner, the stage and the time so far (its tooltip says it is generating), a bar under it steps through the stages, and a notification shows each stage; a second make from any animation view is refused until it ends. Typecheck, build and unit checks pass; not run in VS Code yet.

Result 2026-11-22, reported by the owner: steps 1 to 9 pass, with 3b, after the fixes above (the busy panel and notification, the made clip's words, New Clip and Replace Clip in sight, Name cleared after a make, Add a Clip from GLB in the Project view's menu). **Animation Tools AT2 passes.** Open, not holding the release: the drop and the 45-degree turn in step 8, measured as the game's side.

### The Project view after a reload

Asked in AT2's run (the owner, 2026-11-22): after **Developer: Reload Window** the Project view came back with every folder shut. Built the same day: the view remembers the roots and folders opened or shut (workspace state `redcode.projectTreeOpen`) and opens them again. Collapse All is not seen by the extension, so folders shut that way open again after a reload until opened and shut by hand. Typecheck, build and unit checks pass; **not run** in VS Code.

| # | Do | Expected |
|---|---|---|
| P1 | Open a few folders under Archive and Raw, shut the Packed root, then **Developer: Reload Window** | The same folders are open and Packed is shut |
| P2 | Shut one of those folders, reload | It stays shut; the others stay open |

Result 2026-11-22, reported by the owner: P1 and P2 pass.

## Clips for V (AT4, REDcode's side)

Built 2026-11-29 ([design](design/animation-tools.html#at4-as-built-2026-11-29)): clips made for V on V's skeleton, from a motion made on the NPC rig, with V's control bones worked out from the body. Checked by script: `node packages/anim-core/scripts/check-v.mjs` (all pass on both of V's skeletons, against the game) and the pack's `check.mjs` (a clip for V made through a fake Uthana and imported on `player_man_skeleton.rig`, 153 nodes, 304 channels). **Not run:** in VS Code, in the game. Since 2026-12-02 the pack is **EDGEanim** (it was Animation Tools, the name the steps below use): in a retest, switch EDGEanim on and off in the Mod Manager.

By hand, with F5 **Run REDcode** on Probe D's project (`C:\Users\VYRAL\Documents\AnimProbeD`). Steps 1 to 6 and 8 to 11 are free (a .glb from Probe D's downloads); step 7 costs about $0.50 on Uthana.

| # | Do | Expected |
|---|---|---|
| 1 | Open `source\archive\probe\anims\probe_d.anims`, the **Clip** tab | Beside the name, a **For** list: For Man (average), For Woman (average), For V (man), For V (woman), on Man (average) for this set |
| 2 | **For V (man)**, **New Clip**, name `wave_v`, **From a GLB…**, pick `uthana\mz78xjkXMWPK-moving.glb` | Made `wave_v`; its tab opens on **V's male body**, which waves as `probe_d__wave` does. Say whether the body looks right, and whether the hands, feet or head do anything odd |
| 3 | The same with **For V (woman)** and the name `wave_vw` | Made on **V's female body**. Say whether the shoulders or hips look stretched (the motion was made on the man's rig) |
| 4 | Pick **Replace Clip** | **For** greys out: a replacement stays on the set's own rig |
| 5 | On `wave_v`'s tab, **Edit**: add a Key on the right hand, **Apply** | The edit plays on V's body; nothing jumps at the hands (their IK targets follow) |
| 6 | **Edit in Blender** on `wave_v` (optional) | Blender opens V's male body with the clip |
| 7 | Optional, about $0.50: **For V (woman)**, words "a woman stands relaxed and waves hello", **Generate** | Made on Uthana's woman stand-in (uploaded the first time), shown on V's female body |
| 8 | In the game, with REDnode 0.78.0 or later and the pack installed (`node packs/edgeanim/build.mjs --install <game>`), REDcode still open on AnimProbeD. In Animation Tools, Character **V (man's body)** or **V (woman's body)** to match your V | **Custom animations** lists `wave_v` (or `wave_vw`); **Spawn** says V is already here |
| 9 | Pick the clip, **Play** | V waves. You see it in first person (V's arms; no third-person view yet). Say whether the camera stays upright and steady, whether V can still walk, and anything odd at the hands |
| 10 | **Stop** | V is free to walk again |
| 11 | Pick the clip for the other body than your V's, **Play** (optional) | Say what happens: the game's own player clips use the man's set for both bodies |

Result (the owner, 2026-12-01, the F5 window on main 5dba309, REDnode 0.83.0, REDbridge 0.22.0, the pack installed from main the same day, a female V): **steps 1 to 8 and 10 pass; step 9 has an issue.** Steps 6, 7 and 11 (optional) were not reported.

- The first `wave_v`, `wave_vw` and `woman_stands_relaxed_pumps` were saved on the NPC rigs (`man_base`, `woman_base`), so the pack listed nothing for V (woman's body). The owner had the wrong **For** picked; made again with **For V (woman)**, `wave_vw` was listed. Not a bug.
- **Step 9:** nothing showed in first person. Seen from EDGEbuilder's free camera, V played it and the arm waved, but **the body looked contorted or twisted**. Cause not found yet. Leads, unverified: the 81 control bones anim-core works out for V (the animation view does not show them: V's bodies there are skinned with the NPC deformations rigs), or the motion being the man's rig's put on the woman's body (`mz78xjkXMWPK-moving.glb` was made on `man_base`).
- **Then (the owner, the same day):** the prompt "a woman stands relaxed and raises her hands in front of her face", generated in Animation Tools for **V (woman's body)** (`hands_vw`, `hands2_vw`), played with both arms and one leg gone; the same prompt for the **NPC woman** (`hands_npc`) played right. **Found and fixed the same day:** Uthana's motions were alike (the same stand-in, 199 nodes, no bad values), and so were the fitted clips, but the V clip read back from its `.anims` was up to 165 degrees off (fingers, hands, `RightLeg`, `LeftFoot`, the hip and chest helpers) where the NPC clip was within 0.3. The V set was an `animAnimationBufferSimd`, the NPC set an `animAnimationBufferCompressed`: a clip for V takes WolvenKit's extras from V's own standing set, which is SIMD, so its `optimizationHints.preferSIMD` was true and WolvenKit's import used its SIMD encoder, which garbles rotations. Made clips now always ask for the compressed buffer (`compressedHints` in anim-core's `fit.ts`, in `writeClipGlb`). `check-v.mjs` now imports the fitted clip and reads it back: before the fix it fails on both skeletons (SIMD, worst 140 degrees), after it passes (compressed, worst 0.04 degrees). REDcode and the pack were rebuilt and the pack installed again. The wave's twist was likely the same fault. Clips made before the fix stay garbled: make them again.

| # | Retest | Expected |
|---|---|---|
| V-R1 | In REDcode (restart the F5 window), `probe_d.anims`, **For V (woman)**, **New Clip**, name `hands_vw`, **From a GLB…** with `source\raw\animprobed\anims\hands2_vw\hands2_vw.source.glb` (Uthana's motion, free), **Make It Again** | Made on V's female body |
| V-R2 | In the game, switch Animation Tools off and on in the Mod Manager, **V (woman's body)**, refresh, pick `hands_vw`, **Play** | V's hands come up in front of the face, in first person; from EDGEbuilder's free camera, the body whole and not twisted |
| V-R3 | The same with `wave_vw` made again with **For V (woman)** from `mz78xjkXMWPK-moving.glb` (optional) | The wave without the twist |

Retest result (the owner, 2026-12-01): **V-R1 passes; V-R2 partly: the legs are back, the arms are still missing.** Read back the same day: `hands_vw.anims` is compressed and matches the clip as made (every bone within 0.3 degrees and 0.01 cm). Against V's own standing clip, the rest pose and parents match, the hand IK targets sit on the hands, the camera's aim stays at the head, and by the middle of the clip both hands are at head height, about 30 cm in front of the face (the side the toes point, as in `hands_npc`, which plays right on an NPC). So the game plays what was made, and the arms' loss is in how it plays it on V, not yet found. The leg in the SIMD clip went with its garbled leg IK target, which suggests the game places V's limbs by those targets. Asked of the owner: a screenshot from the free camera, whether the arms show in REDcode's animation view, and V-R3 (the woman's wave, arms at the sides first).

**Then (the owner, the same day):** the arms were there. In first person V raised both hands, but **the view was turned about 30 degrees counter clockwise**, so only the left hand showed; from EDGEbuilder's free camera both hands rose and the torso faced ahead. **Found and fixed the same day:** V's first person camera bones (`Torso_fppCamera_*`, under `Torso_COG_Control_JNT` and `Torso_Chest_Control_GRP`) hang from the **Root** by the reference's fixed offsets, and in `hands_vw` the Root started turned 38 degrees with the hips turned back: the fit's facing step lines up the hips only. In V's own clip the Root starts at 0. Every clip made **From a GLB** in the project had its Root turned about 37 degrees (`wave_v` and `wave_vw` too, so step 9's twist was likely this as well); the clips generated in place had it at 0. The fit now starts the Root as the game clip's and moves its starting turn onto the hips, every bone's world pose unchanged (`rootAtStart` in anim-core's `fit.ts`, `rootStart` in the report). `check-v.mjs` fits a motion whose Root starts turned 37 degrees: before the fix the camera looks 37 degrees off, after it 0.0, on both skeletons. anim-core's timeline and draft checks pass. REDcode and the pack were rebuilt and the pack installed again. Clips made before the fix keep their turned Root: make them again.

| # | Retest | Expected |
|---|---|---|
| V-R4 | Restart the F5 window. `hands_vw` again as in V-R1 (**For V (woman)**, **From a GLB…** `hands2_vw.source.glb`, **Make It Again**); in the game, switch Animation Tools off and on, **V (woman's body)**, refresh, **Play** | In first person the view looks straight ahead and both hands come up in front of it |
| V-R5 | `wave_vw` again with **For V (woman)** from `mz78xjkXMWPK-moving.glb`, **Play** in the game (V-R3, optional) | The view straight ahead, the wave without the twist |

Retest result (the owner, the same day): **V-R4 passes** (the view looks straight ahead). V-R5 not reported. Also reported: **REDcode's animation view shows V armless**, and the made clip's hands and fingers look stiff and crooked (Uthana's; the owner asks for a spike to graft a relaxed hand from the game's clips, AE4's probe). **The arms, found and fixed the same day:** the game keeps V's arms in meshes of their own (`arms_hq\a0_000_pwa_base_hq__l.mesh` and `__r.mesh`, `a0_000_pma_...` for the man, as the game's `a0_000_p*a_base__full.ent` has them), and the view drew the torso and legs alone. The base body now has parts (`BaseBody.parts` in `src/animsGlb.ts`), exported on the same rigs and sent with the body, and the page binds their skin to the body's bones by name (`bodyScene` in `webview/animViewer.ts`), so the clip and the muscles move them. Checked by script: both bodies' arms export on V's rigs with all 268 joints in the body's. Type check and build; not run in VS Code.

| # | Retest | Expected |
|---|---|---|
| V-R6 | Restart the F5 window, open `hands_vw`'s tab in the animation view | V's female body with both arms, the hands coming up in front of the face; **Muscles** on and off both look right at the shoulders |
| V-R7 | The same on a clip for V (man), such as `wave_v` (optional) | V's male body with both arms |

Retest result (the owner, the same day): **V-R6 passes** (V's female body with both arms), and **V-R7 passes** (V's male body with both arms). Then `wave_v` made again for V (man) from `mz78xjkXMWPK-moving.glb` (its Root now starts at 0, against 37.6 before): the doll has both arms, and **it played on V in the game**, seen from EDGEbuilder's free camera since there is no third-person view (the man's side of V-R5; no twist reported). `wave_vw` (V-R5 itself) not made again.

## Animation Tools pack (AT3)

The REDnode pack in the game ([design](design/animation-tools.html#at3-as-built-2026-11-22); files in `packs/edgeanim/README.md`). Installed in the game's REDnode apps folder on 2026-11-22 (`node packs/edgeanim/build.mjs --install <game>` today). **The pack is EDGEanim since 2026-12-02** (the owner): the runs below used its old name, Animation Tools, its app id `animation-tools` and its own project `Documents\REDnode\Animation Tools`; a retest uses EDGEanim, `edgeanim` and `Documents\REDnode\EDGEanim`, and `--install` removes the old test copy. Up to four Generates, about $2 on the owner's Uthana account. REDnode 0.68.0 or later, with REDbridge found by REDnode (its Mod Manager offers **Get REDbridge** when not).

| # | Do | Expected |
|---|---|---|
| 1 | Close VS Code. Start the game with REDnode, load a save, stand V somewhere open. In the Mod Manager, switch on **Animation Tools** and allow its bridge, archives and Uthana key permissions | Its window: the project line, Character, Make a clip, Custom animations |
| 2 | Read the project line | With no REDcode window open on a project: the pack's own project, `Documents\REDnode\Animation Tools` |
| 3 | Character **Trauma Team medic (man)**, **Spawn** | The medic 3 m in front of V, facing V. Say if he faces away |
| 4 | What it shows: "a man stands relaxed, then crosses his arms and taps his right foot", 5 s; **Generate, $0.50** | The first time, REDnode's key window asks for the Uthana key (Allow). The status line goes through the stages; in a minute or two the medic plays it, after a brief T pose (the game's own, the first time a workspot plays) |
| 5 | Generate a second: "a man looks around nervously, then shrugs" | It plays on the medic at once; **Custom animations** lists both, newest first, with their words |
| 6 | Pick the first in the list, **Play**; then **Stop** | He switches to it at once; Stop returns him to standing. Note any twitch or snap |
| 7 | Character **Corpo plaza woman (woman)**, **Spawn** | The medic goes and a woman stands in front of V; her list says no made clips on this rig yet |
| 8 | "a woman stretches her arms above her head, then relaxes", **Generate** | The woman's stand-in uploads first (once, free), then she plays it. Say if her body looks wrong (it is her rig's first clip) |
| 9 | Open VS Code with REDcode on a project (`C:\Users\VYRAL\Documents\AnimProbeD`); in the game, press the window's refresh icon | The project line names REDcode's project AnimProbeD; the lists show that project's made clips |
| 10 | Optional: one more Generate there | The clip shows in REDcode's Project view under `animprobed\anims\<name>\` |
| 11 | **Remove**, switch the app off | The character is gone |

Run 1 (owner, 2026-11-22), in progress: at step 4, **Generate** showed nothing while it worked. Fixed the same day: while a Generate runs, the button is disabled and shows a spinner, the stage and the time so far ("◓ Uthana is making it… 0:42"); a progress bar under it steps through the 8 stages; a line under it says what each stage is doing, since REDnode's UI kit has no tooltips; Spawn, Remove, Play and Stop are off until it ends. Checked outside the game (`check.mjs`: the button disabled with the spinner and stages, then enabled with its price; the bar at 8 of 8). Installed again: switch the app off and on in the Mod Manager to load it. The owner also asked for a tooltip on the busy button that says only that it is generating: REDnode #55, built in REDnode 0.70.0 (f39ffbb, not released). The pack sets `tip: 'Generating…'` in the click and clears it at the end (`check.mjs` sees both); an older REDnode ignores `tip`, so the pack's range stays `>=0.68.0` until the release that carries it.

Run 1, more (owner, 2026-11-22): the character **turned away from V** when the clip started, and in the crossed-arms clip **the feet floated**: neither was fully planted, and one drifted aside while the other lifted to tap. Found and fixed the same day:
- **Facing:** Uthana starts its motion turned 146 degrees from the game's facing (both made clips measured the same), and the game plays a clip from the character's own facing. The fit now turns the whole motion about the vertical so its first frame faces as the game's idle does (checked: the hips' facing 93 degrees, as the idle's). The test clip `man_stands_relaxed_crosses` in AnimProbeD was fitted again from its kept motion, id kept, so it shows the fix without a new Generate.
- **The feet:** every prompt now carries a grounding rule (anim-core's `GroundingRule`, the owner's words: lifting a leg, stepping, running and jumping are normal; a foot that bears weight is flat and does not slide; no foot floats, drifts or hovers; no shuffling unless asked). **Upper body only** (Uthana's `torso_only`) holds the legs still for arm motions. Whether the rule is enough is this test's next Generate; a foot lock in the fit is the next step if it is not.

Run 2 (owner, 2026-11-24), stopped at step 6: steps 1 to 4 ran. At step 5 the second clip was made and swapped in, but the medic stood still; at step 6 **Play** failed (`man_stands_relaxed_crosses is not in the workspot`, then `world.useWorkspot plays on a person this package spawned with world.spawn`). Found in the game's `rednode-mods.log`: the swap of the rig's workspot (the same file, now with two clips) makes REDnode spawn the medic again with a new id, as it does for every spawn that uses a swapped file, and tells the package through `world.onRespawn`; the pack never listened, so it went on with the old id. Fixed the same day: the pack follows `world.onRespawn`, waits for a respawn the swap's answer lists before it plays, and starts the workspot anew when a jump finds the character not in it. `check.mjs`'s stand-in now spawns again after such a swap, as REDnode does: the old pack fails there as in the game, and the fixed one passes every step, two Generates, Play of each, Stop, and Play again. Installed again: switch the app off and on in the Mod Manager to load it, then go on from step 5 (one more Generate, about $0.50).

Run 2, the feet (owner, 2026-11-24): at step 4 the feet still floated: the medic lifted his right foot, and the left did not stay planted. So the grounding rule in the prompt is not enough. Measured in the made clip (`man_stands_relaxed_crosses`, 5 s): the heels stay 2 to 4 cm up, but **both feet slide the same way together**, about 18 cm sideways between 1 and 3 s and back by 4.5 s (left heel x −22 to −4 cm, right heel 13 to 30 cm). Two feet sliding together is the hips' travel taken out: the clips are fetched from Uthana with `in_place`, which holds the hips still, so when the body shifts its weight onto one foot the feet slide under it instead (the likely cause, unverified: a download of the same motion without `in_place` would show it). The fix to make in the fit: find the foot or feet on the ground in each frame, and move the hips so they stay where they were planted.

Then checked, the same day: the same motion downloaded again without `in_place` (free) keeps the left heel within 0.6 cm for the whole clip, so `in_place` was the cause, and a foot rule is not needed. Fixed instead by keeping what Uthana made (the owner asked that dances, where hips and feet are meant to move, not be harmed): `generate` now downloads the motion with its travel, and the fit's `inPlace` takes out only the travel across the floor, as a straight line from the first frame to the last, keeping the rest of it, the body's sway and steps, on the hips (anim-core's `fitClip`, report `travel`). On the step 4 clip the left heel now slides 3.2 cm instead of 21 (what is left is the motion's own 3.6 cm of net travel, spread over 5 s), and the tapping foot lifts 6 cm as made. anim-core's check gains one (a 50 cm drift taken out and a 15 cm sway kept, the heel within 1 mm), and its download check now compares the motion, not the bytes (Uthana served Probe D's motion re-exported by 2026-11-24: fingers within 1.2 degrees). Both clips in the pack's project were fitted again from their motions with their travel, ids kept, and the pack was installed again: switch it off and on, **Spawn**, and **Play** each to see the feet.

Run 2, more (owner, 2026-11-24): much better, with two more: both clips **rise about a foot** as they blend in, and in the second **the feet turned with the hips** instead of staying planted. Found the same day: WolvenKit's export of the imported sets gives back exactly what the fit wrote, feet on the ground and turning by 1 degree while the hips swing 13, so the game plays something the file does not say. The one steady difference from the game's own clips: they hold the `Root` bone still (one identity key), where Uthana's clips turn it, 37 to 43 degrees, on every frame; a game that leaves out Root's keys gets the feet turning 13 degrees with the hips, as seen. (Every bone's translation, the `Trajectory` and `reference_joint` bones and the float tracks match the game's.) Fixed: in place, the fit moves the Root's turn and travel onto the hips, so the Root holds still as in the game's clips, and the clip is the same whether or not the game reads Root's keys. Whether this also ends the rise is the next look in the game (unverified: nothing in the file lifts the body). anim-core's check gains one (the Root holds still, its 38 degree turn on the hips); both test clips were fitted again, ids kept, and the pack installed again.

Run 2, the rise (owner, 2026-11-24): with the Root still, he faces V the whole time and the feet barely turn (a slight slide at the start remains, likely the motion's own few cm of drift), but **the rise stayed**. Four test clips, each leaving one step of the fit out (the game's own idle through our import, the motion as Probe D played it, turned, no lift), **all rose**, so it was not the clips. Screenshots of the game window (PrintWindow, with the owner's go) showed the whole body about 30 cm up while a clip plays, the feet above their shadow. The cause: V stood on a sidewalk sloping away, the pack spawned the medic 3 m ahead **at V's height**, and while the game's idle puts the feet on the ground, a workspot plays from the person's own position, which never moved down (`GetWorldPosition` kept V's height). Probe D, on flat ground, did not rise. Fixed: the pack casts a ray down at the spot (`Static`, `Terrain`, `PlayerBlocker`, the nearest hit, as EDGEbuilder's drop to floor does) and spawns there; the log names each group's answer and both heights. **The owner confirmed in the game: he stays on the ground.** Asked of REDnode for every package that spawns a person for a workspot: https://github.com/Edgemodders/REDnode/issues/59. The four test clips were taken out of the pack's project.

**Result 2026-11-24, reported by the owner: all 11 steps pass.** The owner did not close every VS Code window (too many open), but step 2 still showed the pack's own project, since no REDcode window with a project had the focus since the pack started; at step 9 a new window on AnimProbeD and the refresh icon moved the pack there, and the clip went into it. Found there, for later: the pack follows the REDcode window last focused with a project, which is fragile with many windows open; a picker of the open REDcode windows (the `redcode` REDnode package's `projects()`) is to come. **AT3 passes.** Next: AT3r, the pack's release (zip, GitHub release, its own Nexus page the owner makes), on the owner's go.

## Sector Properties tab

Built 2026-11-24 ([design](design/sector-selection.html#the-properties-tab-a-modders-request-2026-11-24)). Checked by a unit check and in Chrome over REDbridge 0.19.0 (see the design page). **Not run:** in VS Code.

F5 with **Run REDcode**; open `exterior_-22_7_0_0.streamingsector` on 3D from your project (a copy) and from Game Assets (the game's).

| # | Do | Expected |
|---|---|---|
| P1 | **Properties** tab with nothing selected | "Select things in the view, or with a script…" |
| P2 | Select the soda cans (one, then Every copy of these meshes, or Shift+drag), **Properties** | "N node data entries, naming N nodes (worldInstancedDestructibleMeshNode)"; Node data and Node sections; values shown, or **mixed**; no nodeIdx or instanceIndex |
| P3 | In the project's copy: `streamingPriority` 5, Enter | A question: how many values change, **Apply** and **Show List**; Apply: the tab shows 5; one Ctrl+Z takes all back |
| P4 | `castShadows` (Node) to **Never** | The same question for the nodes; Apply |
| P5 | Add an ambient area to the selection (Ctrl+click) | Node · 2 kinds, only what both share |
| P6 | In the game's copy: change a value | **Add to Project and Apply** (or Open the Project's Copy and Apply), as a script's change does |

Run by EDGEweb's session by script on 2026-11-24 (EDGEkit 1.143.1 trial on a scratch profile and project, the checkout's dist of 20:57 = a4b54fb, REDbridge 0.19.0, game 2.5 read only, real clicks and keys over CDP at 1920x1032; nothing that needs the owner's eye judged): **P1 to P6 pass** (P6 run after P2, so the project had its copy). P2 on 2 soda cans (worldInstancedDestructibleMeshNode): Node data 6 rows, Node 34, no nodeIdx or instanceIndex. P6: Open the Project's Copy and Apply opened the copy, 2 values changed, one Ctrl+Z took them back. P3: Show List wrote the two changes and asked again; Apply, one Ctrl+Z. P4: castShadows to Never, 1 value (it was mixed). P5: with an ambient area, Node · 2 kinds, five shared rows. Found and fixed the same day (a850301, not retested): **(A)** a typed value asked its question twice (Enter committed, then the box losing focus to the question committed again; Enter now only leaves the box); **(B)** after Ctrl+Y the tab kept the undone value until the next change (it now reads again after undo, redo and other pages' edits); "1 changes applied" now "1 change applied". **Retest of the fixes passed** (the owner, 2026-11-25), with the sector tests. Found then and fixed (1fb170e): the footer search on a sector's 3D view said "12 matches" and showed nothing (the list went to the hidden property pane), and its × left the count; it now selects the matching things. Also changed: standard checkboxes again (895accb).

## Animation Editor (AE5)

Built 2026-11-24 ([design](design/animation-editor.html)): **Edit in Blender** in the Edit panel. Checked with Blender (the owner's, `L:\SteamLibrary\steamapps\common\Blender`) in the background on a copy of the pack's project (scratchpad `ae5check.mjs`): the clip on the base body opened at 30 fps, frames 0 to 149; a head key 45° further at frame 75 and a save exported the GLB; the clip rebuilt from it has 150 frames, the head 45° off at frame 75 and 0° at frame 0, the left foot and right hand within 0 mm of before; the record says `reshaped` by Blender, the old start kept as `<name>.before.glb`. **Not run:** in VS Code with Blender's window.

F5 with **Run REDcode**; open `man_stands_relaxed_crosses.anims` from the Project view; the **Edit** tab in the side column (since 2026-11-25 the side column has the tabs Clip, Edit and Animations, in place of the bar's Make and Edit buttons).

| # | Do | Expected |
|---|---|---|
| B1 | Leave a step or two applied (a pin, a key). **Edit in Blender** (under Apply, Revert, Undo and Clear) | "Preparing… for Blender", then Blender opens on the body with the clip, at 30 fps, its range the clip's frames; a status bar item "Blender: man_stands_relaxed_crosses"; the panel says to save in Blender |
| B2 | In Blender, Pose Mode: at a frame mid-clip, turn the head or raise an arm, key it (I), then **Ctrl+S** | A notification "… from Blender"; the view here rebuilds in place at the same moment and camera; the change shows; the panel's steps are empty (folded in) |
| B3 | Another change in Blender, **Ctrl+S** again | The view shows the second change too |
| B4 | Here: **Undo** | The clip before Blender comes back, with its steps |
| B5 | Close Blender | The status bar item goes ("no longer watching its saves" in the REDcode output) |

**Passed** (the owner, 2026-11-25, B1 to B5, Blender 5.2.2). Found on the way: Edit in Blender was out of view in the Edit panel (fixed by the side column's tabs, below); a beginner in Blender needs the steps spelled out (Select Pattern to pick a bone, the bone's keys deleted first, I over the 3D view); a key on one frame of a clip keyed on every frame changes that frame only, so a lone key is a one-frame flick (thinning the keys before Blender opens is proposed). Asked for: **Redo** beside Undo, and the transport as the usual media buttons (below).

## Animation view: tabs, transport, Redo

Built 2026-11-25 from the owner's AE5 run: the side column's tabs **Clip**, **Edit** and **Animations** (in place of the bar's Make and Edit buttons), the transport as seven icon buttons, and **Redo** in the Edit tab. Checked in Chrome over REDbridge 0.19.0 on a copy of the pack's project: the tabs fill the column (Edit 785 of 813 px, the clip list 732 px); Jump to the end 4.97 s, Jump to the beginning 0.00 s, two steps forward 0.07 s, one back 0.03 s, Play backward from there wraps to the end and runs back, Stop holds the frame, Play forward runs on; Home and the Right arrow on the 3D view. **Not run:** in VS Code; Redo against the host.

F5 with **Run REDcode**; open `man_stands_relaxed_crosses.anims` from the Project view.

| # | Do | Expected |
|---|---|---|
| T1 | Look at the side column | Tabs **Clip**, **Edit**, **Animations**; it opens on Edit for an edited clip. Each tab fills the column; on Clip the words box is several lines tall and **Generate** is in view without scrolling |
| T2 | The transport under the view | Seven icon buttons: jump to the beginning, step back, play backward, stop, play forward, step forward, jump to the end; each names itself on hover |
| T3 | Play forward, then Play backward, then Stop | It plays one way, then the other (the lit button shows which); Stop holds the frame. Play backward at the start runs from the end |
| T4 | Jump to the end, Jump to the beginning, the step buttons | The time reads the end, 0.00 s, and one frame (0.03 s) per step |
| T5 | Click the 3D view, then Space, the arrows, Home and End | Space plays or stops; the arrows step a frame; Home and End jump |
| T6 | Edit tab: add a step, **Apply**, then **Undo**, then **Redo** | Undo puts the steps before back; Redo brings the step back; Redo is off again after a new Apply |
| T7 | After a Blender save (as B2): **Undo**, then **Redo** | Undo brings the clip before Blender; Redo the Blender version again |

**Passed** (the owner, 2026-11-25: "your fixes work as well", with the Blender and sector tests).

## Animation Editor (AE2)

Built 2026-11-24 ([design](design/animation-editor.html#ae2-as-built-2026-11-24)): the Edit panel in REDcode's animation view. Checked in Chrome over REDbridge 0.19.0 on a copy of the pack's project (see the design page). **Not run:** in VS Code.

F5 with **Run REDcode**. In the Project view (the pack's project, `Documents\REDnode\Animation Tools`, or AnimProbeD), open `anims\man_stands_relaxed_crosses\man_stands_relaxed_crosses.anims`.

| # | Do | Expected |
|---|---|---|
| D1 | **Edit** in the view's bar | The panel above the clip list: "No steps.", the Feet with three rows (the left foot sliding about 3.5 cm, its **Pin** lit), **Pin All Sliding**, and Add a Step |
| D2 | **Pin All Sliding**, then **Apply** | The steps list the pins; Apply says it is rebuilding; the tab opens again at the clip with the panel shown, the steps there, and the Feet now near 0 cm; play it: the feet stay put |
| D3 | Add a Step: **Key a bone**, pick Head (or click the head joint with **Bones** on), drag the playhead to about 2.5 s, **Now**, Yaw 30, **Add Step**, **Apply** | A yellow marker on the head while the form shows; after Apply, the head turns to his left around 2.5 s |
| D4 | Add a Step: **Layer another clip**, `man_looks_around_nervously`, On **Right hand**, From **Now** at 1 s, **Add Step**, **Apply** | From 1 s his right hand moves as in the other clip; the rest of him as before |
| D5 | ↑ or × on a step, then **Revert** | The list goes back to the steps applied last, without rebuilding |
| D6 | **Undo** | The steps before the last Apply come back (the layer gone), rebuilt; Undo again takes the next ones back |
| D7 | **Clear**, **Apply** | The clip as made: no steps, the feet sliding again |

Run 1 (owner, 2026-11-24), in progress: no way to add a step but Pin All Sliding. Found: the side column clips what is taller than it, so the Add a Step form and its **Add Step** fell off the bottom with no scroll. Fixed the same day: the Make and Edit panels scroll inside the column, the clip list keeps 90 px below them (checked in a 520 px column: the panel 342 px, scrolling its 457 px). At D3 the head showed no marker: it showed only after the bone list changed, and was a 2.5 cm ball inside the head. Fixed: a yellow dot of fixed screen size over the body, shown as soon as the form names a bone; and steps not applied yet are said in the accent colour with Apply lit, since a step changes nothing until Apply. Then (the owner, after F5): the steps were applied, but the marker sat on the Pin form's LeftFoot, not the head, and the head turn was hard to see: one key with a 0.3 s blend turns the head only from 2.2 to 2.8 s. Changed: clicking a step goes to its time and marks its bone; a key's blend is 0.6 s by default. Asked next: the chosen step drawn yellow (built); and Apply closed and opened the whole tab, which was jarring. Changed: Apply and Undo read the rebuilt set again in place (the document reloads from disk, as Revert does) and the view comes back at the same clip, moment, camera and speed, the panel still shown. At D4 a layer of the other clip on the right hand showed little, since that clip barely moves its hand: Right arm (its shrug) shows it. D3 and D4 pass (the owner: the head turn at 0.25x, the arm with the layered clip). Asked: a way to change a step. Built: clicking a step fills the form below with its kind and values ("Change Step n"), **Update Step** puts them in its place, **New Step** goes back to adding; checked in Chrome over the real REDbridge.

**Result 2026-11-24, reported by the owner: D1 to D7 pass.** The interactive editor the owner had in mind (bones dragged, moves on tracks) is its own page, [Animation Timeline](design/animation-timeline.html), agreed the same day.

## Animation Editor (AE1)

Built 2026-11-24 ([design](design/animation-editor.html#ae1-as-built-2026-11-24)): the edit steps in anim-core and redcode-mcp's `anim_edit_info` and `anim_edit`. Checked: anim-core's `scripts/check.mjs` (all pass, 7 of them AE1's), and the two tools through an MCP client on a copy of the pack's project (the step 4 clip's left foot slid 3.5 cm; its suggested pin held it within 0.1 cm). **Not run:** an edited clip in the game.

In the game, with the Animation Tools pack on its own project (the project line says so), the medic spawned:

| # | Do | Expected |
|---|---|---|
| E1 | Ask the assistant to pin the feet of `man_stands_relaxed_crosses` (it uses `anim_edit` with the suggested pins), then **Play** it in the pack. The assistant is a Claude Code session in this repo, with the workspace's redcode-mcp: `anim_edit` is not released yet, so REDagent and the edge plugin's published redcode-mcp do not have it | Packed and swapped (the files changed); the feet stay planted, no slide, the tapping foot still taps |
| E2 | Ask for a head turn: 30 degrees to his left at 2.5 s; **Play** | He looks to his left around 2.5 s, smoothly, and back |
| E3 | Ask to clear the edits; **Play** | The clip as made again |

Result 2026-11-24, reported by the owner: E1 to E3 pass ("worked great"). The edits were made from this Claude Code session through the workspace's redcode-mcp (`anim_edit` with the suggested pins, a head key, then no steps), on `man_stands_relaxed_crosses` in both AnimProbeD (fitted again with the current fit first) and the pack's own project, so the test did not depend on which one the pack was on. REDagent was tried first and has no `anim_edit`: it comes with the next redcode-mcp release. **AE1 passes.**

## CR2W editor: buffers and nodeData

From a modder's report (2026-11-24): in `exterior_-11_11_0_1.streamingsector`, `nodeData.Data.1441` has `nodeIdx` 179 and `instanceIndex` 541, but node 179's `buffer` showed only `Data WolvenKit.RED4.Types.worldInstancedMeshNodeBuffer`, and the two numbers had to be followed by hand. Found: REDbridge answers these buffers' `Data` as one value and refuses paths below it. Fixed in REDcode (`src/cr2wValues.ts`: such values open as a read-only tree, read below from the value, kept per document), and the nodeData entry now shows what it points at (the suggestion in the report). Checked in Chrome over REDbridge 0.19.0 with the editor page: the buffer opens (InnerNodes and TransformRanges, 570 each, 200 at a time), and nodeData.Data.1441 shows nodes[179] and InnerNodes[541] (`wat_kab_building_f_ceiling_w300_ab.mesh`) with its 5 transforms from [2223]. A unit check covers the tree and the paths below. **Not run:** in VS Code.

F5 with **Run REDcode**; in Game Assets open `base\worlds\03_night_city\_compiled\default\exterior_-11_11_0_1.streamingsector`, then **Tree**.

| # | Do | Expected |
|---|---|---|
| B1 | Paste `nodes.179.Data.buffer.Data` into the search box at the bottom, Enter (or open `nodes` > `179` > `Data` > `buffer` > `Data`) | The tree switches from 3D, opens there and selects it: `InnerNodes` and `TransformRanges`, 570 items each; open one: its fields (read-only). `nodes[179].Data.buffer.Data.InnerNodes[541]` goes there too; text that is not a path searches as before |
| B2 | Open `cookedWorldTransformsBuffer` > `Data` > `Transforms` | 2,314 items, 200 at a time with Load more |
| B3 | Select `nodeData` > `Data` > `1441` | Below its fields: **nodeIdx 179 → nodes[179]** with the node's fields, and **instanceIndex 541 → InnerNodes[541]** with the mesh `wat_kab_building_f_ceiling_w300_ab.mesh` and 5 transforms from [2223] |
| B4 | **Show in tree** on either | The tree opens there and selects it |
| B5 | Add the sector to a project, open its copy, select nodeData.Data.1441, change a field in the nodes[179] section | The edit lands on `nodes.179.Data` (Undo takes it back); the instance section stays read-only |

Result 2026-11-24, reported by the owner: B1 to B5 pass, with the path box (the search box goes to a pasted path) moved to the left of the footer and widened, at the owner's ask. **Passes.**

## Keys (K4b)

Built 2026-11-20 (REDcode issue #33, [design](design/keys.html#k4b-as-built-2026-11-20)). Checked before: 3 unit checks, and REDcode's key calls against REDbridge built from main on a scratch folder with test keys (see the design page). **Not run:** anything in VS Code. These steps use your real key store, `%APPDATA%\Edgemodders\keys`, which REDnode's in-game Keys view shares: use a test key you can remove, or note which keys are set first.

| # | Do | Expected |
|---|---|---|
| 1 | In the F5 window, **REDcode: Update REDbridge** (REDbridge 0.18.0, released 2026-11-21, has the key store) | The REDcode output says REDbridge 0.18.0 |
| 2 | Open the **Keys** view in REDcode's sidebar (below LocKeys) | Anthropic, Gemini, OpenAI, ElevenLabs and Tripo, each with "not set", or the last four characters and the tools that read it for keys you already have |
| 3 | The pencil on Tripo (or any service you do not use), paste `tsk-test-1234` | The row shows `…1234 · not used yet`. REDnode's in-game Keys view, if open, shows it too |
| 4 | The pencil again, type `not a key` | The box asks again with REDbridge's reason; Escape leaves the key as it was |
| 5 | Command Palette: **Opens Test: Read a Key** (it calls `REDcodeApi.keys.get("tripo", "Opens Test")`) | A question: "Opens Test wants your Tripo key", Allow or Don't Allow. **Allow**: a message shows the key's last four characters. The row now says `used by Opens Test` |
| 6 | **Opens Test: Read a Key** again | No question this time |
| 7 | The view's `...` menu: **Forget Tool Permissions for Keys**, then **Opens Test: Read a Key**, and **Don't Allow** | The question comes back; Don't Allow gives "no key", and the next read does not ask again |
| 8 | The trash can on Tripo, **Remove** | The row is back to "not set" |
| 9 | Optional, only if you keep a REDbridge 0.17.0 somewhere: point `redcode.bridgePath` at it, **Restart REDbridge**, then put it back | The Keys view says the key store needs REDbridge 0.18.0, with Update REDbridge (already checked against 0.17.0 outside VS Code on 2026-11-20) |

Result 2026-11-21, reported by the owner: steps 1 to 8 pass, on REDbridge 0.18.0 through Update REDbridge. Step 9, the optional one, was not run; its message was checked against REDbridge 0.17.0 outside VS Code on 2026-11-20. **Keys (K4b) passes.** What is left for the key API is K4c, the pilot in EDGEwave (EDGEwave #12), MCP use included, before any REDcode release with it.

### Key status

Built 2026-11-22, from EDGEfab's K4d test (a tool could not tell "no key" from "you said no"; [design](design/keys.html#open)): `REDcodeApi.keys.status(service, caller)`, and Opens Test's **Read a Key** says why it got no key; then (the owner, the same day) an unlock button on each key's row that forgets the tool permissions for that key only, and the row's tooltip naming the tools allowed and refused (S6, S7). Checked before: typecheck and the unit checks (77, for `keyStatus`, `answersFor` and `withoutService`). **Not run:** anything in VS Code. It also checks what closing the question does, which EDGEfab's test left open.

| # | Do | Expected |
|---|---|---|
| S1 | F5 with **Run REDcode with Opens Test (no other extensions)**. The Keys view's `...` menu: **Forget Tool Permissions for Keys**. Then **Opens Test: Read a Key**, and close the question with **Esc** | "no key (the question was dismissed)", with `"access":"unasked"`. Nothing is remembered |
| S2 | **Read a Key** again, and close the question with its **X** (or **Cancel**) | The question came back; the same "dismissed" message |
| S3 | **Read a Key** again, and **Don't Allow** | "no key (you said Don't Allow)", with `"access":"denied"` |
| S4 | **Read a Key** again | No question; "you said Don't Allow" again |
| S5 | **Forget Tool Permissions for Keys**, **Read a Key**, **Allow** | The key's last four characters, as before |
| S6 | Hover the Tripo row in the Keys view | Its tooltip ends "Allowed: opens test". An unlock button shows beside Set Key; rows no tool has asked for have none |
| S7 | Allow another tool on another key first (say EDGEmat's Gemini or OpenAI). Then the Tripo row's unlock button, **Forget** | A question lists "opens test: allowed". After Forget the row has no unlock button, **Read a Key** asks again, and the other key's row still shows its tool |

If S1 or S2 says "you said Don't Allow", closing the question is saved as a no on this PC, and that is a bug to fix.

Result 2026-11-22, reported by the owner: S1 to S7 pass. Closing the question saves nothing, so EDGEfab's Tripo "deny" came from Don't Allow. **Key status passes.**

## Edit in Blender: skinned meshes

A modder found that **Edit in Blender** opened nothing for a skinned mesh: Blender's glTF importer failed with "'Context' object has no attribute 'object'", since the script's context had no window after `read_factory_settings`. Fixed on 2026-11-20 (8624c65, from the REDnode session, with the modder's fix): the import, and the export on each save, run with a window and a 3D view in their context.

- **Checked outside VS Code:** Blender 5.3 (Steam), the base male body exported on its deformations rig (`t0_000_ma_base__full.mesh` with `man_base_deformations.rig`): the old script saved no `.blend`; the new one opened it (1 armature, 187 bones, 11 skinned meshes) and exported it again on save (1 skin, 187 joints, tangents on all 11 meshes). A stand-in `bpy` covered no window, Blender before 3.2 and an exporter without the normals and tangents keywords.

| Step | Do | Expect |
|---|---|---|
| 1 | F5 (REDcode main). Add a skinned mesh to a project, such as `base\characters\common\base_bodies\man_average\t0_000_ma_base__full.mesh` or any garment, and **Export to Raw** it (no rig to choose: the export skins it on the mesh's own bones, 172 for this body, checked 2026-11-20) | A `.glb` in Raw |
| 2 | Right-click the `.glb`, **Edit in Blender** | Blender opens with the body and its armature, no error in Blender's console |
| 3 | Move a vertex, Ctrl+S | REDcode imports the mesh back; the mesh view shows the change |
| 4 | A plain mesh (a prop), **Edit in Blender**, change it, Ctrl+S | As before the fix |

Result 2026-11-20, reported by the owner: steps 1 to 4 pass, on the base male body in Blender 5.3. Step 1 no longer names a rig (Export to Raw asks for none; the plain export skins the body on its own 172 bones). A first try added an Icosphere, which the import leaves out (it writes back only the mesh's own parts, by name), so nothing showed; an edit to a body part showed at once.

**The warning for objects the import leaves out** (built 2026-11-20 after that test, unreleased): the save hook names mesh objects that were not the file's parts when Blender opened it, and REDcode warns once for each new set of names. Checked in Blender 5.3 in the background: a save with only the body names nothing, and after adding a sphere the next save names `Icosphere.001`. **Not run:** the warning in VS Code.

| # | Do | Expected |
|---|---|---|
| W1 | **Edit in Blender** on a mesh's `.glb`, add a sphere (Add > Mesh > Ico Sphere), Ctrl+S | After the import, a warning names the sphere, says the import left it out, and says to join it into a part with Ctrl+J. Saving again with the sphere still there does not warn again |
| W2 | Join the sphere into a part (select it, then the part, Ctrl+J), Ctrl+S | No warning |

Result 2026-11-20, reported by the owner: W1 and W2 pass; the warning named `Icosphere.001`.

## Animations A3

Built 2026-11-20 ([design](design/animation.html#a3-as-built), REDcode issue #21). Synced sets: a synced clip's members across the `.anims` files of its folder, placed by the sync tracks and played on one clock. **Needs REDbridge 0.17.0** (`anims.sync` and root motion in seconds, REDbridge #19), which REDcode's minimum is raised to at the release; until it is out, a REDbridge built from its main. Checked before:
- **Unit checks:** 62, six for A3: names, members and alternatives; the rigid math; a placement from either side; members in step told apart; a member nothing places; seconds against fractions; Root keys from a GLB.
- **The solve on the Trauma Team folder:** the landing and the take-off match the placements worked out by hand on 2026-11-19, from either the AV or a soldier as the opened clip.
- **The view in Chrome over the real bridge** (scratchpad `a3harness.mjs`):
  - The landing played as a set, with no errors. At the start both soldiers stand inside the AV's bones; at the end they are on the ground out from the AV, about 4 m apart.
  - The `injector` set placed the player, Jackie and Sandra, and marked the player's files SIMD.

| # | Do | Expected |
|---|---|---|
| 1 | **REDcode: Update REDbridge** to 0.17.0 (released 2026-11-20; REDcode's minimum since then), then F5 with **Run REDcode with Opens Test (no other extensions)**. **REDcode: Search game files**, `synced__q001_00c__male_average.anims`, open it. In the list, pick `synced__q001_00c_trauma_arrives_soldiers__land_v1__soldier_01` | Under the list, **Synced set**: soldier_01 (this file), av and soldier_02, each with a colour and a tick, and **Play the Set**. Before the pick, the first animation (`girl_start_idles`, a still pose) shows 0.40 s and the time bar runs forward, not backwards (fixed 2026-11-20); `body_end_idle` (2 frames) opens paused |
| 1a | Drag the splitter between the 3D view and the list to the left; double-click it; drag it again, close the editor and open the file again | The list widens and the 3D view narrows, so the long names show whole; double-click puts back the default width; the dragged width is kept on reopening (also in a mesh's 3D view, which shares it) |
| 2 | **Play the Set** | **Root motion** turns on; the button says Placing, then Loading. Then the AV (bones only: a vehicle rig) and soldier_02 (a body) join soldier_01, and both rows say **placed**. Hovering a row says which track placed it |
| 3 | Drag the time to the start, then to the end | At the start both soldiers stand up inside the AV's bones; at the end both are on the ground well out from it, about 4 m apart. Play, Pause, the frame steps, **Loop** and the speed move all three together |
| 4 | **Bones**, **Body** and **Frame** | They act on every member; Frame fits the whole set over the clip |
| 5 | Untick soldier_02; then tick it again | soldier_02 goes, then comes back where it was |
| 6 | Turn **Root motion** off | The set stops; soldier_01 plays alone, in place |
| 7 | Pick a clip that is not synced, such as `q001_00c_trauma_av_idle__02` in `synced__q001_00c__trauma_av.anims` | No **Synced set** section |
| 8 | In `synced__q001_00c__trauma_av.anims`, pick `synced__q001_00c_trauma_leaves_soldiers__av`, **Play the Set** | The soldiers walk to the AV and leave with it; the AV's flight spreads over the whole 15 s, not its first second |
| 9 | Open `synced__q001_00c__syringe.anims`, pick `synced__q001_00c_injector__syringe` | The set lists fpp twice (player_female and player_male, one ticked), jackie and sandra. Ticking one fpp unticks the other |
| 10 | **Play the Set** | Sandra kneels; Jackie (bones only: `man_big.rig`) stands by her; the player (bones only: the player rig has no base body) is a whole skeleton beside them, not collapsed to one point: REDbridge 0.17.0 fixed that SIMD export (REDbridge #20) |
| 11 | In the Command Palette (Ctrl+Shift+P), run **Opens Test: Play an Animation's Synced Set** (from the Opens Test extension, which this launch config loads; it calls `REDcodeApi.openAnimation` with `set: true`) | The landing opens with its set playing, soldier_02 on the Trauma Team paramedic's meshes |

Result 2026-11-20, reported by the owner: steps 1 to 11 pass on REDbridge 0.17.0. Fixes it raised, each in before the steps were finished: a splitter to widen the list (step 1a; the names did not fit), each animation's length from the file rather than its last key (the first clip, a still pose, looped 0.017 s and its time bar seemed to run backwards), and checkboxes in the theme's colours. Step 11 now says it is a Command Palette command.

## Replace with a WAV, titled models (#29) and every window's project (#32)

Built 2026-11-20 after 0.10.14, three small items. Checked before:
- **Unit checks:** 63 pass, one new for #32. The extension's state files for two live windows and a closed one, read by the package's own `service.mjs` with a stand-in `rednode` module: `projects()` lists the live ones, the last focused first; the closed one's file is cleared; `project()` is unchanged; withdrawing removes the window's file; the package's version is raised.
- **A WAV against REDbridge:** a WAV named by a game sound's hash (832549876) imports through `sound.importWavs`, and an unknown hash is refused with the reason the button shows.
- **Not run:** anything in VS Code, and `projects()` in the game.

| # | Do | Expected |
|---|---|---|
| 1 | F5 with **Run REDcode with Opens Test (no other extensions)**. First with no project open: **REDcode: Browse Game Sounds**, pick a sound, **Replace…**. Then open a test project (a folder with a `.cpmodproj`; the Project view shows it) and browse again | **Replace…** beside Copy Hash, enabled once a sound is picked. Without a project, it says a project is needed and offers **New Project** and **Open Folder** |
| 2 | **Replace…**, pick any WAV | The project gets `source\raw\sounds\<hash>.wav`, and the Project view selects the new `sfx_container_*.opuspak` under Archive. A message offers **Pack and Play** |
| 3 | **Replace…** on the same sound with another WAV | It asks before putting it in place of the first one |
| 4 | **Pack and Play** with the game running under REDnode (MCP server on), and make the sound happen in the game | Your WAV plays instead of the game's sound |
| 5 | Close the project's folder, open Browse Game Sounds again | **Replace…** still shows; a click says it needs a project and offers **New Project** and **Open Folder** (changed 2026-11-20 in step 1) |
| 6 | **Opens Test: Open a Model with a Title**, pick a `.glb`, title `a battered vending machine` | A 3D tab titled **a battered vending machine**, with the model |
| 7 | The same command, same file, title `vending machine, renamed` | The same tab comes forward with the new title; no second tab |
| 8 | Change the `.glb` on disk (export it again, or copy another over it) | The tab redraws |
| 9 | **Opens Test: Close the Models in a Folder**, pick the `.glb`'s folder | The tab closes; the message says 1 tab closed |
| 10 | **REDcode: New Project** in a folder VS Code has not seen | Before it opens, a message says to trust the folder if VS Code asks. **Open Project** opens it; **Open, and Don't Say This Again** stops the message |
| 11 | Two windows of the development build, each with a REDcode project: in the F5 window, **File > New Window** (Ctrl+Shift+N) opens a second window that runs the same build; a normal VS Code window runs the store REDcode, whose older REDnode package lacks `projects`. Start the game with REDnode, MCP server on. Ask Claude to call `redcode__projects` | Both projects, the window focused last first, each with `focusedAt`. `redcode__project` answers the one focused last |
| 12 | Focus the other window, call `redcode__projects` again; then close one window and call it within 5 seconds | The order follows the focus; the closed window's project drops out |

Result 2026-11-20, reported by the owner: steps 1 to 12 pass. Step 4 in the game: `cmn_generic_work_inhaler` picks one of four sounds, so replacing one was heard one time in four; with all four replaced the game played the WAV (Replace All is next, from this). Fixes it raised: **Replace…** shows without a project and offers New Project or Open Folder (steps 1 and 5); and an older REDcode in another window no longer puts its older REDnode package back over a newer one (found in step 11: the store 0.10.14 put 0.1.0 back over 0.2.0; a New Window from the F5 window is a normal window with the store REDcode, so steps 11 and 12 ran with today's build installed from a vsix).

## Replace All

Built 2026-11-20 from the hand test above, where `cmn_generic_work_inhaler` picks one of four sounds and replacing one was heard one time in four. Checked before: typecheck and the unit checks (67); REDbridge's `sound.importWavs` lists the hashes it imported, which the partial case relies on. **Not run:** anything in VS Code.

| # | Do | Expected |
|---|---|---|
| 1 | F5 with **Run REDcode with Opens Test (no other extensions)**, a test project open. **REDcode: Browse Game Sounds**, filter `cmn_generic_work_inhaler`, play variation 2, **Replace…** | A question: the event plays one of 4 sounds at random, with **Replace All 4** and **Only This One** |
| 2 | **Replace All 4**, pick a WAV | The file dialog's title names the 4 sounds. Since the project already has replacements from the test above, a second question names them, with **Replace Them** |
| 3 | **Replace Them** | One progress message; then "All 4 sounds of cmn_generic_work_inhaler are replaced" with **Pack and Play**. `source\raw\sounds` has the four `<hash>.wav`, each the picked WAV |
| 4 | Pick a single-sound event, such as `it_inhaler_heal`, **Replace…** | No question about variations: straight to the file dialog, as before |
| 5 | **Pack and Play**; in the game, watch an NPC use an inhaler a few times | Your WAV every time |

Result 2026-11-20, reported by the owner: steps 1 to 5 pass. Step 5 ran as Pack and Install with the game closed, which raised a fix: the earlier Pack and Play had swapped the archive in through REDnode, which REDcode did not record, so Pack and Install took the project's own archive for someone else's and asked to back it up. Archives swapped in through REDnode are now recorded as the project's (`recordSwapped` in `src/install.ts`, a unit check).

## Sector view

Built 2026-11-20 ([design](design/sector-view.html#as-built-part-1)). A `.streamingsector` in 3D, read-only, on the `@edgemodders/world-view` package. Needs REDbridge 0.12.0 or later. Checked before:
- **Unit checks:** 66 pass, three for the package's host half: the matrices against three.js, items to batches and markers, and the loader against a stand-in bridge.
- **The page in Chrome over the real bridge** (scratchpad `svharness.mjs`), on `exterior_-22_7_0_0`:
  - 105 meshes drawn 8,986 times and 202 markers, nothing skipped;
  - buildings upright on their ground;
  - a pick sending `nodeData.Data.780`;
  - Coarser levels loading.

| # | Do | Expected |
|---|---|---|
| 1 | F5 with **Run REDcode with Opens Test (no other extensions)**. **REDcode: Search game files**, `exterior_-22_7_0_0.streamingsector`, open it | The editor opens on **3D**: the sector's buildings and street, with a progress line while meshes export the first time (E0 measured 2 to 11 s for a busy sector), then a count such as "105 meshes, 8,986 of 8,986 copies shown, 202 markers" |
| 2 | Drag to turn, right-drag to pan, the wheel to zoom; click the view, then W, A, S, D, Q, E, and Shift with them | The camera turns, pans and flies; Shift is faster |
| 3 | Click a building | It is outlined in the accent colour; the line below says its id (`...#<entry>` or `...#<entry>.<copy>`); the Properties view shows `nodeData.Data.<entry>` |
| 4 | **Show in Tree** | The tree opens at that node data entry |
| 5 | **3D** again, **Streamed** | Only what is within each thing's streaming distance of the camera shows; fly closer and more appears |
| 6 | **Markers** off and on; **By material**; the light from 0.5× to 2.5×; **Fixed light**, then turn the view | Markers go and come back; the colours change; the scene gets darker and brighter; with Fixed light the shading stays put on the buildings while the view turns |
| 7 | **Coarser levels** | The coarser sectors over this one load (their meshes export the first time, which can take minutes for a busy area), and the progress line counts them |
| 8 | Close the tab and open the sector again | It draws at once from the cache |
| 9 | **Add to Project** on the sector (the **+** on its row in **Search game files**, or on the file in **Game Assets**), open the project's copy from the Project view, change a node data entry's `position` in the tree, save | The 3D view draws the saved copy, the moved thing in its new place |
| 10b | Open any `.mesh` (3D), then an `.anims` (Animations) | Both have **Light** and **Fixed light** in their toolbars. A dark material is easier to read at 1.5× or 2.5×; metals are not black. The light chosen in one view is the one the next view opens with, in this window (REDcode issue #31) |
| 10 | Close the sector's tab. In the Command Palette (Ctrl+Shift+P), **Opens Test: Open a Sector at Entry 780** (it calls `REDcodeApi.openSector(path, { select: 780 })`) | The sector opens with entry 780 picked and framed |

Result 2026-11-20, reported by the owner: steps 1 to 10b pass. Two fixes came first: the mesh cache folder was named by the raw game stamp (its `:` and `|` made every export fail, so step 1 showed 202 markers and no meshes; now a hash of it, with a unit check, and the load is logged), and the 3D view is built once at a time (a guard; not the cause here). Step 9 now says where Add to Project is. The owner asked for three changes: progress while **Coarser levels** loads (it looked as if nothing happened), and **Show in Tree** and back keeping the 3D view, its camera and the coarser sectors loaded.

Built the same day (checked in Chrome with the editor page over REDbridge 0.17.0, scratchpad `edharness.mjs`: Coarser levels found 238 sectors and counted them as it read; Tree and back while it loaded gave the same canvas, and the reading went on). To retest:

| # | Do | Expected |
|---|---|---|
| R1 | **Coarser levels** | The button says **Loading coarser levels…** and is greyed; a bar moves over the top of the view, then fills as "Reading sectors: n of 238" counts up, then "Exporting meshes: n of m". When done the button is back |
| R2 | While it loads, or after: turn the camera somewhere, pick a building, **Show in Tree**, then **3D** in the header | The same view: the camera where you left it, the coarser sectors still there (and still loading if they were) |
| R3 | An `.anims`: play an animation, **Tree**, then **Animations** | The same animation, where it had got to |

Result 2026-11-20, reported by the owner: R1 to R3 pass. Found in it: **Show in Tree** on entry 729 stopped at the tree's first 200 entries. Fixed the same day (the tree loads the pages on the way and scrolls to the row; checked in Chrome on entry 960), with **Add to Project** in the header of a game file, which the owner asked for. To retest:

| # | Do | Expected |
|---|---|---|
| R4 | Pick a building far down the list (an entry above 200), **Show in Tree** | The tree opens at `nodeData.Data.<entry>`, selected and scrolled into view |
| R5 | On the game sector, **Add to Project** in the header | The copy is added and selected in the Project view; the button shows on game files only, not on the project's copy |

Result 2026-11-20, reported by the owner: R4 and R5 pass. The Sector view test is complete.

## Sector materials (M2)

Built 2026-11-30 ([design](design/sector-materials.html), M2 as built): the picked thing is drawn from its mesh's copy on EDGEmat's Desk while it is changed there. Checked by type check and build only; the Desk copy's path rule was read off a real Desk folder. **Not run:** anything in VS Code, with or without EDGEmat.

Needs EDGEmat 0.3.4 or later: F5 with **Run REDcode with Opens Test and EDGEmat**. Open `exterior_-22_7_0_0.streamingsector` from Game Assets on 3D. No game running, no sign-in.

| # | Do | Expected |
|---|---|---|
| M2-1 | **Materials** on; pick a thing whose mesh has a layered material (a building or a sidewalk) | It is drawn with its materials; the note says "Materials by EDGEmat" |
| M2-2 | **Open in EDGEmat** | The mesh is on EDGEmat's Desk with its setup open. Back in the sector tab the thing is drawn again and the note says "Materials by EDGEmat, from its Desk"; its tooltip says so |
| M2-3 | In EDGEmat, change a layer's colour on that setup | Within a few seconds the picked thing in the sector shows the new colour. The other copies of the mesh keep their flat colour |
| M2-4 | Pick another copy of the same mesh | It is drawn with the Desk's version too, and the first goes back to its flat colour |
| M2-5 | Pick a thing with another mesh, then one of the first mesh's again | The other mesh: "Materials by EDGEmat". The first: "from its Desk" again |
| M2-6 | Take the entry off the Desk in EDGEmat; turn **Materials** off and on | The game's look again; the note says "Materials by EDGEmat" |
| M2-7 | In EDGEmat, put a game material on one part of the Desk's mesh (Use a Game Material), with the thing picked | That part is drawn with the new material |
| M2-8 | F5 with **Run REDcode** (no EDGEmat): Materials on, pick the same thing | As before M2: "Materials by REDcode (EDGEmat's renderer)", no error |

Each note also ends ", approximate" while EDGEmat's renderer has not checked a material against the game, as in M1; the steps leave it out.

**Looks, for the owner's dossier:**

| Look | Picture | Question |
|---|---|---|
| L-M2-1 | The picked thing with Materials on, close enough to see its surfaces, beside the same view with Materials off | Its materials look like the game's (colours, wear, patterns in the right places). Right? |
| L-M2-3 | The picked thing before and after the colour change in EDGEmat, with another copy of the mesh in view | Only the picked copy took the new colour, and it looks like the colour chosen. Right? |

Result, EDGEweb's session by script on 2026-11-30 (a scratch build of main 8be7500, REDbridge 0.21.0, EDGEmat main 683705e as a development extension with a scratch Desk, on `exterior_-22_7_0_0`): **M2-1 to M2-8 as expected by the notes and the picked thing's drawing; two looks not checked by eye** (M2-3's other copies keeping their flat colour, M2-4's first copy going back to flat).

- M2-1: #465.25, `cct_cpz_building_a_f_6m.mesh`, one material: "Materials by EDGEmat, approximate".
- M2-2: on the Desk with `ml_cct_cpz_building_a.mlsetup` open; the note "Materials by EDGEmat, from its Desk, approximate" with its tooltip.
- M2-3: layer 0 to orange, then green: the picked thing showed each within about 9 s (the script's wait, not timed finer).
- M2-4: #466.1 and #467.15: "from its Desk", drawn green.
- M2-5: four other meshes "Materials by EDGEmat, approximate"; the first again "from its Desk".
- M2-6: off the Desk, the note went back to "Materials by EDGEmat, approximate" at once, before Materials was switched; after off and on, the game's look.
- M2-7: Use a Game Material (`mi_notell_emissive_blue.mi`) on its one part: drawn blue, "from its Desk".
- M2-8: without EDGEmat: "Materials by REDcode (EDGEmat's renderer), approximate", no error.

**The owner, 2026-12-02** (the dev PC): **M2-3 and M2-4 pass** by eye, the two looks the script could not check. M2-3's colour was picked as a swatch: EDGEmat's colour filter found nothing for any typed colour on that world surface, which is EDGEmat's (its filter matches only the surface's own colour names, mostly greys there; filed as https://github.com/Edgemodders/EDGEmat/issues/20). With the script's run, **every step of M2 passes**.

**The looks' pictures, EDGEweb's script (2026-12-08, ea60d2f, REDbridge 0.23.0, EDGEmat main 69c1045, which installs as 0.3.4):** both are on the owner's page. **Both pass: the owner on EDGEweb's results page (2026-12-12):** L-M2-1 "Looks right" (`n1207-look-lm21`; the earlier pictures `n1206-look-lm21`, "Yes"), L-M2-3 "Yes" (`n1207-look-lm23`; the earlier pictures `n1206-look-lm23`, "Yes").
- **L-M2-1:** thing #960.1, `ventilation_street_b.mesh`, "Materials by EDGEmat, approximate". The pictures show a street vent with Materials on and off: worn grey metal, a red part and a copper pipe on, against flat teal off.
- **L-M2-3:** layer 0 (Enameled Metal Clean, 45% of the texture) changed from dark grey to EDGEmat's swatch "orange" (rgb 184, 131, 2), "Materials by EDGEmat, from its Desk, approximate". The picked copy changed, and another copy in view stayed flat teal. The drawn colour reads yellow-gold, which matches the swatch's value (an amber) more than its name.

Seen on the way, none a failure of M2: with 64 things selected the note speaks for the current one; the 3D search for a mesh's name selects one thing per entry, an instanced entry by its first copy (as built: `idIn`; whether it should take every copy is open); a picked `f_6m_h4m` copy drew near black with Materials on (not looked into).

## Sector materials (M1)

Built 2026-11-21 ([design](design/sector-materials.html)): **By material** by the real material names, the **Materials** switch for the picked thing, and the picked panel. Checked before:
- **Type check, build, unit checks:** 75 pass, one new for the host half's `meshMaterials` (read once, kept beside the export, found by appearance) and the placements' appearance.
- **The page in Chrome over REDbridge 0.18.0** (scratchpad `sm/svharness2.mjs`, the game running), on `exterior_-22_7_0_0`:
  - **By material:** 105 meshes' names read in about 2 s; the buildings share `ml_cct_cpz_building_a_masksset` and show one colour.
  - **A pick:** the panel named the mesh, its appearance and its material.
  - **Materials:** the cardboard trash (#357) drew with its colour map, rendered by edgemat-core 0.3.2 in REDcode.

Found while checking:
- **No textures from WolvenKit:** its export "with materials" writes a `.Material.json` beside the .glb and no textures in it. So the switch puts rendered maps on the plain export instead, and renders with the edgemat-core REDcode bundles when EDGEmat is not installed.
- **World materials render flat grey:** the world's multilayered materials (`multilayered.mt` with an `.mlsetup` and an `..._masksset.mlmask`, as on the corporate plaza buildings and the sidewalk) come out a flat grey from EDGEmat's renderer. That is EDGEmat's to improve, asked in M2's request.

| # | Do | Expected |
|---|---|---|
| 1 | F5 with **Run REDcode with Opens Test (no other extensions)**. Open `exterior_-22_7_0_0.streamingsector` (Search game files) | As before: the sector in 3D, in colours by mesh, which now differ in lightness and strength as well as hue |
| 2 | **By material** | "Reading material names: n of 105" below the view, then the colours change: the tall buildings all one colour (they share one material), other things in others |
| 3 | Click the cardboard and bottles on the street (or any small thing) | The line below: its id, then the mesh's file name, its appearance and its materials. Hover that text: the mesh's path and the material per submesh. **Open Mesh**, **Open in EDGEmat** and **Add Mesh to Project** show beside **Show in Tree** |
| 4 | **Materials** on | "Exporting its materials…", then the cardboard drawn with its own texture, and "Materials by REDcode (EDGEmat's renderer), approximate" |
| 5 | Click a building | The cardboard goes back to its flat colour; the building is drawn with its material: flat grey for now (the finding above) |
| 6 | **Materials** off | The building goes back to its flat colour |
| 7 | **Open Mesh** | The mesh opens in REDcode's mesh view |
| 8 | Back on the sector, **Add Mesh to Project** with a project open | A question says that a change to the mesh then shows everywhere the game uses it. **Add It** adds the mesh to the project |
| 9 | F5 with **Run REDcode with Opens Test and EDGEmat** (the EDGEmat clone). Steps 1, 3 and 4 again, then **Open in EDGEmat** | The note says "Materials by EDGEmat"; EDGEmat's Desk opens the mesh at the node's appearance |
| 10 | On a project's copy of the sector (from the Sector view test, step 9), pick a thing whose mesh is also in the project (step 8), **Materials** | The project's mesh is drawn with the project's own materials |

Result 2026-11-21, reported by the owner: all 10 steps pass. The first run stopped at step 9 because the no-extensions launch config has no EDGEmat; the second used **Run REDcode with Opens Test and EDGEmat**.

Found: **Add to Project wrote over a file already in the project without asking.** The owner added the mesh through Open Mesh and the mesh view's **Add to Project**, then step 8's **Add Mesh to Project** added it again with no question. That was not REDcode knowing it was the same file: Add to Project (Game Assets, Search game files, the CR2W editor's header and the sector view) wrote the game's file over the project's copy every time, so changes made to that copy would have been lost. Fixed the same day: Add to Project asks first.

| # | Do | Expected |
|---|---|---|
| R1 | With the mesh from step 8 in the project, pick it in the sector view again and **Add Mesh to Project** | One question: "<mesh> is already in <project>", with **Open the Project's Copy** and **Replace It**. Open opens the project's copy and shows it in the Project view; cancel changes nothing |
| R2 | Change something in the project's copy and save; open the game's mesh (Game Assets) and its header's **Add to Project**, then **Replace It** | An editor open on the project's copy closes first (asking about unsaved changes), then the project's copy is the game's again |
| R3 | In Game Assets, **Add to Project** on a folder that holds the mesh and other files | "1 of these n files are already in <project>", with **Add the Others** (the project's copy stays as it is) and **Replace All** |

Retest 2026-11-22, reported by the owner: R1 to R3 pass, on a mesh added from the sector view just before (Add Mesh to Project twice). Found: no way to find the project's sector meshes in the sector view; agreed for after the release ([Sector selection](design/sector-selection.html), every copy of a mesh). **Sector materials (M1) passes, with its retest.**

## Sector camera

Built 2026-11-21 ([design](design/sector-view.html#part-3-the-camera-2026-11-21)): the camera row, the right button's look, the wheel towards the cursor, F and double-click. Checked in Chrome over the real bridge on `exterior_-22_7_0_0`: each held move, Top, Reset, a double-click on node 848.7 gliding to 2.5 m from it, a right click keeping the pick, the wheel's speed with the right button held. Chrome drew 2 frames a second there, so the feel is this test's.

| # | Do | Expected |
|---|---|---|
| 1 | F5 with **Run REDcode with Opens Test (no other extensions)**. Open `exterior_-22_7_0_0.streamingsector` | Under the toolbar a second row: **Zoom**, **Move**, **Pan**, **Height**, **Orbit**, **Speed ×1.0**, **Top**, **Reset**, **?** |
| 2 | Hold each button of Zoom, Move, Pan, Height and Orbit, then let go | The camera moves while the button is held and stops when it is let go: Forward and Back along the view, the arrows strafe level, Up and Down straight up and down, Zoom closer and further, Orbit round the middle. With Shift held as you press, faster; with Ctrl, slower |
| 3 | Speed + twice, then hold Forward | ×1.6, and faster flying |
| 4 | Right-drag in the view, and press W, A, S, D, Q, E while holding it; turn the wheel while holding it | The view turns where the camera stands, flies with the keys, and Speed follows the wheel |
| 5 | Middle-drag, and Ctrl with a left drag | The view pans |
| 6 | The wheel over a building at the edge of the view | The camera goes towards that building, not the middle |
| 7 | Double-click a small thing, such as the cardboard on the street | It is picked and the camera glides close to it |
| 8 | **F**, then **Top**, then **Reset**; **Frame** | F frames the picked thing; Top looks down on it from above; Reset goes back to the view the sector opened with; Frame glides to the picked thing |
| 9 | A right click on a thing, without dragging | The pick does not change |
| 10 | **?** | A line names the mouse and keys; **?** again hides it |

Result 2026-11-22, reported by the owner: steps 1 to 10 pass. **Sector camera passes.**

## Sector selection

Built 2026-11-21 ([design](design/sector-selection.html#as-built-2026-11-21)): Ctrl+click, Shift+drag, Volume and Touching, Ctrl+A and Esc, the selected list with its rows' buttons, Isolate, Add Meshes to Project, Copy, and `openSector` with a list. Checked in Chrome over the real bridge (the design page has what); the feel, Add Meshes to Project and Copy are this test's.

| # | Do | Expected |
|---|---|---|
| 1 | F5 with **Run REDcode with Opens Test (no other extensions)**, a project open. Open `exterior_-22_7_0_0.streamingsector` | A list on the right of the view: "Nothing selected", with how to select |
| 2 | Click a thing, then Ctrl+click two more, then Ctrl+click one of them again | One row, then three, then two. The last added is the current one, in the accent colour, the others paler; the line under the view and the Properties view follow the current one |
| 3 | Click a row; hover a row | The camera glides to it and it becomes the current one. The hover shows **Fly To**, **Tree**, **Mesh**, **EDGEmat**, **Add** and **×**; each does what its name says (× takes it out of the selection) |
| 4 | Shift+drag a box over part of the view | Everything whose middle is in the box is selected and listed, sorted by mesh; with Ctrl held as well, added to what was selected |
| 5 | **Touching** on, the same box again | A few more: long things whose box reaches in |
| 6 | **Volume**, then drag on the street, move the mouse up, and click | The hint says what to do; a see-through box grows on the street, then upwards; after the click it keeps a handle on each face and a round one above, and what is inside is selected |
| 7 | Drag a face handle, then the round handle | The box resizes and moves level, and the selection follows. A click inside the box still picks the thing there |
| 8 | **Isolate**, then **Isolate** again | Everything else goes ghostly, then comes back |
| 9 | **Add Meshes to Project** | One question naming how many meshes; **Add Them** adds each mesh once (and asks once if some are already in the project) |
| 10 | **Copy**, then paste into a text file | One line per thing: its id and its mesh |
| 11 | Click in the view (the 3D view, the list or its line), then Ctrl+A, then Esc; **Volume** and Esc before drawing | All shown things are selected, then none; Volume turns off |
| 12 | **Opens Test: Open a Sector at Entries 780, 692 and 443** | The sector opens with those three entries selected (780 current) and framed |
## No Red Hot Tools

Run 1 (owner, 2026-11-22), in progress: at step 11, Ctrl+A selected the page's text. The view's keys were on the 3D canvas alone, which took the keyboard only with the right button. Fixed the same day: any button on the canvas gives it the keyboard, and Ctrl+A, F and Esc work anywhere in the view after a click (a text box keeps its own Ctrl+A). Rerun: still the page's text. VS Code's webview hands every key to the workbench from the page's window (its `pre/index.html`, `handleInnerKeydown`), and the workbench's Select All then runs `execCommand("selectAll")` in the page. Fixed: the view stops Ctrl+A before it reaches the window, and undoes a page selection that comes within a second of it. Rerun: Ctrl+A works. Found then: with a volume and Isolate on, Ctrl+A selected everything but left the volume, and Isolate still showed the volume's things; Esc cleared the selection only. Fixed the same day: Isolate follows the selection while it is on and ends when nothing is selected; Ctrl+A takes the volume away (the selection is no longer its); Esc takes away the selection, the volume and Isolate. Checked in Chrome over the real bridge (volume, Isolate, Ctrl+A: 9,188 selected, no volume, Isolate on; Esc: nothing selected, no volume, Isolate off). Rerun in VS Code: pass.

Result 2026-11-22, reported by the owner: steps 1 to 12 pass, with the two fixes above (Ctrl+A in VS Code; the volume and Isolate with Ctrl+A and Esc). **Sector selection passes.**

Built 2026-11-07, after REDcode 0.10.7: Red Hot Tools has no build for game 2.5, so REDcode drops its hot folder. Pack and Play swaps through REDnode (REDswap) or installs for the next start, and **Install to the Hot Folder** is gone. F5 with **Run REDcode**. Checked before: type check, build, `npm test` (39, one new for the install notice).

| # | Do | Expected |
|---|---|---|
| 1 | Open a test project. Look at the Project view's title bar, then type `hot` in the Command Palette | No **Install to the Hot Folder** button or command. **Pack and Play** (the flame) is still there |
| 2 | Game running with REDnode 0.41.0 or later, a save loaded, its **MCP server** on. A plain project (a mesh or texture change), **Pack and Play** | "Swapping through REDnode", then REDnode's answer: the archive swapped, in some milliseconds. Re-equip or respawn what uses it to see the change |
| 3 | Close the game. **Pack and Play** again | Packed and installed (through EDGEdeck), with "Restart the game to see the change" and a line on starting the game with REDnode. Nothing goes into `archive\pc\hot` |
| 4 | **Uninstall** from the Project view's `...` menu | The mod comes out through EDGEdeck, as before |
| 5 | Added 2026-11-10, after the owner's EDGEhack_Test1 report. With the mod uninstalled (step 4), the game running with REDnode as in step 2, a project with tweaks or scripts (EDGEhack_Test1): **Pack and Play** | REDnode swaps the archive, then a warning: the swap carries archives only, and names what is not in the game yet (for EDGEhack_Test1: 5 tweaks, 1 script and 1 ArchiveXL file), with **Install for Next Start**. Press it: EDGEdeck asks to quit the game first, then installs |
| 6 | **Pack and Play** again, with the mod installed and nothing changed | The plain "swapped" notice, with no warning |

Result (owner, 2026-11-10, F5 on main at d081a9b, EDGEhack_Test1, in the order given in chat: icons and buttons, swap of the installed mod, Uninstall, swap of the uninstalled mod with the warning and Install for Next Start, Pack and Play with the game closed, the new-file icons): **pass**. Found: at Uninstall, EDGEdeck asked whether to keep the "changed" archive. The bytes were the same; REDswap's copy breaks EDGEdeck's hardlink, which it checks by file identity. Filed as EDGEdeck #13, fixed there (e3d6f63, unreleased). Fix here: in LocKeys, Add to Project Onscreens now comes before Copy LocKey among the hover buttons.

Step 5's check (`looseNotInGame` in `src/hotSwap.ts`) was run on 2026-11-10 against the real EDGEhack_Test1 pack: nothing listed against the game after the owner's deploy, and all 7 files against an empty folder. Unit checks: 42.

## Resizable table columns (#26)

Built 2026-11-10 for EDGEhack (REDcode issue #26): a localization file's table has a drag handle on each column header but maleVariant's, a double-click fits a key column to its content (femaleVariant goes back to sharing the width), maleVariant takes what the others leave and the ✕ column sticks to the right edge, and the widths are kept for every localization file in VS Code's global state. Run before the hand test in a page harness against REDbridge 0.12.1 and EDGEhack_Test1's `en-us.json` (read only, never saved): first widths # 52, primaryKey 120, secondaryKey 314 pixels with every key in full; drag, fit, reopen with the kept widths, a text column back to sharing, a 600-pixel pane with the texts kept at 240 pixels, the sticky header and the six ✕ buttons.

| # | Do | Expected |
|---|---|---|
| 1 | F5. Open EDGEhack_Test1's `source/archive/edgehack_test1/localization/en-us.json` | The table. **secondaryKey** is as wide as its widest key, so every EDGEhack key reads in full; femaleVariant and maleVariant share the rest |
| 2 | Hover a header's right edge, then drag it left and right | A resize cursor and a cyan handle; the column follows the mouse, the text columns give or take the width |
| 3 | Double-click **secondaryKey**'s handle | It fits its keys again |
| 4 | Drag **femaleVariant** narrower, then double-click its handle | It narrows, then shares the width with maleVariant again. maleVariant has no handle |
| 4b | Added after the owner's first run (the ✕ column could scroll out of view, and its button's right border was cut off). Drag **secondaryKey**, then **femaleVariant**, as wide as they go; hover a row's ✕ | Each stops where maleVariant keeps 120 pixels. The ✕ column stays at the right edge, and the button's hover border shows on all four sides |
| 5 | Set a width, close the file and open it again, then open another onscreens file (a game one from Game Assets) | The widths you set come back, in both files |
| 6 | Make the editor narrow | The table scrolls sideways only when the set widths no longer fit, and the ✕ column stays at the right edge while it does. Scroll down: the header stays on top. A row's ✕ still deletes it (Undo brings it back) |

Result (owner, 2026-11-10, F5 on main): the first run passed but found that the ✕ column could scroll out of view with some widths, and that its button's right border was cut off on hover. Fixed in 1eb37da: maleVariant takes the width the others leave and has no handle, drags stop where the shared columns keep 120 pixels, the ✕ column sticks to the right edge and is 36 pixels wide. Step 4b was added for it. The retest passed, all steps. The same run checked the LocKeys hover order (Add to Project Onscreens before Copy LocKey, 358c89d): pass.

## Export every LOD

Built 2026-11-12, asked for on the Discord ("Is possible to export a mesh to raw folder including all LOD levels?"): the setting `redcode.export.meshLods` turns WolvenKit's LOD filter off for **Export to Raw**, and the MCP tool `project_export` takes `meshLods`. Edit in Blender keeps the filter on. Checked before the hand test by the smoke step above. The mesh viewer now orders LODs by triangles, most detailed first: WolvenKit names the least detailed parts `LOD_0` (lodMask 0), which the viewer had listed first as "most detail".

First run (owner, 2026-11-12, on the laptop): step 2 showed 5 submeshes. Not a fault: the search in step 1 also finds a `decoration` copy of the door with a single LOD, and that was the one exported. Step 1 now names the full path.

Result (owner, 2026-11-12, on the laptop, with the `standard` door): pass.

| # | Do | Expected |
|---|---|---|
| 1 | F5. In a test project, add the door under `base\vehicles\standard\v_standard2_archer_hella\entities\meshes\v_standard2_archer_hella_police__ext01_door_fl_01.mesh` from Game Assets (search `archer_hella_police__ext01_door_fl_01`; the copy under `base\vehicles\decoration` has one LOD only). **Export to Raw** on it, then click the `.glb` | REDcode's viewer: 5 submeshes, no LOD picker in the toolbar |
| 2 | Settings: tick **Redcode > Export: Mesh Lods**. **Export to Raw** again, click the `.glb` | An LOD picker in the toolbar: **LOD 1 (most detail)** first with 5 submeshes (body 1,903 triangles), then **LOD 2** (917) and **LOD 0** (468) |
| 3 | **Import from Raw** on that `.glb` | The mesh in Archive keeps its LODs: open it, `renderResourceBlob` > `header` > `renderChunkInfos` still has 15 entries |
| 4 | Untick the setting | Export to Raw writes the most detailed LOD only again |

## Reveal in Project (#27) and the search wording (#28)

Built 2026-11-13 for EDGEmat: `REDcodeApi.revealInProject(file)` selects a project file in the Project view and focuses the view, and Search Game Files says "file name or path". **Opens Test: Reveal in Project** (`tools/test-extensions/opens-test`) calls the API as EDGEmat does.

Result (owner, 2026-11-15, F5 on main, EDGEmat 0.3.2 from its clone): pass, all steps. Step 6 was rewritten before the run: EDGEmat asks for a project only when REDcode has none open, so the folder is closed first.

| # | Do | Expected |
|---|---|---|
| 1 | Launch config **Run REDcode with Opens Test**, on a test project with files a few folders deep in Archive. Collapse every folder in the Project view, then switch the side bar to the Explorer | |
| 2 | Open a project file under `source\archive` (a `.json` or `.xl` opens as text; or copy a path with Copy path). **Opens Test: Reveal in Project**, with that path | REDcode's side bar comes up with the Project view focused, its folders unfolded down to the file, the file selected. The message says `true` |
| 3 | The same, with a path under `source\raw` and with a folder's path | Each is selected the same way, `true` |
| 4 | The same, with a path in the project that does not exist, and with a file outside the project | Nothing moves; the message says `false` |
| 5 | **REDcode: Search game files** and **REDcode: Open game file as JSON** (Command Palette) | The box says "Search game files (file name or path)" |
| 6a | Launch config **Run REDcode with Opens Test and EDGEmat** (EDGEmat from its clone beside REDcode; a vsix installed in the other configs stays off, as they run with `--disable-extensions`). In Game Assets, right-click a mesh, **Open in EDGEmat** | The mesh is on EDGEmat's **Desk** (the EDGEmat icon in the activity bar, the first view) |
| 6b | **File > Close Folder**, so REDcode has no project open (EDGEmat asks for a project only then; with a project open it adds to that one and opens nothing) | |
| 6c | On the Desk's line for the mesh, the new-file icon (**Add to Project...**). Pick **A project folder or .cpmodproj...** and choose the test project. Say yes to adding it | The window reloads on the project (the Desk stays). REDcode's Project view is focused with the mesh selected under `source\archive`, and EDGEmat's message says what was added |

## Item search (#28)

Built 2026-11-15 ([design](design/item-search.html)): Search game files also finds clothing items by in-game name or TweakDB id, through `@edgemodders/edgemat-core` 0.3.2, and a pick opens the file. Checked before the hand test by scratchpad `items28.mjs` against the game: 2,074 items loaded in 14.4 s with no cache and 4 ms from it, `comfy rocker` first finds `Items.Pants_01_basic_01`, whose meshes are `l1_012_pwa_pants__jeans_tight.mesh` (feminine) and `l1_012_pma_pants__jeans_tight.mesh` (masculine), in 0.47 s.

Run 1 (2026-11-15, scripted by the EDGEweb session for the owner: an EDGEkit 1.140.6 trial editor with `--extensionDevelopmentPath` on de86cfa, its own profile, `LOCALAPPDATA` on a scratch folder so there was no cache, a scratch REDbridge 0.12.1, a scratch REDcode project): 10 of 11 steps pass, and step 2 passes in part. In step 2, the box stayed empty under a busy bar for 10.3 s and then filled in by itself as expected, but the "Loading item names" row never showed. The cause: REDbridge answers one call at a time, the file search waited behind the item load, and the rows were set only when it came back. Fixed: the loading row and a title saying files wait show at once, and step 2 now expects that, not files at once. Also seen:
- Step 4: Items stayed above Files on EDGEkit 1.140.6 too.
- Step 9: the texture case was not run (no `.xbm` among the rows).
- "Type at least 3 characters" shows only after the first character is typed.
- EDGEkit's Command Palette has no Close Folder; Ctrl+K F does it.

Rerun on 036f110 (2026-11-15, the same setup, the cache deleted first): step 2 passes. The loading row and its title came 0.3 s after typing, and the results by themselves at 9.5 s. Step 9's texture case passes too: `pants__jeans_tight_n01.xbm` opened in the texture viewer, with no message. The title said "1 files" for one hit; it now says "1 file" (not rerun, wording only).

Owner's check on a5a34a6 (2026-11-15, VS Code, **Run REDcode**, the owner's real cache folder): `comfy rocker` shows **Items (2)** above **Files (0)**, the first item's page lists a feminine and a masculine mesh, and the feminine mesh opens on its 3D view. The items came up at once, with no loading row: REDcode read the `%LOCALAPPDATA%\EDGEmat\items.json` that EDGEmat had written, so the shared cache works.

| # | Do | Expected |
|---|---|---|
| 1 | Close VS Code windows that run EDGEmat. Rename `%LOCALAPPDATA%\EDGEmat\items.json` to `items.json.bak`, so there is no cache. F5 (**Run REDcode**), open a test project | |
| 2 | The magnifier on Game Assets (**Search game files**). Type `comfy rocker` | The box says "file name, path or item name". At once: under **Items**, "Loading item names" with a spinner, and the title "Files come when the item names are loaded" (REDbridge answers one call at a time, so files wait for the load). After about 15 s the box fills in by itself: **Items (2)**, **Comfy rocker aramid-weave slim-fits** with `Items.Pants_01_basic_01  LegArmor` first, then the `TEST.ItemPass_LegArmor` one; **Files (0)** |
| 3 | Type `rocker comfy`, then `Items.Pants_01_basic_01`, then `slim fits` | The same item first each time. `slim fits` lists 9. While typing, the Items group stays above the Files group |
| 4 | Type `jacket` | **Items (327)** with 20 rows and "and 307 more: type more words", then **Files** with 200 of 3,027 rows |
| 5 | Type `comfy rocker` again and pick the first item | The box turns into the item's page: its name and id on top, a Back arrow, a busy bar for under a second, then **Feminine** `l1_012_pwa_pants__jeans_tight.mesh` and **Masculine** `l1_012_pma_pants__jeans_tight.mesh`, each "appearance leather", with the folder under it |
| 6 | Back arrow | The search again, with `comfy rocker` in the box and the same results |
| 7 | On the item's page, pick the feminine mesh | The search closes and the mesh opens on its 3D view, read-only, as a click in Game Assets opens it |
| 8 | Search again, on the item's page hover the masculine mesh: the three buttons. **Copy path**, then **Add to project** | Copy path: the status bar says it was copied, and the path pastes. Add to project: the box closes, and the mesh is in the project and selected in the Project view |
| 9 | Search a path, such as `legs\l1_012`: pick a file; then on a file row the **Open as JSON** button | The file opens as a click in Game Assets does (a texture in the texture viewer); Open as JSON opens its JSON. No message comes up after a pick |
| 10 | Close the project folder (**File > Close Folder**), search again and hover a file | Two buttons only: Copy path and Open as JSON |
| 11 | **Developer: Reload Window**, search `comfy rocker` | Items come up at once, with no loading row: the cache from step 2. Delete `items.json.bak` |

## Run Game without ELECTRON_RUN_AS_NODE (#24)

Built 2026-11-17 for [REDcode issue #24](https://github.com/Edgemodders/REDcode/issues/24), from REDnode. When Run Game starts the exe (a GOG or Epic install, or `redcode.launch` set to `exe`), the game used to inherit VS Code's `ELECTRON_RUN_AS_NODE`, pass it on, and so stop REDnode's overlay host on REDnode 0.58.0 or older. REDcode now starts the game without it (`gameEnv` in `src/install.ts`); its own Node children keep it. Checked before: `npm test` (49, one new: the variable goes, everything else stays, REDcode's own environment is untouched), and a child process started from a Node with the variable set, through `gameEnv`, does not see it. The Steam route is not affected and is not part of this test.

REDnode 0.59.1 and later start their host without the variable anyway, so on a current REDnode this test shows only that nothing broke. The bug itself shows only with REDnode 0.58.0 or older.

| # | Do | Expected |
|---|---|---|
| 1 | F5 with **Run REDcode**. Settings: **REDcode: Launch** to `exe` (Always bin\x64\Cyberpunk2077.exe directly) | |
| 2 | **REDcode: Run Game** | The game starts; the REDcode log says `Run game: ...\bin\x64\Cyberpunk2077.exe` |
| 3 | In the game, with a save loaded, press F10 | REDnode's launcher and apps show, not only its cursor |
| 4 | Quit the game. Set **REDcode: Launch** back to `auto` | |

Result (owner, 2026-11-20, F5 on main): **pass**, all four steps. On a current REDnode (0.59.1 or later) this shows only that nothing broke, as said above.

## New File

Built 2026-11-20 from [the design](design/new-file.html) (`src/newFile.ts`, `src/newFileCommand.ts`). Checked before: `npm run typecheck`, `npm test` (54, five new: the name check, the folder from where it was clicked, the text files' folders and comment line, the atlas and material roots, the type table and the presets), and a script outside the repo against the game with REDbridge 0.15.0 (scratchpad `nf-e2e.mjs`). In that script, a PNG imports in each of the four presets with exactly that setup; the atlas, material instance, entity, appearance and multilayer setup each read back as their class, written for the PC; the atlas's slot 0 names its new texture with one part, `whole`, over all of it; and a game atlas copied under a new name keeps its parts. Not checked by the script: anything in VS Code, and the game reading the new files.

First run (owner, 2026-11-20, on the laptop): step 3 failed on an image with an odd side. WolvenKit refuses to compress one ("Image dimension (width and/or height) is an odd number. To import regardless, set Compression to TCM_None at own risk"), and the copy left in Raw then blocked the same name. Fixed the same day: New File reads the image's size first (PNG, JPEG, TGA, DDS, BMP) and asks, offering **Import Uncompressed** (`TCM_None`, checked against the bridge: an odd PNG fails compressed and imports uncompressed). A failed import now removes its Raw copy. Step 3b was added for it. The owner then asked for a Resize button in that warning, naming the size it gives: built the same day (each odd side one pixel shorter; checked against the bridge: an odd PNG, and an odd TGA through `texture.imageToPng`, both 65 × 33 to 64 × 32 with their colour, then imported compressed). Steps 3c and 3d were added. At step 6 the owner noted two things. The atlas made from a photo showed the photo as its "background": not a fault, since an atlas's texture is the icon sheet its parts are cut from, but the picker now says so ("the icon sheet the parts are cut from: usually a PNG with a transparent background"). And the atlas view's parts filter had the browser's own style, not the theme's, which dates from E4: fixed in `media/cr2w/editor.css`. At step 13 the owner noted that Pack said what it did only in the status bar, so it was not clear it had run: a plain Pack now ends with a message and Show log, as the other commands do. Pack and Install and Pack and Play keep the status bar line, since the install's own message follows.

**Result (owner, 2026-11-20, on the laptop, F5 on main):** steps 1 to 13 pass, with the four fixes above (the odd-sided image with Resize and Import Uncompressed, the atlas picker's wording, the parts filter's style, Pack's message), plus wording in steps 5 and 8. The old step 14, the game reading the new files, was optional and not run; it is under Never run.

### New File hover button

Asked for by the owner on 2026-11-20, after 0.10.14: New File as a hover button wherever its menu entry shows (`inline@0`, the same `when` as the menu). Checked before: the `when` rule matches `project`, `projectRoot...` and `projectFolder...` items and no `projectFile` item; files keep Export or Import in that place.

| # | Do | Expected |
|---|---|---|
| 1 | F5 with **Run REDcode** on a project. Hover the project's top node, a root (**Archive**, **Raw**, **Resources**) and a folder | Each shows a **New File...** icon first, before Copy Path |
| 2 | Hover a file | No New File icon; a texture under Archive still shows Export there |
| 3 | Click the icon on a folder under **Archive** | The same type list as the right-click menu, titled with that folder's game path |

Result (owner, 2026-11-20): **pass**, all three steps.

Use a test project. Have a small PNG ready, an icon for example.

| # | Do | Expected |
|---|---|---|
| 1 | F5 with **Run REDcode** on the test project. In the Project view, right-click a folder under **Archive** | **New File...** is first in the menu. It is also on the project, on each root and in the view's **...** menu, but not on files |
| 2 | **New File...** | A list headed **New File in** the folder's game path, with **Game files** (Texture from an Image, Ink Atlas, Material Instance, Entity, Appearance, Multilayer Setup, Start from a Game File) and **Text files** (TweakXL, ArchiveXL, Redscript) |
| 3 | **Texture from an Image...**, pick the PNG, **Color**, keep the name | A `.xbm` of that name in the folder, selected in the Project view and open in the texture viewer. The PNG is in **Raw** at the same path |
| 3b | **Texture from an Image...** with an image that has an odd width or height | Before anything is written, a warning gives the size and says WolvenKit compresses only even sides. It names the size **Resize** would give (each odd side one pixel shorter) and what each choice does. **Cancel** leaves nothing |
| 3c | The same image again, **Resize to** *w* × *h* | Raw has a PNG of the new size at the texture's path; your image is unchanged; the `.xbm` imports compressed and shows the whole picture in the texture viewer. With a JPG, TGA or DDS too, which come to PNG through REDbridge first |
| 3d | The same image again, **Import Uncompressed** | The `.xbm` keeps the image's size, with compression `TCM_None` |
| 4 | **New File...**, **Ink Atlas**, **Texture from an Image...**, the PNG again, keep **UI** (first in the list), name it `icon_ui`, then keep the atlas's name | `icon_ui.xbm` and `icon_ui.inkatlas` in the folder. The atlas opens in the atlas view with the image and one part, `whole`, around all of it |
| 5 | **New File...**, **Ink Atlas**. In the texture list, skip **Texture from an Image...** and pick the `.xbm` from step 3 under **Textures in the project**; keep the name | A second `.inkatlas` opens in the atlas view on the step 3 texture, with its one part, `whole`, already around it. Nothing more to do: **Add Part** is not part of this test |
| 6 | **New File...**, **Material Instance**, **multilayered.mt** | A `.mi` opens in the CR2W editor with `baseMaterial` set to `engine\materials\multilayered.mt` |
| 7 | **New File...**, **Material Instance**, **Another material...**, type `base\materials\Glass.mesh`, then `base\materials\glass_onesided.mt` | The first is refused (an `.mt`, `.remt` or `.mi`, and lowercase); the second makes a `.mi` on it |
| 8 | Three runs of **New File...**: one picking **Entity**, one **Appearance** and one **Multilayer Setup**, each from the first list, then a name | Each opens in the CR2W editor, empty |
| 9 | **New File...**, **Start from a Game File...**, search `achievement_icons.inkatlas`, pick it, name it `my_icons` | `my_icons.inkatlas` in the folder, open in the atlas view with the game's icons and parts. The search box has no row buttons here |
| 10 | In any name box, type `My Icon`, then `my icon`, then the name of a file already there | Each is refused with why: lowercase, no spaces, already in the project |
| 11 | **New File...** on the project itself (the top node) | The name box offers `<mod name>\<name>`; the file goes to `source\archive\<mod name>\` |
| 12 | **New File...**, **TweakXL**, **ArchiveXL** and **Redscript**, from any folder | `source\resources\r6\tweaks\<mod>\<mod>.yaml`, `source\resources\<mod>.archive.xl` and `source\resources\r6\scripts\<mod>\<mod>.reds`, each with one comment line, open in the text editor |
| 13 | **REDcode: Pack** | A message says what was packed (files into the archive, ArchiveXL files, resource files), with **Show log**. The archive holds the new game files; `<mod>.archive.xl` is beside it in `archive\pc\mod`; the `.yaml` and `.reds` are under `r6` in `packed` |

## Run Game in Tab over REDbridge

For [REDcode #58](https://github.com/Edgemodders/REDcode/issues/58) and [the design](design/game-view.html#over-redbridge-2026-12-20). Built 2026-12-20: the tab now uses REDbridge's `window.*` in place of the helper script, so a released REDcode has the command. The earlier passes below were on the script. Checked: `npm test` (the tab and `REDcodeApi.gameTab` with VS Code, the game and the docking faked, 23 checks), and `tools/probes/game-view/dock-check.mjs` (the docking over a real REDbridge 0.24.0 on stand-in windows, 18 checks).

**Before:** Close the game. In VS Code open the folder E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode and EDGEfx** in Run and Debug and press F5. That window has this REDcode and EDGEfx 0.0.33, so EDGEfx's own Game Tab test can follow in it. No project is needed in it. The game needs REDnode for GT-4, GT-7 and GT-8 (the sizes).

| Step | Do | Expected |
|---|---|---|
| GT-1 | In the new window press Ctrl+Shift+P, type Run Game in Tab, and press Enter on REDcode: Run Game in Tab | A black tab named Cyberpunk 2077 opens. The line at its bottom says Starting the game windowed, with a size. When the game's window appears it goes into the tab by itself, with no title bar |
| GT-2 | While the game is still loading, click its picture, then press Ctrl+Alt+Backspace | The mouse is free and VS Code has the keyboard. Press Ctrl+P to check: VS Code's file box opens. Escape closes it |
| GT-3 | Wait for the main menu. Click the game, move the mouse over a few menu items, then press Ctrl+Alt+Backspace | The line at the tab's bottom says Playing. while you are in the game, and Click the game to play. after the key. The game does not cover that line. **Look:** Does the menu item under the mouse light up, and not one beside it? |
| GT-4 | In the line at the tab's bottom open the Size list (it fills a little after the menu shows) and pick another size, then a third | The game blinks once at each pick, then shows at the new size, centred in the tab. **Look:** Did each size take at the first pick? |
| GT-5 | Open any file in the same group of tabs, so it covers the game's tab, then click the Cyberpunk 2077 tab again. Then press Ctrl+\ with a file open and drag the line between the two halves | The game disappears behind the file and comes back with its tab. It follows the line as you drag, cut clean at the tab's edge |
| GT-6 | Drag the Cyberpunk 2077 tab by its name out of the VS Code window and let go, so it gets a window of its own. Then drag it back | Within about three seconds each time the game is on its tab again, in whichever window that is |
| GT-7 | Press Undock in the line at the tab's bottom | The tab closes and the game runs on as an ordinary window, back at your own window mode and size within a few seconds |
| GT-8 | With the game still running in its main menu, run REDcode: Run Game in Tab again as in GT-1 | It docks the running game and sets it to a size that fits the tab |
| GT-9 | Stay in the main menu. Close that whole VS Code window with its X, with the game still in its tab. Never tried before | The game runs on as an ordinary window. If it closes instead, say so: that is the answer this step is for |
| GT-10 | Quit the game. Start it the way you normally do | Your own window mode and size |

| Run | Result |
|---|---|
| 2026-12-20, the owner, with EDGEfx's Game Tab button (d46665d) | **The game, already running, did not show in the tab until Alt+Tab.** From the log: it was docked, owned and at the right place, but still behind VS Code's window; it was also sized while docked and ended at 1254x649 until it had the focus; and the status line, wrapped onto two lines, made REDcode dock it twice. Fixed the same day: lifted in front without the focus, sized before it is docked, one line always. Retest GT-R1. The release key worked |
| 2026-12-20, the owner, on the dev PC (72d6e22) | **GT-R1 and GT-1 to GT-10 pass** ("RC50 all worked"), GT-9 among them: with the VS Code window closed, the game runs on |

| Retest | Do | Expected |
|---|---|---|
| GT-R1 | Start the game the way you normally do and wait in its main menu or with a save loaded. Press Alt+Tab to go to the F5 window, so the game is behind VS Code. Run REDcode: Run Game in Tab (or EDGEfx's Game Tab button), and do not touch the game | Within about ten seconds the game is in the tab by itself, at a size that fits it, with no Alt+Tab and no click. VS Code keeps the keyboard |
| GT-R2 | On the laptop, with the game closed, run REDcode: Run Game in Tab and leave the tab open for at least 90 seconds | The game's window goes into the tab. If it does not, the line at the tab's bottom says why: a script error, a game still closing, or a game that has closed |

**After the review's fixes** (2026-12-20, fe4bf16; the docking code changed: one window at a time, a game that does not answer let go whole, the player's own size). Checked: `npm test` (the tab, and the docking over a faked REDbridge, `scripts/game-dock.mjs`) and `dock-check.mjs` over a real one (18). By hand, RC51, **passed** the same day:

| Retest | Do | Expected |
|---|---|---|
| GT-R3 | Run REDcode: Run Game in Tab in the F5 window and wait until the game is in it. Then Claude opens EDGEkit with the same build as a second window (VS Code opens only one F5 window for an extension, and File > New Window has the installed REDcode) and runs REDcode: Run Game in Tab there | The second window's tab says: The game is in a tab of another VS Code window. Close that tab first, then run this again. The game stays still in the first window |
| GT-R4 | In the first window press Undock, and at once run REDcode: Run Game in Tab again there | The game goes back into the tab and stays at a size that fits it. It does not jump to full screen a second later |
| GT-R5 | With the game in the tab and its main menu showing, press Ctrl+Shift+P in that window and run Developer: Reload Window | The game becomes an ordinary window with its title bar at once. VS Code comes back, and the game still answers |

| Run | Result |
|---|---|
| 2026-12-20, this session with the owner, 2196aab | **GT-R3 passes**: with the game in the owner's tab, EDGEkit with the same build said the sentence, and the game's place, size and owner did not change over ten seconds. Before it, the owner's other VS Code window, with the installed 0.10.19, had taken the game as well: its log shows it put back 80 times, and its closing set the game to full size in the F5 window's tab. That is the fault this closes, once both windows have the new version |
| 2026-12-20, the owner, 2196aab | **GT-R4 and GT-R5 pass** ("both work"): back in the tab right after Undock, and a window of its own after Reload Window |

**Undock left the game where the tab was** (EDGEweb, 2026-12-30, REDcode 0.10.20, a borderless 3840x2160 game that already ran, REDnode not answering the tab): whole, but with its corner at (2268, 316), so mostly off the screen. REDcode now notes the place before it docks and puts the game back there. Checked: `npm test`, and `dock-check.mjs` over REDbridge 0.24.0 on stand-in windows ("back where it was before the tab took it"). The retest with the game:

| Retest | Do | Expected |
|---|---|---|
| GT-R6 | Start the game by itself, Borderless at the screen's size, with a save loaded. In VS Code with this REDcode run REDcode: Run Game in Tab and wait until the game is in the tab. Press Undock in the line at the tab's bottom | The game fills its screen again, with its top left corner at the screen's corner. REDnode reads it as not windowed |

| Run | Result |
|---|---|
| 2026-12-30, EDGEweb's run, c128e2f, REDbridge 0.25.0, REDnode 0.106.3 not answering the tab | **GT-R6 passes**: a borderless 3840x2160 game that already ran, docked in about 5 seconds; after Undock its window was back at 0, 0 at full size, with no owner and nothing cut off, and REDnode read it as not windowed |
| 2026-12-30, EDGEweb's run, the same build in EDGEkit, REDnode 0.107.0 answering | **GT-R6 passes again**, three times, also after the game had been 1280x720 and 1920x1080 in the tab |

**A size picked in the tab came out wrong** (EDGEweb, 2026-12-30, the run above): the game docked at 1920x1080 in a wide tab, the tab moved to a narrower group (about 1382 pixels), then 1280x720 picked from **Size**. REDnode said Windowed 1280x720, but the window was 1894x1009, clipped and stretched, for over 30 seconds. Cause: a game that changes its size puts its frame on first, and REDbridge takes the frame off a docked window at once, in the middle of the change; the window ends at its old size less the frame (26 by 71 pixels, as in the 1254x649 of 2026-12-20). REDcode now lets the game go for each pick, waits until its window has the size, and docks it again; the blink of 2026-11-29 is gone. The tab also says so when it is made smaller than the game. Checked: `npm test`, and `dock-check.mjs` over REDbridge 0.24.0 on stand-in windows ("a new size", about 2 seconds). The retest with the game:

| Retest | Do | Expected |
|---|---|---|
| GT-R7 | Start the game by itself, Borderless at the screen's size, with a save loaded and REDnode running. In VS Code with this REDcode, with one editor group as wide as the window, run REDcode: Run Game in Tab and wait until the game is in the tab. In the line at the tab's bottom pick 1920x1080 from **Size**. Drag the tab to a second editor group on the right, narrower than 1920. Then pick 1280x720 from **Size**. Do not click the game at any point | After the drag the line says: Pick a smaller size: the game is 1920x1080, bigger than this tab. After each pick the game leaves the tab for about two seconds, comes back whole at exactly the picked size, and the picture is not stretched |
| GT-R8 | With the game still in the tab, pick five sizes from **Size**, one after another, waiting for each. Then pick another and press Undock at once | Each time the game comes back whole at the picked size. After Undock the game is out of the tab, whole, and at its own size again |

| Run | Result |
|---|---|
| 2027-01-01, EDGEweb's run (9081db6, REDbridge 0.25.0, REDnode 0.107.4, the real REDcode folder, game 2.51, Borderless 3840x2160) | **GT-R7 and GT-R8 pass.** Each picked size came back exact, whole and not stretched, also after the move to a group 1382 wide (moved by command, not dragged); five in a row; after **Undock** during a change the game was at 1920x1080 for 6 to 10 s, then Borderless at its own size. Two small things from it, mended the same day: in that narrow group the line was cut before "Pick a smaller size", so that comes first now, and the words after the release key give way (pictured at three widths); and the size the game already has, which the list cannot send but a script did, waited about 10 s and docked wrongly, so it now does nothing. Checked by `npm test`, not run with the game again |

Found on the laptop (2026-12-20): the tab waited for a window that never came. After the game's update to 2.51, `r6/cache/modded` still held REDmod's files from before it, `-modded` loaded them, and the game stopped on `Missing native class 'RenderScriptInterface'`. REDmod's deploy said `Needs deployment: false` until the folder was moved away. REDcode now warns before such a start, and the tab says what the game's logs say (`src/gameStart.ts`). Checked by `npm test` only; GT-R2: EDGEfx's test of the same tab, from a closed game, passed on the laptop that day (its Sitting 16).

## Run Game in Tab (G2, REDcode's side)

Built 2026-11-22 ([design](design/game-view.html)) against the interim helper script `tools/probes/game-view/helper.ps1`, until REDbridge has `window.*` (REDbridge #22): `src/gameView.ts`, `src/gameDisplay.ts`, the command **REDcode: Run Game in Tab** (shown only when the helper script is found, so in a checkout), settings `redcode.gameView.resolution`, `releaseKey` and `helper`. Checked by script: `npm test` (the settings file read, patched and put back byte for byte, the size for a tab), and the helper's wait and error with no game. The helper's docking loop is as the spikes proved it but has not run in this form with the game.

**Result (the owner, 2026-11-23): steps 1 to 8 pass**, step 2 included: the game started windowed at the size written into its settings file, so the game goes by the value. Three things came out of it:

- **Play and Undock were under the game** when the tab was no taller than it. Fixed the same day: the game leaves the status line free (`-reserve`). Not retested.
- **The release key did nothing while the game loaded, and in the main menu before a save was loaded.** A cause found in the script: while the game does not answer, the helper skipped the key, and Windows puts a stand-in window (class `Ghost`) in front, which the helper did not take for the game. Fixed the same day (the key is read first, and goes by the game's process); whether that is the whole cause in the main menu is unverified. Retest R1 below.
- **A game already running keeps its size** (step 8, as written). The owner asks for a resolution selector in the status line; it needs REDnode for a running game. Not built.

| # | Retest | Expected |
|---|---|---|
| R1 | Run Game in Tab, click the game while it loads, press Ctrl+Alt+Backspace; again in the main menu | VS Code has the focus and a free pointer both times. The REDcode log has a line "Game in tab: released" with what was in front |
| R2 | A tab about as tall as the game | The status line with **Play** and **Undock** shows below the game |

Retest result (the owner, 2026-11-29): **R1 and R2 pass.**

### The size selector (built 2026-11-23, passed 2026-11-29)

A **Size** list in the status line, and a fitting size for a game docked as it ran, through the `redcode` REDnode package 0.3.0 (a request file in `%LOCALAPPDATA%\REDcode`, no ask in the game; `redcode__display` for assistants). Checked by script (`npm test`: the request and its answer against a stand-in game, a size the game does not list refused). Needs REDnode running in the game. The package updates itself when the F5 window starts with the game folder set.

| # | Do | Expected |
|---|---|---|
| S1 | Run Game in Tab with the game closed; wait for the main menu | Within about a minute of the game docking, **Size** lists the game's sizes with the current one picked |
| S2 | Pick 1280x720, then 1920x1080 | The status says "Changing the game to …"; the game draws at the new size after about three seconds, centred in the tab, with no ask in the game |
| S3 | **Undock** with the game running | The game goes back to your own window mode and size (Borderless at the screen's size here) |
| S4 | With the game running full screen, **Run Game in Tab** | It docks, then switches by itself to Windowed at the largest size that fits the tab |
| S5 | Close the tab, quit the game, start it normally | Your own window mode and size |

Result (the owner, 2026-11-29, told through the REDnode session): **S1 to S5 pass**, with two observations, neither fixed yet:

- **A pick from Size did not always take at once.** Sometimes it took a few picks before the game drew at the chosen size. Cause unverified: REDcode's request file and REDnode's answer, the game's settings system, or the window following (REDbridge `window.*`, #22, which the REDnode session offered to look at).
- **Closing the tab leaves the game running.** The owner expected it to close the game too. As built, closing the tab releases the game's window and leaves it running. The owner decided on 2026-11-29 to keep it so.

## Sector scripts

Built 2026-11-23 ([design](design/sector-scripts.html), SC1 to SC4). Checked by script: `npm test` (the node model, the list, a run in its own process, Stop, a script that throws), the examples on `exterior_-22_7_0_0` (68 of 1,233 nodes under 45 m), every new redcode-mcp tool through an MCP client against the game, and the sector view's Scripts button in Chrome over the real runner (68 selected; one soda can in, both nodes with its mesh out). Not run in VS Code: the menu, the first-run question, the preview and Apply, Debug, the request prompt.

F5 with **Run REDcode**, a project open (TestMod or any), and in Game Assets `base\worlds\03_night_city\_compiled\default\exterior_-22_7_0_0.streamingsector` opened on 3D.

| # | Do | Expected |
|---|---|---|
| 1 | Click **Scripts** in the view's bar | VS Code's menu: Examples with three scripts, then **New Script…** and **Open Scripts Folder** |
| 2 | Pick **Short streaming distance** (Enter) | The button shows a spinner and **Stop**, then the line under the view says "Short streaming distance: 68 selected, 0 changed, 1,233 nodes" (with the copies drawn when more); the list on the right holds them |
| 3 | Click one soda can (`soda_can_f_trash.mesh`), **Scripts**, then the example script **Every copy of these meshes** (Enter, or its funnel button) | Both of its nodes are selected and in the list (three copies drawn); the line under the view ends "· 1 mesh". With nothing selected, the line ends "· Select one or more meshes in the view first, then run it." |
| 3b | Select a few different things (Shift+drag a box), hover a row whose mesh shows more than once in the list, **Only** | The list keeps just the rows with that mesh; nothing else is added |
| 3c | Back (the left arrow above the list), Back, Forward; then Clear (the ×) and Back. Hover each icon | Each Back returns the selection before it, Forward the one after; after Clear, Back brings the list back. The arrows grey out at either end. Each icon's tooltip names it and says what it does |
| 4 | **Raise short streaming distances** (Enter), on the game's copy | A question: 68 changes to `streamingDistance`, with **Add to Project and Apply** (or **Open the Project's Copy and Apply** when the project already has the sector) and **Show List**; Show List opens the REDcode output with 68 lines such as `#21: streamingDistance 17.9695148 → 90`, then asks again |
| 5 | **Add to Project and Apply** | The sector shows in the Project view; its copy opens in a new tab on 3D with the 68 nodes selected; the line under its view says "68 values changed in <project>'s copy (unsaved) · Ctrl+Z takes them back" and the tab shows unsaved changes. The game's tab stays open, its line saying the changes went to the copy |
| 6 | In the copy's tab, **Show in Tree** on entry 21 (picked under the view, or in the list) | `streamingDistance` is 90 (step 5 applied it); the tab shows unsaved changes |
| 7 | Ctrl+Z once, then Ctrl+Y | One Undo takes all 68 back (entry 21 is 17.97 again); Redo puts them back |
| 8 | Save, then **Scripts**, **Short streaming distance** | 0 selected |
| 9 | **New Script…**, name "Big entities", **This Project**; in the file that opens, change the test to `node.type === "worldEntityNode"`, save, and run it | The project's `.redcode\scripts\big-entities.mjs` opened from the template; the run selects the 5 entity nodes |
| 10 | In that script, add `ctx.log(node.resource)` inside the test and run it | Five lines `[Big entities] base\gameplay\...` in the REDcode output |
| 11 | Put a breakpoint on the `ctx.log` line, **Scripts**, the debug button on Big entities, **Every Node** | VS Code's debugger attaches and stops on the line; hovering `node` shows it; Continue finishes the run |
| 12 | Copy `big-entities.mjs` in Explorer to `copied.mjs` in the same folder (a file REDcode did not make), run it | A question "Run … It has not run on this computer before", with the script open beside; **Run** runs it; a second run asks nothing |
| 13 | A script with `visit() { for (;;) {} }`, run it, then the **Stop** button | The run ends at once with "stopped"; VS Code stays responsive |
| 14 | A script with `async visit(node, ctx) { if (node.entry === 21) await ctx.agent.request("Check this ambient area's distance", [node]) }`, run it | "Request 1 is saved, and its prompt is copied"; `.redcode\requests\1.json` holds the node; paste the prompt to Claude Code, which reads it with `request_get` (after `npm run mcp:build`) |
| 15 | Added 2026-11-24. From a Claude session with the workspace's redcode-mcp (`npm run mcp:build` first), the project open in the F5 window: ask it to write a sector script that selects every light node, for this project. Then **Scripts** in the view, and pick the new script | It calls `script_write` and names the file in the project's `.redcode\scripts`. The menu lists the script with the project's own, with no reload. Picking it asks "Run … It has not run on this computer before", with the script open beside; **Run** selects the sector's lights. Asked to change it, the session calls `script_write` with `overwrite` |

Run 1 (owner, 2026-11-24), in progress: step 3 changed nothing in the selection list: run with Enter, a script saw no selection (`ctx.selected()` held the selection only on Run on Selection), and the example's "select a mesh first" went to the REDcode output only. Fixed the same day: `ctx.selected()` is the view's selection however a script runs, and the line under the view ends with the script's last `ctx.log` line. Unit checks pass (the example on every node with one crate selected gives both crates); step 3 again in VS Code. Found next: with several meshes selected, the result left out `catwalk_a_railing_l200_ay.mesh`. A script read no mesh on cooked nodes (`worldInstancedMeshNode`, 662 here, and `worldCookedStaticMeshNode`, 347), which name it in an inner node picked by the entry's `instanceIndex`. Fixed the same day: one railing selected now gives its four nodes (381, 405, 1042, 1056) on this sector, and Short streaming distance still gives 68. Asked the same day and built: **Back** and **Forward** for the selection (fast changes such as a Volume drag are one step), and the list's buttons as icons with their names in tooltips (step 3c); checked in Chrome over the sector page (Short streaming distance, Every copy, Back twice, Forward, Clear, Back give 86, 72, 86, none, 86, none, 86) and a picture of the header beside the old one, which the owner approved ("they look good"). Also asked: clicking a row in the list makes it the current one, not the selection, so a script still runs on the whole selection. The owner chose instead an **Only** button on each row, which keeps just the selected things that draw its mesh (step 3b, built the same day; typecheck and build pass, not run).

Run 1, more (the owner, 2026-11-24): at step 3 the run seemed to do nothing, since the selection already held 18 meshes and grew to all their copies (72 rows). Asked: say how the selection changed. Built the same day: the line under the view ends with **selection 20 → 72** after a script that selects. Isolate already follows the selection (a script's or Only's), so Only on a row with Isolate on leaves that mesh's copies alone on screen. The owner's flow for it: **Only** on a row, the copies script, **Isolate**; **Back** to return.

Run 1, the rest (the owner, 2026-11-24): the row buttons were turned into icons (and later the theme's yellow), since their words covered the row. At steps 4 and 5 the old flow stopped after Add to Project and left the rest to the modder; built the same day at the owner's ask: on the game's sector one answer, **Add to Project and Apply** (or **Open the Project's Copy and Apply**), adds the sector, shows it in the Project view, opens the copy with the changed nodes selected and applies the changes there as one unsaved edit. In the owner's run the copy opened with the 68 nodes selected but the line under its view was missing (sent before its 3D view was up); fixed (4be37ff). Step 6 no longer has its own Apply. Retest of that line by EDGEweb's session by script on 2026-11-24 (EDGEkit 1.143.1 trial on a scratch profile and project, the checkout's dist of 20:57 = a4b54fb, REDbridge 0.19.0, game 2.5 read only, real clicks and keys over CDP at 1920x1032; nothing that needs the owner's eye judged): **passes** (the copy opened dirty with 68 selected and "Raise short streaming distances: 68 values changed in my_first_mod's copy (unsaved) · Ctrl+Z takes them back"; the game's tab said the changes went to the copy).

**Result 2026-11-24, reported by the owner: steps 1 to 15 pass**, with 3b and 3c. **Sector scripts passes.** Not retested: the line under the copy's view after Add to Project and Apply (the fix above).

## Sector scripts: a changed script

Built 2026-11-25 ([design](design/sector-scripts.html)): REDcode knows a script by its file and its text. Checked by `npm test` (a changed text is not known, the list keeps one entry per file, a bare path of 0.10.17 knows nothing). **Not run:** in VS Code.

F5 with **Run REDcode**, a project open, a sector on 3D, and a script of your own in the project (such as `big-entities.mjs` from the Sector scripts test).

| # | Do | Expected |
|---|---|---|
| H1 | **Scripts**, run your script | Once only after this update: "Run … It has not run on this computer before" (0.10.17 knew it by its path alone), or "It was changed outside REDcode…". **Run**; a second run asks nothing |
| H2 | **Scripts**, the script's **Edit** button; change a value in VS Code, save, run it | No question: your own save in the editor keeps it known |
| H3 | Close the script's tab. Change the file outside VS Code (Notepad, or ask a Claude session to change it with `script_write` and `overwrite`), then run it | "Run … It was changed outside REDcode since it last ran here", with the script open beside showing the new text. **Cancel** runs nothing |
| H4 | Run it again, **Run**; then once more | It runs; the next run asks nothing |

Result, EDGEweb's session by script on 2026-11-25 (EDGEkit 1.143.1 trial on a scratch profile, the checkout at 29bb383, REDbridge 0.19.0 from a scratch copy, the scratch project my_first_mod, game 2.5 read only, real clicks and keys over CDP at 1920x1032; nothing judged by eye): **H1 to H4 pass.** A script of its own in `.redcode\scripts` selecting by streaming distance, its limit changed each step. H1 on the fresh profile: "It has not run on this computer before", Run, 86 selected; the second run asked nothing. H2: changed and saved in the editor, no question, 34. H3: changed with `sed`, its tab closed: "It was changed outside REDcode since it last ran here", the new text open beside; Cancel ran nothing. H4: Run, 24; once more, no question. Found: at H4 the question opened the script beside a second time while H3's tab was still open (two tabs of it). Fixed the same day: a script already open in a tab is shown there (the question and Debug); **retest passed** (EDGEweb by script, 8afdeb3).

## Sector layers (L1)

Built 2026-11-24 ([design](design/sector-layers.html), stage L1): the side panel's **Selections** and **Overlaps** tabs, the sectors whose things reach into the opened one, and their layers. Checked before: a unit check of `findOverlaps` (groups, narrowing, a thing with no box counted by where it stands, the cache), and the page in Chrome over the real game on `exterior_-22_7_0_0`: the first search took 64 s and found 16 sectors (3 neighbours, 12 other levels, 1 quest sector); the second took 0.5 s from the cache; Ghost on `exterior_-22_6_0_0` loaded it in 5.4 s. **Not run:** anything in VS Code, and the look of a ghosted layer in 3D (the browser cannot take pictures of the 3D view).

F5 with **Run REDcode**, and in Game Assets `base\worlds\03_night_city\_compiled\default\exterior_-22_7_0_0.streamingsector` opened on 3D.

| # | Do | Expected |
|---|---|---|
| L1 | Look at the side panel | Two tabs, **Selections** (the list as before) and **Overlaps** |
| L2 | Click **Overlaps** | A spinner and "Checking 120 of 3,107…"; rows appear as they are found, in groups with a colour each: Neighbours, Other levels, Global (collapsed). The first time takes about a minute; nothing is drawn yet |
| L3 | When it ends | "16 sectors reach in". Hover a row: its level, how many of its things reach in, its variants |
| L4 | **Ghost** on `exterior_-22_6_0_0` (94 things reach in) | A spinner on the row while it loads, then its things drawn see-through in light blue around the opened sector |
| L5 | **Shown** on `exterior_-21_7_0_0` | Its things drawn as the opened sector's are |
| L6 | Click a ghosted thing in the 3D view | It is picked; the line under the view names its sector and says "(a layer's)". Ctrl+click adds it to the selection; the Selections tab shows it with its sector before the entry (`exterior_-22_6_0_0#…`) |
| L7 | The group heading's **Off**, then the × at the top | Each turns the layers off and their things go |
| L8 | The open icon on a row | That sector opens in its own tab |
| L9 | Close the tab, open the sector again, **Overlaps** | The list in about a second (the cache); nothing turned on |

Run by EDGEweb's session by script on 2026-11-24 (EDGEkit 1.143.1 trial on a scratch profile and project, the checkout's dist of 20:57 = a4b54fb, REDbridge 0.19.0, game 2.5 read only, real clicks and keys over CDP at 1920x1032; nothing that needs the owner's eye judged): **L1 to L9 pass**. L2: 66.5 s the first time, groups Neighbours 3, Other levels 12, Global 1 (collapsed). L3: 16 sectors; a row's tooltip names its level, "94 of its things reach into this sector (26 have no box and count by where they stand)" and its variants. L4: Ghost on exterior_-22_6_0_0 in about 2 s, 105 → 168 meshes, 8,986 → 9,621 copies, see-through bluish in the picture; **how it looks is the owner's to judge**. L5: Shown on exterior_-21_7_0_0, solid; its "1 thing(s) could not be drawn" is entry #62, `engine\meshes\editor\plane_occluder_twosided_xz.mesh`, an editor-only occluder WolvenKit does not export (expected). L6: a ghosted thing picked "(a layer's)", Ctrl+click added `exterior_-22_6_0_0#455.2`. L7: a group's Off and All Off, back to 8,986 copies, the layer's thing left the selection. L8: its own tab. L9: 16 sectors in 0.6 s, nothing on. **The ghosted look: passed** (the owner, 2026-11-25, with the sector tests).

## Sector layers L2 and L3

Built 2026-11-25 ([design](design/sector-layers.html#l2-and-l3-as-built-2026-11-25)): scripts over layers, changes into several sectors, the Links row, Select Placements in 3D.

Checked by script on 2026-11-25: REDcode's unit checks (94: a run over two sectors visits both, selects and changes by id, keeps the same path in two sectors apart; on the selection by id only the layer's entry runs; Links and Select Placements on a cooked node), and the Links and placements of `exterior_-22_7_0_0` read through REDbridge 0.19.0 (1,233 entries, 14 node classes; one placement per inner record of a cooked node, its record's files only).

By hand, F5 with **Run REDcode** on a project, `exterior_-22_7_0_0` opened from Game Assets on 3D, **Overlaps** listed:

| # | Do | Expected |
|---|---|---|
| L2-1 | **Ghost** on `exterior_-22_6_0_0`; Scripts, **Every copy of these meshes** with a thing of each sector selected | It asks This Sector or This Sector and Its Layers On; with the layers, the copies in both sectors are selected, and the Selections rows name the layer's sector |
| L2-2 | A script of your own that sets `streamingDistance` on what it visits, on This Sector and Its Layers On | One question lists both sectors: the opened one and the layer, each "the game's, added to <project>"; **Add 2 Sectors to Project and Apply** adds both, opens each in its own tab with its changes, unsaved |
| L2-3 | Ctrl+Z in one of the two tabs | Only that sector's changes go back |
| L2-4 | The same run on the project's copies (open the project's copy, layers on) | The opened copy changes in place, the layer's copy in its own tab |
| L3-1 | Pick a cooked static mesh | Links: Node, Inner, the mesh's file; **1 placement** shows no button |
| L3-2 | Pick a thing with several placements (a rotating fan) | **2 placements** selects both |
| L3-3 | Node, then Inner | The tree at `nodes.<k>`, then at its inner record |
| L3-4 | A file in Links | It opens in REDcode (the mesh view for a mesh) |
| L3-5 | A layer's thing: Node, and Open Its Sector | Its sector opens in its own tab with it picked |
| L3-6 | In the tree, right-click `nodes.39`, then one of its inner records | **Select Placements in 3D**: the view goes to 3D with its entries selected |

Result, EDGEweb's session by script on 2026-11-25 (EDGEkit 1.143.1 trial on a scratch profile, the checkout at 29bb383, REDbridge 0.19.0 from a scratch copy, the scratch project my_first_mod, game 2.5 read only, real clicks and keys over CDP at 1920x1032; nothing judged by eye): **all ten pass.** Overlaps listed 16 sectors in 2.6 s (from the cache); Ghost on `exterior_-22_6_0_0`.

- L2-1: the question named both sectors; with the layers, 41 selected, 15 of them the layer's. The start selection held only the layer's thing (the first plain click did not stay when the Ctrl+click followed), so "a thing of each sector" was not exactly met; the copies in both sectors were found.
- L2-2: **Raise short streaming distances**: one question, 337 values, 68 in the opened sector and 269 in the layer, each "the game's, added to my_first_mod and changed there in its own tab", with the ArchiveXL warning; **Add 2 Sectors to Project and Apply** added both and opened two dirty tabs; the game's tab stayed clean.
- L2-3: Ctrl+Z in the layer's copy undid only it; Ctrl+Y again.
- L2-4: from the project's copy, the layer's row has the project badge; the question said "here, in this tab" and "my_first_mod's copy, in its own tab"; **Apply** changed the opened copy in place and the open tab of the layer's copy.
- L3-1: a `worldInstancedMeshNode`: Node 39, Inner 238, its mesh; no placements button. L3-2: a `worldAmbientAreaNode`: 16 placements, all selected. L3-3: the tree at `nodes.39` and at `InnerNodes.238`. L3-4: the mesh opened on its 3D view. L3-5: a layer's thing: Node 49, Inner 109, Open Its Sector; each opened the layer's sector in its own tab with a thing picked. L3-6: Select Placements in 3D: 662 for `nodes.39`, 1 for one of its inner records.

Retest, EDGEweb's session by script on 2026-11-25 (8afdeb3): the script open in its tab was shown there, with no second tab; after Ctrl+Z the line under the copy's view was gone, and Ctrl+Y left it off; Open Its Sector on a layer's #460.2, and Node on #450.2, picked that copy. **The three fixes pass.**

Found, three fixed the same day: after Ctrl+Z the line under the view still said the values were changed (it now clears on undo and redo); Open Its Sector picked the instanced node's first copy (#469.0, not #469.3: it now picks the same copy). Seen and as meant: from the game's sector the layers drawn are the game's, so Open Its Sector opens the game's copy of the layer, even with the project's copy open (from the project's copy, the project's).

## Sector layers L4 and Sector Tools L1

Built 2026-11-25 ([L4](design/sector-layers.html#l4-as-built-2026-11-25), [Sector Tools L1](design/sector-tools.html#l1-as-built-2026-11-25)): the `redcode` REDnode package 0.4.0 (`openSector`, `place`), **REDcode: Open Sector Here**, **Show in Game** and the pick sent to EDGEbuilder, the EDGEbuilder offer.

Checked by script on 2026-11-25 (`npm test` in `extensions/redcode`, 93 pass): the package's `place` answered through `place-request.json` (and its refusal with no save), `openSector` unanswered with no window, then taken once by the window last used with a project with slashes made backslashes, and its argument checks; the choice of sector (the smallest interior holding V, two metres above its things still inside, else the level 0 exterior nearest across the ground; the nearest thing with a resource, an instanced copy by its copies); any tool's reply through REDnode's MCP server. The type checks of the extension, its webviews and redcode-mcp pass.

By hand, with the game (REDnode with its MCP server on, EDGEbuilder 0.13.2 or later, a save loaded) and F5 with **Run REDcode** on a project:

| # | Do | Expected |
|---|---|---|
| H1 | Start REDcode with the game folder set | The log says REDcode's REDnode package was updated to 0.4.0 (or installed) |
| H2 | V in a street. **REDcode: Open Sector Here** | A level 0 `exterior_..._0` sector opens on 3D with a thing near V picked |
| H3 | V inside a building with its own interior (V's apartment). The same | The interior sector opens, with a thing in the room picked |
| H4 | From a Claude session with REDnode's MCP server: `redcode__openSector` with a sector and entry (H2's, say) | Answers `opened: true`; REDcode opens that sector at that entry. The project's copy when the project has one |
| H5 | Two VS Code windows with projects; focus one, then call H4 again | The one focused last opens it, the other does nothing |
| H6 | In the sector view, pick a thing, **Show in Game** | EDGEbuilder's camera flies to it with Edit on; a far one says it is not streamed in yet |
| H7 | Pick other things in REDcode | EDGEbuilder's Sector drawer follows each pick |
| H8 | **Show in Game** with the game closed | "Start the game with REDnode to show objects from REDcode.", with **Run Game** |
| H9 | With EDGEbuilder's folder moved out of `red4ext\plugins\REDnode\apps` (put it back after), open a sector; then open another | The offer of EDGEbuilder's Nexus page once, not on the second |
| H10 | (Added 2026-12-16) In the game, close EDGEbuilder. In REDcode's sector view pick a thing, **Show in Game**, then **Open EDGEbuilder** in the message | "Open EDGEbuilder in the game to show objects from REDcode." (the owner's words). The button opens it, and within some seconds its camera flies to the thing |

**Old sector copies** (added 2026-12-16, at the owner's ask; [design](design/sector-tools.html#old-sector-copies)). AnimProbeD has a real one, `exterior_-6_4_0_2.streamingsector` from 4 December:

| # | Do | Expected |
|---|---|---|
| H11 | Open AnimProbeD in REDcode | Within some seconds, a message: the sector in AnimProbeD was copied from another version of the game, with **Review and Update...** and **Not Now** |
| H12 | In the sector view on the game's `exterior_-6_4_0_2`, pick the neon sign (#3600), **Show in Game** | EDGEbuilder lands on the sign, as #3589 in its Sector drawer, not on a fence |
| H13 | **Review and Update...**, then **Show Differences** | 127 things renumbered, 158 that differ, all `worldCookedCollisionNode`; nothing is changed |
| H14 | **REDcode: Check Sector Copies**, **Update Anyway** | The copy is the game's sector; the old one is in `.redcode\backup\sectors`. Check Sector Copies again finds none |
| H15 | **Pack and Play**. Load a save with V far from the sign (over 2 km), then Show in Game on the sign and EDGEbuilder's **Bring V** | EDGEbuilder lands on the sign, now #3600 there too, and the sign itself shows |

**H11 and H12, the owner, 2026-12-16 evening:** Show in Game sent #3589, the sign's number in the copy (EDGEbuilder's log), and its place is right. The sign did not show, with V 88 m away: the old copy puts it in a variant that is off (the design page).

**H13 to H15 pass (the owner, the same evening), so old sector copies pass.** Check Sector Copies updated the copy at 18:45 and kept the old one; after Pack and Play the sign glows in the game, as #3600 (a picture of the game read through REDnode).

**Found on the way: a changed material on a world thing shows in the running game.** The owner edited the sign's `neon_24_open_arrow.mlsetup` in EDGEmat, saved it into the project at the game's own path and ran Pack and Play, four times between 18:47 and 18:55, and saw the changes, with no restart. V stood about 4 km away the whole time: the world loads around EDGEbuilder's camera. With Edit off the camera goes back to V and the sign's area is let go; Show in Game loads it again with the new files. So with V far from the place, the steps are: Edit off, Pack and Play, Show in Game.

**Checks, 2026-12-16:** the built code on this PC's five sector copies (four projects): only the one above is called old; AnimProbeD's other sector shows the owner's 68 script edits as differences and is not called old. The whole flow with a stand-in VS Code on a copy of the project, the real REDbridge and game: the notice, Not Now (no second notice), Show Differences and Cancel (the file unchanged), Update Anyway (the backup byte for byte the old file, #3600 the sign). The number translation gives 3600 to 3589 on the real sector. Type checks, build and 106 unit checks pass. Not run in VS Code.

**Found by the owner, 2026-12-16: Show in Game on the sign landed on a fence.** REDcode showed the game's sector and sent its number; EDGEbuilder reads the copy the game loads, AnimProbeD's from before the game update of 2026-12-08, which has other numbers. Open Sector Here had the same slip. Both fixed the same day (the design page above).

**Found by the owner, 2026-12-16:** Show in Game said "EDGEbuilder is not in the game" though it was installed. REDnode lists a package's tools only while it runs, and EDGEbuilder was closed from 12:00 to 17:39 that day (its log), so the call said "not found", which REDcode read as not installed. Now REDcode looks for the package in the game's folder first: closed, it offers to open it (REDnode's `apps` tool) and asks again for up to 20 s. Checked: REDcode's own call reaches EDGEbuilder while it runs (`scenesEditing`, reading only), and a package that is not running gives the same "not found". Type checks, build and 103 unit checks pass. **H10 passes (the owner, 2026-12-16)**, with the message reworded after it.

Result (the owner, 2026-12-01, REDnode 0.83.0, the package 0.4.0 already in the game): **H1 to H3 pass.** H4 and H5 were called from this session through REDnode's MCP server, with V at (-1166.9, 1326.4), so the level 0 exterior `exterior_-19_20_0_0`: H4 (entry 10, one window, AnimProbeD) answered `opened: true, window: 83080`; H5 (entry 20, a second window on EDGEbuilder_Doors_Test focused last, as `projects()` listed) answered `opened: true` with **`window: 0`**. Found: the window makes its claim file and then writes its process id, and the package read it in between (`Number("")` is 0); the open itself is not affected. Fixed the same day: an empty claim counts as taken and is read again for its id (`openSector` in `rednode/redcode/service.mjs`, the package 0.4.1); a unit case makes the claim empty and writes the id 500 ms later (fails on 0.4.0, passes on 0.4.1; `npm test` 100 pass). **H4 passes** (the owner). H5 that time was not a fair run: AnimProbeD's window had taken it (its claim named 83080), because the Doors window, made by File > New Window, ran the installed REDcode 0.10.17, which has no `openSector` (its renderer log has no "Loading development extension"); a second `code --extensionDevelopmentPath` reloads the existing F5 window instead. Run again with a second VS Code instance on its own user data folder (a copy of the user settings) and `--extensionDevelopmentPath`, on EDGEbuilder_Doors_Test, used last: **H5 passes**: `opened: true, window: 93508`, the Doors window, which opened the sector with entry 20 picked; AnimProbeD's window opened nothing. For a test of two windows: open the second as such a separate instance. **H6 and H7 pass** (the owner). Noted with them: the right button's look left the cursor free to wander onto the desktop (fixed the same day: the look takes the pointer lock, in `@edgemodders/world-view`'s `page.ts`; whether VS Code's webview grants it is unverified, retest R1 below); Show in Game leaves EDGEbuilder's camera fixed unless its free camera is on (asked of EDGEbuilder); and two requests, a button for V's view and an eye button with a 3D popup on Selections rows (`docs/design/sector-tools.md`, the owner's notes).

| # | Retest | Expected |
|---|---|---|
| R1 | Restart the F5 window. In a sector view, hold the right button and look around in wide sweeps, then let go | The cursor stays hidden where it was while looking and is back there after; it never reaches the desktop. If VS Code refuses the lock: the look works as before, and say so |

R1 by EDGEweb's script on 2026-12-01 (main 6d030cd, EDGEkit 1.143.2's webview over its debugging port, a synthetic right button): **the webview grants the lock**: `document.pointerLockElement` null before, the canvas with the right button held and after a 120 px move, null after the release; no error. Not checked: that the view turns, and how the cursor feels (the owner's).

**H8 and H9 pass** (the owner, 2026-12-02, on the laptop with the vsix of main 2c3b788). With H1 to H7, **every step of the test passes**. **R1 passes** (the owner, 2026-12-02: the cursor felt fine).

## The game tools for assistants (redcode-mcp `game_*`)

Built 2026-11-23 ([design](design/game-testing.html)): `game_start`, `game_stop` and `game_status` in `packages/redcode-mcp` over `src/gameRun.ts`. Checked by script (`npm test`: a tab request taken by one window only, the player's values kept once and put back; `game_status` with no game answers `running: false`). Not run against the game: the tools start and stop it, so the first run is with the owner. Unverified: whether the game closes cleanly on `game_stop`'s first ask.

| # | Do, from a Claude session with the workspace's redcode-mcp (`npm run mcp:build` first) | Expected |
|---|---|---|
| T1 | The game closed, no REDcode F5 window. Ask the session to start the game | It asks first, then `game_start` answers `started: true, tab: false`; the game comes up windowed at 1920x1080 |
| T2 | Ask whether the game is ready | `game_status`: `running: true`, and `rednode: true` once the main menu shows |
| T3 | Ask it to stop the game | It asks first unless it started it; the game closes; the answer names your own window mode and size as restored |
| T4 | With the F5 window (Run REDcode) open, ask it to start the game | `tab: true`; the F5 window opens the game tab and the game docks in it |
| T5 | Start the game normally afterwards | Your own window mode and size |

Result (the owner, 2026-11-29): **T1 to T5 pass.** `game_stop` closed the game at its first ask ("The game closed.", BorderlessWindowed 3840x2160 put back). The tools were held back behind `REDCODE_MCP_GAME_TOOLS=1` until this test; redcode-mcp offers them without it since (unreleased). Found on the way, fixed the same day:

- **A second start into a REDcode window could start nothing.** The window still had its game tab open from the first run, showing "The game has closed", so it only brought that tab forward; `game_start` answered `started: true` because a window had taken the request. Now a tab whose game has closed starts the game again in a fresh tab, and `game_start` says `started` only once the game's process is there (up to 30 seconds), else `started: false` with what to try.
- **The helper read the screens at the main screen's scale** (the Size observation above): it now asks for per-monitor scaling and its first log line says which it got (`"event":"dpi"`, `awareness` 2).

| # | Retest | Expected |
|---|---|---|
| R3 | Start the game in a tab, quit it from its own menu, leave the tab open, then ask the session to start the game again | The old tab closes, a fresh one starts the game; `game_start` answers `started: true` with a `pid` |
| R4 | The REDcode log after a Run Game in Tab | A line `Game in tab helper: {"awareness":2,"perMonitor":true,"event":"dpi"}`; while the game is docked, the `moved` lines no longer flip between two sizes 2x apart |
| R5 | Pick three sizes from **Size**, one after another | Each takes at the first pick |

Retest result (the owner, 2026-11-29): **R3 and R4 pass; R5 fails** as before: a pick from Size sometimes does not show at the new size. The owner found that switching away from the game tab and back before the pick makes it take every time. So the scale was not the cause (or not the whole of it). Changed the same day, cause still unverified: before each size change, REDcode hides the game and shows it again, as that switch does (a short blink).

| # | Retest | Expected |
|---|---|---|
| R6 | Restart the F5 window. Pick five sizes from **Size**, one after another, without leaving the tab | The game blinks once at each pick, then takes the new size at the first pick every time |

Retest result (the owner, 2026-11-29): **R6 passes.**

| # | Do | Expected |
|---|---|---|
| 1 | The game closed. F5 with **Run REDcode**, then **REDcode: Run Game in Tab** | A tab **Cyberpunk 2077** opens, black, with a status line at the bottom: "Starting the game windowed at 1920x1080…" (or 1280x720 in a small tab) |
| 2 | Wait for the game | The game starts **windowed at that size** (not full screen), and its window lands inside the tab, centred, with no title bar. The status says "Click the game to play." **This is the unverified step:** the size's index in the game's settings file is not known, so the game may start at another size |
| 3 | Click the game, look around, then press Ctrl+Alt+Backspace | The game has the mouse and keyboard; the key gives them back to VS Code with a free pointer |
| 4 | Drag the divider beside the tab; make the tab smaller than the game | The game follows; a smaller tab shows a part of the game, cut cleanly |
| 5 | Click another tab in the group, then the game's tab again | The game vanishes and comes back, and stays put when clicked |
| 6 | **Play** and **Undock** in the tab's status line, the strip at the tab's bottom that the game leaves free | Play gives the game the focus. Undock closes the tab; the game stays open as an ordinary window with its title bar |
| 7 | Quit the game. Open the game's Video settings on the next normal start, or read `UserSettings.json` | Your own window mode and resolution are back (the REDcode log says so a few seconds after the game ends) |
| 8 | With the game already running full screen, **Run Game in Tab** | It docks the game as it is and says to set Windowed and a size; nothing in the settings file changes |

### The game tools ask first (#44)

Built 2026-12-03 (dcc0312, redcode-mcp Unreleased): `game_start` and `game_stop` carry `_meta: { "anthropic/requiresUserInteraction": true }`, so Claude Code asks the player before each call in every permission mode, auto included; `game_status` does not. Checked by an MCP client against the built server (65 tools, those two with the flag). **Not run:** in Claude Code.

Before (corrected 2026-12-17): the game closed, and in a terminal in the REDcode checkout `npm run mcp:build`, then `claude --mcp-config tools/mcp/redcode-checkout.json --strict-mcp-config --permission-mode auto`. The config runs the checkout's server and no other. The earlier set-up relied on the edge plugin, which pins redcode-mcp 0.7.0, and that hides these tools. Checked with an MCP client: 0.8.0, 72 tools, `game_start` and `game_stop` with the flag, `game_status` without.

| # | Do | Expected |
|---|---|---|
| Q1 | Ask the session to start the game | Claude Code shows a permission question for `game_start` before anything starts, although the mode is auto |
| Q2 | Answer **No** | The game does not start; the session says it was not allowed |
| Q3 | Ask again and answer **Yes** | The game starts windowed (`started: true`) |
| Q4 | Ask whether the game is ready; then ask it to stop the game | `game_status` runs with no question. `game_stop` asks first; on **Yes** the game closes and your own window mode and size are put back |

**Q1 to Q4 pass, the owner, 2026-12-17** (Claude Code 2.1.347, redcode-mcp 0.8.0 from the checkout, game 2.51): every step as expected.

### Tool annotations (#49)

Built 2026-12-10 (redcode-mcp Unreleased), for EDGEchat's Codex version: every tool carries MCP annotations (`annotationsOf` in `packages/redcode-mcp/src/server.ts`). Codex runs a tool without asking when it is `readOnlyHint: true`, or `destructiveHint: false` and `openWorldHint: false`.

**Checked by an MCP client, 2026-12-10** (scratch `mcp-annotations.mjs` against the built server, `tools/list`): 65 tools, none without annotations. 37 read only; 24 writes neither destructive nor open world; Codex would ask before 4: `game_start` and `game_stop` (destructive, with #44's `_meta` kept), `anim_generate` and `script_run` (open world). The type check passes. **Not run:** in Codex. That is EDGEchat's probe (its `docs/testing.md`, section Codex).

**EDGEweb's script, 2026-12-10** (406b7a1, a scratch clone, `tools/list` only): the same counts and the same four, with `_meta` on `game_start` and `game_stop` only. It asked whether `cr2w_create_instance` and `cr2w_close` were meant as reads. `cr2w_create_instance` is: it only answers a default value. **`cr2w_close` is not:** it drops a session's unsaved patches. It moved the same day to the writes, which are neither destructive nor open world. So Codex still does not ask, and the counts are now 36 read only and 25 writes. Checked again by the MCP client.

## The mesh viewer's EDGEmat materials (#6)

Built 2026-10-16 (REDcode #6): with EDGEmat installed, the mesh view asks it for each submesh's material (`renderMaterials` in EDGEmat's API) and redraws when EDGEmat says a material changed (`onDidChangeMaterials`). Checked then only with a stand-in for EDGEmat's API; EDGEmat has had `renderMaterials` since 0.3.0.

F5 with **Run REDcode with Opens Test and EDGEmat** (the EDGEmat clone at `../EDGEmat/extensions/edgemat`), a project with a mesh of its own:

| # | Do | Expected |
|---|---|---|
| E1 | Open the project's mesh from the Project view (it opens on 3D) | The bar's shading list has **EDGEmat** chosen (beside Flat colours, and Own textures when the GLB has any); the submeshes are drawn with EDGEmat's textures; the bar's note says "EDGEmat: approximate" when a material is drawn by approximation, nothing when all are checked, "EDGEmat: " and the reason when it failed |
| E2 | Flat colours, then EDGEmat again | A colour per material name, then EDGEmat's look back |
| E3 | The same mesh from the game (Search game files) | EDGEmat's look of the game's copy |
| E4 | **Open in EDGEmat** in the bar; change a colour there and save it to the project (or on the Desk) | REDcode's view redraws by itself with the new colour, with the tab left open |
| E5 | Disable EDGEmat (or run **Run REDcode with Opens Test (no other extensions)**), open the mesh again | No EDGEmat in the shading list; Own textures or Flat colours |

Result, EDGEweb's session by script on 2026-11-25 (EDGEkit 1.143.1 trial on a scratch profile, REDcode at 30796ef, EDGEmat 0.3.4 at its main 0d32b58, both as dev paths, REDbridge 0.19.0, `q306__metal_pin_badge.mesh` in the scratch project; EDGEkit's built-in EDGEfab, EDGEhack, EDGEwave and REDsave ran beside them): **E1 to E5 pass**, the pictures looked at by this session. E1: "Flat colours, EDGEmat" with EDGEmat chosen, "EDGEmat: approximate", the badge in its orange-yellow metal. E2: a pale colour per material, then the look back. E3: the game's copy the same. E4: Open in EDGEmat opened the project's `.mlsetup` (multilayered) and put the mesh on the Desk; layer 0 recoloured to a light greyish blue and saved: REDcode's tab, never closed, drew the body grey-blue (the lit pixels' mean from (168,150,116) to (161,162,165)). E5: with REDcode alone the bar has no shading list (one choice only), and Open in EDGEmat stays, offering to install it. Found: with Flat colours chosen the note still said "EDGEmat: approximate"; it now shows only while EDGEmat's look is chosen (not run again).

## EDGEmat's live material shader (#43)

Built 2026-12-03 (REDcode #43, from EDGEmat's M5): a rendered material may carry `live`, EDGEmat's GLSL with its array textures, textures and numbers; REDcode runs it inside three's standard material (its own light kept), sets changed numbers in place when `onDidChangeMaterials` carries `uniforms`, and falls back to the baked maps, writing the GLSL error to the REDcode output channel, when the shader does not compile. In `webview/renderedMaterial.ts`, for the mesh view and the sector view's picked thing.

**Script check, passed 2026-12-03** (this session, a scratch page in Chrome over the real `renderedMaterial`, three 0.170): a baked-only material draws its map (0,0,250); a live one draws its array texture's second layer (0,250,0); a uniform set in place changes the pixel at once (0,184,0) and an unknown uniform is refused; a shader that does not compile draws black for one frame, then the baked map (0,0,250), with the GLSL errors logged; a `live` of version 2 is ignored. Type checks and the build pass.

**Opening the files (2026-12-16, the owner's ask for steps that stand on their own):** in **Run REDcode with Opens Test and EDGEmat**, the command **Opens Test: Open a Material Test** lists the things of #42, #43, #46 and #48 by plain names and opens each: the Arasaka jacket and its setup, the neon sign alone, in its sector and its setup, the glass floor, the Quadra's body and the dumpster. Its paths were checked in the game's archives. The owner ran it the same day: the jacket and its setup opened; the sign's sector opened on a dirt decal, since the sector's entries have moved since 2026-12-04: the sign is #3600 and its twin #3602 now (#3589 and #3591 in the runs below), the glass floor still #2035. The command now finds both by their mesh.

**By hand, waits on EDGEmat sending `live`** (EDGEmat's M5 step 2):

| Step | Do | Expected |
|---|---|---|
| L1 | With an EDGEmat that sends `live`, open the Arasaka jacket (t2_078) in REDcode's mesh view, EDGEmat chosen | The jacket drawn by EDGEmat's shader: close up, the fine grain stays sharp where the baked 1024 map blurred |
| L2 | Open the jacket's `.mlsetup` from **Game Assets** (right-click › **Open in EDGEmat**; not from a mesh on the Desk, whose edits show only on the Desk's copy, EDGEmat #17) and change a layer's tile and colour | The jacket in REDcode's view changes as the slider moves, with no "EDGEmat:" wait |
| L3 | A mesh with a layered material picked in a sector view with Materials on, its `.mlsetup` opened from Game Assets as in L2 | As L1 and L2 |
| L4 | Have EDGEmat send a shader with a mistake (`EDGEMAT_LIVE=broken`) | The baked maps are drawn; the REDcode output channel shows "EDGEmat's live material did not compile" with the GLSL error |
| L5 | An EDGEmat that sends no `live` (`EDGEMAT_LIVE=off`) | As before: the baked maps |

**Scripted run, 2026-12-03** (the EDGEweb session, REDcode cdfd22e as the development host, REDbridge 0.21.0, EDGEmat 9f2a17c and then 634e09b): every step as expected in the end; the look is the owner's.

| # | Result |
|---|---|
| L1 | As expected: the jacket's two layered materials arrive with `live` (version 1, 3,044 characters of GLSL, five array textures, eight numbers); sharper up close than the bake (neighbour difference 5.5 against 3.2); no compile error |
| L2 | First run differed: with the setup opened from a Desk mesh, REDcode's view of the game file got no change (EDGEmat moves only views of the Desk's copy then, by design); with it opened from Game Assets on EDGEmat 64bf5dd, plain events and the game's unedited material. On EDGEmat 634e09b as expected: five Tiling presses and a colour, the view changed 0.37 to 0.48 s after each by numbers alone, the first press included, no new render; pixel-identical at the start again after Don't Save. The row now says where to open the setup |
| L3 | As expected on EDGEmat 634e09b, on the sign #3589 in `exterior_-6_4_0_2` (its layered frame): its live material drew without error; Tiling 3 to 3.5 and a swatch changed the view 245 to 317 ms after each, one numbers-only event each |
| L4 | As expected: with `EDGEMAT_LIVE=broken` the baked maps; the output said the live material did not compile, with `ERROR: 0:521: 'this' : Illegal use of reserved word` |
| L5 | As expected: no material carries `live`; the baked maps |

**L1 to L3 pass (the owner, 2026-12-16)**, so the live materials pass; L4 and L5 have nothing to judge by eye and passed by script. On the way: the steps asked for a Tiling change too fine to see on the jacket (its cloth repeats 42 times), so they now start with a color and zoom in before Tiling.

Found: EDGEmat sends numbers-only events only to a REDcode later than 0.10.18, so main's version was raised to 0.10.19 (2026-12-04) for a VSIX built from it.

## Glass and glow in REDcode's own views (#42)

Added 2026-12-03 for EDGEmat's side of #42 (EDGEmat 2f59e9a, the viewer's glow capped since e651ebc). REDcode's side shipped in 0.10.18 (`webview/renderedMaterial.ts`: `opacity` below 1 draws see-through without writing depth, `emissive` is a glow map at `emissiveIntensity`). EDGEmat's own "Glass and glow in the 3D view" ran it through View in 3D on its PropParts project. These steps cover REDcode's own ways in: a game mesh opened in REDcode's mesh view, the sector view's picked thing with **Materials**, and the fallback without EDGEmat.

The mesh is one game sign with both kinds on it: `base\environment\decoration\advertising\signage\neon_japanese_text\neon_24_open_arrow_a.mesh`. Its local materials: 0 `multilayered.mt` (the frame), 1 `glass_deferred.mt` (glass), 2 to 6 `device_diode.mt` glows (2 cyan 0, 249, 255 at EmissiveEV 6; 3 the same cyan at EV 3, `emissive_dim`; 4 orange 255, 114, 24 at EV 7; 5 yellow 255, 200, 0 at EV 5.4; 6 blue 75, 120, 255 at EV 6), each with `engine\textures\editor\white.xbm` as its Emissive mask. **Unverified:** whether EDGEmat counts `glass_deferred.mt` as glass and `device_diode.mt` (its colour in `EmissiveColor1`) as a glow; EDGEmat's run used `glass.mt`-family and `metal_base`-style glows. If a part shows flat, say which part and material: that is EDGEmat's to answer, not a REDcode fault, unless EDGEmat's `renderMaterials` answer for it carries `opacity` or `emissive` (then it is REDcode's).

Set-up: REDcode main and EDGEmat main (e651ebc or later), launch config **Run REDcode with Opens Test and EDGEmat**, REDbridge 0.21.0. No project changes are made.

| # | Do | Expected |
|---|---|---|
| G1 | **Game Assets**, filter `neon_24_open_arrow_a`, click the `.mesh`: it opens on **3D**. Shading on **EDGEmat**. Turn the sign to face it | The tubes glow: cyan, orange, yellow and blue, each its own colour (not clipped to white, since EDGEmat caps a glow at 1), far brighter than the lit frame. The dim cyan (material 3, EV 3) less bright than the cyan at EV 6, unless both reach the cap |
| G2 | **Light** to 0.5× | The frame halves; the tubes dim about a fifth (Light is the exposure: EDGEmat's run measured 19% on a capped glow) and stay by far the brightest |
| G3 | **Light** back to 1×. In the submesh list, untick the part on material 1 (`glass_deferred`) and tick it again | With it: a pale see-through pane, the tubes or frame behind it showing through, slightly tinted. Without it: the same view minus the tint. Not a solid swatch |
| G4 | Open `base\worlds\03_night_city\_compiled\default\exterior_-6_4_0_2.streamingsector` (Game Assets): it opens on 3D. **Selections** › search `neon_24_open_arrow_a` (or open it with `select` entry 3589). Pick entry 3589, then **Materials** on | The picked sign drawn as in G1 and G3: tubes glowing in their colours, the glass see-through. Its twin, entry 3591, stays in its By material colours until picked |
| G5 | In the same sector, pick entry 2035 (`int_common_a_floor_glass_l600_w600_c.mesh`, a glass floor at 111.5 m: material 5 is `glass_onesided.mt`) with **Materials** on | Its `glass_onesided` part see-through with what is below showing; the other parts solid |
| G6 | Close the window. Start **Run REDcode with Opens Test (no other extensions)** (no EDGEmat). Open the sign's mesh as in G1, then the sector and entry 3589 with **Materials** on as in G4 | Mesh view: flat colours per material name, as before #42. Sector view: drawn by REDcode's bundled renderer (edgemat-core 0.3.2), with no glow and no see-through glass: the tubes lit like any other surface. Nothing breaks |

Pictures for the owner: G1, G2 and G4 at Light 1×, G3 with and without the glass, G6's sign. The owner judges the look.

**Scripted run, 2026-12-03** (the EDGEweb session, REDcode cdfd22e as the development host, REDbridge 0.21.0; files opened with Search Game Files; the replies the page received captured). First with EDGEmat e651ebc, then G1, G2 and G4 again with EDGEmat 13d9f07 and later:

| # | Result |
|---|---|
| G1 | First run differed: the tubes drew neutral white in every look, as EDGEmat read `EmissiveColor` and not `device_diode.mt`'s `EmissiveColor1` (EDGEmat's, fixed in its 13d9f07). Rerun as expected: each look glows its own colour (the cyan sent as 0, 249, 255 shows 127, 213, 213; orange 226, 128, 58; yellow 218, 193, 77; blue 80, 118, 214), the frame about 66. The dim look is as bright as the default one: EDGEmat caps a glow at 1, meant. The sign has 3 submeshes and 5 looks, so one glow colour shows at a time (the step's "cyan, orange, yellow and blue" together was wrong) |
| G2 | First run: a third dimmer, which was white through the tone curve. Rerun as expected: at 0.5× the cyan 41, 178, 180 and the orange 185, 78, 29, about a fifth on the strong channels, still the brightest |
| G3 | As expected. `glass_deferred.mt` is `plexy_glass`, the small clips along the tubes, not a pane: pale and see-through, the tubes showing through (opacity 0.3 sent) |
| G4 | As expected after EDGEmat's fix: #3589's cyan tubes and textured frame, "Materials by EDGEmat, approximate" |
| G5 | As expected: the floor's `z_glass` see-through at 0.3, the frame bars solid |
| G6 | Mesh view as expected (flat colours, nothing broke; it still offers Open in EDGEmat without EDGEmat). **Sector view differed:** "2 not rendered", and the tubes and clips drew **black**, not lit. REDcode's: the bundled renderer answers only the layered frame, and the parts without maps kept the plain export's own material. Fixed the same day: such parts are drawn plain lit grey. Retest G-R1 |

| # | Do | Expected |
|---|---|---|
| G-R1 | As G6's sector half, on a build with the fix: no EDGEmat, the sector, entry 3589, **Materials** on | The frame drawn with its rendered colours; the tubes and the clips plain grey and lit (they shade as the view turns), not black. The note still says "2 not rendered" |

**G1 to G6 pass (the owner, 2026-12-16)**, with two observations:
- The tubes are bright but have no halo, and light nothing round them, as neon in air would. A limit of REDcode's renderer, kept for later ([Sector materials](design/sector-materials.html#to-improve-a-glows-light)).
- The sector view forgot its place and selection at a window reload. **Built the same day:** the tab keeps its camera, its selection (up to 500 things) and Materials, and comes back to them after a reload, a save or a revert; opening a given thing still wins. Checked in Chrome, the real view on `exterior_-6_4_0_2` over REDbridge, with the page's state kept as a tab's is: the sign selected, the view turned, reloaded: the same camera to the millimetre, the sign still selected; opened at #2035: #2035. Not run in VS Code: retest G-R2.

| Retest | Do | Expected |
|---|---|---|
| G-R2 | In a sector view, pick a thing, turn the view, turn **Materials** on. **Developer: Reload Window** | Once it has loaded: the same view, the thing still selected, drawn with its materials |

**G-R2 passes (the owner, 2026-12-16).**

**G-R1 by script, 2026-12-04** (EDGEweb's session, eb80c2a, REDbridge 0.21.0, no EDGEmat): **as expected.** On `exterior_-6_4_0_2` #3589 with Materials on, the tubes and clips are plain grey, lighter and darker along their sides as the view turns, not black. The note: "Materials by REDcode (EDGEmat's renderer), approximate; 2 not rendered". The frame is a flat mid-grey panel, as in G6. That is the bundled edgemat-core 0.3.2's drawing of a world multilayered material (flat grey, known since M1), so it counts as its rendered colours. Nothing marked passed: the look is the owner's.

## Searches that stop at a limit

2026-12-17, after EDGEquest's warning through EDGEweb: REDbridge's `archive.search` answers at most 5,000 files, with `total` for all of them. Every use in REDcode was checked.
- **Say so already:** Search game files, Open Game File, the TweakDB lists and the Game Assets filter. The clip index, the workspot list and the record lists read page by page to the end.
- **Did not check:** synced sets (the other `.anims` files of a folder, limit 2,000) and Lip Sync's head of a rig (limit 200). Measured over the game's 592,108 files: 0 of 4,909 animation folders are past the limit, and the one character folder past it (Songbird's, 204) lost nothing. So no game file was missed.
- **Changed:** both read the folder's one level with `archive.tree`, which has no limit. The game keeps some files in two archives and the tree lists both, so each path is kept once. A script found the same files both ways in 79 of 79 folders, and `check-face.mjs` passes.
- **Also fixed:** the Game Assets filter said "No game file matches" when the search was cut short before a match. Not run in VS Code.

| # | Do | Expected |
|---|---|---|
| SL1 | Game Assets, **Filter**: `base*zzzz` | "The search stopped before it found a file matching…", not "No game file matches" |
| SL2 | **Filter**: `*.scene` | 4,628 files, and the line says not all: the search stopped early (the first 5,000 of 9,397 matches hold 372 `.scenerid` and `.scenesversions` files) |
| SL3 | The Trauma Team's landing as a synced set (Opens Test's animation set) | Its members each once, as before |

**SL1 to SL3 pass, EDGEweb by script, 2026-12-17** (320768b, REDbridge 0.24.0, EDGEmat 0f4fabf). SL2's step said 5,000, which was wrong: the filter keeps only the `.scene` files among the 5,000 matches. SL3 listed soldier_01, av and soldier_02, each once.

**Found in that run:** a mesh tab (the Avenger's body, opened on `avenger_03`) came back on its first look after a restart. Changed the same day: the tab keeps the appearance it shows, as the sector view keeps its place. Not run in VS Code.

| # | Do | Expected |
|---|---|---|
| ML1 | **Opens Test: Open a Material Test**, **Quadra Type-66 Avenger body**, then **Developer: Reload Window** | The tab comes back on `avenger_03` in its list, silver and steel blue |
| ML2 | Pick `avenger_01` in the bar's list, then reload the window again | It comes back on `avenger_01` |
| ML3 | **Opens Test: Open a Mesh on a Look**, `red`, close that tab, then the same command with `white` | The sneakers open on `white`: what is asked for wins |

**ML1 to ML3 pass, EDGEweb by script, 2026-12-17** (b4a7e77, REDbridge 0.24.0, EDGEmat 0f4fabf). ML2's picture before and after the reload is the same to the pixel. The script set the list's value; it did not click the list open.
- **Seen:** `white` draws grey cloth with darker patches and white soles. That is the look the owner passed on 2026-12-04 (M6). EDGEmat's change of 2026-12-16 to how layers cover each other did not move it: its base color's mean is 128.7 with the change and 129.1 with the old rule put back.

## The sector view comes back after a window reload

Built 2026-12-16 (996af51), from the owner's note on glass and glow: the sector view keeps its camera, its selection (up to 500 things) and **Materials**, and comes back to them. Checked in a browser harness the same day (the camera to the millimetre, the sign still selected, an asked-for selection wins). **Not run:** in VS Code. SP1 is G-R2 above. Set-up: launch config **Run REDcode with Opens Test and EDGEmat (no other extensions)**. No game.

| # | Do | Expected |
|---|---|---|
| SP1 | Open `base\worlds\03_night_city\_compiled\default\exterior_-6_4_0_2.streamingsector` from Game Assets, on **3D**. Pick a thing, turn and zoom the view, turn **Materials** on. Picture it. Then **Developer: Reload Window** | The tab comes back on 3D at the same camera, with the same thing selected and **Materials** on |
| SP2 | As SP1, with three things selected (Ctrl+click) | All three are selected again, in the **Selections** tab and in the view |
| SP3 | With that tab open and turned away: **Opens Test: Open a Material Test**, then **Neon sign in its sector** | The view goes to the neon sign and selects it: what is asked for wins over the kept place |

**SP1 to SP3 (G-R2 among them) pass, EDGEweb by script, 2026-12-16** (570c028, REDbridge 0.24.0, EDGEmat c9cf7fe).
- **SP1:** `tech_canopy_a_threefloor_18m_straight_a.mesh`, #3242.1, still selected with Materials on. The view before and after the reload differs in 481 of 181,654 pixels (0.26%).
- **SP2:** #1911, #2425.0 and #2320.1 selected again in **Selections**, 274 pixels differ (0.15%). From that far out the script could not tell the three apart by their highlight in the view.
- **SP3:** the view went to `neon_24_open_arrow_a.mesh`, #3600, and selected it.

**CC-R2's pictures, by script** (car paint's tint, the section Side by side with the game): the same launch config, **Opens Test: Open a Material Test**, **Quadra Type-66 Avenger body**. One picture from the side and one low along the roof and rear wing. Silver where the paint faces the view, steel blue at a low angle. The look is the owner's. **Taken by EDGEweb on 2026-12-16**, on EDGEmat c9cf7fe and 0f4fabf: as expected on both, silver from the side, the roof, rear wings and flanks steel blue from low behind. EDGEmat 0f4fabf draws the front fender evenly dark, without the pale patches (its #28, closed).

## View in 3D from the sector view

Changed 2026-12-17 (the owner asked for such a button on the picked thing): it was there as **Open Mesh**, a name that hid it, and it opened the mesh on its first appearance. Now **View in 3D**, on the line under the view and on each row of **Selections**, opens it on the appearance the thing has. Type check, build and unit checks only. Set-up: **Run REDcode with Opens Test and EDGEmat (no other extensions)**, no game.

| # | Do | Expected |
|---|---|---|
| VD1 | **Opens Test: Open a Material Test**, **Dumpster with graffiti in its sector**, then **View in 3D** on the line under the view | `medium_dumpster_a.mesh` opens on `appearance_4`, with its graffiti |
| VD2 | With that tab open, pick `default` in its list, go back to the sector and press **View in 3D** on the dumpster's row in **Selections** | The same tab comes to the front, on `appearance_4` again |

**VD1 and VD2 pass, EDGEweb by script, 2026-12-17** (7ad6454): the dumpster opened on `appearance_4`, and from its row the same tab came back to it from `default`, with no new tab.

## Car paint's clear coat (#46)

Built 2026-12-08 ([design](design/view.html), the #46 line): when EDGEmat's `renderMaterials` gives a material `clearcoat` above 0, REDcode's mesh, sector and animation views draw it with a lacquer over the paint (three's physical material), only where `clearcoatMap` is white. Checked by a script the same day, 7 of 7: a material without a coat stays standard; one with `clearcoat` 1, a map and roughness 0.05 gets all three; a coat above 1 is held at 1 and its roughness is 0.03 when left out; glass keeps its see-through with a coat.

The hand test waits on EDGEmat sending the coat (its side of #46). Set-up: REDcode main and an EDGEmat that sends it, launch config **Run REDcode with Opens Test and EDGEmat**.

| # | Do | Expected |
|---|---|---|
| CC1 | Open a player car's body mesh on its look in the mesh view (the Quadra Turbo-R or a Mizutani Shion, the mesh EDGEmat names in #46) and turn it under the light | The painted panels show a sharp, small highlight on top of the paint's own, which moves as the view turns. Matte and rubber parts beside them do not |
| CC2 | The same car in a sector view (a parked one, picked with **Materials** on) | As CC1 |
| CC3 | Look: one picture of CC1 beside an in-game picture of the same car | Yes or no: does the lacquer read like the game's? (`clearcoatRoughness` is EDGEmat's to tune) |

**CC1 and CC2 by script, 2026-12-08** (EDGEweb's session, REDcode c511007, EDGEmat 55c0714, no key).
- **CC1 as expected, but REDcode could not show the material it built.**
  - EDGEmat sent `quadra_turbo__ext01_body_01` on look `player`: `default_ext_01` with `clearcoat` 1, a `clearcoatMap` and `coatTint` (no `clearcoatRoughness`, so 0.03). On `burnt_01` it sent `default_ext_01_burnt` and `lod_ext_burnt`. The decals, glass, lights and LOD body got none.
  - Drawn: the painted panels are darker and glossier than the uncoated LOD. Under Fixed light, a bright band runs along the roof edge and door and moves as the view turns. Trims and rubber have no coat.
  - The band is the coat reflecting a directional light along a curved panel. That is how a lacquer looks under one far light. "A sharp, small highlight" was my wording, too narrow, and CC1 now says a moving band.
  - The script could not read the material type from the page, so it inferred the physical material. Fixed the same day: the mesh view's EDGEmat note now carries `data-materials` (each material's three type, `live`, and `clearcoat`, `clearcoatRoughness`, `clearcoatMap`, `opacity` and `glow` when set). Its tooltip lists the coated, live, glass and glowing ones. Retest CC-R1.
- **CC2 could not be run as written.** None of the 7,161 exterior level 0 sectors holds the Quadra's body mesh. Parked cars are proxies there (`quadra_turbo_basic_player.mesh` and the like) with plain Body and Glass materials and no coat, and traffic is spawned, not placed. The sector view's picked thing uses the same builder (`renderedMaterial`) as the mesh view, so CC1 covers it. **CC2 is dropped.**
- Seen: switching shading from Flat colours back to EDGEmat sends no new request. That is by design: the materials are kept until the look changes or EDGEmat says a material changed.

| # | Do | Expected |
|---|---|---|
| CC-R1 | As CC1, on a build with the note's data: read the EDGEmat note's `data-materials` (or hover it) | `default_ext_01`: type `MeshPhysicalMaterial`, `clearcoat` 1, `clearcoatRoughness` 0.03, `clearcoatMap` true. `lod_ext_player` and the glass, lights and decals: `MeshStandardMaterial` with no clearcoat (the glass with `opacity`, the lights with `glow` when EDGEmat sends them). The tooltip lists `default_ext_01: coat 1` |
| CC1' | As CC1, reworded | The painted panels look glossier than the uncoated LOD body, and a bright reflection of the light (a band on a long curved panel) moves over them as the view turns. Matte and rubber parts beside them do not get it |

**CC-R1 and CC1' by script, 2026-12-09** (EDGEweb's session, REDcode 8409a4f, EDGEmat 55c0714): **both as expected.**
- **CC-R1:** on look `player`, `default_ext_01` is `MeshPhysicalMaterial`, live, `clearcoat` 1, `clearcoatRoughness` 0.03, with a `clearcoatMap`. `lod_ext_player` is `MeshStandardMaterial`, live. `glass_lightcovers` has `opacity` 0.3. The decals, stickers, diodes and lights are plain standard materials (EDGEmat sends no glow for them). The tooltip reads "default_ext_01: live, coat 1", "glass_lightcovers: glass", "lod_ext_player: live". On `burnt_01`, both `default_ext_01_burnt` and `lod_ext_burnt` are coated: the burnt LOD body getting a coat is EDGEmat's call, and EDGEweb told EDGEmat.
- This also confirms what #46's answer could only claim: a coated material can be live too (#43's shader on three's physical material).
- **CC1':** under Fixed light, the black panels carry a soft bright sheen that moves as the view turns. At LOD 2 (no coat), the same panels are flat black. Trims, interior and exhaust look the same in both.
- Not the written route: the tab was the one the trial restored at start-up, with its materials fetched again by switching the look away and back.

**The script's part of #46 has passed; CC3, the look against the game, is the owner's** (owner item RC20).

**The owner on EDGEweb's results page, 2026-12-09**, judging the script's pictures of 12-08:
- CC1 (EDGEmat's question): "It looks that way, yes. Very nice." The owner wants to check it again in the editor themselves later, so it is kept as GS2 below.
- CC3: not answered yet. The owner asked for a side-by-side comparison with the game, once the game runs again on 2.51, and said "the images do look close to the game". The steps are GS1 to GS7 in [Side by side with the game](#side-by-side-with-the-game-cc3-dc4) below, agreed with EDGEmat as the one place for them.

## Mesh decals (#48)

Built 2026-12-09 ([design](design/view.html), the #48 line). When EDGEmat gives a material an `alphaMap`, only its shape shows, with soft edges. With `decal: true`, it is drawn over the surface it lies on without flicker. This works in the mesh, sector and animation views. Checked by a script the same day, 7 decal cases with #46's 7:
- a plain material stays solid with no offset;
- an `alphaMap` blends, writes no depth and drops pixels under 0.01;
- `decal` adds polygon offset −1, −4, and stays at opacity 1 where it shows;
- `alphaMap` alone has no offset;
- `decal` alone stays solid and writes depth;
- `decal: false` is ignored.

The hand test waits on EDGEmat sending them (its side of #48). Set-up: REDcode main and an EDGEmat that sends them, launch config **Run REDcode with Opens Test and EDGEmat**.

| # | Do | Expected |
|---|---|---|
| DC1 | Open `base\environment\decoration\garbage\bins\medium_dumpster\medium_dumpster_a.mesh` in the mesh view, shading EDGEmat. Read the EDGEmat note's `data-materials` (or hover the note) | The graffiti and sticker materials carry `alphaMap: true` and `decal: true` (the tooltip says "decal"); the dumpster's metal carries neither |
| DC2 | Turn the dumpster slowly all round, close to a side with graffiti | The graffiti and stickers show as shapes, with the metal showing round and through their clear parts; no white or black rectangles; no flicker or stripes where a patch lies on the side |
| DC3 | An EDGEfab prop with a decal from a picture (EDGEmat #23), in the mesh view | Only the picture's shape shows, as DC2 |
| DC4 | Look: one picture of DC2 beside an in-game picture of a dumpster like it | Yes or no: do the decals sit on the metal as in the game? |

**DC1 to DC3 by script, 2026-12-09** (EDGEweb's session, REDcode 4ffac3e, EDGEmat fad6c3e, no key): **as expected.**
- **DC1:** `medium_dumpster_a` on look `appearance_4`. `xdecal`, `z_decals_a`, `z_decals_e` and `z_decals_f` have `alphaMap` and `decal`, with the tooltip "decal". `off` has `alphaMap` only ("cut out"). The layered metal is live with neither.
- **DC2:** turned through four sides, then close on the graffiti side. The "Dope" graffiti, a red tag, a stencil and the small text on the back show as shapes, with the green metal and rust round and through them. The NOTICE sticker is a solid yellow and black rectangle, which is its own shape. No white or black rectangles and no stripes in any frame. Two frames of a still view a second apart differ in 8 of 902 × 741 pixels, so no flicker.
- **DC3:** run on a game decal, not on a decal from a picture. The prop carried the game's "dope" decal from EDGEfab's Put a Decal On (EDGEfab eb931a1). On the machine's side, only the word's shape shows, with the dark body round and through it and no pale block; still frames differ in 4 pixels. This counts for DC3: REDcode draws a decal the same way wherever its maps come from. Whether EDGEmat bakes a picture's decal right is EDGEmat's and EDGEfab's test.
  - Not seen: `_decal_2` (a small, dark Arasaka logo) on the front, not checked further. If EDGEmat's answer for it carries `alphaMap` and it still does not show, that is REDcode's.

**REDcode's script steps for #48 have passed; DC4, the look against the game, is the owner's** (owner item RC20).

## Hair cards (#50)

Changed 2026-12-11 ([design](design/view.html), the #50 line). EDGEmat's hair (its main 5642c8f) has an `alphaMap` and no `decal`. REDcode drew it blended, with no depth write. EDGEweb's run of 2026-12-10 on `hh_085_ma__takemura.mesh` showed the cap as a dark disc, with hair only round its rim and a hollow at the left. #50 took this for cards drawn from their front only.
- **Not the cause:** every rendered material is drawn from both sides already (`side: DoubleSide` in `renderedMaterial.ts`).
- **The likely cause, not checked on the picture:** blended without depth, a mesh's cards and parts draw in the order of their triangles, not by distance. So the dark scalp, drawn later, covered the hair in front of it.
- **Now:** a cut-out is alpha tested at 0.5, with alpha to coverage, and writes depth, as a solid part does. Decals blend as before.
- **Checked by a script, 2026-12-11** (scratch `cutout-check.mjs`, the material built in Node), 5 of 5:
  - a cut-out is not blended, writes depth, has alpha test 0.5 and no offset;
  - it is drawn from both sides;
  - a decal still blends with no depth write, alpha test 0.01 and offset −1, −4;
  - a decal without an alphaMap stays solid;
  - glass with an alphaMap stays see-through.
- The webview type check and the build pass. Not run in VS Code.

Set-up: REDcode main and EDGEmat main (5642c8f or later), launch config **Run REDcode with Opens Test and EDGEmat**.

| # | Do | Expected |
|---|---|---|
| HC1 | Open `base\characters\common\hair\hh_085_ma__takemura\hh_085_ma__takemura.mesh` in the mesh view, shading EDGEmat. Look from the front, the back, the left and below | Hair all round the head: no large dark disc of the cap with hair only at its rim, no hollow at the left. Fine strands with gaps, no solid cards. From below, the inside of the hair and the scalp's underside may show, since there is no head |
| HC2 | Turn the view slowly, close to the hair | No flicker or crawling between cards as the view turns. The strands' edges may be harder than before (cut, not blended) |
| HC3 | `medium_dumpster_a.mesh` on look `appearance_4` (DC2 again) | The decals as before: soft-edged shapes on the metal, no flicker. Its `off` material (a cut-out, not a decal) has hard edges now |
| HC4 | Look: one picture of HC1 from the front and one from the back | Yes or no: does the hair read as hair all round, as the game's does (without the head)? |

**HC1 to HC3 by script, 2026-12-11** (EDGEweb's session, REDcode 37e5956, EDGEmat 5642c8f, a trial EDGEkit): **all as expected.** Nothing marked passed; HC4's pictures are on the owner's page.
- **HC1:** "EDGEmat: approximate". The two card materials have an `alphaMap` and no `opacity`; `hair_cap` has an `alphaMap` and `decal`.
  - From the back: the bun and hair all round, no dark disc.
  - From the front: a hair arch with the fringe, open underneath where the head would be.
  - From the side: fine strands with gaps, no solid cards.
  - From below: the scalp's dark inside with a rim of hair, and a few small pale flecks.
  - From the hairline side, a large black opening under the fringe: the cap's dark inside, seen where the face would be. **Expected:** with no head, the cap is seen from inside there. The old fault was a disc over the hair from outside.
- **HC2:** no card popping or turning solid in four close frames. Two settled stills 2 s apart are the same picture.
  - **Seen:** the strands are harder-edged, more like cut ribbons. The soft halo round the outline is gone, the tips are a little thinner, and the body reads denser and darker.
  - That is the alpha test at 0.5. Whether it reads like the game's hair is HC4's question. If it looks too hard, the next step is a softer edge, not a return to blending.
- **HC3:** the decals as on 12-08, soft-edged; the tooltip lists four decals and `off: cut out`. `off` shows nothing visible, so its edges could not be seen.

**HC4, the owner, 2026-12-11** (from EDGEweb's front and back pictures, with the note on the harder edges): **Yes**, the hair reads as hair all round. **Hair cards (#50) passed** (HC1 to HC3 as expected by script, HC4 by the owner). #50 stays open until the change is released.

## Side by side with the game (CC3, DC4)

Written 2026-12-09 at the owner's request (EDGEweb's results page), agreed with EDGEmat as the one place for these steps: EDGEmat's testing page links here. They are run by the owner once the game runs on 2.51. They answer CC3 and DC4, and repeat CC1 in the editor.

Which car, checked in the game files the same day:
- The body mesh belongs to the **Quadra Turbo-R V-Tech** (`Vehicle.v_sport1_quadra_turbo_r_player`). Its entity appearance `quadra_turbo_basic_player` is the `.app`'s `player` (in `base\vehicles\appearances\sport\quadra_turbo_basic.app`), whose body component asks the mesh for look `default`.
- The mesh has no `default` look, so the game draws its first one, which is `player`.
- The Turbo-R 740 (`Vehicle.v_sport1_quadra_turbo_player`, `.app` look `player_02`) does not use this body mesh: do not compare with it.
- Both cars can be repainted in the game's car customisation (2.0). Compare the V-Tech in its stock paint.

**Another car since 2026-12-16: the Type-66 Avenger** (`Vehicle.v_sport2_quadra_type66_avenger_player`), which the owner's V has; V does not have the V-Tech. Do GS1 to GS4 with it.
- Its entity appearance `quadra_type66_vtech_noralee` is the `.app`'s `noralee` (in `base\vehicles\appearances\sport\quadra_type66_vtech.app`), whose body is `base\vehicles\sport\v_sport2_quadra_type66\entities\meshes\v_sport2_quadra_type66_vtech__ext01_body_01.mesh` on look `avenger_03`.
- EDGEmat sends its two paints (`avenger__ext01_03`, `avenger__ext02_03`) with `clearcoat` 1 and a `clearcoatMap`, as it does the V-Tech's (a script over EDGEmat's renderer, the same day). Its decals, glass and lights get no coat.
- **Do not spawn a car with REDnode's `world_spawn`.** On 2026-12-16 the V-Tech's `.ent` as a `template` crashed the game at once (access violation, in the second its `vehicleCarBaseObject` was initialized). Call a car V owns.

Set-up:
- The game running, V with the Type-66 Avenger, in its stock paint.
- REDcode main with EDGEmat, launch config **Run REDcode with Opens Test and EDGEmat**, the two windows side by side or on two screens.
- Pictures with Win+Shift+S, or the game's photo mode for the game's side.

| # | Do | Expected |
|---|---|---|
| GS1 | In the game: call the Type-66 Avenger (Call Vehicle). Park it in daylight, clear weather, out of shadow. Open photo mode and frame the car from the side and from a front three-quarter view, with the sun catching the roof and doors | Two pictures of the car in its stock paint |
| GS2 | In REDcode: **Opens Test: Open a Material Test**, then **Quadra Type-66 Avenger body** (`v_sport2_quadra_type66_vtech__ext01_body_01.mesh` on look `avenger_03`), shading EDGEmat. Turn it under the light | Look: yes or no: the painted panels show a glossy sheen that moves as the view turns, and the trims and rubber do not (CC1 in the editor) |
| GS3 | Turn REDcode's view to the angles of GS1's two pictures, and take a picture of each | Two pairs of pictures, the game's and REDcode's, from about the same angle |
| GS4 | Compare each pair: the sheen's width and brightness on the painted panels, and none on the trims and rubber | Look: yes or no: does the lacquer read like the game's? (**CC3**). If no, say which: too sharp, too broad, too bright or too dull. `clearcoatRoughness` and the coat's strength are EDGEmat's to tune |
| GS5 | In the game: find a green medium dumpster with graffiti on a street (they are common; any with a tag or stencil on its side). Picture it close, from the side with the graffiti | The game's decals on the metal |
| GS6 | In REDcode: open `base\environment\decoration\garbage\bins\medium_dumpster\medium_dumpster_a.mesh` on look `appearance_4`, shading EDGEmat, and turn it to the same side | The graffiti shows as shapes on the metal (as DC2) |
| GS7 | Compare GS5 with GS6 | Look: yes or no: do the decals sit on the metal as in the game? (**DC4**). The game's dumpster may carry other decals than `appearance_4`; judge how they sit, not which ones |

**GS5 to GS7 the owner's way (2026-12-17):** no searching the streets. **Opens Test: Open a Material Test**, **Dumpster with graffiti in its sector** opens `exterior_-22_25_0_0.streamingsector` (a Watson street) with the dumpster picked, #759 on game 2.51, look `appearance_4`, the same look as GS6's mesh. **Show in Game** flies EDGEbuilder's camera to it. Found with the world index: 419 placed dumpsters of this mesh, 29 on `appearance_4` among the first 120 sectors read, this one under open sky with its front free. They are breakable props (`worldInstancedDestructibleMeshNode`): Show in Game on that kind was not tried before.

**GS5 to GS7 (DC4) pass, the owner, 2026-12-17:** "the graffiti matches the game", the same dumpster in both. **Show in Game** went to it, so it works on breakable props too. So #48's tests are done, and RC20 with them.
- Seen in the two pictures, for EDGEmat, not a fault of DC4: the graffiti's edges are blocky up close where the game's are smooth, two of the three hinges are green where the game's are yellow, and bare rust patches are larger.

**GS1 to GS4 on the Type-66 Avenger, 2026-12-16** (the owner's four pictures; judged by REDcode's session, the owner's answer open): **no**, and why.
- **The game:** dark, blue paint that mirrors the sky, palms and ground. **REDcode:** pale silver metal, with no blue.
- **REDcode's fault, fixed the same day:** it did not draw the coat's tint, which EDGEmat sends (`CoatTintFwd` 191 to 211 grey, `CoatTintSide` 0, 139, 241, `CoatTintFresnelBias` 2). On the picture, the hood's reflection of the sky has red at 0.20 of its blue, and the windscreen's beside it 0.47, so the paint tints what it reflects. Checked in Chrome over EDGEmat's renderer, live and baked: steel blue at low angles, silver face on.
- **Not the coat's strength:** `CoatFresnelBias` (0.66, not sent) is not how much the coat reflects face on. The purple stripe has the same coat and stays near black beside the silver under the same sky.
- **EDGEmat's, filed there:** ragged pale patches on the front fender, which the game's fender does not have. They repeat as layer 9's microblend does (`concrete_damage.xbm`, tiled 19 times).
- **Left as it is:** REDcode's views reflect a soft white room, not a street, so a mirror-like paint looks paler and softer than outdoors. An outdoor light (sky, horizon, ground) is an idea for later, not in 0.10.19.

| # | Do | Expected |
|---|---|---|
| CC-R2 | On a build with the tint: **Opens Test: Open a Material Test**, **Quadra Type-66 Avenger body**, turned from the side to a low view along the roof | Look: yes or no: is the paint silver where it faces you and steel blue at a low angle, as the owner's pictures show? (**CC3**, with the light's difference left aside) |

**CC-R2 (CC3) passes, the owner, 2026-12-17:** "the paint matches probably good enough for now". Still a little satin beside the game's mirror finish, which may be its ray tracing. So #46's tests are done.

**The finish, from the owner's sliders (2026-12-17).** The owner's idea: a temporary panel of sliders beside the pictures. Their values, "exactly like the game": surroundings outdoors at 0.74, paint roughness 0, coat reflection 0.27 and roughness 0.05, tint 0.33, its turn 2.59 times the material's bias. Built in, the panel gone, with two rules so they fit other paints (the owner's question too):
- **Roughness:** the Avenger's silver is 0.22 in EDGEmat's map, which becomes a mirror; rougher paint keeps the rest. Read from the files the same day: the Type-66's `urban_satin_black` 0.46, the Turbo-R's `player` 0.40 and `rebecca` 0.54, `burnt_01` 0.87. A flat 0 made a burnt car chrome.
- **The coat's reflection** goes from 0.27 over bright metal to a plain lacquer's 0.04 over dark paint. In the owner's front picture the purple stripe is 0.085 bright where the silver beside it is 0.23 to 0.27 under the same sky. With 0.27 on both, the stripes looked washed out and satin black looked glossy.
- Checked in Chrome on EDGEmat's renderer: the silver as the owner set it, the stripes deep purple, satin black satin, burnt burnt. How other cars look beside the game is not checked.

| # | Do | Expected |
|---|---|---|
| PF1 | **Opens Test: Open a Material Test**, **Quadra Type-66 Avenger body** | **Outdoors** in the bar by itself; mirror-like silver with sky above and ground below, deep purple stripes |
| PF2 | Pick **Room**, then close the tab and open the car again | It opens in **Room**: the pick is kept |
| PF3 | In a window where neither was picked: **Opens Test: Open a Mesh on a Look**, `red` | The sneakers open in **Room**, as before |
| PF4 | Open `v_sport2_quadra_type66__ext01_body_01.mesh` and pick `urban_satin_black` in the bar | Black with soft, not mirror-like, reflections |
| PF5 | Look: PF1 beside the owner's two pictures | Yes or no: is it still "exactly like the game", the stripes too? |

**PF5 passes, the owner, 2026-12-17:** the purple stripes match the game too. **PF1 to PF4 pass, EDGEweb by script, the same day** (7ad6454, REDbridge 0.24.0, EDGEmat 0f4fabf, a fresh profile and workspace): Outdoors by itself on the Avenger, the Room pick kept after closing the tab, the sneakers in Room, satin black with a broad soft sheen. The picks were made by setting the list's value, not by clicking it open. Seen: pale ragged patches inside the satin black look's trunk and cabin, for EDGEmat (its #29).

REDcode's sun is not the game's: match the angle, not the light. Under **Fixed light** the band of the coat follows the camera, so turn until it crosses the same panel as in the game's picture.

## A mesh on a given look (#38)

Built 2026-11-28 for EDGEmat's View in 3D (REDcode #38): `REDcodeApi.openMesh(path, { appearance })` opens a `.mesh` in the 3D view on that appearance, matched without case, and switches an open tab to it; one the mesh does not have keeps the first (a closed tab) or the shown one (an open tab). Checked before: type check, build, the unit checks (96). **Not run:** anything in VS Code.

F5 with **Run REDcode with Opens Test (no other extensions)**. No game needs to run. The command **Opens Test: Open a Mesh on a Look** asks for a look and opens `base\characters\garment\player_equipment\feet\s1_055_shoe__converse\s1_055_pwa_shoe__converse.mesh` on it (16 looks, `default` first, `red` the fourth).

| # | Do | Expected |
|---|---|---|
| M1 | With the sneakers' tab closed: **Open a Mesh on a Look**, `red` | The sneakers open on 3D; the bar's appearance list says `red`. Without EDGEmat they show flat colours, one per material name (red only with EDGEmat, M6) |
| M2 | With that tab open: the command again, `default` | The same tab: the list says `default`, the flat colours change; no second tab |
| M3 | The command, `RED` | `red` again (the name is matched without case) |
| M4 | The command, `not_a_look`, with the tab open; then close the tab and do it again | Open: the look stays as it was. Closed: the sneakers open on `default` |
| M5 | Switch the tab to **Tree**, run the command with `red`, then back to **3D** | The list says `red` |
| M6 | With EDGEmat (**Run REDcode with Opens Test and EDGEmat**), shading on **EDGEmat**: the command, `red`, `default`, then `white` | Red; dark, near black; grey-white: EDGEmat's materials of each look, redrawn on the switch |

Result, EDGEweb's session by script on 2026-11-28 (a scratch build of main 59b8115 as a development host with Opens Test, REDbridge 0.19.0, a trial EDGEkit, whose own extensions stay on under `--disable-extensions`, so a second pass turned every other EDGE extension off by name): **M1 to M6 as expected**, with the test page's colours wrong.
- M1: one tab, on 3D, the list `red`. With no EDGEmat the sneakers were flat pale green (flat colours); with EDGEmat (the first pass) red, with grey toe caps, laces and soles. M2: the same tab, `default`, no second tab: pale lilac without EDGEmat, near black with it.
- M3: `red` again. M4: with the tab open the list stayed `red`; with it closed it opened on `default`. M5 (first pass): back on 3D the list said `red` and the sneakers were red.
- M6 with EDGEmat main bf866d4 as a development extension, shading on EDGEmat: `red` drew red, `default` by the command dark. The command had no `white`, so it was picked in the bar's own list: grey-white with dark blocky patches on the sides (described, not judged).
- Changed after it: the steps above say what shows without EDGEmat, and the command lists `white`.
- M6 with `white` from the command, EDGEweb by script on 2026-11-29 (main da96b9c, EDGEmat bf866d4): **as expected.** The command lists red, default, white, RED and not_a_look; `white` switched the same tab, the appearance box reading white. The shoes drew grey-white with white soles, laces and lining and dark blocky patches on the sides; whether the patches are right is the owner's or EDGEmat's to judge. EDGEmat, 2026-11-30: the blocky edges were its own (small `.mlmask` masks enlarged by repeating pixels), fixed on its main 7953399, not retested; the dark patches stay, with smooth edges, and whether they belong on the white look is the owner's question.
- M6, the owner on 2026-12-04 (Run REDcode with Opens Test and EDGEmat, the EDGEmat checkout with 7953399): **passes.** Red, default and white as expected; the patches' edges are smooth, not blocky (EDGEmat's fix confirmed by eye). The patches themselves are taken as the look's own design: no item or NPC in the game wears `white` (REDcode's `mesh_items`), so there is nothing to compare them with. **A mesh on a given look passes, M1 to M6.**

## Test files left in the game (found 2026-12-11)

The REDnode session found, on 2026-12-11, that the LS2 test archive was still in the game: every woman's jaw read 20 degrees open, the game's own characters included. The LS2 cleanup step (`docs/design/lipsync.md`, the table of what LS2 leaves) had never been done. A check of `archive\pc\mod` the same night (each archive's contents read with `archive_open_mod`, nothing moved) found four test archives from this repo's work that **replace game files**:

| Archive | Dated | Replaces | Effect while it is in |
|---|---|---|---|
| `edgefab_ls2_shapes.archive` | 2026-11-20 | `base\animations\facial\_facial_graphs\woman_average_sermo.animgraph` (79 KB against the game's 55 KB) | Every woman's face reads the jaw 20 degrees open |
| `REDcode_Tests.archive` | 2026-11-20 | `base\sound\soundbanks\sfx_container.opusinfo`, `sfx_container_4.opuspak`, `sfx_container_872.opuspak` (the Replace with a WAV test) | The sound effects in those two containers are the test's; the index is 2.31's and the same size as 2.51's, so unverified whether 2.51 changed it |
| `AnimProbeD.archive` | 2026-12-02 | `generic_male_average__stand__2h_on_sides__01.anims` (the crowd's standing set, 5.7 MB) and `exterior_-22_7_0_0.streamingsector` (146,434 bytes against 2.51's 145,996) | Men in the crowd play the probe's set; a Night City sector is an older copy, from before 2.51 |
| `PhoneProbe.archive` | 2026-12-07 | `base\animations\player\interactive_scene\mq061_00_take_shard__player_female.anims` | In mq061, a feminine V takes a phone, not the shard (PP4 was never done) |

Also there, harmless (only new paths of their own): `AnimProbeA.archive`, `AnimationTools.archive`, and REDnode's workspot archives written for this repo's probes and pack (`zzz_rednode_ws_anim_probe_a`, `_anim_probe_d`, `_animation_tools`, `_edgeanim`). In REDnode's apps folder: `edgefab-ls2-shapes` (does nothing without its archive), `anim-probe-a`, `anim-probe-d`.

**For the owner** (dashboard RC31): with the game closed, move the four archives above out of `archive\pc\mod` into a backup folder. The harmless ones and the probe apps can go too. Nothing was moved by a session.

**Done 2026-12-12** (the REDnode session, on the owner's OK, the game closed; nothing deleted): `edgefab_ls2_shapes`, `REDcode_Tests` and `PhoneProbe` moved to `E:\Modding\Cyberpunk 2077\Projects\Removed from game\2026-12-11\`. AnimProbeD was a mod in EDGEdeck (`animprobed`): switched off there and deployed, and the older hand-placed copy that deploy put back was moved to the same folder. Checked the same day: those four are in that folder and gone from `archive\pc\mod`. Left in the game: `AnimProbeA.archive` (new paths only), the workspot archives and the probe apps above.

**From now on:** a test that puts an archive in the game names it in its steps, with a last step that takes it out, and its result says when that was done.

## The wiki from each view

Built 2026-12-11 at the owner's request (`src/wiki.ts`, the pages in `src/wikiPages.ts`): a book button on each REDcode view's title bar, and on REDcode's editor tabs, opens the wiki page on it in an editor tab, through VS Code's Simple Browser, or in the browser when that cannot be done. **REDcode: Open the Wiki** opens REDcode's front page. The wiki sends no header that stops it showing in a frame.

**Check, passed** (`npm run check:wiki` in `extensions/redcode`, 2026-12-11, 29 of 29): the page for each kind of editor tab (an `.anims`, a sector in capitals, a mesh, another CR2W file, a localization `.json`, a panel type with VS Code's prefix, the audio player, a tab with no page), then every page and heading the buttons can open, on the live wiki. Run it again when the wiki's REDcode pages change.

**By hand** (F5 with **Run REDcode**; not run):

| Step | Do | Expect |
|---|---|---|
| WK1 | Point at the Game Assets view's title bar | A book icon at the right of its buttons, its tooltip "Open Game Assets in the Wiki" |
| WK2 | Click it | An editor tab opens on the wiki's Game Assets page |
| WK3 | The same on Project, LocKeys and Keys | Each opens its own section: The Project view, The LocKeys view, The Keys view |
| WK4 | Command palette: **REDcode: Open the Wiki** | The wiki's REDcode front page in an editor tab |
| WK5 | In the tab, follow a link to another wiki page | It opens in the same tab |
| WK6 | Open a made clip (`.anims`) in the animation view, point at the tab's title bar, click the book | Its tooltip "Open This Editor in the Wiki"; the wiki's Animations page at The animation view |
| WK7 | The same on a `.streamingsector`, a `.mesh` and an `.ent` | Sectors; Viewers at Meshes in 3D; the CR2W editor's Editing page |

**WK1 to WK7 by script, 2026-12-11** (EDGEweb's session, a fresh build of f102b6a in a trial EDGEkit, every button driven by script, each heading checked on the live page by its id): **all as expected**, so **The wiki from each view passed**.
- Game Assets' book (after Refresh, before Collapse All), Project's, LocKeys' and Keys' each opened its page at its heading. The Keys view's buttons showed only once the view was expanded, as for any collapsed view.
- **REDcode: Open the Wiki** opened REDcode's front page, and a link in that tab opened the wiki's home in the same tab.
- The book on an `.anims`, a `.streamingsector`, a `.mesh` and an `.ent` tab opened Animations at The animation view, Sectors, Viewers at Meshes in 3D, and Editing.

**The too-new clip message by script, the same night** (a scratch copy of PhoneProbe, `{"step":"warp"}` added to `nose_v_1205`'s record): "Could not show the animations: nose_v_1205 was made with a newer REDcode (its steps warp are unknown to this one). Update REDcode to open it." The Tree tab still showed the file. As expected.

## The redscript settings fix (#36)

From REDcode's comment of 2026-11-26 on https://github.com/Edgemodders/REDcode/issues/36: the redscript extension (`jac3km4.redscript-ide-vscode`) crashed with EPIPE toasts, and its settings pointed at a game folder on another drive with no compiled scripts (`redscript.gameDir`) and at a server downloaded by hand in May (`redscript.idePath`).

| Step | Do | Expected |
|---|---|---|
| RS-1 | Set `redscript.gameDir` to the real game folder | The folder with `Cyberpunk2077.exe` and `r6/cache/final.redscripts` |
| RS-2 | Remove `redscript.idePath` | The extension fetches the current server itself |
| RS-3 | Open a `.reds` file | No toasts from the redscript extension |
| RS-4 | Decide whether an EDGE redscript language server in REDcode is still wanted | A decision |

**Passed (the owner, 2026-12-15):** RS-1 to RS-3 as expected: the file opened highlighted (the colours come from the redscript extensions; REDcode has no `.reds` grammar of its own), with no toasts, and `redscript-ide.exe` ran. RS-4: no EDGE language server for now, since the redscript extension's own works with the right settings. #36 closed.

## Run Game in the status bar

Asked by the owner on 2026-12-14, built the same day (1e11540): a **▶ Run Game** button in the status bar, just right of REDcode's bridge item, that runs **REDcode: Run Game**; `redcode.statusBar.runGame` hides it. The type check, the build and the unit checks (103) pass. Given to EDGEweb's script on 2026-12-14.

| Step | Do | Expected |
|---|---|---|
| RG1 | Start REDcode (a vsix of main), look at the status bar | "▶ Run Game" just right of the bridge item; its tooltip "Start Cyberpunk 2077 (REDcode: Run Game)" |
| RG2 | Set `redcode.statusBar.runGame` to false, then back to true | It goes at once, then comes back |
| RG3 | Right-click the status bar | "REDcode: Run Game" is listed and can be unticked |

Not clicked by script: it starts the game.

**RG1 to RG3 pass, EDGEweb by script, 2026-12-14** (main cd3ccb2, a vsix in a trial EDGEkit on a scratch profile): "▶ Run Game" just right of the bridge item with its tooltip; false hid it within 2 s and true brought it back; the status bar's right-click menu listed "REDcode: Run Game", ticked, and unticking hid it. Never clicked.

## World building tools in redcode-mcp (#53)

Asked by REDbridge for the owner on 2026-12-14 (https://github.com/Edgemodders/REDcode/issues/53), built the same day: `sector_find`, `sector_entries` and `sector_build` in redcode-mcp over REDbridge's `sector.find`, `sector.nodes` and `sector.build`.

**By an MCP client, 2026-12-14** (scratch `mcp53/check.mjs`, the built `dist/server.cjs` against a Release build of REDbridge's main e329054, game 2.51, a scratch project never packed or installed): **all passed.** The three tools are listed with their annotations (the two reads read only). `sector_find` found 57 level 0 exteriors near a place in Little China; `sector_entries` gave `exterior_-24_5_0_0`'s 34 lights and 1,363 meshes, and the nearest entry to a place first. `sector_build` baked a mesh with `collision: "box"`, a light, a collision wall and a copy of the sector's light #228 (`worldStaticLightNode`) into 5 nodes, wrote the sector and its `.archive.xl`, and wrote the removal of the plain mesh #1160 as an ArchiveXL node deletion under `expectedNodes: 2167`; no warnings. A light channel shape as a copy came back as REDbridge's refusal. `sector_build` with nothing to do is refused. Not tried in the game (REDbridge's part is REDbridge's test). The wiki pages come with the release of REDbridge 0.25.0 and redcode-mcp.

## The world index (W1)

Built 2026-12-10 and 11 ([design](design/sector-overlaps.html#w1-as-built-2026-12-10-and-11)). **REDcode: Build World Index** and **REDcode: Rebuild World Index** build the index of every game sector in the shared folder `%LOCALAPPDATA%\Edgemodders\world-index\<build>`. Nothing reads it yet: Overlaps and Area move onto it in W2.

**Checks, passed:**
- **The unit checks** (`npm test`, 103 of 103), with a new one over a stand-in REDbridge:
  - a path listed twice is one sector;
  - a build stopped after one sector keeps it, and the next goes on from the second;
  - a failed sector is tried again;
  - `findThings` finds by box, by position with a margin, and by role, and leaves out a 5 km box and a helper with no box;
  - another tool's build is refused, and a lock left by a process that has gone is taken over;
  - changed archives make the index stale, and the next build reads every sector again with nothing doubled;
  - a new game exe names the older build's index;
  - Rebuild starts from nothing.
- **Against REDbridge 0.23.0 and the game** (`tools/probes/world-index/w1.mjs`, a scratch folder, 2026-12-10 and 11):
  - every sector built in 36 min, then rebuilt in 30 min on the slimmer layout;
  - 26,346 read and 4 failed (REDbridge #30), 8.28 M things, 913 MB;
  - a 268 m box answered in 89 ms.
- Type checks and the build. Not run in VS Code.

By hand (F5 with **Run REDcode**; half an hour of REDbridge reading in the background):

| Step | Do | Expected |
|---|---|---|
| WI1 | Command palette: **REDcode: Build World Index** | A question: "Build the world index?", with about half an hour and about 900 MB. **Build** |
| WI2 | Watch the notification for a minute | "World index" with a bar: "1,234 of 26,350 sectors, about 25 min left", counting up. REDcode stays usable: open a game file from Game Assets meanwhile (it may wait a moment) |
| WI3 | **Cancel** in the notification | "World index stopped at … of 26,350 sectors. Build World Index goes on from there." |
| WI4 | **Build World Index** again | No question. The bar starts at the count it stopped at, not 0 |
| WI5 | Let it finish | "World index built: 26,350 sectors, about 8,276,000 things, about 900 MB, in … min. 4 could not be read: they are named in the REDcode log." **Show Log** names them |
| WI6 | **Build World Index** once more | "The world index is complete: …", with **Rebuild** and **Show Folder**. Show Folder opens `%LOCALAPPDATA%\Edgemodders\world-index\<build>` with `world.sqlite` |
| WI7 | A second VS Code window with REDcode: **Build World Index** while the first builds (do this during WI2 if you have time) | "The world index is being built by REDcode already (since …)" |

**WI1, WI3, WI4 and WI7 by script, 2026-12-11** (EDGEweb's session, a fresh build of f102b6a in a trial EDGEkit with its own REDbridge, the index in a scratch folder through `EDGEMODDERS_WORLD_INDEX`, deleted afterwards; the real `%LOCALAPPDATA%\Edgemodders\world-index` was never made): **as expected.**
- WI1: the question as written, with Build and Cancel.
- WI2, partly: "World index: 59 of 26,350 sectors, about 31 min left", then 323 and 1,595. Opening a game file during the build was not reported.
- WI7: a second window on the same folder answered at once, with no question: "The world index is being built by REDcode already (since 11:49:01 PM)."
- WI3: Cancel after 1 min 52 s: "World index stopped at 1,729 of 26,350 sectors. Build World Index goes on from there."
- WI4: no question; about 1.5 s later "1,740 of 26,350 sectors, about 40 min left". Cancelled again at 1,804.
- **Seen:** the progress notification leaves the screen after a while, so Cancel had to be pressed in the notification centre. That is how VS Code shows a long progress, unverified whether it can be kept up.

Left for the owner (RC29): WI2's open-a-file-meanwhile, WI5 (the whole build, about half an hour) and WI6.

**WI1, WI2's second half, WI5 and WI6 by script, 2026-12-14** (EDGEweb's session, 00:12 to 00:34). The set-up:
- a scratch clone of 75c08b6, loaded as a development extension in the trial EDGEkit;
- a copy of REDbridge 0.23.0;
- the index in a scratch folder through `EDGEMODDERS_WORLD_INDEX`, deleted afterwards (the real folder was never made);
- the game not running.

The result: **as expected**, so **the world index (W1) passed**, and RC29 is done.
- WI1: the question as written, the scratch index being empty.
- WI2, second half: at about 1,000 sectors, `l1_001_wa_pants__judy.ent` was opened from Game Assets. Its tab showed about 4 s later, with its content and "game copy, read-only". The bar kept counting ("1,079 of 26,350 sectors, about 15 min left").
- WI5: Build at 00:12:10. At 00:31:47 it said "World index built: 26,350 sectors, 8,276,698 things, 913 MB, in 20 min. 4 could not be read: they are named in the REDcode log."
  - Show Log named `exterior_-21_-1_0_0`, `exterior_-17_21_0_0` and `exterior_-23_1_4_0` ("is not a CR2W file"), and `ep1\…\exterior_-40_-38_0_0` ("An error occured during serialization.").
  - `world.sqlite` was 957,153,280 bytes.
  - The four are REDbridge #30, built on REDbridge's main (a4a8125), not released. **Read since REDbridge 0.24.0:** a whole build on a Release build of its tag (`w1.mjs`, 2026-12-14, game 2.51) read 26,350 of 26,350 sectors, 0 failed, 8,287,382 things, 914 MB, in 21 min.
- WI6: "The world index is complete: 26,346 of 26,350 sectors, 8,276,698 things, 913 MB, 4 could not be read." with Rebuild and Show Folder. Show Folder opened File Explorer on the folder, with `world.sqlite` selected.

**Seen, and judged:**
- The time left jumped about (10, 15, 18 and 4 min within a few minutes). It went by the last 200 sectors' REDbridge time, and sectors come in runs of big and small ones. **Fixed the same day:** it now goes by the whole build's wall-clock pace, after its first 20 sectors. Unit checks 103 of 103. No retest needed: the figure only steadies.
- WI6's message hides after a few seconds. That is how VS Code shows every information message; it stays in the notification centre (the bell), with its buttons. Kept.

## The world index (W2): Overlaps from the index

Built 2026-12-15 ([design](design/sector-overlaps.html), W2 as built): the Overlaps tab and Area from the world index when it is complete, the question when the index is first needed, and redcode-mcp's `world_index_status`, `world_things` and `sector_overlaps`.

**Checked by script, 2026-12-15** (REDbridge 0.24.0, the index of 2026-12-14):
- `tools/probes/world-index/w2-check.mjs` on `exterior_-22_7_0_0`, `exterior_-6_4_0_2` and `exterior_-11_11_0_1`, each with Helpers off, on and Nearby 5 m: 8 of 9 searches the same layers and match counts; the ninth one thing apart in one layer (a box edge at 1022.1349 m, rounded either side of a centimetre). From the index 0.2 to 1.0 s; reading each sector the first time 8 to 78 s.
- Before the rule change, Helpers on differed a lot (the read search let a helper with no box match by its position, the index never does) and a few things sat on a box's edge: both fixed, as the design page says.
- redcode-mcp through an MCP client (scratch `mcpw2/check.mjs`): the three tools listed read only; `world_index_status` complete, 26,350 of 26,350 sectors, 914 MB; `world_things` 20 m round a place in Little China, 1,025 things in 10 sectors; filtered by "lamp", 35; `sector_overlaps` on `exterior_-22_7_0_0`, 4 layers from the index, its query saying so.
- The unit checks (103) compare the two ways on a stand-in REDbridge. The type checks and the builds pass. Not run in VS Code.

By hand (F5 or a vsix of main, the index complete unless a step says otherwise):

| Step | Do | Expected |
|---|---|---|
| WQ1 | Open `base\worlds\03_night_city\_compiled\default\exterior_-22_7_0_0.streamingsector` from Game Assets, 3D, **Overlaps**, search | 4 sectors within a few seconds. The status's tooltip ends "from the world index"; **Copy Diagnostics** has "Candidates: 11 sectors with a thing in that extent (from the world index …)" |
| WQ2 | **Helpers** on; then off and **Nearby** 5 m | 5 sectors; then 10 |
| WQ3 | Close VS Code. Set the environment variable `EDGEMODDERS_WORLD_INDEX` to an empty folder, start VS Code, open the same sector, search | A message: "Build the world index? REDcode reads every sector of the game once (about half an hour …) Until then, Overlaps reads sectors as it goes." with **Build** and **Not Now**. The search goes on and lists the same 4 sectors, slowly the first time |
| WQ4 | **Not Now**; search again; then Developer: Reload Window and search | No question on the second search; asked again after the reload |
| WQ5 | **Build** on the question | The World index progress notification starts at once, with no second question. **Cancel** it. Then remove `EDGEMODDERS_WORLD_INDEX` and delete that folder |

**WQ1 to WQ5 pass, EDGEweb by script, 2026-12-15** (b87cbd9, a scratch vsix, REDbridge 0.24.0, a scratch copy of the complete index; the real file untouched): 4, 5 and 10 sectors as expected, "from the world index" in the tooltip and Copy Diagnostics. A search took 2.2 to 2.5 s from the index on a busy PC, against 2 min 9 s reading 3,067 sectors for the same 4 (WQ3). The question came once, came again after a reload, and Build started without a second question; Cancel stopped it at 51 sectors.

**Its notes, fixed the same night:**
- The tab kept its old line "Found by streaming boxes…" with the index in use. The line now shows only while a search reads each sector.
- The question goes into the notification list after about 8 s, where a modder watching a slow search may miss it. **Build World Index** is now also in that line in the tab, and stays.
- There was no way to search again. **Search Again** is an icon beside the count.
- The index was checked twice for each search; now once, half a second less (opening it 0.6 to 0.1 s).

| Step | Do | Expected |
|---|---|---|
| WQ-R1 | WQ1's search with the complete index | No line about streaming boxes under the settings; **Search Again** beside the count gives the same 4 sectors |
| WQ-R2 | WQ3's set-up, **Not Now** | The line "Without the world index, each nearby sector is read…" with **Build World Index**; pressed, the same question as the command asks, then the progress; **Cancel** it |

**WQ-R1 and WQ-R2 pass, EDGEweb by script, 2026-12-16** (b68046b, REDbridge 0.24.0): no line about streaming boxes with the index in use; **Search Again** gave the same 4 sectors twice, in 0.90 and 0.89 s. Without the index, the line and its **Build World Index** stayed in the tab; pressed, it asked as the command does, showed its progress, and Cancel stopped it at 80 sectors.

## Sector overlaps O2

Built 2026-11-29 ([design](design/sector-overlaps.html), O2 as built): a layer draws only what matched. Checked by `npm test` (a layer's matching entries, a sector loaded as a list, another list reading it again, a script on what is drawn) and against the game by `tools/probes/sector-overlaps/o2-check.mjs` (114 layers of `exterior_-6_4_0_2`: 20,490 places by their matches against 146,801 whole; each layer draws exactly its matching entries). **Not run:** in VS Code; the Full checkbox has never been on a screen.

F5 with **Run REDcode**. Open `base\worlds\03_night_city\_compiled\default\exterior_-6_4_0_2.streamingsector` from Game Assets, and the **Overlaps** tab; wait for the search.

| # | Do | Expected |
|---|---|---|
| O2-1 | Note the count in the bar ("… meshes, … copies"). On `exterior_-5_4_0_2` (Neighbours, 6 beside it) click **Shown** | In a moment a few things appear beside the sector, not a whole neighbouring sector: 1 mesh copy more in the bar (its 5 other matches are places without a mesh, which a layer does not draw). A **Full** checkbox shows on the row |
| O2-2 | Tick **Full** | A spinner on the row, then the whole neighbour is drawn; the copies count rises by about 3,000 |
| O2-3 | Untick **Full** | Back to the few matching things |
| O2-4 | Open the row's Why list and click a line | Both things are selected and framed, as before |
| O2-5 | **Ghost** on the row, then **Off** | Ghost: the same few things, see-through in the group's colour. Off: gone, and the Full checkbox with them |
| O2-6 | Turn the Neighbours group **Shown** with its switch | Every neighbour's matching things, quickly; no whole sectors |
| O2-7 | With layers on, tick **Proxies** above (the search runs again) | When the search ends the layers draw their new matches (more things, the proxies among them), with no click |
| O2-8 | **Scripts**, an example that selects (Select by class or the like), **This Sector and Its Layers On** | It selects among this sector's things and the layers' drawn things only; nothing is selected that is not on screen |
| O2-9 | **Coarser levels** on, with a coarser sector also turned on as a layer | The coarser sector is drawn whole |

Result, EDGEweb's session by script on 2026-11-29 (the same build as the modder's report's run, REDbridge 0.21.0, the game's copy): **O2-1 to O2-4 and O2-6 to O2-8 as expected; O2-5 run, the Ghost look the owner's; O2-9 not confirmed.**

- O2-1: before, "690 meshes, 5,927 of 5,927 copies shown, 623 markers"; `exterior_-5_4_0_2` (6) Shown: 691 meshes, 5,928 copies, and a **Full** checkbox whose tooltip says "Off, only its 6 things that meet this sector's are drawn". The markers stayed 623: a layer's markers are not drawn, matched or whole, as before O2 (only the opened sector's are), which the step's "5 markers" got wrong; they are still selected from Why.
- O2-2: a spinner, then 916 meshes, 8,874 copies (2,946 more). O2-3: back to 691 and 5,928.
- O2-4: Why's 6 lines (one mesh to mesh, five by position); a click selects both.
- O2-5: Ghost keeps the counts and Full; Off: 690 and 5,927, the Full checkbox gone.
- O2-6: Neighbours Shown: 734 meshes, 6,324 copies after 8 s, each row with Full, none whole.
- O2-7: Proxies ticked with the layers on: the search ran again (about 8 s, "184 sectors reach in"), and with no click the bar went to 853 meshes, 7,358 copies.
- O2-8: Select Lights on This Sector and Its Layers On (5): "5 selected, 0 changed, 4,410 nodes, 0.3 s". The 5 layers were the group's five rows still Shown after the Proxies search (`exterior_-7_3_0_2` among them, with 2 things; the new row `-7_5` was Off).
- O2-9: with `exterior_-3_2_0_3` Shown and Coarser levels on, 1,436 meshes and 29,462 copies with 47 minutes of exports left; whether that one sector was whole could not be told from the counts. Not run to the end.
- O2-9 again, EDGEweb by script on 2026-11-30 (main 8be7500), stopped after 25 minutes: 1,697 meshes and 31,352 copies after 1.5 minutes, 2,087 and 37,693 at 25 minutes, "Exporting meshes: 3,047 of 14,058". **Still not confirmed:** the totals hold every coarser sector, so they cannot say whether `exterior_-3_2_0_3` alone (725 meshes, 6,013 copies as a layer) is whole. It needs a check that counts that one sector's things, not the bar.
- **The step for O2-9, written 2026-12-01** (the counts' tooltip, `stats(sector)` and `sectors()` in `@edgemodders/world-view`): open `exterior_-6_4_0_2`, Show `exterior_-3_2_0_3` as a layer with **Full**, and note its line in the tooltip of the counts under the view (point at them: "By sector:", then one line a sector, `<meshes> meshes, <shown> of <copies> copies shown`). Then turn **Coarser levels** on and let it run until `exterior_-3_2_0_3`'s line stops changing (its own meshes may come early or late in the export; the bar's total need not finish). **Expected:** its copies are the same as before Coarser levels (6,013 then), shown or not by distance: the sector drawn whole, not cut to its matches. A script reads the same line from the element's `title` after a `mouseenter`.
- Run by EDGEweb's script on 2026-12-01 (main 6d030cd, EDGEkit 1.143.2 trial, REDbridge 0.21.0, the game's copy): the step as written above was wrong twice. The 6,013 was the bar's total, not the sector's; and with **Full** ticked first, the sector is whole before Coarser levels, so the run cannot tell what Coarser levels does. What it found: the layer Shown, its own line `36 meshes, 86 of 86 copies` (its matches); with Full, `468 meshes, 1,660 of 1,660` after about 2 minutes (**its whole count, 1,660 copies**); then Coarser levels on for 5 minutes (the bar from 1,142 meshes and 7,587 copies to 2,890 and 47,406), the sector's line stayed `468 meshes, 1,660 of 1,660` at every reading. So Coarser levels does not cut a whole layer down; O2-9's own question is still open.
- **O2-9's step, corrected (2026-12-02):** the layer Shown **without Full** (its line `36 meshes, 86 of 86`), then **Coarser levels** on, and read its line until it stops changing. **Expected:** it grows to the whole sector, `1,660` copies (468 meshes), as Full gives: a coarser sector that Coarser levels draws is whole even when its layer is cut to its matches. If it stays at 86, the layer's cut wins, and that is the finding.
- **The corrected step, EDGEweb by script on 2026-12-02 (main 6d030cd, a fresh start of the trial editor): as expected.** Shown without Full (Full unticked throughout): `36 meshes, 86 of 86`. Coarser levels on: at 30 s `468 meshes, 1,660 of 1,660`, the same at every reading for 6 minutes while the bar rose to 3,477 meshes and 50,540 copies. So **O2-9 is as expected**: the coarser sector turned on as a layer is drawn whole, the count Full gives. Seen on the way (also on 11-30): about 10 s after Coarser levels is turned on, the layer's own things are not drawn at all (no line for the sector, the bar at 690 meshes and 5,927 copies) until the whole sector comes in. A gap, not a loss; to look at after the release (keep the cut drawing until the whole one has loaded).
- Seen on 2026-11-30 with Materials on: `exterior_-22_7_0_0` #903.69 (`cct_cpz_building_a_f_6m_h4m.mesh`, `ml_cct_cpz_building_a_masksset`) and #466.1 (the `f_6m` mesh, off the Desk) drew near black. Likely this material's bake by EDGEmat's renderer, not looked into.
- **O2-5's look, the owner on 2026-12-02** (the laptop, the vsix of main 2c3b788, on `exterior_-22_7_0_0`, the Other levels layer `exterior_-11_3_0_1`): **passes** after a reopen. The first try drew nothing, with "1 thing(s) could not be drawn": REDbridge had stopped during the session and REDcode started another, so the layer's sector failed to load and the tab's document (`d2`) was gone with the old one (the Properties tab said "No open document 'd2'. Call cr2w.open first."). Why REDbridge stopped is not known yet (the laptop's REDcode log asked for). After closing and opening the sector again, Ghost and Off worked. The owner asked for a stronger tint: the group's pale colour could be taken for the opened sector's own pastels from afar. Changed the same day: every ghosted layer is one dark red (`GhostColour` in `webview/sectorViewer.ts`). Retest **O2-R1**: Ghost on a layer: see-through dark red, clear from the sector's own colours zoomed out. To fix after the release: a sector tab opens its document again on a new REDbridge, and a layer whose sector fails to load says so on its row.
- **O2-R1 passes** (the owner, 2026-12-02): the dark red stands out from the pastels. The owner called it a matter of taste and asked for a swatch with a colour picker to choose the tint, built the same day: a swatch in the Overlaps tab's header opens the picker, the ghosted layers follow as the colour moves, and the choice is kept for the modder in every window and workspace (global state `redcode.ghostTint`), with **Default Tint** back to dark red. Type check, build and unit checks only. Retest **O2-R2**:

| Step | Do | Expected |
|---|---|---|
| O2-R2.1 | F5 with **Run REDcode**. Open a sector, **Overlaps**, put a layer on **Ghost** | Drawn see-through in dark red; the swatch left of Copy Diagnostics is dark red, with no **Default Tint** button |
| O2-R2.2 | Click the swatch and move the colour around in the picker | The ghosted layer follows the colour as it moves |
| O2-R2.3 | Pick a colour and close the picker. Close the sector and open another (or the same) one, ghost a layer | The new colour, and **Default Tint** beside the swatch |
| O2-R2.4 | **Default Tint** | Back to dark red, the button gone; a new sector tab opens with dark red |

**O2-R2 passes** (the owner, 2026-12-02: "works great"). Only the tint changed, so the rest of O2 was not run again. With it, **every step of O2 has passed**.

## A modder's report: copies, metres, proxies

Built 2026-11-29 from a modder's report on `exterior_-6_4_0_2` (screenshots of the tree: a copy's transform as `Bits`, an instanced entry's own transform at zero, its copies far below). Checked by `npm test` (the previews, an entry's range of transforms, roles, hide distances on placements), by REDbridge's probe (hide distances on that sector: 682 proxy meshes, 677 hidden up close) and in Chrome on the editor page over the real REDbridge, both a REDbridge that walks the buffers (0.20.0) and one that does not: R1 to R3 pass there. **Not run:** in VS Code; R4 to R8 need the 3D view. R6 to R8 need REDbridge 0.21.0 (released 2026-11-29; **REDcode: Update REDbridge**).

F5 with **Run REDcode**. Open `base\worlds\03_night_city\_compiled\default\exterior_-6_4_0_2.streamingsector` from Game Assets.

| # | Do | Expected |
|---|---|---|
| R1 | **Tree**; in the search box type `nodeData.Data.2579`, Enter | Above the fields: "26 copies, each with its own place…" with **Show the copies**. Below the fields, first: **26 copies → nodes[251] transforms 1541 to 1566**, one line a copy: `copy 0`, `[1541]`, `at -1299.93, 1212.94, 61.55 m · turn 0, 0, -0.044, 0.999 · scale 1, 1, 1`, **open**. Then the node's and the inner record's sections, as before |
| R2 | **open** on copy 0 | The tree goes to `…Transforms.1541`. Its row and its neighbours' say `at x, y, z m`. The grid shows **transform** as x, y, z in metres with the four turn numbers, and **scale** |
| R3 | In the tree open transform, Position, and click `x` | The row says `-1299.9252 m`. The grid shows **metres** above **Bits** |
| R4 | Back on `nodeData.Data.2579` (**Back**), click **3D** on copy 1's line (or, in 3D, click one of the canopy pieces round -1310, 1210; its id ends `.<number>`) | The 3D view, framed on that copy, in the selection colour; the entry's other copies paler. The list says 1 selected |
| R5 | In the Links row, **Transform <n>**; then back to 3D, pick a copy again and **Show in Tree** | Transform: the tree at that copy's own transform. Show in Tree: the entry, with that copy's line marked in the copies section and scrolled into view |
| R6 | Pick a proxy mesh (By mesh; a `…_mproxy.mesh`, or `plastic_fence_v1.mesh`) | The line under the view ends "· hidden closer than <n> m, farther than <n> m"; its tooltip says what that means |
| R7 | **Streamed** on; fly close to the proxy, then away | Close, the proxy goes; away, it comes back and the detail meshes near it go beyond their own far distance. Off: everything shows |
| R8 | **Overlaps**, Proxies off, search; **Copy Diagnostics** | The first search reads each sector again (a progress line, about a minute and a half). The footprint counts 5 more things than before this change: the proxy meshes with a near distance of 0 |
| R9 | A project's copy of the sector (**Add to Project**), **Tree**, a copy's transform, type a new x in metres, Enter, save, open 3D | The copy stands at the new place. Needs REDbridge 0.20.0 or newer (it walks the buffer); on an older one the field is read-only |
| R10 | **Tree**, `nodeData.Data.2579`: **Show in 3D** above the fields | The 3D view with all 26 copies selected and framed |
| R11 | **Tree**, right-click the row `2579` under nodeData's Data, **Show in 3D** | The 3D view, its first copy picked and framed |
| R12 | **Tree**: `nodeData.Data.2579`, **open** on copy 0, then the arrows in the Tree heading (← and →), then Alt+Left and Alt+Right, then the mouse's back and forward side buttons if it has them | ← goes back to `nodeData.Data.2579`, → forward to `…Transforms.1541`, the tree scrolled to each; hovering an arrow names where it goes; ← is dim at the first selection, → after a new click |
| R13 | **To Tab**, then in that tab's tree `nodeData.Data.2579`, **3D** on a copy | The editor's tab goes to its 3D view on that copy |
| R14 | **Tree**, select `…Transforms.1127.transform` (or any node); click the copy button at the right of the Properties heading; paste into another sector's tree search box, Enter | The status line says Copied and the path; the other tree goes to that path. The button is not shown on the 3D view, on the root, or on a search's results |
| R15 | **To Tab**, select a node in that tree; **Developer: Reload Window**. Then once more with the sector's editor tab not the shown one in its group | Both times the tree tab comes back on its file (after REDbridge starts, a few seconds), at the editor's selection, and still follows the editor. The second time the editor's tab is brought to the front of its own group, the focus left where it was |

R10 to R13 and R4's new route were added 2026-12-04, from the owner's run (below): no way from a copy in the tree to the copy in 3D, and no way back after opening a node. Checked in Chrome the same day, on the editor page over the real REDbridge 0.22.0 with the 3D view stubbed: the links (Show in 3D gave the 26 copies `2579.0` to `2579.25`, a copy's 3D gave `2579.1` and switched to 3D, the menu gave 2579), and ←, →, Alt+Left and Alt+Right between the entry and its copy's transform. **Not run:** in VS Code, the 3D view's look, To Tab (R13), the mouse buttons.

Result, the owner on 2026-12-04 (VS Code, before R10 to R13 were built): **R1, R2, R3 pass.** R2 asked for a way back and forward (R12). R4 stopped: no way found to pick a copy in 3D (R4's route and R10, R11, R13). Then, with them built: **R4 to R9 pass** (the owner, 2026-12-04), with one ask: a copy button for the Properties heading's path (R14, built the same day; checked in Chrome on the editor page over REDbridge 0.22.0: hidden on 3D and the root, shown on `…Transforms.1127.transform`, the path copied in its own case; not run in VS Code). **R10 to R14 pass** (the owner, 2026-12-04), with one finding: the To Tab tree came back empty after a window reload. Fixed the same day (a serializer for the tree tab, which keeps its file's URI in its page state; type check and build only), retest R15: **passes** (the owner, 2026-12-04).

Result, EDGEweb's session by script on 2026-11-29 (a scratch build of main da96b9c in a trial EDGEkit on a scratch profile, REDbridge 0.21.0, R9 in a scratch project): **R1, R2, R3, R5, R6 and R9 as expected; R4, R7 and R8 run, with what is left below.**

- R1: the banner and "26 copies → nodes[251] transforms 1541 to 1566", copy 0 `[1541] at -1299.93, 1212.94, 61.55 m · turn 0, 0, -0.044, 0.999 · scale 1, 1, 1`, to copy 25 `[1566]`. R2: the tree at `…Transforms.1541`, rows "1541 at -1299.93, 1212.94, 61.55 m", the grid x -1299.9252 m, y 1212.9386 m, z 61.5533 m with the turn and scale. R3: "x -1299.9252 m", **metres** above **Bits**.
- R4, **the look is the owner's:** picked `#3242.1` (a canopy entry with 2 copies, the other 20 m below), "1 selected". EDGEweb could not say from the picture which band was the picked copy and which the paler one.
- R5: Transform 3752 put the tree at `…Transforms.3752`; Show in Tree put it at `nodeData.Data.3242` with copy 1's line marked and in view.
- R6: `#502 diner_v1_toms_sign_mproxy.mesh` "· hidden closer than 102 m, farther than 348 m", with the tooltip.
- R7, **the look not judged:** Streamed on, 4,436 of 5,927 copies shown; closer 4,360; away 4,606; far 1,112 (the big shapes, no small detail); off 5,927. The picked proxy was still drawn at the flown-to distance, the camera's distance not known. The **Zoom** + and − did nothing on a scripted click: they move the camera while held, so a click with no hold moves it by a frame at most.
- R8: the first search about 100 s, "114 sectors reach in", the footprint 2,282 of 3,648 things, 0 left out. The count before this change is not on record, so "5 more" was not checked.
- R9: x typed -1290 on `Transforms.1541`, saved; the entry's copy 0 reads "at -1290, 1212.94, 61.55 m", and in 3D a Volume at the new place takes `#2579.0` and one at the old place does not.
- **Found on the way:** the 3D view's search selected far too much for words found inside a cooked node: `tech_canopy_a_underside_ceiling_w1500_l1500_a` selected 2,258 things, `toms_sign_mproxy` 682. REDbridge 0.20.0 and later walk those buffers, so the search hit one inner record and REDcode selected every thing its node places. Fixed 2026-11-30 (not run in VS Code; against the game by script: those two words now give 4 and 1, `plastic_fence_v1` 209): a hit in an inner record selects that record's entries, and a hit among the copies' transforms selects nothing. A number such as `2579` still matches inside other numbers (106 values), as the Tree's search does. Retest RC14-S1: on 3D, search `toms_sign_mproxy`: 1 thing selected.

## Sector overlaps O1

The Overlaps tab matched thing to thing (`docs/design/sector-overlaps.md`, O1, from a modder's report, agreed 2026-11-26).

Checked 2026-11-26:

- **Unit:** `npm test` in `extensions/redcode`, "sector overlaps O1" over a fake bridge: two groups 1 km apart with nothing matched in the gap, a thing above with Z ranges apart, a helper only with Helpers, a proxy only with Proxies, Nearby 5 m, the occluder at the origin under Left out, Area, and Why naming the thing met. 95 passed.
- **Against the game** (`tools/probes/sector-overlaps/o1-check.mjs`, REDbridge 0.19.0): `exterior_-11_11_0_1` lists 27 sectors, not `exterior_-6_6_0_1`, with entry 899 the one thing left out; `exterior_-22_7_0_0` lists 4 (13 to 16 before), `-21_7_0_0` with 3 things (10 before).
- **In Chrome** (the sector view's harness over the real REDbridge, on `exterior_-11_11_0_1`): the same 27; Copy Diagnostics' text names entry 899; a Why line on a layer that was off turned it on and selected both things once it loaded (fixed in the run: it first fired on the opened sector's own load); Area with no box says so; six typed numbers set the Volume and searched once (6 sectors); Camera searched round the point the camera orbits (16 sectors; round the camera itself, first, it was in the air and found none); Helpers on listed 34.

Steps (F5, a sector from Game Assets; the first search after this update reads every sector again, about a minute):

1. Open `exterior_-11_11_0_1`, the Overlaps tab. About 27 sectors are listed, and `exterior_-6_6_0_1` is not among them.
2. Hover the status line: it says how many of this sector's things were tested against how many sectors, and that one thing was left out.
3. Click Copy Diagnostics (the copy icon) and paste: the search, the counts, entry 899 `worldInstancedOccluderNode` under Left out, and each layer's matches with boxes.
4. Click a row: its Why lines open, each thing of that sector beside the opened sector's thing it meets. Hover one for both boxes.
5. Click a Why line on a layer that is Off: the layer turns Shown and, once drawn, both things are selected and framed.
6. Tick **Helpers**: the list grows (about 34). Untick it. Tick **Proxies**: proxies take part. Untick it.
7. Set **Nearby** to 10: more sectors. Back to 0.
8. Click **Area**: with no Volume, it says to draw one, type one or click Camera. Click **Camera**: a 50 m box round the point the view orbits is drawn and searched. Drag its handles: the numbers follow and it searches again once it settles.
9. Type the same six numbers again after clearing the Volume: the same list as step 8.
10. Click **Sector**: the whole sector's list comes back. A layer that was on and is still listed stays on; one no longer listed goes off.
11. Open `exterior_-22_7_0_0`: about 4 sectors, `exterior_-21_7_0_0` with about 3 things.
12. Nothing else changed: Frame All, selection, Volume, materials, coarser levels and a layer turned on work as before.

**Result, EDGEweb's session by script on 2026-11-27** (EDGEkit 1.143.2 trial, the VSIX of main 942e29e, REDbridge 0.19.0, game 2.5 read only; real clicks and keys over CDP): **steps 1 to 7, 9 and 11 as expected; 8, 10 and 12 partly run.**

- 1: `exterior_-11_11_0_1`: "27 sectors reach in" (26 s, the cache mostly warm), `exterior_-6_6_0_1` not listed. 2: "1,215 of this sector's things tested against 3,189 sectors. 1 of this sector's things left out (Copy Diagnostics names them)."
- 3: Copy Diagnostics gave 713 lines, naming #899, a `worldInstancedOccluderNode` placed at 0, 0, 0 whose copies REDbridge does not read. 4: `exterior_-12_11_0_1`'s row opened 21 Why lines, each titled with both things and their boxes. 5: a click on the first turned the layer on and selected the pair, framed.
- 6: Helpers 34, Proxies 36, each back to 27. 7: Nearby 10 m: 49; 0: 27.
- 8: with no Volume, "Area: no box yet"; **Camera** put a 50 m box round the view: 15 sectors. Dragging the box's handles **not run** (not tried by script).
- 9: Volume off cleared the box; the six numbers typed gave the same 15.
- 10: Sector: 27 again. Only the half where a layer no longer listed goes off was seen: "a layer still listed stays on" **not exercised**.
- 11: `exterior_-22_7_0_0`: 4 sectors, `exterior_-21_7_0_0` with 3.
- 12: only what the other steps used (selection, Volume, a layer on, the search) was seen working; Frame All, materials and coarser levels not looked at.

Left to run: step 8's handles, step 10's layer that stays on, step 12's other controls.

**Result, EDGEweb's session by script on 2026-11-28** (the same setup, the VSIX of main 074a51d, `exterior_-11_11_0_1` with 27 sectors reaching in): **steps 8 and 10 as expected; 12 partly, with one finding.**

- 8: after **Camera** (16 sectors, max Y 1523.1), one handle dragged 53 px: the number followed during the drag (1537.4 midway, 1552 at the end), and one search ran after it: 23 sectors. The cursor over the handle read "auto".
- 10, both halves: `exterior_-12_11_0_1` set Shown in the Area list (738 meshes), then **Sector**: 27 again, the layer still Shown. Then `exterior_-12_12_0_1`, which is not in the Sector list, set Shown in Area (853 meshes), then Sector: it went off, the other stayed.
- 12: Frame, Reset, Volume on and off, Materials on ("Materials by REDcode (EDGEmat's renderer), approximate") and off, and a click selecting a layer's mesh all worked. **Found:** **Coarser levels** turned into a disabled "Loading coarser levels…" with "Exporting meshes: 1,943 of 21,021, about 26 min left" (later 40), drawing as it went, the view usable, but it could not be turned off. Fixed 2026-11-29 (not run): the button stays clickable while it loads, and a click stops it (the host's newer load already cancels the older one's exports and unloads the coarser sectors). Retest O1-R1: turn on Coarser levels, click it again after a few meshes: the coarser sectors go and the export stops. Coarser levels to the end not run.
- **The origin rule dropped (2026-12-05, from EDGEweb's question for REDbridge #25):** `redcode.minBridgeVersion` is now 0.23.0, and an instanced node at 0, 0, 0 with no copies read is no longer left out. REDbridge 0.21.0 and later read an occluder's copies. Checked by `npm test` (101; the O1 case now has an occluder whose node sits at the origin with its box over its copies, and nothing left out) and `o1-check.mjs` on REDbridge 0.23.0: `exterior_-11_11_0_1` lists 30 sectors (39 with Helpers), 0 things left out, no `exterior_-6_6_0_1`. Steps 1 to 3 above now read about 30, with no thing left out and no Left out section in Copy Diagnostics. The 27 above was on REDbridge 0.19.0, before hide distances.

| Retest | Do | Expected |
|---|---|---|
| O1-R2 | REDbridge 0.23.0; `exterior_-11_11_0_1`, Overlaps; hover the status line; Copy Diagnostics; then **Helpers** on | About 30 sectors, no `exterior_-6_6_0_1`. The status line says nothing about things left out, and Copy Diagnostics has no "Left out in this sector". With Helpers: about 39, still no `exterior_-6_6_0_1` |
| O1-R3 | Optional: `redcode.bridgePath` set to REDbridge 0.22.0 or older, **Restart REDbridge** | REDcode says REDbridge is older than it needs and offers **Update REDbridge**. Set the path back after |

**O1-R2 and O1-R3 by script, night of 2026-12-05** (EDGEweb's session, 6cfae3e, REDbridge 0.23.0): **both as expected.**
- **O1-R2:**
  - "30 sectors reach in". The hover read "1,216 of this sector's things tested against 3,189 sectors.", with nothing about things left out, and `exterior_-6_6_0_1` was not listed.
  - Copy Diagnostics gave 749 lines, "Layers: 30" and "0 left out", with no Left out section.
  - With Helpers on: 39 sectors (1,227 things): Neighbours 5, Other levels 20, Interiors 9, Global 5. Still no `exterior_-6_6_0_1`.
- **O1-R3,** on REDbridge 0.21.0: "REDcode: REDbridge 0.21.0 is older than this extension needs (0.23.0)." with Update REDbridge and Show log (not pressed). The status bar read "REDcode: bridge is out of date".

- O1-R1, EDGEweb by script on 2026-11-29 (main da96b9c): **as expected.** While it exported (1,881 of 14,058, about 49 min left) a click stopped it: the copies fell from 29,612 to 7,582 and the progress went back to the layer's own. **Different:** the button kept the label "Coarser levels" while loading. The likely cause, not confirmed: an older load, ended by the newer one, said it was done and the page took that for the newer. Changed 2026-11-30 (not run): only the newest load says so. Coarser levels to the end: still not run.

**Coarser levels to the end, EDGEweb by script, night of 2026-12-05** (6cfae3e, REDbridge 0.23.0, `exterior_-11_11_0_1`): **did not reach the end;** stopped after 141 minutes at 19,763 of 21,021. What could be checked on the way was as expected. Most of the earlier nights' cache was gone (about 3,260 meshes from it), and two other editors ran beside it for the first hour.
- Open: "370 meshes, 3,154 of 3,154 copies shown, 201 markers".
- Load: the button read "Loading coarser levels…" and stayed clickable. The bar went "Reading sectors: 10 of 162", then "Exporting meshes: n of 21,021, about X min left". The view answered throughout (a frame in 17 ms at first, about 300 ms at the end) and picks took 5 to 8 s.
  - Progress: 8,614 at 14 min, 11,977 at 32, 14,904 at 56, 17,202 at 90, 19,763 at 141, about 40 a minute by then.
  - **The estimate was wrong:** "about 54 min left" at 26 min, "about 16 min left" at 141.
- Mid-load at 141 min: 132,686 copies (12,045 meshes), and the markers stayed the opened sector's 201. Picks away from the centre read "(a coarser sector's)". The counts' hover listed 141 sectors, the opened one first.
- A click stopped it within 3 s and the view went back to the opened sector's counts, with a pick reading no note.
- A second load drew the cached part fast (19,647 after 37 s, 132,139 copies), then went on at the slow rate (19,950 after 8 min) and was stopped.

**Rerun, EDGEweb by script, early 2026-12-06** (the same build, on the warm cache, nothing else running): **reached the end, all five steps as expected, one thing found.**
- The export went on from 19,789 at about 35 meshes a minute and ended 37.7 min after the click, with no toast.
- End: the bar went by itself. The button read "Coarser levels", lit, with "13,204 meshes, 135,052 of 135,052 copies shown, 201 markers". Far picks read "exterior_-1_0_0_6.streamingsector#47 (a coarser sector's)", and the hover listed 155 sectors.
- A click took it back within 2 s.
- A second load drew everything in 43 s, then counted "20,812 of 21,021" through the last 209 for six more minutes, with nothing new drawn.

**Looked into (2026-12-06, `tools/probes/sector-view/coarser-rate.mjs` and `archive-dir-cost.mjs`):**
- The queue is 13,216 different meshes. The bar's 21,021 counts a mesh once per sector that draws it, but each mesh exports only once.
- On a fresh REDbridge outside VS Code, a sample of 40 spread over the queue exported in 15 to 110 ms each, the last tenth included. So the late meshes are not heavy.
- The whole queue in order on one fresh REDbridge outside VS Code slowed the same way: 1,709 a minute over the first 500, 824 by 1,000, 240 by 3,000, 78 by 7,000. So neither the page nor VS Code is the cause.
- **The cause:** each mesh was extracted into the cache's archive folder and exported with that folder as WolvenKit's archive folder. WolvenKit reads that folder in full whenever it has changed, and it gained a file before every export. From a folder of 7,289 meshes a first export took 3.7 s; the same mesh alone in a folder took 8 ms. With that fixed, a load still slowed after about 7,500 (to about 250 a minute): the raw folder the `.glb` files go to does the same, 0.6 s an export into one of 5,600 against 9 ms into an empty one.
- **The 209:** only 8 meshes give no .glb: seven editor occluder planes and boxes under `engine\meshes\editor` and `base\weapons\weapon_placeholder.mesh`. They are in nearly every sector, and a failed export was tried again for each sector, every load, each paying the folder read.
- **Fixed (not run in VS Code):**
  - Each mesh is exported from a folder holding only it into a folder of its own, and the `.glb` is then moved into the cache. `texturedGlb` does the same.
  - A mesh that fails is tried once a load.
  - The estimate takes the pace of the last 50 exports and counts only the meshes still to export.
- **Measured with the fix,** outside VS Code (`coarser-rate.mjs exterior_-11_11_0_1 loader`, the package's own loader, REDbridge 0.23.0, an empty cache):
  - The whole load took 274 s, against more than 141 minutes.
  - A second load on the same cache took 13 s, against 7.1 minutes.
  - Eight meshes gave no `.glb` (the editor's occluder planes and `weapon_placeholder`), each tried once, and no stage folder was left behind.
- **Not changed:** REDcode's own single-file exports (`src/exportCache.ts`: the mesh, animation and audio views). They use the same growing folders but export one file per view, so a modder who has opened thousands of files may wait a second or more per view. To measure before changing, since an animation export may need other files from that folder.

| Retest | Do | Expected |
|---|---|---|
| O1-R4 | With an empty sector cache (or a new one), `exterior_-11_11_0_1` on 3D, **Coarser levels** to the end; then off and on again | The first load takes a few minutes (about 5 outside VS Code; the view's own drawing may add some). The time left falls steadily and never rises for long. The second load takes under a minute, the bar ends at its total, and there is no stretch of counting with nothing drawn. The end state as before: about 13,200 meshes, 201 markers |

**O1-R4, EDGEweb by script, early 2026-12-06** (5750b13, REDbridge 0.23.0, the profile's mesh cache moved aside): **as expected in shape, three things different.**
- **First load:** 613 s, against more than 141 minutes before. The time left fell overall, with small rises: 7 min at the start, 2 min after about 6 minutes, 25 s near the end.
- **End:** the button lit, "13,194 meshes, 134,998 of 134,998 copies shown, 201 markers". Off went back to the opened sector within 2 s.
- **Second load:** 65 s (78 s in a fresh window), ending as the last meshes were drawn.
- **Different:**
  1. The second load took over a minute. The bar read "Reading sectors: 161 of 162" for the 45 s in which the meshes were drawn.
  2. The end state has 10 meshes and 54 copies fewer than the night before (13,204 and 135,052).
  3. The bar counted "n of 21,021", not the different meshes.
- **Looked into (2026-12-06):**
  1. The loader said no progress for meshes it found in the cache, so a warm load showed the last "Reading sectors" while the page drew. The time is the page's: it parses about 13,000 `.glb` files. Outside VS Code, without a page, the same warm load hands everything over in 30 s.
  2. The loader hands over 13,208 different meshes and 135,066 copies on this sector, skipping only the eight meshes that give no `.glb`. The meshes exported alone are the same byte for byte as exported from the full archive folder (30 of 30, the smallest and a spread). So the new way exports the same, and the 10 are not lost by it. The likely cause is the night before's cache, built up over many runs, holding `.glb` files from older builds. Asked of EDGEweb: the `.glb` files in the old cache that are not in the new.
  3. Fixed with 1.
- **Fixed (not run in VS Code):** the bar counts different meshes ("of 13,2xx"), and says **Drawing meshes from the cache: n of m** for the cached ones, at most ten times a second.

| Retest | Do | Expected |
|---|---|---|
| O1-R5 | With the cache warm, **Coarser levels** on `exterior_-11_11_0_1` | After "Reading sectors", the bar reads "Drawing meshes from the cache: n of 13,2xx" and counts up as the meshes appear, then goes. With an empty cache, "Exporting meshes: n of 13,2xx" |

**The 10 meshes fewer, found (2026-12-06):**
- EDGEweb's diff of the old and the new cache: ten world meshes only in the old one. They are two spaceport proxies under `base\prefabs\…\proxy_for_base\spaceport` and eight under `sectors\_external\proxy\<n>\`, 4 to 250 KB each.
- My empty-cache runs outside VS Code exported all ten, the same size as EDGEweb's old files.
- A probe (scratch `long-paths.mjs`) exported five of them under cache roots of several lengths:

  | Cache root | Old way | Stage folders inside the cache |
  |---|---|---|
  | 60 characters | 5 of 5 | 5 of 5 |
  | 84 characters | 5 of 5 | 0 of 5 |
  | 100 or 108 characters | 0 of 5 | 0 of 5 |

- **The cause:** WolvenKit writes no `.glb` when a path comes near Windows' old 260-character limit. The stage folders added 13 characters to every path, which pushed EDGEweb's over. On this PC, whose VS Code cache root is 108 characters, these meshes never drew even before.
- **Fixed (not run in VS Code):**
  - The export now runs in a short folder under the system's temp folder, with the mesh extracted there.
  - What it writes is copied into the cache (Node has no such limit, and a copy works across drives).
  - A mesh's material names are read by opening it from the game's archives by its game path, not from the cache's copy.
- **Measured with the fix,** outside VS Code, with the cache at the same depth as VS Code's (`…\globalStorage\edgemodders.redcode-cyberpunk\mesh\world\…`):
  - A cold load took 509 s, and all ten were exported.
  - A warm one took 14 s and handed over 13,208 different meshes and 135,066 copies. Only the eight meshes that give no `.glb` were skipped.
  - No stage folder was left behind.
- **O1-R6:** with an empty cache, Coarser levels to the end. Expected: the end state shows the ten again, about 13,204 meshes and 135,052 copies as on 2026-12-05.

**O1-R5 and O1-R6, EDGEweb by script, night of 2026-12-06** (39a410b in a scratch build, REDbridge 0.23.0, `exterior_-11_11_0_1`): **both as expected, but for the bar's total.**
- **O1-R6 (empty cache):**
  - 589 s from the click to the end (613 s the night before).
  - The bar read "Reading sectors: n of 162" for about a minute. Then it read "Exporting meshes: n of 13,041, about N min left". The estimate began at about 10 min, stayed between 2 and 6, and counted down to "about 7 s left".
  - The end: "13,208 meshes, 135,066 of 135,066 copies shown, 201 markers", the button lit, no toasts.
  - All ten meshes from the diff are back, each the same size as in the old cache. The cache holds 13,208 `.glb` files, with no stage folder left behind.
  - The view kept answering: a frame took 4 ms at the start and about 250 ms near the end.
- **O1-R5 (warm cache, a fresh window):**
  - 87 s.
  - "Reading sectors: n of 162" for about 55 s, then "Drawing meshes from the cache: n of 13,041" counting up for about 30 s, then gone.
  - The same end state. No "Exporting meshes", and no counting after the drawing.
- **The total, 13,041 against the end's 13,208, is right** (from the code, not counted): the bar counts the meshes the Coarser levels load hands over. The opened sector's own meshes were drawn before the load and are skipped by it, and 167 of them are in no other sector. The end's count is every different mesh in the view, the opened sector's included. My measure outside VS Code loaded the opened sector in the same run, hence 13,208 there. The step's "13,2xx" was wrong, not the bar.

**Coarser levels to the end passes** (EDGEweb by script, O1-R4 to O1-R6; nothing in it needs the owner's eye). That was the last open part of O1's step 12.

## Sector search

Released in 0.10.17 (the CHANGELOG's "Search a sector to select what it finds"), built after the sector tests, and on no test until now (found 2026-11-26 from the wiki's list of what is not yet tested). F5, `exterior_-22_7_0_0.streamingsector` from Game Assets on 3D.

| # | Do | Expected |
|---|---|---|
| SR1 | Click one thing, then type `soda` in the search box at the bottom and press Enter | The soda cans are selected (the Selections list fills); the status line says "K things selected (by class, mesh or value); N matches in the file's values, which the same search in Tree lists" (the wording since d21b9a6) |
| SR2 | Type a class instead, such as `worldEntityNode`, Enter; then `catwalk` | 5 things (the entities); then 18 (the catwalks, cooked meshes); the status line follows. A word that finds nothing says "nothing in the view matches" |
| SR3 | Clear the box (Esc) | The status line clears; the selection stays |
| SR4 | The Selections list's **Back** icon | The selection before the search: the one thing from SR1 |
| SR5 | Open a mesh (any `.mesh` on 3D) and search a word from its appearances | The matches show in Tree, as before 0.10.17 |

Result, EDGEweb's session by script on 2026-11-26 (EDGEkit trial, REDcode at 986d45b, REDbridge 0.19.0, game 2.5 read only, opened from Search game files on 3D: 105 meshes, 8,986 copies, 202 markers): **SR1, SR3 and SR4 as expected; SR2 different; SR5 not run.**

- **SR1:** one thing clicked (a catwalk railing, #417.1); `soda`: "12 matches: 4 things selected", the four soda cans.
- **SR3:** Esc emptied the box and the status line; the cans stayed selected. The × was not tried.
- **SR4:** Back went to the one thing clicked before. The searches between them that changed nothing added no step, as meant.
- **SR2, found:** `worldStaticDecalNode` gave "0 matches", and so did `worldMeshNode`, `worldEntityNode` and `catwalk`, though a catwalk was in the view; `decal` and `StaticDecal` gave 4 things.
  - The class name in the step was wrong: this sector's decals are `worldCookedStaticDecalNode`.
  - The real fault: REDbridge's `cr2w.search` reads values and property names, never a class. It also does not reach a cooked or instanced node's mesh path, so only 16 of the sector's 105 meshes were findable.
  - Fixed 2026-11-27: the search also selects every thing whose class, mesh or resource holds the words, as `sector.nodes` reads them. Checked against the game through redcode-mcp's `sector_nodes`: `catwalk` 18 things, `worldEntityNode` 5, `decal` 4. SR2 above is rewritten for it.

Result, EDGEweb's session by script on 2026-11-27 (EDGEkit 1.143.2 trial, the VSIX of main 942e29e, REDbridge 0.19.0, game 2.5 read only, `exterior_-22_7_0_0` on 3D): **SR1 to SR5 as expected.**

- SR1: one thing clicked; `soda`: "4 things selected (by class, mesh or value); 12 matches in the file's values, which the same search in Tree lists", the four cans.
- SR2: `worldEntityNode` 5 things; `catwalk` 18; `decal` 4; `zzzqqq` "nothing in the view matches (by class, mesh or value)", the selection kept.
- SR3: Esc emptied the box and the line; the selection stayed. No × was found beside the box: the step's "its ×" is wrong, Esc is the way.
- SR4: Back went back one search at a time, to the thing clicked first. SR5: `soda_can_a.mesh`, `open`: "1 match", the view went to Tree.

## The tree in its own tab

The owner, 2026-11-26, from a modder's idea of the tree in the bottom panel. Two ways out of the editor: **To Tab** (an editor tab, which can go beside or below the 3D view or into its own window) and the **Sector** view in the bottom panel (an editor tab cannot go there: the panel holds views only; titled "REDcode Tree" until the owner renamed it after the test). Both are the editor's page in a tree mode (`data-mode="tree"` in `media/cr2w/editor.js`), one more page on the open file (`openTreeTab` and a second `Cr2wPropertiesView` in `src/cr2wEditor.ts`). Design: `docs/design/sector-view.md`, part 4.

Checked 2026-11-26 in Chrome with a live harness (the page in tree mode over REDbridge 0.19.0 on `exterior_-22_7_0_0`): it opens on the editor's selection and reveals it, without sending it back; a click sends one selection; a selection from another page moves the tree and sends nothing back.

Steps (F5, a sector such as `exterior_-22_7_0_0` from Game Assets):

1. The sector opens on 3D. Click **Tree**: a **To Tab** button shows beside it. It shows on a mesh's and a localization table's tree too, and not on a file with no view of its own (an `.ent`).
2. Click **To Tab**: the tree opens in a tab beside, titled `<sector> · Tree`, at the entry selected; the editor goes back to 3D. To Tab again shows the same tab.
3. Pick a thing in 3D: the tab's tree goes to its node data entry.
4. Click another entry in the tab's tree: the 3D view selects that thing and frames it. Open fields inside it: the 3D view stays put.
5. Click a `nodes.<n>` row in the tab: the 3D view selects every entry that places that node.
6. Drag the tab below the 3D view, then right-click its tab, **Move into New Window**: it keeps working there.
7. Edit a value in the tab's grid: the editor shows it as unsaved, and Ctrl+S in the editor saves it.
8. Close the sector's editor: the tree tab closes with it.
9. The bottom panel has a **Sector** tab while a CR2W file is open, and none when no CR2W file is open. It shows the tree of the file in the active editor and follows the 3D view like the tab. Drag it next to Output or Terminal, or into a sidebar.

Not built: undo from the tree tab (Ctrl+Z there does nothing; undo in the editor), and the tree tab surviving a window reload.

**Result (owner, 2026-11-26, F5 on main 14c3030):** passed ("looks good"; the owner did not list the steps run). The change it raised: the bottom panel's tab renamed from "REDcode Tree" to "Sector".

## Body deformation graph (probe)

The owner, 2026-11-26: lumps at the shoulder and upper chest of the base male body with the arms crossed. Cause: the body is skinned to `man_base_deformations.rig` (181 bones: the rig's 71 and 110 muscle and twist helpers), which the game moves every frame with `man_base_deformations.animgraph`; REDcode did not run it. A first fix (the helpers' weights handed to their parents) was taken out unshipped: a helper at its rest place deforms exactly as its parent, so it changed nothing (checked in Chrome).

Built as a probe, not shipped (the host passes no graph yet): `webview/deformGraph.ts` runs the graph's 417 nodes (twist, point, orient and aim constraints, Bézier curves, set-transform copies, translation limits, distance-driven bulges; the 7 extenders add 280 in-between transforms) on the body after the clip, with a **Muscles** switch to compare. The export turns every bone's frame from the game's Z-up to glTF's Y-up, (x, y, z) to (x, z, -y), and the graph's local data is turned the same way.

Checked by scratch scripts (the graph and rig through REDbridge's `cr2w.toJson`; scratch only, game data) and in Chrome on a harness wearing the cached base body:

- In the export's own pose (where a right evaluator leaves every helper in place): helpers within 1.7 cm, median 1.7 mm and 0.11°. Two readings fixed on the way: a bulge sets the channels it lists (PosX to PosZ, RotX to RotZ in degrees, ScaleX to ScaleZ) in its output parent's frame, at its offset plus the change (read as PosX only, it threw the elbow helpers 8 to 12 m and drew spikes); a curve is a Bézier with its middle as the control (through the middle point: 3.8 cm, median 5.2 mm).
- Left: four right-hand knuckle helpers half a turn from the export (only the right side has an aim after a 180° set-transform offset); creases at the armpits with the arms crossed. The engine's conventions (the aim's up, the bulges' smoothing and delay, what a turn channel starts from) are unverified: the next step is the game's own numbers, an NPC's helper bones read while a clip plays. Not possible in REDnode today (its session checked game 2.5's RTTI and the RED4ext SDK: scripts cannot read bones, and the live pose sits in unmapped bytes); requested as `world.bones` in https://github.com/Edgemodders/REDnode/issues/62 (local transforms of all 181 bones, the LOD seen, the clip and time). Built the same day in REDnode 0.76.0 (6babce9), not yet deployed or tried in the game: MCP `world_bones { id, components?, bones?, space: "local"|"model"|"both" }`, read-only, every animated component of the entity (on a person, `root` on man_base.rig and `deformations` on man_base_deformations.rig), each bone with its parent and pose part, model space from the game's own read; its Bones test app spawns a paramedic in `generic__stand_ground_arms_crossed__stand_around__02.workspot` and saves `bones-<n>.json` with the seconds since the workspot started (approximate: not the clip's own time). Unverified there: whether the deformations component holds all 110 helpers, and its LOD fields. Next, once the owner deploys it: read three or four samples, play the same clip in REDcode at those times, compare helper by helper. **0.76.0 read the rigs' bind pose (the A-pose), not the live one** (found in REDnode's first run: every read the same, even 30 m away); 0.76.1 (c8f1825) reads the live pose, model space in meta rig order (512 bones on a person: 71 body, 344 face, 181 deformations, none missing), each bone's rig by index; samples wait for it. The comparison is `tools/probes/bodies/compare-bones.mjs` (the game's pose of the 71 body bones into REDcode's evaluator, its helpers against the game's, by node kind), with `deform-graph.mjs` for the graph; checked on a stand-in reading of the export pose (median 1.7 mm, worst 1.7 cm, as above).

**Against the game (2026-11-26, REDnode 0.76.1, the Bones test app's reads 1 to 4 at 1.5 m: a male trauma team paramedic in `generic__stand_ground_arms_crossed__stand_around__02.workspot`, 5 to 7 s in):** the game's pose of the 71 body bones into REDcode's evaluator, its 116 helpers against the game's. Median **1.6 mm**, turn median **0.01°**, the same in all four reads. Exact: the 16 twist helpers. Within 2 mm: the curves (Bézier confirmed), point constraints and set-transform copies; the aims a median 1 to 3 mm. The four right knuckle helpers half a turn off the export match the game, so that was the export's pose, not the evaluator. Left, all on the bulges (`SimpleBounce`, 30 helpers, median 4 to 5 mm, worst 3 cm) and an aim after one (`r_wrist_C_mscl_JNT`, 4.3 cm): the elbows' bulges go the same way as the game's but about 2.5 times less (the game's fits the points' whole distance, not its change from the reference pose); the thumbs' and wrists' go the other way. Not settled: the bulges measure between the graph's own in-between points, which the game's reading does not have, so their rule cannot be read off. The diagnostic: `BOUNCE=1 node tools/probes/bodies/compare-bones.mjs <reading>`. Left out (`NOBOUNCE=1`), the bulges give a median of 1.0 mm but the elbows 6 cm and 40° to 48° off, so they stay in.

**Wired in (the owner chose it, 2026-11-26):** `src/deformGraphData.ts` reads a base body's deformations rig and graph through REDbridge, cuts them down and keeps them in the cache (174 KB; the first read about 7 s, Node's default memory is enough; the same nodes as the probe script's), and the animation view runs it with **Muscles** on. Only the base male and female bodies so far (an entity passed by `openAnimation` has none yet). In Chrome on the harness before the game's numbers, creases at the armpits still showed with the arms crossed; the owner judges the look in REDcode.

Steps (F5, a clip on `man_base.rig`, such as AnimProbeD's `man_stands_relaxed_crosses.anims`):

1. Open it. The first time, the body takes about 7 s longer (the graph read once; the Output channel says so); after, as before.
2. **Muscles** shows beside Body and Bones, on.
3. Stop at a moment with the arms crossed and look at the shoulders, armpits and chest; turn Muscles off and on to compare. Expected: on, the shoulder and chest no longer fold as in the owner's picture; the elbows bulge a little.
4. Play it: the helpers follow with no jumps or spikes.
5. A clip on `woman_base.rig`: the same, with her graph.

**Result (owner, 2026-11-26, F5 on main a3d5111):** steps 1 to 5 pass: "It looks a lot better", everything fine.

**Result:** probe, not a hand test.

## When REDbridge stops (RS1 to RS3)

Built 2026-12-03, from EDGEweb's script run of the night. Opening the made clip `woman_shadow_boxes_in.anims` on a fresh profile killed REDbridge 0.21.0 with a stack overflow: it was reading the woman's deformation graph, about 100 MB of JSON (https://github.com/Edgemodders/REDbridge/issues/28). The view then stayed on "Exporting the animations…" and searches went unanswered, with nothing said.

Now:
- REDcode ends a REDbridge that prints `Stack overflow.`, `Fatal error.` or `Process terminated.`.
- It starts REDbridge again by itself, once a minute at most, with a warning.
- A deformation graph whose read stopped REDbridge leaves a marker beside its cache entry and is skipped afterwards, so the body is drawn without it.

Type check and build only.

| Step | Do | Expected |
|---|---|---|
| RS1 | With REDbridge 0.21.0 or 0.22.0, a fresh profile (or the `mesh\deform` cache cleared), open a made clip on `woman_base.rig` | If REDbridge overflows: within a few seconds a warning "REDbridge crashed ("Stack overflow.") and was started again", the view says its export failed if an export was running, and Search game files answers again |
| RS2 | Open the same clip again | The body draws (without its muscle helpers' graph). The output says "no deformation graph … skipped: reading … stopped REDbridge before" |
| RS3 | On REDbridge 0.19.0, or one with #28 fixed, clear the marker and open it | The graph is read and cached, and nothing stops |

**Run by script, 2026-12-03** (EDGEweb's session: a scratch build at 9e7b593, REDbridge 0.21.0, a fresh copy of AnimProbeF). Nothing was marked passed.
- **The overflow did not happen in three tries:**
  - with only `mesh\deform` cleared;
  - with the whole mesh cache cleared and the editor restarted;
  - with the man's clip opened before the woman's, as the night before.
- **The result:** both graphs were read and cached every time, and no marker was left. So RS1's crash and RS2 could not be observed. The overflow is intermittent: the night it happened, REDbridge had been up about five minutes and had already exported a 13-clip synced set with root motion.
- **The restart half was seen** when REDbridge was ended by hand (not the overflow path):
  - "REDbridge stopped by itself: starting it again", and the warning with Show log;
  - REDbridge answered again 4.4 s later, and Search game files worked.
- **A fourth try in the night's exact order** (905592f, REDbridge started fresh, caches cleared): the synced q001 set, its root-motion export, the man's clip, then the woman's. No overflow, and both graphs cached. That makes four tries without it, so it stops here: the fix is REDbridge #28's.

**Run by script, night of 2026-12-04** (EDGEweb's session, c403e56, a fresh copy of AnimProbeD, no game). Nothing was marked passed.
- **RS3 on the fixed REDbridge** (a fresh build of REDbridge main 39b2d4b, which still reports 0.22.0): **passes.** With the woman's cache entry moved aside before each open, `woman_shadow_boxes_in.anims` drew and the graph was cached again (178,639 bytes) in about 3 s, nine times in a row. One REDbridge process throughout: no stop, no warning, no marker.
- **RS3 as written**, with the marker: "no deformation graph … skipped: reading woman_base_deformations.animgraph stopped REDbridge before (delete … .reading to try again)". With the marker cleared, the graph was read and cached, and nothing stopped. **Passes.**
- **RS1 on 0.21.0:** the overflow happened on the third read after a fresh start. The output had "Stack overflow." and "REDbridge stopped by itself: starting it again". About 4 s later the warning came, the marker was left, and Search game files answered again (`woman_base.rig` found). It **passes, with two differences:**
  - The view did not say its export failed. The clip had already been exported, so the body drew without its graph. The step's wording assumed an export still running; it now says "if an export was running".
  - The warning said "exit code null". REDcode ends a REDbridge that prints its last words, so there is no exit code. Fixed: REDcode keeps those words and the warning names them: "REDbridge crashed ("Stack overflow.") and was started again".
- **RS2:** reopened, the tab drew, and the output had the "skipped … stopped REDbridge before" line. **Passes.** With the marker cleared, 0.21.0 read the graph fine on the next try: the overflow is still intermittent.
- **Seen:** a REDbridge folder that had lost files (a scratch build) brought "the bridge needs the .NET 10 runtime, which is not installed". REDbridge's exit code was 3762504530, which is 0xE0434352, .NET's own unhandled exception: the runtime had run. Fixed: for that exit code, REDcode says REDbridge's files may be missing or broken and offers **Install REDbridge**.

The fixes passed the type check, build, unit checks (100) and the MCP build. Retest, editor only:

| Step | Do | Expected |
|---|---|---|
| RS-R1 | As RS1 on 0.21.0, until the overflow happens | The warning: "REDcode: REDbridge crashed ("Stack overflow.") and was started again. What it was doing did not finish." The log line ends `after "Stack overflow."` |
| RS-R2 | Optional: `redcode.bridgePath` set to a copy of REDbridge's folder with `StreamJsonRpc.dll` deleted, then **Restart REDbridge** | "REDcode: REDbridge failed with a .NET error. Its files may be missing or broken: install it again.", with **Install REDbridge** and **Show log**; no word of .NET 10 missing. Set `redcode.bridgePath` back after |

**RS-R1 and RS-R2 by script, night of 2026-12-04** (EDGEweb's session, ed742be): **both pass.**
- RS-R1 on 0.21.0: the overflow came on the third read after a fresh start. The warning read exactly "REDcode: REDbridge crashed ("Stack overflow.") and was started again. What it was doing did not finish.", with Show log. The log said `Bridge exited with code null, signal SIGKILL, after "Stack overflow.".` and then REDbridge started again.
- RS-R2: the error read as written, with Install REDbridge and Show log, and no word of .NET 10 anywhere. The log had REDcode's line and the FileNotFoundException for StreamJsonRpc. The same happened at start and after Restart REDbridge.
- **Found:** beside it came "the bridge stopped (exit code 3762504530)" and, at the first start only, "REDbridge stopped … and was started again". A broken install raised two or three messages. Fixed (not run again): when REDbridge fails with that .NET error before it ever answered, REDcode does not start it again by itself and shows only the one message, at each start and each Restart REDbridge. A crash after REDbridge has answered is restarted as before.
- By a slip, the first try ran on the fixed build (39b2d4b): 12 more clean reads, so 21 in all that night with no stop.

| Step | Retest | Expected |
|---|---|---|
| RS-R3 | RS-R2 again | Only the one error message, at start and again after **Restart REDbridge**; no "stopped (exit code …)" warning beside it. The status bar says the bridge failed to start |

**RS-R3 by script, night of 2026-12-05** (EDGEweb's session, 6cfae3e, a copy of REDbridge 0.23.0's folder without StreamJsonRpc.dll): **as expected, but for the status bar's wording.**
- At start there was one error: "REDcode: REDbridge failed with a .NET error. Its files may be missing or broken: install it again.", with Install REDbridge and Show log.
- After Restart REDbridge, the same single message. There was no "stopped (exit code …)" and no "started again".
- **Different:** the status bar read "REDcode: bridge error", with the tooltip "Error: Pending response rejected since connection got disposed". The failed `bridge.info` call overwrote the exit handler's "failed to start".
- Fixed 2026-12-06 (type check, build and unit checks only): once REDbridge has exited, that rejection only goes to the log. Retest RS-R4: as RS-R3; the status bar says "REDcode: bridge failed to start", with the .NET error in its tooltip.

**RS-R4 by script, night of 2026-12-05** (EDGEweb's session, d015367, the same broken copy of 0.23.0): **passes.** At start, and again after Restart REDbridge:
- one error with Install REDbridge and Show log;
- the status bar "REDcode: bridge failed to start", its tooltip naming the .NET error and "Install it again, or rebuild it";
- no "stopped (exit code …)" and no "started again".

That completes RS1 to RS3 and their retests.

## Never run

Three were run by EDGEweb's script on the night of 2026-12-05 (6cfae3e, REDbridge 0.23.0, a trial profile) and moved to the table after this one. Nothing was marked passed.

| Test | Why |
|---|---|
| New File's files read by the game | An atlas from New File drawn by an ink widget, or its material instance on a mesh, in the game. Needs a small test mod; it was step 14 of the New File test, optional, and not run |
| The .NET runtime prompt | Needs a machine without .NET 10 |
| A custom sound from a REDmod pack, or a sound override, in game | Not tried in the game |
| Blender's "not found" message, with no Blender anywhere | Needs a machine with no Blender |

| Test | Run by script, night of 2026-12-05 |
|---|---|
| Blender found by the search into an empty `redcode.blenderPath` | **As expected.** The setting was removed from the trial profile, then **Edit in Blender** on `railing_e.mesh` in a scratch project. The log read "Blender found at L:\SteamLibrary\steamapps\common\Blender\blender.exe; redcode.blenderPath is set to it.", the setting was written to User settings, and Blender 5.3.0 opened on `railing_e.blend`. That PC has no Blender Foundation folder, so the Steam path was the find |
| Open in EDGEwave with EDGEwave from a store | **As expected,** with a vsix built from EDGEwave's v0.3.0 tag and installed into the trial, not a store download. Without EDGEwave: "Open in EDGEwave needs EDGEwave, …" with **Install EDGEwave** (not pressed). With it, on `judy_q307_f_2e6b759be83bc000.wem`: the tab `judy_q307_f_2e6b759be83bc000.edgewave`, track 1 that `.wem`, 0:04.095 |
| A new mesh from a template with a different submesh count | **As expected.** `railing_e.glb` (3 submeshes) was copied to `source\raw\probea\new_rail.glb`, then **Import from Raw**, **Choose a Template...**, and `poor_fast_food_signage_i_coffee_cup_mproxy.mesh` (1 chunk material). The log read "mesh: 3 submesh(es), new from …coffee_cup_mproxy.mesh; GLB materials Default [0,1,2]; appearances 1" and "default: 1 chunk material(s) for 3 submesh(es), now [lambert1, lambert1, lambert1]". It renders with 3 submeshes and 310 triangles |

## Lip Sync

The Lip Sync editor ([Lip Sync](design/lipsync.html), research in [Made lip sync](research/lipsync.html)), moved from EDGEfab on 2026-11-22 and wired into REDcode as L1 on 2026-11-24. The first test below is REDcode's own. The six after it are EDGEfab's, moved here with every run: their steps now name REDcode's commands and paths, and their dated results stand as they were written, so a result may name EDGEfab's commands of the day. Nothing here is a test of a released build.

### Lip Sync L1: the editor in REDcode

Needs the game (2.5), REDbridge 0.16.0 or later, and for step 9 EDGEwave 0.3.0 or later with an ElevenLabs key.

Without VS Code:

1. `npm run build --workspace extensions/redcode` and `npm run build --workspace packages/lipsync-core`, then in `packages/lipsync-core`: `node scripts/check-lines.mjs`, `node scripts/check-face.mjs`, `node scripts/check-speech.mjs`. They find REDbridge and the game as the MCP server does (`REDBRIDGE_EXE` and `REDCODE_GAME_PATH`, else VS Code's settings). **Expected:** every line `ok`, then `ok`, three times.
2. The MCP server (`npm run mcp:build`), through an MCP client: `lipsync_lines` with `find: "judy"`, then with `character: "angelica_whelan", scene: "mq306_04b"`; `lipsync_line` on its first line with `tracks: ["jaw_mid_openLipsyncPoseOutput"]`; `lipsync_make` with six letters' timings, and with nothing. **Expected:** judy; 9 lines, the first "There you are."; 99 moving tracks, the jaw with its keys; three mouth shapes and their tracks; a refusal in plain words.

In VS Code (F5 with **Run REDcode**, or **Run REDcode and EDGEwave (no other extensions)** for step 9, with the clone at `../EDGEwave`):

3. Command Palette: **REDcode: Open Lip Sync**. **Expected:** a pick list of characters, the ones with the most scenes first (V, Johnny, Panam), with a filter. Pick Judy. A **Lip Sync: Judy** tab opens with her scenes and lines on the left.
4. Pick a line. **Expected:** the words, the voice as a waveform, the curves in lanes (jaw, lips, tongue, brows, eyes) and, within a few seconds, Judy's own head in place of the mouth sketch. **Play** (or Space) plays the voice with the marker over the curves and the head speaking. Drag the head to turn it; drag the marker; the arrow keys step a frame; the volume slider works.
5. Type `mq` in the scene filter, then **Show More Scenes**, then **Change Character** and pick Panam. **Expected:** the scenes narrow, more are listed, and Panam's lines and her own head show.
6. With a line open, run **Developer: Reload Window**. **Expected:** the tab comes back on the same character and line (the scene filter holds the line's scene).
7. In Game Assets or Search game files, open a voice line, such as `ep1\localization\en-us\vo\angelica_whelan_mq306_f_2ce9c077837e0000.wem`. **Expected:** the audio player shows a **Lip Sync** button a moment after the sound loads. It opens the Lip Sync tab on Angelica Whelan, with "There you are." open. A sound that is no voice line (any `.wem` under `base\sound\soundbanks`) shows no such button.
8. Open a lip sync set, such as `base\localization\en-us\lipsync\ep1\quest\minor_quests\mq306\scenes\mq306_04b_angie_meeting\angelica_whelan.anims` (the tab's line shows each line's set under the words). **Expected:** it opens in the animation view as before, with **Open in Lip Sync** in its bar; pick a clip in the list and press it: the Lip Sync tab shows that line. An `.anims` that is no lip sync set (any under `base\animations`) has no such button.
9. With EDGEwave: in the tab, type a short line and press Enter. **Expected:** EDGEwave asks once whether REDcode may spend credits; then the line plays in the character's voice on the head, with **New Take** beside Speak. Without EDGEwave installed the tab says so in plain words. Say how well the mouth matches the voice.
10. From another extension, or the Opens Test's console: `api.openLipSync("panam")`, then `api.openLipSync("angelica_whelan", "f_2CE9C077837E0000")`. **Expected:** the tab on Panam; then on Angelica Whelan with "There you are." open.

| Run | Result |
|---|---|
| 2026-11-24, REDbridge 0.17.0 (the checkout's build), game 2.5 | Steps 1 and 2 **pass**. Step 1: `check-lines` with the checks EDGEfab had and five new ones (a voice file to its clip in 7 ms once the lists are read, one of V's male lines, a sound that is no voice line, a set to its character, a set known by its path); 806 characters, the lines in 3.0 s the first time, a clip in 0.3 s; `check-face` and `check-speech` as in EDGEfab. Step 2 as expected. The extension and its two webview bundles build and type-check. **Steps 3 to 10: not run** (the tab has never run in VS Code, in EDGEfab or here) |
| 2026-11-24, EDGEweb's session by script on 2026-11-24 (EDGEkit 1.143.1 trial on a scratch profile and project, the checkout's dist of 20:57 = a4b54fb, REDbridge 0.19.0, game 2.5 read only, real clicks and keys over CDP at 1920x1032; nothing that needs the owner's eye judged) | Steps **3 to 8 and 10 pass**; 9 not run (no ElevenLabs key). 3: the picker (V 487, Johnny 301, Panam 84 first; 806 characters), Judy's tab with 58 scenes. 4: "Heeeeey, V!" with words, waveform, lanes, the head within 10 s, "76 of 414 tracks move", Play 0 to 2.53 s, Space, Home and the arrows, dragging the curves and the head, the volume. 5: the filter, Show More Scenes, Change Character. 6: Reload Window came back on the same line and filter. 7: the Lip Sync button on a voice line, hidden on a sound that is none. 8: Open in Lip Sync from a lip sync set's animation view, absent on another set. 10: `openLipSync("panam")` and `openLipSync("angelica_whelan", "f_2CE9C077837E0000")`. **Not judged** (the owner's): whether sound plays, the mouth against the voice, how the head looks (bald, pale eyes in the picture). Found, for the Lip Sync tab's maker: Panam's first 12 scenes list Q202_06_BORDER_RUNNING twice. Step 9's free part, on a scratch profile whose EDGEwave had no voice for angelica_whelan: EDGEwave's answer "There is no voice for angelica_whelan yet… EDGEwave: Character Voices… sets one" names a command that profile did not have (EDGEwave's wording, not REDcode's) |
| 2026-11-25, the owner, the checkout's build | The sound, the mouth against the voice and the head **look fine**. Found and fixed: the reading above the curves moved the curves under the mouse (3370de7), then cut its text off (now a tooltip by the pointer, 4de6af4). **Step 9 not run**: shipped untested in 0.10.17 (the owner's call) |

### Lip Sync L2 probe: a made line written as the game's .anims (#51)

For REDcode #51 (the owner's word through the REDnode session, 2026-12-12). `tools/probes/lipsync-write/make.mjs` takes an EDGEwave take already on disk (its WAV and its `.timings.json`, so no service is called) and writes it as a new lip sync set in a project. It uses a game lip sync clip on the same head rig as the template: its joints, its channels and the shape of its extras. `look.mjs` prints that template's shape.

Needs the game, REDbridge 0.23.0 (0.15.0 or later imports `.anims`), and the built packages (`npm run build --workspace packages/lipsync-core`, `--workspace packages/anim-core`, `--workspace extensions/redcode`).

1. `node tools/probes/lipsync-write/make.mjs "%LOCALAPPDATA%\EDGEwave\lines\judy\whispers-home-suspicious-something-3a30d6a747-1.timings.json" "E:\Modding\Cyberpunk 2077\Projects\LipSyncProbe"`. **Expected:** a set `lipsyncprobe\lipsync\en-us\judy.anims` in the project, with one clip `f_<hex>` on Judy's head rig, the WAV beside its `.glb` under `source\raw`. Read back by export, every key matches.
2. **P-line, in the game** (the REDnode session runs it, the owner watches): the set listed in REDnode's test scene in place of a game line's set, the clip as the line, its WAV played beside it. **Look:** do the lips move with the words?
3. A take with no letter timings, without spending: `node tools/probes/lipsync-write/align.mjs <take.wav> <guide.timings.json> <out folder> 2` stretches another take of the same words onto where the WAV is voiced. Then make.mjs with the registered line's hex id: `make.mjs <out>\<name>.timings.json <project> "" "" <HEX> female`. **Expected:** the clip `f_<HEX>` added to the set, every key read back. In the game (the REDnode session, the owner watching), **Look:** do the lips follow V's take?

Found on the way:
- WolvenKit's import reads the float tracks: `TrackKeys` and `ConstTrackKeys` from the GLB's extras.
- WolvenKit takes a clip's length from its joint channels. A clip with no moving channel would come out empty, so the template's moving channels are held still, with a key at 0 and one at the line's end.
- A game lip sync clip keys every one of its 414 tracks or holds it at 0. Each mouth pose's `AnimOverrideWeight` is the negative of its `LipsyncPoseOutput`.

| Run | Result |
|---|---|
| 2026-12-12, REDbridge 0.23.0, game 2.51 (this session) | Step 1 **as expected**. The take "[whispers] Home. [suspicious] Something definitely feels different." became `f_460553C31DCD2A04`: 3.92 s, 118 frames, AdditiveFromRefPose, a compressed buffer, 414 tracks, 44 of them keyed with 1,978 keys and 370 held at 0, no fallback frames. Read back by export: 1,978 keys, at most 0.0013 off (`lips_together_upLipsyncPoseOutput` at 0.33 s), which is the buffer's rounding. The string id is a stand-in (FNV-1a 64 of the words, 5045531055022221828). Step 2 handed to the REDnode session the same day |
| 2026-12-12, P-line, the REDnode session (REDnode's Speak spike 0.4.2, game 2.51, the set in its test scene as Angie's line; [#51](https://github.com/Edgemodders/REDcode/issues/51#issuecomment-7651547764)) | Step 2 **passed on the second try**. Try 1, the stand-in id, registered nowhere: the speaker's name "Angie:" showed, with **no subtitle and no lips**. Try 2, the clip renamed `f_47D34481EC97E33C`, the id of V's line "Home. Something feels different." from EDGEquest's test quest (EDGEquest_Q2, in the game with its `.wem`, voice-over map and subtitle map), nothing else changed: **voice, subtitle and lips**, her lips moving with the line. So a made clip plays like the game's, but only on a registered line; no `.lipmap` was needed, as the scene lists the set itself |
| 2026-12-12, step 3 (this session) | **As expected.** V's registered take (`EDGEquest_Q2\source\raw\edgewave\voice\eq_test\v_eq_test_f_47d34481ec97e33c.take.wav`, 3.6 s, no timings) aligned from Judy's take of the same words: two voiced stretches, 0.08 to 0.56 s ("Home") and 1.62 to 3.59 s, the letters spread evenly inside each, so syllables may drift by about a tenth of a second. No ElevenLabs, no Audio2Face (Docker was not running). `f_47D34481EC97E33C` added to the set: 3.6 s, 44 tracks, 2,171 keys, read back within 0.0008. Found and fixed: speechClip keys at 60 a second and the buffer keeps the game's 30 frames, which put one track 0.16 off; make.mjs now keys every track on the game's frames. The look in the game: handed to the REDnode session, **not run** |
| 2026-12-30, closed | Step 3's look in the game is **covered by MW10 and MW11** (Made lines W3, the owner, 2026-12-15): a stand-in said a line made the same way, with that take's `.wem`, her lips moving. Not looked at by itself |

### Made lines W1: the call, by script and through an MCP client (#51)

What it checks ([Made lines](design/made-lines.html), W1 as built): `writeLine`, `REDcodeApi.makeLine`'s core, and `lipsync_write` write a made line into a project, with its record and, for REDcode's own ids, its registration. Against the game through REDbridge, with EDGEwave takes on disk; no service is called.

1. `npm run build --workspace packages/lipsync-core`, the extension's build, then `node packages/lipsync-core/scripts/check-write.mjs` (its own scratch project; takes from `%LOCALAPPDATA%\EDGEwave\lines\judy` and `panam` unless given). Expected: every check `ok`, the scratch project removed.
2. `npm run mcp:build`, then an MCP client on `packages/redcode-mcp/dist/server.cjs` calls `lipsync_write` with Panam's take, speaker `panam`, into a scratch project. Expected: the tool is listed as a write that is neither destructive nor open world; the clip is in `<mod>\lipsync\en-us\panam.anims` on Panam's own head, registered by REDcode.
3. The line heard in the game. **Passed** as MW10 and MW11 (Made lines W3, the owner, 2026-12-15), and again as WV-2 (EDGEweb's run, 2026-12-29).

| Date and setup | Result |
|---|---|
| 2026-12-12, REDbridge 0.23.0, game 2.51 (this session) | Steps 1 and 2 **pass**. Step 1: 23 of 23 in 8.2 s; with `set` and `fresh` added for REDnode's try sets, 27 of 27 in 9.0 s (a try set filled by Judy, then Jackie: one clip, on Jackie's head, Judy's record gone). Judy's line `f_52E6D9277308ABAF` (3.92 s, 2,286 keys) with its subtitle "Home. Something definitely feels different." and map; Panam's take as Jackie's line `m_1BDF0216222EF000` on Jackie's head (2.0 s, 1,870 keys), not registered; the same line again replaced its clip, one subtitle entry. Found and fixed in the check: an empty `animations` list exports no clip, and the first sampler is not the clip's length. Step 2: `f_56C28C6917644C7E`, "Hey V. What's for dinner?", 1.68 s, on `h0_001_wa_c__panam_skeleton.rig` from Panam's `fb_panam` set. Step 3 not run |

### Made lines W2: the voice for the game (#51)

Built 2026-12-28 ([Made lines](design/made-lines.html), W2 as built). A made line's `.wem` is made from its take, through EDGEwave 0.5.0 and Wwise 2023.1.14 on the PC. Nothing is sent and nothing is spent.

**Checks, passed (2026-12-28, REDbridge 0.24.0):**
- `packages/lipsync-core/scripts/check-write.mjs`, 36 of 36 in 34 s, with a stand-in for Wwise: the voice-over map and the `.xl`, a refusal, the same take again, another take, a record that names a set outside the project;
- the real Wwise 2023.1.14 through EDGEwave's `voice_take_wem`: the `.wem` found and listed on the next write, and read back by WolvenKit as Ogg;
- a test copy of VS Code with EDGEwave 0.5.0: **Try in Game** on a line with no `.wem` made it in about 5 s with nothing picked, with the record and the map; `makeLine` made one too.

| Step | Do | Expected |
|---|---|---|
| WV-1 | By script, in a scratch copy of `Projects\LipSyncProbe`, with EDGEwave 0.5.0 and the kept take of Judy (the set-up under Made lines W3, so nothing is spent). **REDcode: Open Lip Sync**, Judy, type `[whispers] Home. [suspicious] Something definitely feels different.`, press **Speak**. REDcode asks "EDGEwave wants your ElevenLabs key.", since EDGEwave asks for the key before it looks for a kept take: press **Allow** (in a test editor the key is made up and EDGEwave's service address is one on this PC that answers nothing, so nothing can be sent). Then **Add to Project** | The note ends its first sentence with "with its subtitle and line id, and its voice for the game". In `source\archive\lipsyncprobe\lipsync\en-us`: `vo\judy_f_….wem` and `voiceovermap.json` |
| WV-4 | The owner's. Start the game and load a save. In VS Code open the folder E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode and EDGEwave (no other extensions)** in Run and Debug and press F5. In the new window: File > Open Folder..., E:\Modding\Cyberpunk 2077\Projects\LipSyncProbe. Ctrl+Shift+P, **REDcode: Open Lip Sync**, `jackie`. Under **Made lines** click "Home. Something definitely feels different.", then press **Try in Game** | No question about a `.wem`, and nobody appears. A message in the middle of the window says REDnode's speaking slots are no longer whole in the game, names `zzz_rednode_speak.archive.xl`, and has **Install Slots**. Press it: "REDnode's speaking slots are installed (4). Quit and start the game again, load a save, then Try in Game." |
| WV-2 | The owner's. Quit the game, start it again and load a save. In the same Lip Sync tab, on the same line, press **Try in Game** | No question. After some seconds a woman stands in front of V and speaks the line |
| WV-3 | The owner's, with the game running, a save loaded and the Lip Sync tab open as in WV-4. **Look:** press **Try in Game**, and listen and look at her mouth | Is the voice clean, and do her lips move with it? |

2026-12-29, EDGEweb's run in the game (REDcode 8497cf5, EDGEwave 1072e84, REDnode 0.106.1), **WV-2 half passed**: EDGEwave made `vo\jackie_f_47d34481ec97e33c.wem` by itself, with no question about a `.wem`. Then nobody spoke: "scenes.play: no phase took rednode_speak_1 within 3000 ms". The slots' `zzz_rednode_speak.archive.xl` is missing from the game's `archive\pc\mod` (the archive is there), probably since the folder was emptied on 2026-12-20, and REDcode went by its own note of 2026-12-15 that they were set up. WV-3 not run.

2026-12-29, fixed the same day: the REDnode package (0.5.1) looks for both files in the game folder before it goes by that note, and REDcode offers **Install Slots** again, naming what is missing. A unit check runs the package in a made-up game folder: never set up, the `.xl` gone (nobody spawned), both there, and installed in this run. WV-4 is new, and WV-2 and WV-3 wait on it.

2026-12-29, 16:20, **WV-4 passed by EDGEweb's run** in the owner's game, with the owner's yes (04e6148): no question about a `.wem`, nobody appeared, the message named `zzz_rednode_speak.archive.xl`, and **Install Slots** answered "installed (4)" after 6.6 s. Both files are in `archive\pc\mod`. The game still had the package 0.5.0, so the check for the files was made by EDGEweb's helper on the real folder and handed to REDcode; the package 0.5.1's own check is covered by the unit check only. WV-2 waits on a restart of the game. Seen: the message hid itself while the tab went on saying "Trying the line in the game ...". Both of Try in Game's questions stay on the screen until answered now (type check and build only).

2026-12-29, 17:11 and 17:16, **WV-2 passed by EDGEweb's run** after the restart (REDnode 0.106.3, game 2.51): no question; Angie stood 2.5 m in front of V, facing V, and said the line, twice. The second went into slot 2, swapped in 287 ms, and ended after 7.7 s. In four pictures the subtitle shows and her mouth changes. The LS2 test archive, which changes women's faces, was in the game (its rest adds nothing: LS2-1, passed later that day). WV-3 is left, the owner's.

### Made lines W4: lips from the voice (#51)

Built 2026-12-30 ([Made lines](design/made-lines.html), W4 as built). The Lip Sync tab makes a line's lips from its sound, with NVIDIA's Audio2Face in REDcode's own Docker container. Nothing is sent and nothing is spent.

**Checks, passed (2026-12-30, REDbridge 0.24.0, Docker 29.10.2, RTX 4090):**
- `packages/lipsync-core/scripts/check-voice.mjs`, with stand-ins for Audio2Face and Docker: WAVs in five forms, the messages, the clip, the record, refusals, the download and stopping it, no Docker, no usable card;
- `check-write.mjs`, 44 of 44 in 18 s: a line of a project given other lips and its letters' again, with its id, voice and registration kept;
- `lipsync_write` with `lips: "voice"` through an MCP client: 17 s with the container's start, which it stopped again;
- 18 of the game's lines by seven people, against the game's own closed lips: shut for 12% of the time where the game has 9%, and 82% of its closures found.

| Step | Do | Expected |
|---|---|---|
| VL-1 | By script, with Docker running and NVIDIA's image on the PC. **REDcode: Open Lip Sync**, Panam, the line `f_18DA4970A644D000` ("Because that means one day we'll see each other again."). In the **Lips** row press **Voice** | "Preparing Audio2Face, about a minute the first time …" for about a minute the first time ("Starting Audio2Face …" later), then **Voice** is lit and the curves are about 45 tracks. **The game's** switches back. Opened again, the line has its **Voice** at once |
| VL-2 | By script, in a scratch copy of `Projects\LipSyncProbe` with a kept take of Judy (the set-up under Made lines W3, so nothing is spent). Speak the take's words, press **Voice**, then **Add to Project** | The note starts "Added:". The line's `.json` in `judy.lines` has `lips` with `from: "voice"` |
| VL-3 | On that line press **Letters** | **Update Line** shows and **Try in Game** is grey. Press **Update Line**: "Written: the line in the project now has the lips from its letters.", the button goes, Try in Game is back, and the record has no `lips`. The same with **Voice** puts them back |
| VL-4 | Close the Lip Sync tab, then `docker ps` | `redcode-audio2face` is not in the list. `a2f-nim` was not touched |
| VL-5 | By script, with `scripts/fake-docker.mjs` in place of Docker: a PC without the image | The question names the size, the card and the terms. **Cancel** downloads nothing. **Download** shows its progress, and **Cancel** there stops it. A card Docker cannot use, and no Docker, are said in the Lips row |
| VL-6 | The owner's, no game needed. In VS Code open the folder E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode and EDGEwave (no other extensions)** in Run and Debug and press F5. In the new window: Ctrl+Shift+P, **REDcode: Open Lip Sync**, `panam`. In the filter box above the list type `fb_panam`, and click "Because that means one day we'll see each other again." In the **Lips** row press **The game's** and Play, then **Voice** and Play (the first time takes about a minute). The same on "Guess it's time to go." **Look:** at her mouth with **Voice** | Does her mouth fit the words at least as well as with **The game's**? |
| VL-7 | The owner's, with the game running and a save loaded, in the same window: File > Open Folder..., E:\Modding\Cyberpunk 2077\Projects\LipSyncProbe, then **REDcode: Open Lip Sync**, `jackie`. Under **Made lines** click "Home. Something definitely feels different." Press **Try in Game** and watch her mouth. Then press **Voice**, **Update Line** and **Try in Game** again. **Look:** at her mouth the second time | Do the lips from the voice look better in the game than the ones from the letters? |

2026-12-30, by script in a test copy of VS Code (the build before the commit, a stand-in for EDGEwave that gives a kept take of Panam, a container named for the test): **VL-1 to VL-5 as expected**. The first run found the lips held shut through most of the talking: the rule for closing them came from the wrong shape. Fixed the same day, and measured as above.

2026-12-30, by EDGEweb's run on 4cd3250, in EDGEkit with REDbridge 0.25.0, on a kept take: **VL-1 to VL-5 as expected**, and Voice, Letters, Update Line and the container's stop once more on c86b603. The first start took 75 s in all and later ones 11 s. Letters and then Voice again gave the same `.anims`, byte for byte. While the container started, the PC's free memory fell to 1.8 GB of 64 for a moment, with many programs open.

2026-12-30, the owner, on the Current Tests page (4cd3250 or later, EDGEwave 0.5.0): **VL-6 passes**. With **Voice** her mouth fits the words at least as well as with the game's own lips, on both Panam lines.

2026-12-30, by EDGEweb's run in the game on 4cd3250: **VL-7 fails**. On "Home. Something definitely feels different." the letters' lips looked better than the voice's: between "Home." and the sentence the take is silent for a second, and there her mouth hung half open (the jaw at 0.165, more than in the words themselves). **Fixed the same day**: the mouth rests where the voice is silent for a fifth of a second or longer. Checked by `check-voice.mjs` and on the saved answers for 18 of the game's lines, not yet on this line or in the game: VL-7 is to be run again, with **Voice** pressed anew on the line, since lips already written keep the old shape.

**A busy sign while it works** (the owner's ask, 2026-12-30): while Audio2Face starts, a notification with a moving bar says so, and it stays when another line is opened; and a thin line moves under the tab's header while anything there is being read, made, voiced or tried. 2026-12-30, by script in a test copy of VS Code, with stand-ins for Docker and Audio2Face (`fake-docker.mjs` with `ports`): **as expected** at a first start, with another line opened meanwhile, with Audio2Face running already (the line only, no notification), at a start that failed, and with the tab closed during a start. Not watched during a real first start by that script. **EDGEweb's run watched one**, 2026-12-31 on 2b87bbd with a new container and the game closed: **as expected**. The notification with its moving bar and the thin line came half a second after **Voice**, both buttons were grey, the notification stayed when another line was opened, and Audio2Face answered after about 45 s.

**VL-7's half with the game closed passed by EDGEweb's run**, 2026-12-31 on 2b87bbd: on "Home. Something definitely feels different." the voice's lips, made anew, rest with the mouth closed through the whole pause (0.6 to 1.4 s, jaw, lips and tongue at zero), and **Update Line** wrote them. Left: the look in the game. It saw the jaw at its highest (0.33) in the very first frame, where the letters' rises from zero. **Fixed the same night**: every track starts and ends at rest, as in the 44 of the game's lines measured, and is whole a tenth of a second in. Checked by `check-voice.mjs`; in the game with VL-7, with **Voice** pressed anew on the line.

**VL-7 in the game, the mended points passed by EDGEweb's run**, 2027-01-01 on 3caea9a (REDnode 0.107.5, AutoSave-9, the lips made with 25ab763), filmed at about 7 pictures a second. The voice's lips: shut before the line, open for "Home.", shut through the whole pause, moving through the sentence, shut at the end. The letters' lips on the same line are shut at the start, in the pause and at the end too; "Home." opens wider with them, and the voice's move more on "feels different". **Try in Game** answered each time (8.3 s the first time after the game's start, 0.35 s after that). Left: the owner's look at the two clips, whether the voice's lips look better. For such films: with the game's time slowed to 0.3 the lips stop early while the body and the subtitle go on, so slow motion cannot be used to judge lips.

### Other tools in the sector view (P1)

Built 2026-12-30 ([design](design/sector-plugins.html), P1 as built). No game and nothing to set up: the test tool is Opens Test.

**Checks, passed (2026-12-30):** eight unit checks (the axes and angles both ways, the shapes, bad items refused, NodeRefs, two tools apart, picks and the checkbox, the camera and `show`, a closed view).

Start: VS Code on `E:\Modding\Cyberpunk 2077\REDcode`, Run and Debug, **Run REDcode with Opens Test (no other extensions)**, F5. A script can read what the tool heard from `vscode.extensions.getExtension("edgemodders.opens-test").exports.heard`.

| Step | Do | Expected |
|---|---|---|
| SV-1 | In the new window: Ctrl+Shift+P, **Opens Test: Draw in the Sector View** | `exterior_-22_7_0_0` opens in 3D on a rest area with two benches: a yellow pin "Meet the fixer", a ring "V waits here", a see-through yellow "Talk area", a pink "Crate" and a camera's cone. The panel on the right has a fourth tab, **Tools**: under Opens Test, **Rest Area** 4 and **Shots** 1, with a dot on Shots |
| SV-2 | Click the pin; click the pavement beside it; click the pin's label | A message each: "you picked meet of my places", "you picked entry 1048, copy 0: street_a_sidewalk_...", and meet again. The line under the view says "Meet the fixer", what it is, whose, and where |
| SV-3 | Ctrl+Shift+P, **Opens Test: Sector View Actions...**, **Go to the Bench, by Its NodeRef** | The camera goes to a sitting spot by the benches, entry 2, picked. No message: the tool did it |
| SV-4 | The same menu, **Look Through Shot 1**, then **Make a Shot from This View** | The view stands inside the cone, looking at the benches. The message says -1340.50, 447.50, 10.66, yaw 50, pitch -6, and **Shots** counts 2 |
| SV-5 | **Tools** tab: take **Rest Area**'s tick off | Its four things go, and stay gone |
| SV-6 | The menu, **Save the Shots**; Ctrl+Shift+P, **Developer: Reload Webviews** | The dot goes. The view loads again with **Rest Area** still off and both shots drawn |
| SV-7 | The menu, **Go to the Meeting Place**; **Take the Crate Away**; **Move the Meeting Place 2 Metres** | Rest Area is on again and the pin picked; the crate goes (3); the pin moves, and the line under the view says -1344 |
| SV-8 | The menu, **Draw 5,000 Boxes**; turn the view | A green sheet of boxes; the view turns smoothly |
| SV-9 | The menu, **Take Everything Away** | All of it goes, and the **Tools** tab with it |

2026-12-30, by REDcode's own script in a test copy of VS Code (the build before the commit, REDbridge 0.24.0): **SV-1 to SV-9 as expected**, after two fixes: going to a pin with an arrow stood a little to its side, and a view made again told the tool of the old pick. In SV-8 the frames were counted while the view turned: 66 a second.

**SV-1 to SV-9 passed by EDGEweb's run**, 2026-12-30, on the packaged build d24fe5a in EDGEkit with REDbridge 0.25.0; the pictures were looked at. With 5,000 boxes the view turned at 57 frames a second, a second tool drawing too. From SV-1's first angle the label "V waits here" was left out, since it would have covered another. Two more things it tried:

- **Two tools at once: works.** A stand-in tool used the same overlay and item ids as Opens Test. Their groups are listed apart, a pick is told to both with the right `tool`, a checkbox only to its own, and one tool's clearing leaves the other's.
- **A project's own copy with a save: works.** The file on disk changed, and the pin, its group, the unsaved dot, the camera and the Tools tab stayed; a pick after the save was told as before.

### Other tools in the sector view (P2)

Built 2026-12-31 ([design](design/sector-plugins.html), P2 as built). No game; the test tool is Opens Test again.

**Checks, passed (2026-12-31):**
- Six unit checks: a mesh's place against the sector's own, bad items and looks refused, looks kept and replaced, the selection told, read and set, the sectors in a box, and a view opened at a place.
- REDbridge 0.24.0: the sector for Corpo Plaza's rest area, V's flat and a spot in the sea (none), the same with the world index and without it; a mesh's export from a game path, a `.mesh` file and a `.glb`.
- The page alone in Chrome over a made-up sector: tints, turns and sizes, the stand-in box, each look by entry and by copy, hide over another tool's highlight, a box drawn over everything, a mesh removed while it was on its way, a missing one tried again, and two sectors handing over the same mesh at once.

Start: VS Code on `E:\Modding\Cyberpunk 2077\REDcode`, Run and Debug, **Run REDcode with Opens Test (no other extensions)**, F5. **The menu** below is Ctrl+Shift+P, **Opens Test: Sector View Actions...** A script can read what the tool heard from `vscode.extensions.getExtension("edgemodders.opens-test").exports.heard`.

| Step | Do | Expected |
|---|---|---|
| SV-10 | In the new window: Ctrl+Shift+P, **Opens Test: Open the Sector at a Place** | `exterior_-22_7_0_0` opens in 3D with the camera at a rest area with two benches. The message: "the place is in exterior_-22_7_0_0.streamingsector" |
| SV-11 | Ctrl+Shift+P, **Opens Test: Draw in the Sector View**; the menu, **Draw a Scene of Chairs**; then the menu, **Move the Orange Chair** | Three chairs by the benches: one in the colours of the sector's things, an orange one, one at twice the size; and a small box named "Missing chair". On the **Tools** tab, **Scene** 4 says "1 not drawn", and its tooltip why. The orange chair then stands farther from the pin (from half a metre to about two), turned |
| SV-12 | The menu, **Give the Benches a Look** | One bench is see-through and red, the other green, and the bin behind the crate is gone. **Looks** 4 says "1 not found", with #70 in its tooltip |
| SV-13 | The menu, **Select the Chairs and a Bench**; the menu, **Say What Is Selected**; then click any other thing | "3 of the 3 are selected", and the Selections tab lists two chairs of Opens Test's and entry 67. The message names the three. The line under the view names the chair's mesh, with **View in 3D**, **Open in EDGEmat**, **Add Mesh to Project** and **Find Every Copy**. After the click, the status bar at the bottom says "Opens Test: 1 selected" |
| SV-14 | The menu, **Ghost the Other Sectors Round Here** | "4 other sector(s) here", among them `exterior_-21_7_0_0`; their things in that box come in red, see-through. The **Overlaps** tab lists them with **Ghost** on, and its area is the tool's box. Seconds with a world index |
| SV-15 | The menu, **Draw 5,000 Chairs**; turn the view | A sheet of chairs over the street; the view turns smoothly |
| SV-16 | The menu, **Take Everything Away** | Chairs, looks and places go, the benches and the bin are as before, and the **Tools** tab goes. The ghosted sectors stay: they are the Overlaps tab's |

2026-12-31, by REDcode's own script in a test copy of VS Code (REDbridge 0.24.0, the PC's world index): **SV-10 to SV-16 as expected**, the pictures looked at. 65 frames a second with 5,000 chairs and the view turning.

2026-12-31, **passed by EDGEweb's run** on 25ab763, in EDGEkit with REDbridge 0.25.0, no game: SV-10 to SV-16 as expected, 60 frames a second with the 5,000 chairs. Also as expected: Materials on a tool's chair, and Reload Webviews keeps the tool's things, its looks, the moved chair and the camera. Its small finds, fixed the same day and looked at in the page harness with the panel 300 and 200 pixels wide:

- In a narrow panel the **Overlaps** tab's heading ran under its buttons, the area's six boxes stood one per line and the rows showed no sector name; on **Tools** the names were cut. A row now puts its controls on a second line, and Min and Max keep one line each.
- The **Looks** row's tooltip counted a thing it had not found as hidden.
- Reload Webviews drops the ghosted sectors and the area, as it always has on the Overlaps tab: `docs/api.md` says so now.

### Other tools in the sector view (P3)

Built 2027-01-01 ([design](design/sector-plugins.html), P3 as built). No game; the test tool is Opens Test again.

**Checks, passed (2027-01-01):**
- Six unit checks: what a move, a turn and a scale write for each kind of item, several going as one, the handles checked, the moves told only to the tool they belong to, and a place asked for, given and given up.
- The real page in Chrome with Corpo Plaza's rest area from REDbridge 0.25.0 and Opens Test's tool: every step below, and 5,000 chairs moved at once.

**SV-17 to SV-25 passed by EDGEweb's run (2027-01-01, c44dfc9, REDbridge 0.25.0).** Two small things from it, mended with P5: Ctrl+click on a chair behind one end of the handles did nothing, and the blue arrow's tip stood under the chair's own label. Checked in Chrome: the click goes through, a drag from the same handle still moves, and the label is gone while the handles are on.

Start: VS Code on `E:\Modding\Cyberpunk 2077\REDcode`, Run and Debug, **Run REDcode with Opens Test (no other extensions)**, F5. **The menu** below is Ctrl+Shift+P, **Opens Test: Sector View Actions...** What the tool heard: `vscode.extensions.getExtension("edgemodders.opens-test").exports.heard`.

| Step | Do | Expected |
|---|---|---|
| SV-17 | In the new window: Ctrl+Shift+P, **Opens Test: Draw in the Sector View**. The menu, **Go to the Meeting Place** | The sector opens on the rest area with two benches, the yellow pin "Meet the fixer" picked. On the pin stand a red, a green and a blue arrow, blue pointing up. Under the view: **Move** (on) and **Turn** |
| SV-18 | Drag the pin's red arrow about 100 pixels outwards; then press it again, drag and press Esc before letting go | The pin follows, with its place over the view. When it is let go: "Moved Meet the fixer. To undo it, use Opens Test: Ctrl+Z here is the sector's", and a message with its new place, only `x` changed. The second time it jumps back: "meet is back where it was" |
| SV-19 | Hold Ctrl and drag the blue arrow up; then **Turn**, hold Ctrl and drag the blue ring | The pin rises in steps of a quarter of a metre (z 9.25, 9.5...); its arrow on the floor turns in steps of 15 degrees |
| SV-20 | The menu, **Put the Last One Back**; the menu, **Draw a Scene of Chairs**. Click the orange chair, Ctrl+click the chair without a colour, **Move**, drag the green arrow | Both chairs move the same way. The words name one "and 1 more", and the message names both |
| SV-21 | **Scale**; drag the white cube in the middle to the right, then to the left; then drag only the blue cube up | Both chairs grow, then shrink, smoothly and never to nothing; then they grow taller only |
| SV-22 | Click the label "Shot 1" (**Back** in the camera row if it is not in view), **Turn**, drag the blue ring | The camera's cone turns round on the spot, and the message gives the same `pitch`, -6, as before |
| SV-23 | The menu, **Put Marks by Clicking**. Move the mouse over the pavement and a bench; click the pavement; turn the view by a drag; double click the seat of a bench; press Esc | "Opens Test: Click where mark 1 goes. Esc stops." stands over the view with the place under the mouse, and a ring lies flat on the pavement and stands up on the bench's back. Mark 1 stands on the pavement at z 8.94; the double click makes one mark, on the bench. After Esc: "2 mark(s) stand there" |
| SV-24 | The menu, **Ask for a Place for 5 Seconds**, and wait | The words and the ring go by themselves: "no place" |
| SV-25 | Ctrl+Shift+P, **Developer: Reload Webviews**; then click one of the sector's own benches | The chairs and marks stand where they were left. The bench is picked, with no handles on it |

### Other tools in the sector view (P4)

Built 2027-01-01 ([design](design/sector-plugins.html), P4 as built). No game; the test tool is Opens Test again.

**Checks, passed (2027-01-01):**
- Four unit checks: a mesh's look and what is refused, a tool's buttons in every view and what a press says, a section as a tree where only what it has now can be pressed, and a pick's part and material.
- The real page in Chrome with Corpo Plaza's rest area from REDbridge 0.25.0, edgemat-core's renderer and Opens Test's tool: every step below but SV-34, and a list of 10,000 rows.

**SV-26 to SV-34 passed by EDGEweb's run (2027-01-01, 254d95d, REDbridge 0.25.0).** Seen on the way, both as meant: in SV-32 **Benches** is folded out at the click already, since one of its rows is selected; after **Take Away** the row **Orange chair** stays, as the list is Opens Test's own.

Start: VS Code on `E:\Modding\Cyberpunk 2077\REDcode`, Run and Debug, **Run REDcode with Opens Test (no other extensions)**, F5. **The menu** below is Ctrl+Shift+P, **Opens Test: Sector View Actions...** What the tool heard: `vscode.extensions.getExtension("edgemodders.opens-test").exports.heard`.

| Step | Do | Expected |
|---|---|---|
| SV-26 | In the new window: Ctrl+Shift+P, **Opens Test: Draw in the Sector View**. On the bar over the view, **Opens Test ▾** | A menu with **Draw My Things** and **Show My List**. Arrow Down and Enter run the second one; Esc closes the menu |
| SV-27 | **Opens Test ▾**, **Show My List** | The **Tools** tab comes forward. Under the overlays: "My List", "0 mesh(es) wear something else", two buttons, **Chairs** folded out with four rows, **The game's** folded |
| SV-28 | Click the planter between the two benches in the 3D view | Under the view: "Part 0: ml_small_city_planter_masksset", and a row **Opens Test** with **Say Its Name** and **Paint Every Copy**. In the list, **The game's** folds out and **Planters** is marked |
| SV-29 | On the row **Planters**: **Neomilitarism** | A spinner on the overlay **Painted**, then, after a few seconds, the planter in dark grey stone with a thin box round it. The row's square turns cyan |
| SV-30 | Click the back of the left bench, then **Paint Every Copy** under the view | The row **Benches** has a spinner. After a few seconds both benches wear the clicked part's material all over, and only the clicked one has a box |
| SV-31 | The checkbox of **Painted** off and on; **Materials** on the bar over the view | Off: planter and benches as before. On: both looks at once, with no wait. **Materials** on the picked bench says "Materials by Opens Test" and changes nothing |
| SV-32 | Click the row **Benches**; Arrow Right, Arrow Down, Enter; then the button **Count to Ten** | Both benches are selected ("Selections (2)"). The row folds out to "The bench by the wall", and Enter selects that one alone. Then a bar fills in four seconds, with the folding as it was |
| SV-33 | **Opens Test ▾**, **Draw My Things**; click the row **Orange chair**; **Take Away** under the view | The chairs stand in the street. The orange one is selected, and **Take Away** is there for it and not for a bench. Then it is gone, and nothing is selected |
| SV-34 | Ctrl+Shift+P, **Developer: Reload Webviews**; the menu, **Only One Button on the Bar**; the menu, **Take Everything Away** | After the reload the list, the painted benches and the bar's menu are back. Then the bar has **Draw My Things** alone in place of the menu. At the end the tool's button, its list and its looks are gone |

### Other tools in the sector view (P5)

Built 2027-01-01 ([design](design/sector-plugins.html), P5 as built): an assistant draws in the sector view through redcode-mcp. No game. `tools/probes/sector-overlay/ask.mjs` stands in for the assistant.

**Checks, passed (2027-01-01):**
- Three unit checks: an assistant's call read and refused, an open sector known by its game path or its file, and two windows of which the one with the sector open draws, once, with both taking their own away and another tool's staying.
- redcode-mcp through a client: 75 tools, both with their annotations, and REDbridge not started for them. With no window: "No REDcode window answered" after 6 s.
- The client and the real page in Chrome with Corpo Plaza's rest area from REDbridge 0.25.0: drawn with the sector still loading, the camera there at the end, what is not there said back, **Take Away**, and cleared by the client.

Start: in a terminal in `E:\Modding\Cyberpunk 2077\REDcode`, `npm run mcp:build`. VS Code on that folder, Run and Debug, **Run REDcode with Opens Test (no other extensions)**, F5. In the new window no sector is open. Each command below runs in the terminal of that folder.

| Step | Do | Expected |
|---|---|---|
| SV-35 | `node tools/probes/sector-overlay/ask.mjs draw` | `exterior_-22_7_0_0.streamingsector` opens in 3D and the camera goes to the rest area: "Lamp 1" with a pin, "Lamp 2" with a ring, the yellow box "Kiosk", the low area "Keep clear", and the left bench in cyan. The **Tools** tab is in front: **Assistant**, "Where the lamps would stand", 5, and **Take Away**. The command prints `"shown": true` and `"problems": []`; on a first load, `problems` may be missing |
| SV-36 | `node tools/probes/sector-overlay/ask.mjs again` | The same row, now with "1 not drawn, 1 not found"; only Lamp 1 and a small box are left. `problems` names `here.mesh` and `#999999` |
| SV-37 | Turn the camera away by a drag; open any other file in the same pane; `node tools/probes/sector-overlay/ask.mjs quiet` | The other file stays in front, and the command prints `"shown": false`. Back on the sector's tab: a second row "A quiet mark", with the camera where you left it |
| SV-38 | `node tools/probes/sector-overlay/ask.mjs clear-one`, then **Take Away** in the Tools tab | "A quiet mark" goes and the command names it; then the rest goes, and the **Tools** tab with it |
| SV-39 | Close the sector's tab. `node tools/probes/sector-overlay/ask.mjs place` | A sector opens by itself (the command names it) with the pin "Here" in the middle |
| SV-40 | `node tools/probes/sector-overlay/ask.mjs wrong`; then `node tools/probes/sector-overlay/ask.mjs clear`, twice | Both calls are refused with why, and no tab opens. The first clear names "Found by its place", the second an empty list |
| SV-41 | Ctrl+Shift+P, **Opens Test: Draw in the Sector View**; `node tools/probes/sector-overlay/ask.mjs draw`; Ctrl+Shift+P, **Developer: Reload Webviews**; then `node tools/probes/sector-overlay/ask.mjs clear` | Both tools' rows are in the **Tools** tab, after the reload too. At the end only Opens Test's are left |

**SV-35 to SV-41 passed by EDGEweb's run (2027-01-01, 9081db6, EDGEkit, REDbridge 0.25.0)**, and with them the two fixes from P3's run. The sector opened in 1.9 s, and in 5.3 s when only a place was given. Two small things from it, mended the same day and checked in Chrome: cyan lines were hard to see on the pale floor, so an overlay's lines have a thin dark edge as its pins do; and a box with no size is refused with "size is missing: give { x, y, z } in the game's metres". Left as it is: of two pins at the very same place the older one is hidden.

### Find Every Copy (W3)

Built 2026-12-30 ([design](design/sector-overlaps.html), W3 as built). Needs a complete world index; no game. The first search on an index adds a lookup to it (about 9 s, 78 MB), so a script uses a copy: put `world.sqlite` in `<folder>\<build>\` and set `EDGEMODDERS_WORLD_INDEX` to `<folder>`.

**Checks, passed (2026-12-30, REDbridge 0.24.0):** the unit check of the world index (copies, an instanced mesh's group, nearest first, a project's own sector, one that cannot be read); `tools/probes/world-index/w3-check.mjs`, four meshes against REDbridge's own reading of three sectors each; redcode-mcp's `world_copies` through a client.

Below, *the can* is `base\environment\decoration\food\drinks\soda_can\soda_can_f_trash.mesh` and *the sector* is `base\worlds\03_night_city\_compiled\default\ep1\interior_-51_-77_0_0.streamingsector`.

| Step | Do | Expected |
|---|---|---|
| FC-1 | The sector in 3D (Game Assets), entry 8 picked. In the panel under the view, **Find Every Copy** | A list titled "soda_can_f_trash.mesh: 66,125 copies in 4,043 sectors" (game 2.51). Its first row is this sector, 7 copies; the rest go nearest first |
| FC-2 | Pick the second row (`exterior_-26_-39_0_0`, 31 copies) | That sector opens in 3D with 31 things selected, the camera close to the nearest one |
| FC-3 | In the sector's Selections list, a can's row: **All Copies** | All 7 cans are selected |
| FC-4 | The sector's tree, `nodes.3.Data`: **Every copy** beside `mesh` | The same list, the sector with the most copies first (`exterior_-21_-20_0_1`, 239) |
| FC-5 | `exterior_-26_-39_0_0.streamingsector` added to a scratch project; FC-1 again | Its row says "the project's sector", and picking it opens the project's file |
| FC-6 | `EDGEMODDERS_WORLD_INDEX` at an empty folder, a window reload, then **REDcode: Find Every Copy** with the can's path typed in | A message says what the world index is and offers **Build World Index**. Do not press it |

2026-12-30, by REDcode's own script in a test copy of VS Code (REDbridge 0.24.0, a copy of the index): **FC-1 to FC-6 as expected**, and with a fifth of the sectors marked unread the list's first row said "only 21,080 of 26,350 sectors are in the index" and offered to build the rest.

2026-12-30, by EDGEweb's run on d0f547c, in EDGEkit with REDbridge 0.25.0, on a copy of the index with the lookup already in it: **FC-1 to FC-6 as expected**. Two findings, fixed the same day and checked by REDcode's script:
- Two rows could read the same: 715 sector names are both in `default` and in `default\ep1`. A sector in Phantom Liberty's folder now says `ep1`.
- FC-2's camera showed the whole sector, with the cans too small to see. It now goes to the nearest copy, with all of them still selected.

### Made lines W5: the lips changed by hand (#51)

Built 2026-12-30 ([Made lines](design/made-lines.html), W5 as built). No game, no Docker and nothing spent: a kept take is enough.

**Checks, passed (2026-12-30, REDbridge 0.24.0):** `packages/lipsync-core/scripts/check-edits.mjs` (what each step does to a curve, and what is refused), and `check-write.mjs`, with the steps in a set read back from the game's own format and in its record.

| Step | Do | Expected |
|---|---|---|
| CE-1 | By script, in a scratch copy of `Projects\LipSyncProbe`. **REDcode: Open Lip Sync**, a game line of any character | No **Edit** button |
| CE-2 | A kept take's words, **Speak**, then **Edit**. Drag along the **Lips** lane from about 0.5 s to 1 s | The stretch is tinted, the line above the curves says "Lips, 0.50 to 1.00 s", and the three sliders work |
| CE-3 | **Strength** to 40%, then **Time** to +0.10 s. Ctrl+Z, Ctrl+Y | The curves and the head follow at once. The steps read "Lips 40%" and "Lips +0.10 s"; Ctrl+Z takes the second off and Ctrl+Y puts it back |
| CE-4 | Shift+drag on the voice; then, from the top of the **Jaw** curve, drag down | "Every lane"; then a third step "Jaw open -0.…", and the jaw opens less there. A plain click in a lane only moves the marker |
| CE-5 | **Add to Project**. Take the first step off with its ×. Close the tab, open the line again, press **Edit** | The record has `edits` with three steps. With one off, **Update Line** shows and **Try in Game** is grey, and it is still so after the tab was closed |
| CE-6 | **Update Line**, then **Reset**, then Ctrl+Z | "Written: … with your changes", and the record has two steps. Reset clears the list, and Ctrl+Z brings it back |

2026-12-30, by script in a test copy of VS Code (the build before the commit): **CE-1 to CE-6 as expected**.

2026-12-30, by EDGEweb's run on c86b603, in EDGEkit with REDbridge 0.25.0: **CE-1 to CE-6 as expected**. Changes made on Letters stay with Letters, and Voice starts with none, as meant.

### Made lines W3: the Lip Sync tab (#51)

Built 2026-12-14 ([Made lines](design/made-lines.html), W3 as built). In the Lip Sync tab:
- made lines are listed above the game's;
- each take of the same words is a button;
- **Add to Project** writes a take into the open project;
- **Try in Game** has a stand-in say a project's line in the running game, through REDnode's `world.speak` and REDcode's REDnode package 0.5.0.

**Checks, passed (2026-12-14):**
- the unit checks, 103 of 103: the package still loads on a REDnode with no `world`, and its speak request says it needs REDnode 0.93.0;
- a scratch run of the package against a stand-in `world`: before setup it answers "needs setup" and spawns nobody; setup installs 4 slots; in the same run it answers "restart"; a missing `.wem` is refused by name; after a restart the line is said on a stand-in facing V, who is removed after;
- the page's script parses;
- type checks and the build.

Not run in VS Code or the game.

**Set-up:**
- REDcode main (this build), with F5 and **Run REDcode and EDGEwave (no other extensions)**, or a vsix of main;
- REDbridge 0.23.0;
- EDGEwave 0.3.0 or later, with Panam's voice in its character list;
- the project `Projects\LipSyncProbe` open in REDcode. It has one made line, on Jackie's head: `f_47D34481EC97E33C`, V's take, which its record names "Home. Something definitely feels different.", in the set `jackie_rig.anims`.

**Spending nothing.** EDGEwave finds a kept take by its words, delivery, voice and model together (the take's name: `<words>-<10 hex>-<take>`, the hex from all four). The tab's words must be exactly a kept take's, and the character's voice in EDGEwave's `characters.json` must still be the one the take was made with. On this PC on 2026-12-14:
- **Judy matches.** Her one kept take, `%LOCALAPPDATA%\EDGEwave\lines\judy\whispers-home-suspicious-something-3a30d6a747-1`, is on her current voice.
- **Panam's kept takes do not match.** They were made on earlier voices, so a Panam line would make a new take and spend.

EDGEwave reads its folder from `EDGEWAVE_HOME`, else `%LOCALAPPDATA%\EDGEwave`, never from the VS Code profile. In a scratch set-up:
- set `EDGEWAVE_HOME` to a scratch folder holding a copy of `characters.json` and of `lines\judy`;
- in the copy, copy take 1's two files as `…-3a30d6a747-2.wav` and `…-2.timings.json` (with `"take": 2` in the JSON), so MW2 has two kept takes;
- EDGEwave still wants an ElevenLabs key present before it answers, even for a kept take. Reading it spends nothing.

EDGEwave asks "REDcode wants EDGEwave to speak lines with your ElevenLabs key" only before a take that costs. If it asks, the take was not found: answer no.

**Do not press New Take:** it makes a new take, which spends EDGEwave's credits.

| Step | Do | Expected |
|---|---|---|
| MW1 | **REDcode: Open Lip Sync**, pick Judy. Type exactly `[whispers] Home. [suspicious] Something definitely feels different.` and press **Speak** | Judy's voice and the curves, with "Spoken here, not in the project" and "take 1 (kept from before)" (take 2 with the scratch copy). On the left, **Made lines** above the scenes, with this line marked with its take. No question from EDGEwave |
| MW2 | (Needs two kept takes: the scratch copy above.) Above the curves: **Take 1**, then **Take 2** | Two buttons, the one shown lit. Each loads free, as a kept take, and plays its voice and curves. Both are in Made lines. With one kept take there are no buttons: skip this step |
| MW3 | On the take shown: **Add to Project** | The note: "Added: f_… in lipsyncprobe\lipsync\en-us\judy.anims, with its subtitle and line id. …". The line now reads "In the project", with its set, clip and line id, and **Try in Game** is on. In Made lines it has no take mark. On disk: the clip added to `source\archive\lipsyncprobe\lipsync\en-us\judy.anims` (which W0's probe made), and the record and WAV in `source\raw\lipsyncprobe\lipsync\en-us\judy.lines` |
| MW4 | **Change Character**, pick Jackie | Made lines lists `f_47D34481EC97E33C`'s words. Clicking it plays V's take, and its curves show on Jackie's head |
| MW5 | Close the tab, open Lip Sync on Judy again | Made lines lists the line added in MW3 (the session's takes are gone) |
| MW6 | With no project open in REDcode (a window without one): Speak MW1's words again | **Add to Project** is greyed, with the tooltip "Open a project in REDcode first" |

In the game: REDnode 0.93.0 or later, with REDcode's REDnode package 0.5.0 (REDcode copies it into the game's REDnode apps when the game folder is set). The `.wem` for MW8 is EDGEquest_Q2's `source\archive\mod\edgemodders\eq_test\vo\v_eq_test_f_47d34481ec97e33c.wem`, V's take of the same line.

| Step | Do | Expected |
|---|---|---|
| MW7 | Start the game, load a save. In REDnode's Mod Manager, find REDcode 0.5.0 | It asks for REDbridge and archive swaps; allow both |
| MW8 | In REDcode, Lip Sync on Jackie, the made line, **Try in Game**. Pick the `.wem` above | REDcode asks to install REDnode's speaking slots: **Install Slots**. The note: "REDnode's speaking slots are installed (4). Quit and start the game again …" |
| MW9 | **Try in Game** again before restarting | "The speaking slots were installed in this run of the game: quit and start the game again …" |
| MW10 | Quit and start the game, load a save, **Try in Game** | Look: Angie appears about 2.5 m in front of V, facing V. She says V's line, the one MW4 played, with her lips moving, and the subtitle shows "…". Then she goes. The note: "Said in the game by a stand-in in front of V (slot 1, swapped in … ms, … s)" |
| MW11 | **Try in Game** once more | Look: the same again (the next slot). REDcode does not ask for the `.wem` again until VS Code closes |

**MW1 to MW6, EDGEweb by script, 2026-12-14** (main cd3ccb2, a vsix built in a scratch clone, a trial EDGEkit on a scratch profile, REDbridge 0.24.0, EDGEwave 0.3.0, EDGEWAVE_HOME on a scratch folder with Judy's takes 1 and 2, a copy of LipSyncProbe, New Take never pressed, nothing spent): **MW1, MW2, MW4, MW5 and MW6 as expected; MW3 not passed.**
- MW1: "Spoken here, not in the project · 4.13 s · voice EDGEwave judy · take 2 (kept from before)", the line marked "take 2" under Made lines (the sound itself not heard; the waveform and curves drew). MW2: "Takes: Take 1, Take 2", each loading as kept, no new files. MW4: Jackie's made line on his head, Try in Game on. MW5: only the added line after a reopen, Try in Game on. MW6: no project, Add to Project greyed with "Open a project in REDcode first".
- **MW3:** the note, the line, Made lines and the files as expected (judy.anims 12,057 to 18,112 bytes, the record and WAV in `judy.lines`, subtitles beside the set). But **Try in Game stayed greyed right after Add to Project**, with its in-project tooltip; opened from Made lines it was on. Cause: the tab's script is in a template string, which dropped the backslashes of the note check `/\.\.\.$/`, so it matched every note and greyed both buttons after any note. Fixed the same night (a plain string check), and checked on the page as the webview gets it.
- Set-up: `Projects\LipSyncProbe` had no `.cpmodproj`, so REDcode showed "No project open" (the script added one to its copy). Added to the folder itself the same night (`LipSyncProbe.cpmodproj`, as `createProject` writes it).
- Also seen, and changed the same night: the made line's record kept the take's full path (under the user's profile, in a file a modder may share): it now keeps the file name only. Jackie's game lines showed the game's raw `<mothertongue …/>` markup: the list and the line now show the words as said (before, the mother tongue's words, after). Kept as it is: the words box keeps a typed line when the character changes, so the same words can be tried on another voice.

| Step | Do | Expected |
|---|---|---|
| MW3-R1 | As MW3 (Add to Project on Judy's take) | Right after the note "Added: …", **Try in Game** is on |
| MW3-R2 | Pick Jackie; look at his game lines with Spanish in them | The words as said ("Chica! Finally!"), no `<mothertongue` markup; the same in the line's words above the curves |
| MW3-R3 | Open the added line's record (`judy.lines\f_….json`) | `"take"` is a file name (`…-2.timings.json`), no folder |

**MW3-R1 to R3 pass, EDGEweb by script, 2026-12-15** (d268b86, a scratch vsix, REDbridge 0.24.0, EDGEwave 0.3.0, nothing spent). A fresh copy of LipSyncProbe opened as a project by itself. R1: with the "Added: f_4D0160B6C7F86DBE …" note on screen, Try in Game is on. R2: Jackie's list reads "Chica! Finally!", "Hermano! Finally!" and the rest, with no `<mothertongue` anywhere in the tab; the line shows "Chica! Finally!" above the curves. R3: the record's `"take"` is `whispers-home-suspicious-something-3a30d6a747-2.timings.json`. **So MW1 to MW6 pass**; MW7 to MW11 in the game are the owner's.

**MW7 to MW9 pass (the owner, 2026-12-15, game 2.51, REDnode 0.97.0):** REDcode's REDnode package allowed its REDbridge and archive swaps; Try in Game on Jackie's made line took EDGEquest_Q2's `.wem`, asked to install the speaking slots and installed them; pressed again before a restart, it said the game must be started again. **MW10 passes** (the same day, after a game restart): Try in Game had Angie appear in front of V and say the line with her lips moving. **MW11 passes:** pressed again, she said it again. **So Made lines W3 passes, MW1 to MW11.**

### FL1: lip sync, reading the game (without VS Code)

For the Lip Sync tab's first slice ([Made lip sync](research/lipsync.html), "Review, and what is built"). Needs the game (2.5) and REDbridge 0.14.0 or later. Not a test of a released build.

1. `npm run build --workspace packages/lipsync-core`, then `node packages/lipsync-core/scripts/check-lines.mjs`. It starts REDbridge, lists the characters, reads Angie's lines in `mq306_04b_angie_meeting`, reads the clip of "There you are." and V's first three scenes. **Expected:** every line `ok`, then `ok`.
2. The MCP server: `lipsync_lines` with `find: "jud"`, then with `character: "angelica_whelan", scene: "mq306_04b"`; `lipsync_line` on its first line with `tracks: ["jaw_mid_openLipsyncPoseOutput"], every: 30`. **Expected:** judy; 9 lines, the first "There you are."; 99 moving tracks, the jaw with its keys and 49 samples.
3. The page, in a browser: the tab's HTML with the clip from step 1 (an `<outFolder>` after it writes `lines.json` and `clip.json`) sent to it as the extension would. **Expected:** the lines listed, the curves in lanes, the track table with Track names, the value under the pointer.
4. **In VS Code (not run):** **REDcode: Open Lip Sync**, pick a character, pick a line. **Expected:** the voice as a waveform, Play plays it with the playhead over the curves, Change Character, Show More Scenes, the scene filter.

| Run | Result |
|---|---|
| 2026-11-17, REDbridge 0.14.0, game 2.5 | Steps 1 to 3 **pass**. Step 1: 806 characters, all named (v 487, johnny 301, panam 84); lines in 2.6 s (the game's line index loads once), a clip in 0.24 s, again in 0.11 s; 99 of 414 tracks move (lipsync 44, override 30, control 7, pose 18). Found and fixed: a scene can list a character twice (V), so the lines missed a set the count had. Step 3: Play in the browser was not timed (a background tab). Step 4 not run |

### Spike LS1: the jaw on command

The key spike of live lip sync ([Made lip sync](research/lipsync.html#live-lip-sync-a-line-made-while-the-game-runs)): can a script move a live NPC's jaw? It decides whether the live course goes on. Needs the game (2.5), REDbridge, REDnode with Codeware. Not a test of a released build.

**What is tested.** A test archive replaces the women's face graph (`woman_average_sermo.animgraph`) with a copy that has six new nodes before the pose solver (`Sermo`): each adds a number to one track. At rest every number is 0, so the face should look as it always does.

| Track | Set with `SetInputFloat` | Or through the anim feature `edgefab_lipsync` (the game's `AnimFeature_Bump` class) |
|---|---|---|
| `jaw_mid_openLipsyncPoseOutput` | `edgefab_jaw` | `direction` |
| `lipSyncEnvelope` | `edgefab_envelope` | `source` |
| `jaw_mid_openAnimOverrideWeight` | `edgefab_override` | `intensity` |

1. `npm run build --workspace packages/lipsync-core`, then `node tools/probes/lipsync-live/build-jaw.mjs <outFolder>` (a folder outside the repo). **Expected:** every line `ok`, then `ok`; `<outFolder>\tests\edgefab_ls1_jaw.archive` (about 20 KB).
2. Put `edgefab_ls1_jaw.archive` in the game's `archive\pc\mod` folder (with the game closed). In REDnode's Settings add `tools\probes\lipsync-live\ls1-jaw` of this repo as a development folder. Start the game, load a save, stand somewhere quiet. Start REDnode's Test timer.
3. **The control:** look at women in the street. **Expected:** faces as always (talking, blinking). A crash on load or frozen faces means the changed graph is at fault: remove the archive and say so.
4. Switch on **EDGEfab spike LS1** in the Mod Manager. **Spawn the person**. **Expected:** a woman stands facing V; the log says her `face_rig` was found.
5. **Say it** (the bark). Say whether her lips move with the line.
6. Under **3. Inputs**: **jaw 1**, then **jaw 0**. If nothing moves: **envelope 1**, then **jaw 1** again; then **override 1**, then **jaw 1**. Say what the mouth does at each press.
7. If step 6 moved nothing: **All to 0**, then the same presses under **4. The same through an anim feature**.
8. With a way that moved the jaw: **10 a second**, then **30 a second**, then **Stop the wave**. Say whether the jaw opens and closes smoothly; the log gives the time per change.
9. **Remove**, switch the app off, close the game and take the archive out.

**Passes when** the jaw follows the number (step 6 or 7) and the wave is smooth at 30 a second (step 8). If nothing moves the jaw, the spike's next tries are in the plan (the input placed elsewhere in the graph, then a workspot of mouth-shape clips).

| Run | Result |
|---|---|
| 2026-11-17, REDbridge 0.14.0, game 2.5 | Step 1 **passes**: the graph reads as JSON, takes 12 new nodes (475 to 487) and a declared feature, writes back (56,552 bytes), reads back with the new nodes wired as written, and packs (20,480 bytes). The test app is written from REDnode's Animation test and the game's type dump and **has not run in the game**. Steps 2 to 9 not run |
| 2026-11-20, in the game (the owner; REDbridge 0.16.0's archive from the run above, the app from REDnode's apps folder; the app's log read by Claude) | **Pass.** The app ran first time. **Say it:** she spoke a line and her lips read it, so the game's lip sync runs on a spawned NPC outside a scene. **`SetInputFloat` moved nothing**, with the envelope and the override at 1 too. **The anim feature moved the jaw:** 1 an open mouth (not a yawn), 0.5 about half, 0 closed; the envelope made no difference seen (the override not tried this way). **The wave** (through the feature, after the app's wave buttons were changed to use it: 0.2.0) opened and closed at 10, 20 and 30 asked changes a second; 10 a little choppy, 30 better, fine for the most part. **The cost: 46 to 51 ms a change** (making the feature and applying it are two calls, each answered a frame or two later), so 20 asked gave about 13 a second and 30 asked about 13 too (187 of 467 skipped). The control (street faces as always) was not reported either way |

### Spike LS2: mouth shapes

After LS1 ([Made lip sync](research/lipsync.html#live-lip-sync-a-line-made-while-the-game-runs)): can a whole mouth shape, many tracks, be shown from one number, and do shapes in a row read as speech? Needs the game (2.5), REDbridge, REDnode with Codeware. Not a test of a released build.

**What is tested.** The test archive replaces the women's face graph with a copy that holds 13 mouth shapes made by hand (lipsync-core `packages/lipsync-core/src/shapes.ts`, version 0: aa, eh, ee, oh, oo, mbp, fv, th, tdn, kg, sz, sh, r). Each shape is one number in the anim feature `edgefab_mouth` (the game's `AnimFeature_FPPCamera` class, for its many floats); the graph eases the number (a damp node, 14 units a second) and adds it, times a weight, to each of the shape's lip sync tracks (56 weights in all). One call carries every shape. It replaces the same game file as LS1's archive, so only one of the two is in the game at a time.

1. `npm run build --workspace packages/lipsync-core`, then `node tools/probes/lipsync-live/build-shapes.mjs <outFolder>` (a folder outside the repo). **Expected:** every line `ok`, then `ok`; `<outFolder>\tests\edgefab_ls2_shapes.archive`. Then `node tools/probes/lipsync-live/check-shapes.mjs <outFolder>\source\archive\base\animations\facial\_facial_graphs\woman_average_sermo.animgraph`: every line `ok`.
2. With the game closed: take `edgefab_ls1_jaw.archive` out of the game's `archive\pc\mod` and put `edgefab_ls2_shapes.archive` in; the app `tools\probes\lipsync-live\ls2-shapes` into REDnode's apps folder as `edgefab-ls2-shapes` (or as a development folder). Start the game, load a save.
3. **The control:** women in the street, before the app is switched on. **Expected:** faces as always, mouths closed. If mouths hang open, stop and take the archive out.
4. Switch on **EDGEfab spike LS2**, **Spawn the person**. After step 8, stand within 6 m of a woman of the game's own and press **A woman walking by**, then repeat steps 5 to 8 on her (app 0.2.0, for the owner's talking crowd idea, 2026-12-24: LS1 moved only a face REDnode spawned).
5. Press each shape's button in turn, then **Rest**. For each, say whether the mouth looks like the sound on the button (and which look wrong, too strong or too weak).
6. Switch on **As sent** and press a few shapes: say whether the change is a snap now, and a glide with it off.
7. **4 a second**, then **8 a second**, then **Stop**. Say whether the shapes flow into each other.
8. **Say it** ("Hello there, how are you", no sound), then **At half speed**. Say whether it reads as someone speaking.
9. **Remove**, switch the app off. **Then close the game and take `edgefab_ls2_shapes.archive` out of `archive\pc\mod` and `edgefab-ls2-shapes` out of REDnode's apps folder**: the archive replaces the women's face graph, and left in it broke women's faces once (2026-12-11).

**Passes when** most shapes look like their sounds, the easing shows, and the line reads as speech. The shapes are a first guess: which ones are wrong is the result that matters.

| Run | Result |
|---|---|
| 2026-11-20, REDbridge 0.16.0, game 2.5 | Step 1 **passes**: 13 shapes, 56 pose weights, 298 new nodes (475 to 773), the graph 79,225 bytes, the archive 24,576. Found: a new node's `$type` must be its first key or WolvenKit's reader refuses the file; a value used in several places is written once and pointed at (13 damp nodes, not 56). The damp and math nodes are new to this graph (none to copy), so their fields are from the type dump: **untried in the game**. The app has not run. Steps 2 to 9 not run |
| 2026-12-24, REDbridge 0.24.0, game 2.51 | Step 1 **passes** on 2.51 with the calmer shapes (version 1): 13 shapes, 44 pose weights, 262 new nodes (475 to 737), the archive 24,576 bytes. The app 0.2.0 run against a stand-in: a passer-by is taken past a man and the spawned woman, the line sends 15 changes, and her face goes back to rest. Steps 2 to 9 not run |
| 2026-12-24, before it went into the game | **Why the archive held every woman's jaw open** (2026-11-20 to 12-11): the aa shape used the feature's `fov` field, which the game starts at 51, not 0, so the jaw was full open with nothing sent. It also spoilt REDnode's lip tests of 2026-12-11. aa is on `resetPitchSpeed` now, the builder fails if a slot does not start at 0, and the app is 0.2.1. Built again on 2.51, every check `ok` |
| 2026-12-29 | Step 2 done: the owner closed the game, and both files went in through EDGEdeck as one mod, **LS2 mouth shapes test (remove after)** (its deploy added these three files and nothing else). Steps 3 to 9 are the owner's, as RC62 on the Current Tests page (LS2-1 to LS2-6). **Step 9 now: with the game closed, take that mod out in EDGEdeck and deploy** |
| 2026-12-29, 18:26 to 18:42, run by EDGEweb (REDnode 0.106.3, app 0.2.1, archive version 1) | **Not passed: the way in works, about half the shapes are too weak.** LS2-1 and LS2-2 as expected (mouths closed with the app off; a woman's own bark still moved her jaw, started by script, not by the Talk key). LS2-3 **not as expected**, seen on two women: aa, oh, oo and mbp right, fv and th on the second only; eh and tdn a thin gap; ee, kg, sz, sh and r hardly different from Rest; none too strong. LS2-4 unsure: the mouth follows the line at both speeds and closes at the end, but stills cannot say whether it reads as speech. LS2-5 as expected: **a seated, smoking woman of the game's own was driven while she went on smoking**. Easing works (3.3 degrees at the first reading, 11 as sent). A change took 23 to 29 ms at best, 79 to 103 ms in most line runs; all 15 changes of the line went out, 14 in one run. Seen, cause unknown: the seated woman's own bark played with her mouth shut after the app had driven her |
| 2026-12-29, why | The women's neutral face (`idle__neutral__female__default`) holds `lips_together_up` and `lips_together_dn` at 1, and a shape only adds, so the jaw opened behind closed lips. On the offline head, lips held: aa parts them 0.0 mm, ee 0.0, oo 0.5; hold let go: 12.0, 6.3, 3.7. **Archive version 2:** while a shape is sent, the graph lets go of 18 poses that keep a mouth shut by as much (`MouthHolds`), and the consonants th, tdn, kg, sz, sh and r get a small opening of their own (`alone`), since live they are shown one at a time; the vowels are as they were. 13 shapes, 52 pose weights, 18 holds, 323 new nodes. The builder's checks `ok`; `check-shapes.mjs` works the written graph out: nothing sent, every hold times 1 and nothing added. The app needs no change |
| 2026-12-30, 03:42 | Version 2 is in the game, with the owner's yes (EDGEweb's deploy through EDGEdeck, the mod **LS2 mouth shapes test v2 (remove after)**, version 1 off; the archive's sha256 starts f65f2591244223a4, read back here). To run on it: LS2-1 and LS2-3 (steps 3 and 5) by EDGEweb, LS2-4 (step 8, does a line read as speech) by the owner, then step 9 |
| 2026-12-30, 14:17 to 14:22, run by EDGEweb (REDnode 0.106.3, app 0.2.1, archive version 2) | **LS2-1, LS2-3 and LS2-4 passed.** LS2-1: two women of the game's own near V, one seated and one smoking, with mouths closed and faces as always. LS2-3, on a spawned `civilianguard_corporat_ranged1_wa` at 1.6 m: all 13 shapes differ from Rest and none is too strong. Weakest: fv and th look much alike (fv does not tuck the lower lip, no tongue shows in th), and sh hardly pushes the lips out. LS2-4: open on the vowels, closing between, shut at the end, at both speeds; judged from pictures 0.2 to 0.35 s apart, so how smooth it is in motion was not judged. 15 of 15 changes went out each time, 27 to 34 ms each. For later: at half strength aa opens far less than half as wide, so strength does not work as loudness as it is. The pictures were looked at here too. **Left: step 9, the archive out of the game** |
| 2026-12-30, 17:31 | **Step 9 done, so LS2 is finished:** the archive and the app are out of the game (EDGEweb's deploy through EDGEdeck, with the owner's yes; read back here: neither is in `archive\pc\mod` or REDnode's apps folder) |

### The head in the Lip Sync tab (without VS Code)

For the talking head ([Made lip sync](research/lipsync.html#r-face-the-head-in-the-tab-sized-2026-11-20)): a head read and exported from the game, lipsync-core's own face solver, and the head in the tab's page. Needs the game (2.5) and REDbridge 0.16.0 or later.

1. `npm run build --workspace packages/lipsync-core`, then `node packages/lipsync-core/scripts/check-face.mjs`. It reads a crowd woman's head (parts, facial setup, meshes as glTF on the face rig), runs the solver on numbers, solves every frame of "There you are." and reads a man's head. **Expected:** every line `ok`, then `ok`.
2. The page, in a browser: the tab's own HTML with the head viewer's script, the clip of "There you are." and the head its lip sync set's rig belongs to, sent as the extension would. **Expected:** the head shows in place of the mouth sketch; with the playhead in the middle of the line the mouth is open.
3. **In VS Code (not run):** **REDcode: Open Lip Sync**, pick a character and a line. **Expected:** the head shows beside the curves within a few seconds, moves with the voice on Play, turns when dragged; another character's line brings that character's head.

| Run | Result |
|---|---|
| 2026-11-20, REDbridge 0.16.0, game 2.5 | Steps 1 and 2 **pass**. Step 1, 24 checks: 344 bones and 414 tracks; face 121 poses and 255 correctives, tongue 18, eyes 12; the jaw's lip sync output at 1 turns the jaw bone 20.0 degrees, 9.4 at 0.5 (the half-open in-between), 4.7 at 0.25; the upper and lower face, the override weights and the correctives act as the rules say; 0.04 ms a solve; the jaw opens up to 9.4 degrees in "There you are."; a head 1 s the first time, 0.6 s from the cache; the man's head has the same tracks. Before it, by eye: `jaw_mid_open` on the exported head is an open mouth, front and side. Step 2: the clip names the rig of the head it was made on (`h0_019_wa_c__young`), and that head's meshes and setup are found from the rig's folder; at 0.93 s the mouth is open with the teeth showing and the brows raised. The head's message to the page is 2 MB. Meshes are plain colours (no textures), the eyes are white shells, no hair. Step 3 not run |

### Add a Line in the Lip Sync tab

The editor's main use ([Made lip sync](research/lipsync.html)): type a new line, EDGEwave voices it through ElevenLabs, and the audio and its lip sync play on the head. REDcode's part is the lip sync, made from the words and when each letter is spoken (lipsync-core `packages/lipsync-core/src/speech.ts`, version 0: spelling rules and a short list of common words, 13 hand-made mouth shapes).

1. `npm run build --workspace packages/lipsync-core`, then `node packages/lipsync-core/scripts/check-speech.mjs`. Words with evenly spaced letter timings become mouth shapes and a clip; no game, no service. **Expected:** every line `ok`, then `ok`. With words after it, it prints their shapes in time.
2. The page, in a browser: a line typed into the box, made with evenly spaced timings, sent to the page as the extension would. **Expected:** the words, the shapes in the line under them, curves for the jaw, lips and tongue, and the head moving with the marker.
3. **In VS Code, with EDGEwave 0.3.0 or later (its #13):** EDGEwave 0.3.0 or later installed, or F5 with **Run REDcode and EDGEwave (no other extensions)**; **REDcode: Open Lip Sync**, pick a character, type a line, press Enter. **Expected:** EDGEwave asks once before REDcode first spends credits; then the line plays in the character's voice with the head speaking it. **New Take** speaks it again. Say how well the mouth matches the voice, and which sounds look wrong.

| Run | Result |
|---|---|
| 2026-11-20 | Steps 1 and 2 **pass**. Step 1, 23 checks: "mama" is closed, open, closed, open; "the", "you" from the word list; "time" leaves its e silent; "city" starts with an s; letters marked not spoken (a direction in brackets) move nothing; on an m the lips are together and the jaw shut; the mouth starts before the sound. Found and fixed: lips that close must snap (45 ms), or a short vowel beside them never opens; at 14 letters a second a vowel between two closed lips opens to about two thirds. Step 2: "Hello there, how are you my friend?" gave 19 shapes and 16 tracks, and the head moved. Step 3 not run: **the real voice and real timings have not been through it** |
| 2026-11-21, step 3 (the owner; EDGEwave's main beside EDGEfab's) | **It works, with two faults.** A typed line for Panam came back voiced and played on her head. (1) **The voice "very clearly did not sound like Panam"**: EDGEwave's side, told to its session (which voice it used; a clone from a dozen of her lines). (2) **The mouth was "very exaggerated and unnatural"**: EDGEfab's shapes, version 0. Measured after it, over 95 lines of five main characters: the game's jaw peaks at about 0.45 in a line (0.63 at most), lip poses at 0.15 to 0.3, only "lips together" at 1, and the jaw turns about 4.4 times a second; version 0 went to 0.7 and 1 and turned with every letter. **Shapes version 1** takes the game's range and poses: vowels open the jaw, consonants only shut it by their own amount, and the jaw is averaged over about 0.12 s. Step 1 again: 25 checks pass, no pose past 0.59, the jaw turning 5.5 times a second on a fast sentence. **Not seen by the owner again yet.** First try the same day: the test window had loaded the installed EDGEwave of 4 November (no Speak a Line); the message now names which EDGEwave answered |

### Spike A2F: Audio2Face against the game's clip

Can lip movement made from a line's audio alone read better than the game's own on the words the owner finds stiff ([Made lip sync](research/lipsync.html#a2f-finer-mouth-movement-from-audio-sized-2026-11-21))? On the owner's PC only: NVIDIA's Audio2Face-3D container on the RTX 4090, the game's voice lines never leaving it. The setup was recorded in EDGEfab's `docs/dev-setup.md` (Audio2Face); it moves to REDcode's [Development setup](dev-setup.html) when L3 starts.

1. Start the container: `docker run -d --name a2f-nim --network a2f --gpus all -e NGC_API_KEY -v a2f-cache:/opt/nim/.cache -p 52000:52000 -p 8000:8000 nvcr.io/nim/nvidia/audio2face-3d:2.0` (the key from the owner's own environment). **Expected:** `http://127.0.0.1:8000/v1/health/ready` says ready within a few minutes.
2. A line's voice as a WAV (mono, 16-bit, 16 kHz), through NVIDIA's sample client: `a2f_3d.py run_inference voice.wav config/config_claire.yml -u a2f-nim:52000`. **Expected:** `SUCCESS`, and `output_000001\animation_frames.csv` with one row a frame.
3. The CSV through core `arkitClip` (`src/core/lipsync/arkit.ts`) into a clip, written under the lip sync cache as `versions\<clip name>\<version>.json`.
4. **In VS Code (the owner):** open Lip Sync on the character and the line. **Expected:** a row "Lip sync: The game's | Audio2Face | Audio2Face, full strength" under the words; each plays on the same voice and head. Say, for the words agreed, which reads better.

| Run | Result |
|---|---|
| 2026-11-21, the owner's PC (RTX 4090, Docker Desktop 29.9.3, driver 621.24), container 2.0 | Steps 1 to 3 **work**. The container (26.4 GB) was ready about a minute after its first start; the first try failed on its model cache (a Docker volume a non-root container can't write: `chmod 777` on it fixed that). The driver's CUDA 13.5 and Docker Desktop's WSL2 were no trouble. Four of Panam's lines (4.8 to 5.8 s), a few seconds each: **30.0 frames a second, the first frame at 0, 52 ARKit shapes and 16 tongue shapes** in columns `blendShapes.<name>`. **Against the game's own clips:** the jaw follows the game's with r 0.25 to 0.64 at no lag (within 33 ms): in time, and a different performance, not a copy. It is stronger than the game (jaw 0.54 to 0.77 against 0.27 to 0.52; `MouthPucker` up to 1.11 against the game's purse at 0.28), so the "Audio2Face" version is scaled to the game's range (0.65 overall, some poses less). **Its weak point, as feared: closed lips.** Where the game shuts the lips on a b, m or p (lips together at 1), Audio2Face often leaves `MouthClose` at 0 and only lowers the jaw. On stills of one line both look like speech; Audio2Face's mouth is more closed most of the time. **Step 4, the owner's judgement with the voice: not run** |
| 2026-11-21, step 4 (the owner, two lines) | **"Audio2Face reads better."** Full strength is too extreme. One fault seen: on words like "you" and "go" the game's lips move outward as they should, and Audio2Face's stay where they are. **The data agrees:** where the game purses for "go" and "you" (about 0.25), that run had almost nothing (`MouthPucker` 0.06 and 0). **And that run was on the container's default model, James (a man's voice), with Claire's settings**: the model is chosen when the container starts (`NIM_MODEL_PROFILE`), not by the client's settings file. The four lines again on **Claire** and on the **newest model (`multi`, the diffusion one)**, scored against the game's clips (`tools/spikes/a2f/04-models.cjs`), averages: rounding where the game rounds, James 0.25, Claire 0.25, **newest 0.62** (the game 0.20; on "go" and "you" 0.67 against James's 0.06); closed lips where the game closes them, James 0.33, Claire 0.17, **newest 0.84**; the jaw follows the game's less (r 0.32 against 0.47 and 0.50), so it is more its own performance. The tab's versions are now one a model, scaled to the game's range (0.65, rounding kept at 0.6 of that): **Audio2Face 1, newest model**, **2, Claire**, **3, James**; full strength is gone. Each model started in 30 to 40 s. **The owner's look at the newest model: not run** |

## Paired animations: a finisher on demand (P2)

For [Paired animations](design/paired-animations.html): can a small native script start one of the game's own pairs, V and an NPC, outside a fight, and how clean is it? Test script: `tools/probes/paired-animations/EdgePairTest.reds`, in the game's `r6/scripts/EdgePairTest`. It needs Codeware for the keys.

**Before:** REDnode is not needed. The test script is in the game already (r6\scripts\EdgePairTest). Start the game, load a save in first person, stand in the street in Night City with the weapon put away, and make a new save: the test knocks people out, and people or police nearby may turn on V.

| Step | Do | Expected |
|---|---|---|
| P2-1 | Walk up to one person in the street and stand face to face, about 2 m apart. Put the middle of the screen on them and press the up arrow | V plays one of the game's fist finishers on them, and they fall down knocked out |
| P2-2 | Keep watching as the move in P2-1 ends | The view comes back to normal and V can walk and look around at once. **Look:** Did it start and end without a pause, a jump of the view or a T pose? |
| P2-3 | Find another person. Stand a step to one side of them and about 3 m away, put the middle of the screen on them and press the up arrow | The person slides and turns into place in front of V, V stays still, and the move plays as in P2-1. **Look:** Did the person's slide into place look acceptable? |
| P2-4 | Face a third person, about 2 m away, and press the down arrow | The same with a Gorilla Arms finisher, even if V has no Gorilla Arms |
| P2-5 | Say "done" in the REDcode chat, with what the messages at the top of the screen said | The messages gave the frames until each one started, how far each was moved and how far apart they stood |

**Passes when** P2-1 plays. The rest measures it. The log is in `red4ext/logs` under the mod name EdgePairTest. Take the script out of the game when P1 to P4 are done.

The messages show in the game's warning line at the top of the screen, since the scripts' log reaches only CET's console and CET is off in the owner's game.

| Run | Result |
|---|---|
| 2026-12-17, build only | The script compiles with the game's compiler against game 2.51's scripts and Codeware. Not run in the game |
| 2026-12-18, the owner, partly | P2-1 **passed** once (V played the fists finisher on a person in the street). F7 then did nothing: ReShade takes F7 for screenshots. F7 moved to the up arrow and F8 (the owner's EDGEbuilder key) to the down arrow, a stuck run now frees itself after 15 s, and the messages show on screen (nothing reached a log). Steps from P2-1 again |
| 2026-12-18, the owner, after the change | **Pass, every step.** The owner: "It all played well and I didn't notice anything that needs changing right now." Numbers from the messages were not taken: they show for 8 s and reach no file |

## New strikes and a third-person kick (S1)

For [New strike animations](research/strike-animations.html) and [Paired animations](design/paired-animations.html), The view for kicks. Can a mod add strikes to V without replacing the game's, start one from its own key, and pull the view out for a kick? `tools/probes/paired-animations`: `build-strike-test.mjs` makes the archive from the player's own game files, for V as a woman and as a man, and `EdgeStrikeTest.reds` is the script. It needs Codeware and ArchiveXL.

**Before:** REDnode is not needed. The test is in the game's folder already (r6\scripts\EdgeStrikeTest, and EdgeStrikeTest.archive with its .xl in archive\pc\mod). Close the game if it is running, start it again and load a save in first person. Stand outdoors with about 4 m of open space behind V and nobody near.

| Step | Do | Expected |
|---|---|---|
| S1-1 | Press the left arrow. V's fists come up. Click the attack button twice, hitting the air | The first attack is a two-handed sword swing with empty hands, not a punch. The second is the kick clip. **Look:** Did the first attack look like a swing of an invisible sword? |
| S1-2 | Press the left arrow again, then click the attack button twice | V punches as in the normal game. **Look:** Were both attacks the game's normal punches? |
| S1-3 | Press the left arrow to turn the style on again. With the fists up and no attack button, press [ (left bracket) | The kick starts by itself. Look down a little as it plays. **Look:** Did V's leg kick, or did only the arms move? |
| S1-4 | Press ] (right bracket) | The view pulls back behind V, V kicks once, and the view goes back into V's head. It takes about a second and a half. **Look:** Did you see V's whole body with a head, kicking? |
| S1-5 | Press ] (right bracket) again and watch only the camera | Out and back in are short glides, not cuts, and V can walk and look around straight after. **Look:** Were both camera moves smooth, with no flash of the inside of V's head? |
| S1-6 | Press \ (backslash) | The view pulls back for 3 seconds with no kick, then goes back in. V stands as usual |
| S1-7 | Say "done" in the REDcode chat, with what the messages at the top of the screen said | The messages gave the time from the key to the kick, and how long V took to start it in the third person |

**What each step settles:** S1-1 and S1-2, a style with a switch. S1-3, a mod's own buttons, and whether the strike layer moves V's legs. S1-4 to S1-6, the third-person kick. The log is in `red4ext/logs` under the mod name EdgeStrikeTest.

| Run | Result |
|---|---|
| 2026-12-18 | F6 moved to the left arrow (the owner uses F6 elsewhere) |
| 2026-12-18, the owner, run 1 | **S1-1 and S1-2 pass**: our swing played with the style on, and the game's punches came back with it off. **S1-3 failed**: the owner saw no kick after [. **S1-4 failed in part**: V showed whole, with a head, and kicked, but the view did not come back. S1-5 to S1-7 not run |

**Fixes after run 1 (2026-12-18):**
- **The view:** the camera no longer asks for high priority, and its object is removed once the view has blended back, with a new one made for the next time. That is how REDnode's V acting test gave the view back when it worked (2026-11-29).
- **The kick as a strike:** unknown yet whether the attack never started or played with the legs out of sight. A second after [, the screen now says whether an attack started, and the request is dropped if not.

**Retest (S1-R1 to R4):**

| Step | Do | Expected |
|---|---|---|
| S1-R1 | Load a save from before run 1, so V's view is V's own. Press the left arrow: V's fists come up | The message "style on" at the top of the screen |
| S1-R2 | Press [ (left bracket), then look down at V's feet | One of two messages: "the kick sent as a strike", or "no attack started within a second of [". **Look:** say which message, and whether V's leg moved |
| S1-R3 | Press ] (right bracket) | The view pulls back, V kicks, and the view comes back into V's head. **Look:** did the view come back by itself? |
| S1-R4 | Press ] again, then \ (backslash) | The same kick works a second time, and \ moves the view out for 3 s and back. **Look:** did both come back smoothly? |

| Run | Result |
|---|---|
| 2026-12-18, the owner, retest 1 | **S1-R2 answered:** the message was "the kick sent as a strike" and a sound played, but V's legs did not move while the owner looked down in first person. So the strike layer moves V's upper body only: kicks are workspots, seen from outside. **S1-R3 failed:** V kicked in the third person, then stood crouched holding a phone to her ear, and the view stayed outside. Not run: S1-R4 |

**Why, and the fix (2026-12-18):** the workspot plays the kick once and then holds V with nothing to play (it has no exit), so the script must take V out. The frame-by-frame check that did that, and also turned the view and the body back, stopped before the end, most likely on losing the camera's object. Now each step is timed when the run starts and holds the camera itself: the view back at 1.05 s, the body off at 1.3 s, V out of the workspot and the camera's object removed at 1.7 s. The right arrow does all of it by hand.

| Step | Do | Expected |
|---|---|---|
| S1-R5 | Load a save from before the test, restart the game so the new script loads, press the left arrow, then ] (right bracket) | The view pulls back, V kicks, the view comes back into V's head and V can walk. **Look:** did the view come back by itself? |
| S1-R6 | Press ] again, then \ (backslash) | The kick works a second time; \ moves the view out for 3 s and back. **Look:** did both come back smoothly? |
| S1-R7 | Only if a run is left hanging: press the right arrow | The view, V's body and V's control come back at once |

| Run | Result |
|---|---|
| 2026-12-18, the owner, retest 2 | **S1-R5 to S1-R7 pass:** the kick in the third person, the view back into V's head by itself, a second kick, and the view alone out and back. One observation: with \ (the view alone, no clip) V's whole body stands in an odd lean. That is the body with nothing animating it, as the crouch with a phone in retest 1, so the outside view always needs a clip on V. **S1 passes** |

| 2026-12-17, build only | The archive holds 10 files; the kick moves the legs and the hips on V's skeleton (right thigh 0.58, hips 0.46 in the turn's numbers) and the swing only the arms. The script compiles with the game's compiler together with the 23 script files of the other mods in the game. Not run in the game |

## Our own finisher entries and a handshake (P3, P1)

For [Paired animations](design/paired-animations.html). P3: can a mod add a finisher entry of its own, with its own clips and no knockout? P1: a handshake, started from a dialog choice. `tools/probes/paired-animations`: `build-pair-test.mjs` makes `EdgePairTest3.archive` from the player's own game files, and `EdgePairTest.reds` (the P2 script, with Page Up, Page Down and the choice added) starts them. It needs Codeware.

**What the archive holds:** the game's finisher list (`base\gameplay\strike\finisher.es`) with two entries added, `Edge_FistCopy` (the fist finisher's clips copied under our own names and files) and `Edge_Handshake` (V's handshake from the game's Mikoshi scene, and a man's from Phantom Liberty or a woman's from the Militech agent quest, each cut to 3.5 s); four workspots; and the clips. Neither entry has a knockout. The NPC's place comes from the sync offset in each workspot entry: 0.78 m in front for the fists, as the game has it; for the handshake 0.93 m in front and 0.28 m to V's right, measured from the clips' right hands (unverified that the game's right is the clips' right: P3-3 says).

**Before:** REDnode is not needed. The test is in the game's folders already (r6\scripts\EdgePairTest, changed 2026-12-18, and archive\pc\mod\EdgePairTest3.archive). Restart the game so both load, load a save in first person and make a new save. Stand in the street, out of combat. Messages show at the top of the screen. The archive replaces the game's finisher list with a copy that has two entries added, so take it out after the test. **Rebuilt 2026-12-18 after a crash at P3-1: make a new save first, and stop and say so if the game crashes again.**

| Step | Do | Expected |
|---|---|---|
| P3-1 | Face a person about 2 m away, put the middle of the screen on them and press Page Up | V plays the fist finisher on them, as in P2, from our own copy of its files. **Look:** Did the person stay on their feet afterwards (no knockout) and go back to what they were doing? |
| P3-2 | Face another person about 2 m away and press Page Down | The person slides to stand in front of V, both raise their right hands and shake for about 2 s, then both let go and V can walk. **Look:** Did the two right hands meet? |
| P3-3 | Do P3-2 again with a person of the other sex (a man if P3-2 was a woman) | The same, with that person's own handshake clip. **Look:** Did the hands meet this time too, and was the person in front of V's right hand rather than to its left? |
| P1-1 | Walk up to a person until about 1.5 m away and look at them | A choice "Handshake" shows in the game's dialog list, under the title "EDGE test". Look away: it goes |
| P1-2 | Look at the person again and press F (the game's choice key) | The message "Handshake chosen", then the handshake as in P3-2. **Look:** Did it start straight from the choice, with no pause? |
| P1-3 | Walk up to a person who has their own talk choices (a vendor, or anyone with a Talk prompt) and look at them | Say what shows: their own choices, ours, or both |

| Run | Result |
|---|---|
| 2026-12-18, the owner, run 2 (the rebuilt archive) | **P3-1 to P3-3 pass:** our own finisher entries play, with our own files and no knockout, and the handshake plays with a man and a woman. The hands are not exactly on each other, which the owner accepts for now: the point was the paired play. **P1-1 failed:** no choice showed. Likely cause: the script started its look check in `OnAttach`, before V is in the world, and the delay never came (unverified; the same way of drawing a choice worked in the EDGEspace jack-in spike on 2026-12-14). Now it starts in `OnPlayerAttach` and says so on screen. It also no longer writes over a person's own choices |
| 2026-12-18, the owner, run 1 | **P3-1 crashed the game** (Page Up; nothing played). The dump: an access violation in the game's workspot code, reading the second item of a list of one. **Cause:** our workspots named two animation sets for V's bodies but had one `loadingHandles` item; the game takes one per entry, `gameplay` first, then `cinematics`. The handshake's had the same fault. **Fixed:** the builder replaces the fist finisher's entry where it stands, makes the handles again from the entries, and stops when a written workspot's two lists differ. Also: our entries name a harmless real effector (`Effectors.HitReactionTBHCooldown`) where they had none, since all 31 of the game's name one, and the handshake refuses a person whose build has no clip. Not run again yet |
| 2026-12-18, build only | 33 entries in the list, ours two of them; 5 copied fist sets, 3 handshake clips of 3.5 s; the script compiles with the game's compiler together with the other mods' scripts. Not run in the game |

**After run 2 (the owner, 2026-12-18): P1-1's result was a misreading, and the change made for it is taken back.** A choice had shown in run 2, in the small list the game uses for Talk; the owner was expecting the larger quest dialog and so did not try it. The change (the look check started in `OnPlayerAttach`, the choice put back whenever the list did not hold it) made the choice blink: it was drawn again at every check. So the cause given in run 2's row was wrong, and `EdgePairTest.reds` is the version of run 2 again. Not settled: whether what showed in run 2 was our choice or the person's own Talk, which P1-R5 asks.

**Retest (P1-R5 to R7). Before:** Restart the game once so the earlier script loads again (r6\scripts\EdgePairTest, put back 2026-12-18), load a save in first person, out of combat, in a street with people. REDnode is not needed. EdgePairTest3.archive stays in archive\pc\mod until this test is done. P3-1 to P3-3 passed.

| Step | Do | Expected |
|---|---|---|
| P1-R5 | Walk up to a person in the street until about 1.5 m away and put the middle of the screen on them | A choice with the word "Handshake" under the title "EDGE test", in the small list the game uses for Talk. It stays steady, and goes when you look away. **Look:** Does the choice say Handshake, with no blinking? |
| P1-R6 | Look at the person again and press F (the game's key for a choice) | The message "Handshake chosen" at the top of the screen, then the handshake. **Look:** Did the handshake start straight from the choice, with no pause? |
| P1-R7 | Walk up to a person with talk choices of their own, such as a street vendor, and look at them | Say what shows: their own choices, ours, or both |

| Run | Result |
|---|---|
| 2026-12-18, the owner, P1-R5 | The choice says **Talk**: the game's own, which every person has. So our Handshake choice never showed, and P1-1 failed as first recorded, its cause not found. **P1 is dropped (the owner):** the tests are about animations, and nothing in the mod changes that dialog. The choice is out of the script (it is in git, 221fe06). P1-R6 and P1-R7 not run |
| 2026-12-18, the owner, an observation | At the end of the handshake there is a slight flash of the screen before the person goes back to their routine |

**The flash (2026-12-18):** our clip stopped in the middle of the shake. V's view was 14 cm and 22 degrees from where the clip began, and V's hand 77 cm, and a finisher has no blend at its end, so the view jumped back in one frame. The game's fist finishers end exactly where they begin (0 cm, 0 degrees). The handshake now does too: V and the man lower the hand by the way it came up (5.0 s and 5.4 s). Measured on the new clip: 0 cm, 0 degrees.

**Retest (P3-R1). Before:** Close the game, wait about 10 seconds and start it again, so the new archive and script load (archive\pc\mod\EdgePairTest3.archive and r6\scripts\EdgePairTest, 2026-12-18). Load a save in first person, out of combat, in a street with people, and make a new save. REDnode is not needed.

| Step | Do | Expected |
|---|---|---|
| P3-R1 | Face a person about 2 m away, put the middle of the screen on them and press Page Down. Watch the end of the handshake | Both raise their hands, shake for about 2 s and lower their hands again (5 s in all), and V can walk. **Look:** Did the handshake end with no flash or jump of the view? |

| Run | Result |
|---|---|
| 2026-12-18, the owner | **P3-R1 passes:** "It works with no flash now." |

## The Action Camera (AC1)

For [the Action Camera](design/animation-timeline.html#the-action-camera-the-owner-2026-12-18): the Shot lane as a camera for the game, gliding out of V's eyes and back, kept in the clip's record. Built 40d9d88 (2026-12-18). Checked: anim-core's `check:timeline` (six new checks: `actionCameraOf` keys by time, the game's axes, the glides' defaults), both type checks, the build and the unit checks (106). Needs VS Code only (F5 with **Run REDcode**, or a vsix of 40d9d88 or later), REDbridge 0.24.0, nothing spent.

| Step | Do | Expected |
|---|---|---|
| AC-1 | In a copy of AnimProbeD (C:\Users\VYRAL\Documents\AnimProbeD), open the made clip wave_vw (source\archive\animprobed\anims\wave_vw) in the animation view and open its timeline. Leave the view on Orbit | The bar under the view has Key Camera; no Action Camera lane yet |
| AC-2 | Put the time marker at 0.4 s, turn the view to look at V from behind her right shoulder, press Key Camera. Then the marker at 1.2 s, the view from her left, Key Camera | An Action Camera lane under the tracks with two diamonds, its name saying glide in 0.20, out 0.25 |
| AC-3 | Pick Action Camera in the view list and press Play | V's own view (her eyes) at first, a glide out to the first key ending at 0.4 s, the move to the second, and from 1.2 s a glide back into her eyes. **Look:** Did the view start and end in V's eyes, with smooth glides between? |
| AC-4 | Click the first diamond. In the bar, set Glide in to 0.6 and Glide out to 0, then Play again | A slower glide out, starting at about 0 s; at 1.2 s the view cuts straight back into her eyes |
| AC-5 | Press Apply, then open source\raw\animprobed\anims\wave_vw\wave_vw.edgefab.json | An actionCamera field: glideIn 0.6, glideOut 0, two keys at 0.4 and 1.2 whose positions have a negative Y (behind V) and a Z of about 1.5 (head height) |
| AC-6 | Undo until the lane is gone and Apply, or Remove the Action Camera from the lane's right-click menu and Apply | The record has no actionCamera any more |

| Run | Result |
|---|---|
| 2026-12-20, EDGEweb's session by script (a4a1cd8 in a scratch copy, REDbridge 0.24.0, copies of the test projects) | **AC-1 to AC-6 as expected**, AC-3's Look the owner's. AC-5's "negative Y, Z about 1.5" came out only from a view behind V, as it should: its two views were in front and low. Fixed after it: with the view in V's eyes, the Action Camera showed the inside of V's own head (V has a head since PM4; seen in its pictures), and two lines still said Shot |
| 2026-12-20, EDGEweb's recheck of AC-3 (4d38726) | **The inside of V's head is gone.** In V's eyes the picture is plain black in this clip: V is alone and nothing is in front of her. The view now says "V's own view" at those moments. Judge the Look on two people, in The big man and the camera, B-3 |
| 2026-12-20, the owner, on the dev PC (19d72c1, RC49) | **AC-3 passes on two people**, as the recheck asked: B-3 of The big man and the camera, the same glides out of V's eyes and back, passed with B-1 to B-4. With that the test passes |

## Hands held on another body (P7)

For [Hold points](design/pair-mode.html#hold-points-marked-places-on-a-body-agreed-2026-12-18) of the pair mode. Can the game's own arm IK keep a hand on another person while a paired animation plays, when both move and when both hold? The script sends `IKTargetAddEvent` to `ikRightArm` with a slot of the other body and an offset as its target, as climbing does for a ledge. A new pair, `Edge_Hold`, has both people stand 0.6 m apart (0.36 m at first) and sway at the waist (a shoulder moves up to 7 cm each way); no hand reaches in the clips, so a hand on a shoulder is the IK's work. The script measures each palm's distance from its point and shows it at the end. REDnode's IK spike (its `docs/world.md`) asks the same of two spawned people.

Checked: the script compiles with the other mods' scripts; every workspot has its loading handles; by the clips' own numbers each palm can reach its point through the whole sway (0.53 to 0.63 m needed, 0.62 to 0.66 m of arm), and V's view, seen in REDcode's Eyes, has both of the other person's shoulders in it.

**Before:** The test is installed (archive\pc\mod\EdgePairTest3.archive and r6\scripts\EdgePairTest, built 2026-12-18, 15:10). Close the game if it is running, and start it again. REDnode is not needed. Load a save in first person, out of combat and with no weapon in hand, in a street with people, and make a new save: this moves V's arm in a way not tried before.

| Step | Do | Expected |
|---|---|---|
| P7-R4 | Stand still with no weapon in hand, nobody needed, and press = (equals) | Nothing plays. From half a second V's right hand goes to V's own left shoulder for 4 seconds; it may not be in view, so look down a little. At the end a line at the top of the screen starts with "V's hand, no animation:". **Look:** Do you see V's right arm come up? |
| P7-R5 | Walk up to a person of average build, about 2 m away, put the middle of the screen on them and press End | The person stands about 60 cm in front of V, their face and both shoulders in view, and both sway gently from the waist for 7 seconds. From about 1 second, V's right hand goes to the person's left shoulder (on the right of the screen), and it goes back at about 5.5 seconds. At the end a line at the top of the screen starts with "V's hand:" and stays for 20 seconds. Only that line shows.. **Look:** Does V's hand go to the shoulder and stay on it while the person sways? |
| P7-R6 | Face another person of average build, about 2 m away, and press Delete | The same, and at the same time their right hand comes to V's left shoulder (the left edge of the screen; look down and left to see it). The line at the end has a part for "V's hand" and one for "their hand".. **Look:** Do both hands go to a shoulder and stay there, with no shaking? |
| P7-R7 | Face a third person of average build, about 2 m away, and press Insert | The handshake from before, but from about 1.7 to 3.4 seconds V's hand is sent to their palm. The line at the end starts with "V's hand:".. **Look:** Do the hands meet better than in the earlier handshakes (Page Down plays the old one, to compare)? |

| Run | Result |
|---|---|
| 2026-12-18, the owner | **P7-1: not an answer.** "I didn't see V's hand on her shoulder and the camera was also so close I couldn't see what was happening below her shoulders." Two faults of the test: 0.36 m was nose to nose, and the script ended after one frame, before it sent the hold (read from the running game through REDnode: one frame watched, the hold never sent). Both fixed: the two stand 0.6 m apart with V's shoulders forward, the point is measured from the slot and not asked of the position provider, and the watch goes on whatever a measurement does. Retests P7-R1 to P7-R3 |
| 2026-12-18, the owner | **P7-R1: not an answer again.** "I didn't see V's hand in the view" (both shoulders were in it). The watch ended after one frame once more, and the first reason given for it was wrong: a `DelayCallbackNextFrame` asked for from inside another one is lost, as the kick test had already shown. Every look is now asked for at the start, as there. Added: the = key, the same hold with no animation. Retests P7-R4 to P7-R7 |
| 2026-12-18, the owner | **P7-R4 to P7-R7: it works.** "P7-R4 I saw V's right arm move by looking down in first person, but I couldn't tell where it moved to. P7-R5-P7-R7 all worked fine. V's hand was more on the neck of the NPC rather than the shoulder, but it was close." The handshake was "a little worse": V's hand "was not parallel to the NPCs hand the entire time and clipped through their arm". So the game's arm IK runs inside a paired animation, in first person, on V and on an NPC, and on both at once, and the hand follows a point that moves. Still open: the shoulder's offset (the hand sat nearer the neck), and the palm's direction, which was left free here. The script's numbers do not say how close: for the handshake it read 18.1 cm before and 17.7 cm while held, though the hand was seen to move, so a slot probably gives the arm as it was before the IK (not confirmed) |

## Connect an Assistant, and how buttons answer

Two of the owner's asks for every EDGE tool, passed on by EDGEweb on 2026-12-19 and built the same day. **Connect an Assistant (MCP)...** gives an assistant REDcode's MCP server, which now ships inside the extension (`src/assistant.ts`, `src/connectAssistant.ts`). The button states are EDGEfx's `media/buttons.css`, taken as it is, with a flash on each click (`media/buttons.js`). Checked: unit checks (the server goes to its place whole and only what changed goes again; the command line; EDGEfx's file byte for byte and on every page with a button); the placed server answers with its 72 tools and finds REDbridge and the game; the states and the flash in Chrome in a dark and a light theme, also on a button that its own click draws again. Not checked: VS Code itself.

**Before:** Run REDcode from the checkout with any project open. The game is not needed. A script must not press a Connect row on the owner's own profile: it changes their assistants' settings.

| Step | Do | Expected |
|---|---|---|
| CA-1 | Open the "..." menu at the top of REDcode's Project view | It has Connect an Assistant (MCP)..., in a group of its own at the end |
| CA-2 | Pick it, then **Copy the Claude Code command**, and paste it in a text editor | One line: `claude mcp add --scope user redcode`, then Node and a `server.cjs` (in an editor other than VS Code, REDbridge's and the game's folders before them) in `%LOCALAPPDATA%\REDcode\mcp`. That file is there |
| CA-3 | Pick it again, then **Copy a JSON entry** | An entry named redcode with the same file |
| CA-4 | Only if you use Claude Code: pick it again, then **Connect Claude Code**. Start a new Claude Code session and ask it for REDcode's bridge info | A message says REDcode is connected. The session answers with your game folder |
| CA-5 | Open an .anims file. Point at a button above the 3D view, then click Bones twice | The button turns yellow when pointed at, and flashes at each click. **Look:** Do REDcode's buttons answer as EDGEfx's do? |
| CA-6 | Added 2026-12-21 (EDGEfx's pattern). Needs VS Code 1.101 or later with its AI features on (not EDGEkit, which turns the editor's chat off): open the "..." menu at the top of REDcode's Project view and pick Connect an Assistant (MCP)...; then press Escape and run **MCP: List Servers** from the Command Palette | The grey line in the box says "VS Code's own chat already sees REDcode's tools. For any other assistant, pick one below."; the last entry is Reveal the server file. MCP: List Servers lists REDcode. In EDGEkit the grey line says "Pick how to connect an assistant to REDcode's tools." |
| CA-7 | Added 2026-12-26 (EDGEfx's list of assistants). By script only, with REDCODE_CONNECT_HOME set to a scratch folder before the editor starts, so the owner's settings are never read. In the scratch folder: a `.codex` folder, and a `.claude` folder whose `plugins/installed_plugins.json` and `settings.json` name a turned-on plugin with a redcode server. Open the "..." menu at the top of REDcode's Project view and pick Connect an Assistant (MCP)... | The rows, in this order: Connect Claude Code ("connected by the EDGE plugin (plugin:edge:redcode)"), Connect Codex, Copy the Codex command, Copy a JSON entry, Reveal the server file. There is no Copy the Claude Code command |
| CA-8 | In the scratch folder add a `.claude.json` with a redcode entry under `mcpServers`. Open the list again, pick **Connect Claude Code**, then press **Copy the Remove Command** | The row says "connected twice". The message says every tool runs twice and nothing was changed. The clipboard has `claude mcp remove --scope user redcode`, and nothing was run |
| CA-9 | Added 2026-12-27 (five more assistants). By script only, with REDCODE_CONNECT_HOME set to a scratch folder before the editor starts. In the scratch folder make the empty folders `AppData\Roaming\Claude`, `.gemini` and `.codeium\windsurf`, the file `.cursor\mcp.json` with `{"mcpServers":{"pencil":{"command":"p"}}}`, and the file `.config\opencode\opencode.jsonc` with `{ // mine` on its first line and `}` on its second. Open the "..." menu at the top of REDcode's Project view, pick Connect an Assistant (MCP)..., and pick **Connect Claude Desktop**; then the same for Gemini CLI, Cursor, Windsurf and OpenCode. Open the list once more | A Connect row and a "Copy the ... entry" row for each of the five. The first four say "REDcode is connected to ...", with the file the entry went into; each file has a redcode entry under `mcpServers` with `start.cjs` in it. Cursor's file still has pencil, and a copy of it as it was is beside it (`mcp.json.<date>.redcode-backup`), named in the message. OpenCode's says its file is not plain JSON and offers **Copy the Entry**; its file is unchanged, with no copy beside it. No message starts "REDcode: REDcode". At the end the four rows say "connected" |
| CA-10 | The owner's: it writes Claude Desktop's own settings file. With any project open, click the "..." at the top right of REDcode's Project view, pick **Connect an Assistant (MCP)...**, then **Connect Claude Desktop**. Quit Claude Desktop from its icon by the clock, start it again, and ask it: "Use REDcode's bridge info tool: which game folder does it use?" | The message says REDcode is connected to Claude Desktop, where its entry is, and the name of the copy it kept. Claude Desktop asks to use the tool, and answers with your game folder |
| CA-11 | The owner's, only if you use Codex: the same menu, **Connect Codex**. Start a new Codex session and ask it the question of CA-10 | The message says REDcode is connected to Codex. Codex answers with your game folder |
| CA-12 | The owner's, only for one you use of Gemini CLI, Cursor, Windsurf and OpenCode: the same menu, its **Connect** row, then do what the message says and ask it the question of CA-10 | It answers with your game folder, and its other tools are still there |

| Run | Result |
|---|---|
| 2026-12-20, EDGEweb's session by script (4d38726 in a scratch copy, on EDGEkit) | **CA-1 to CA-3 and CA-5 as expected**; CA-5's Look the owner's, CA-4 not run (it changes the owner's Claude Code settings). In an editor other than VS Code the line and the entry also name REDbridge and the game folder, as they should |
| 2026-12-20, the owner, on EDGEweb's results page (EDGEweb's pictures) | **CA-5's Look passes** ("Yes": REDcode's buttons answer as EDGEfx's do). CA-4 not run: it changes the owner's own Claude Code settings. With that the test passes |
| 2026-12-26, built | EDGEfx's list of assistants (the owner's yes for every EDGE tool, 2026-12-26): `src/connect.ts` is EDGEfx's file (8b0103a) with REDcode's names. Kept beside it: `claude` is also looked for where its installers put it, and a connection made before REDcode knows the game folder says so. Unit checks pass over a scratch home and stand-in commands, and EDGEanim's checks run the command itself beside a stand-in plugin. CA-7 and CA-8 not run in VS Code |
| 2026-12-27, built | Five more assistants (the owner's yes for every EDGE tool, passed on by EDGEweb, 2026-12-27): `src/connect.ts` is EDGEfx's file at e7bebd5 with REDcode's names. Also: `codex` is looked for where its installers put it, as `claude` was; a development window (F5) leaves the assistants' server alone until a row is picked; a message says REDcode's name once. Unit checks write a scratch home's files for all five, one that is not plain JSON and one that is read-only among them; EDGEanim's checks run the command itself for Cursor and in a development window. CA-9 to CA-12 not run |
| 2026-12-28, by EDGEweb's script (redcode 9616ed3, theme 7e14725, in EDGEkit 1.143.4, REDbridge 0.25.0, scratch projects, no game) | **CA-1 and CA-7 to CA-9 as expected**: CA-8's copied line is `claude mcp remove --scope user redcode` with nothing changed; CA-9 connected four apps in the scratch home with the others' entries kept, and left OpenCode's file with comments alone. Two fixes from it: that row now says beforehand that REDcode cannot write into such a file, and the paths under the rows have forward slashes, since VS Code's tooltip dropped a backslash before a dot. CA-4 and CA-10 to CA-12 are the owner's; CA-6 needs VS Code with its AI features on |
| 2026-12-28, by EDGEweb's script on fb1efd2 | **The two fixes as expected**: the Connect OpenCode row says it cannot write into a file with comments, and all 14 tooltips match their rows. The server file's path has forward slashes too since |
| 2026-12-30, the owner, on the Current Tests page (9616ed3 or later) | **CA-10 passes**: Claude Desktop, connected from REDcode's menu, answers with the game folder. **CA-11 and CA-12 skipped**: the owner has no Codex, Gemini CLI, Cursor, Windsurf or OpenCode. So those five have been tried only on scratch settings files, never with the assistant itself |
| 2026-12-30, by REDcode's own script on the code of 385fd3f (VS Code 1.151.1 with its AI features on, a scratch profile and scratch home, REDbridge 0.24.0) | **CA-6 passes**: the grey line and the last entry, Reveal the server file, are as written, and MCP: List Servers lists **REDcode**, stopped, since VS Code starts it when it is needed. It was not started from there. Left: CA-4 only, optional, the owner's |

## The big man and the camera in a pair (PM4)

For [bodies](design/pair-mode.html#bodies-as-built-2026-12-18) and [the Action Camera in the script](design/pair-mode.html#the-action-camera-in-the-script-as-built-2026-12-18). Built 2026-12-18. Checked: `check:pair-body` (the feet, the arms, the pair's bodies, Match, the script's choice, carrying them whole) and `check:pair-game` with the camera, against the game's files; the scripts compile with the game's compiler; Add a Body, the body list, Match and Make for Game in Chrome with the real host code. Not checked: the game's name for the big man's build as a person in the street has it, and a camera that moves between keys.

**Before:** Run Heads and marks first if it is still open: it uses the same project. Close the game. In VS Code open the folder E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode and EDGEanim** in Run and Debug and press F5. In the new window use File > Open Folder on C:\Users\VYRAL\Documents\PairGame. The game needs Codeware, and REDnode for B-6.

| Step | Do | Expected |
|---|---|---|
| B-1 | Click the EDGEanim icon on the left and click stand_v in Project. In the editor click the **Pair** tab on the right. Under With, press **Add a Body** and pick Big man | In a few seconds the big man stands in her place, and the list beside the button says Big man. Press Play: his hand goes to V's shoulder and V's to his. **Look:** Does he stand and hold as a big man would? |
| B-2 | Drag the slider under the view to about 1 second. Turn the view to see both from the side, and press **Key Camera** at the top. Then the slider to about 4.5 seconds, the view from the other side, and **Key Camera** again. Press **Apply** above the timeline | An Action Camera lane under the tracks with two diamonds |
| B-3 | Pick Action in the view list at the top (it says Orbit; Action Camera until 2026-12-20) and press Play | V's eyes first, out to the first key, across to the second, and back into V's eyes |
| B-4 | Back to Orbit. In the Pair tab scroll down and press **Make for Game**, then **Pack and Install** in the message (and deploy in EDGEdeck if it asks) | The message says it was made for a woman and a big man |
| B-5 | Start the game, load a save in first person with no weapon in hand, look at a woman of average build within 4 m and press / (slash) | The two hold each other's shoulder, and the view goes out of V's eyes, across, and back as in B-3. Afterwards V can walk and look around. **Look:** Was the camera smooth between its two places? |
| B-6 | Stand where there is room in front of V and tell Claude "big man". Allow it in the game when it asks | A big man stands 3 m in front of V. **Look:** Is he the big build? |
| B-7 | Go within 4 m of him, look at him and press / | The same move with him, at his own height, with the camera. At the top of the screen: stand_v. **Look:** Do the hands sit on the shoulders as in REDcode? |

| Run | Result |
|---|---|
| 2026-12-20, EDGEweb's session by script (a4a1cd8 in a scratch copy, REDbridge 0.24.0, copies of the test projects) | **B-1 to B-3 as expected, and B-4 as far as Make for Game** ("for a woman and a big man"); B-1's Look the owner's. Open: Pack and Install, and B-5 to B-7 in the game |
| 2026-12-20, the owner, on the dev PC (19d72c1) | **B-1 to B-4 pass. B-5 fails:** the view went somewhere dark and came back, and the woman in front of V loaded her textures again. Measured in the running game: the camera went to the world's origin, under the city, as the game takes its place as the world's and the script gave it V's own; and its field of view was turned into the one across, which the game does not use. Both put right the same day, with a finer clock (in a long save it moved 32 times a second) and a later removal of the camera's object. Two readers followed the new script from the owner's own keys: within 0.22 cm and 0.18 degrees of the Action view. Retest: B-4 again with the new build, then B-5 to B-7 |
| 2026-12-20, the owner, on the dev PC (2f666f9) | **B-4 to B-7 pass** ("B-5 to B-7 all worked"): the camera beside V and smooth, with the woman and with the big man; the game read his build as ManBig. With that the test passes |
| 2026-12-20, the owner, on EDGEweb's results page (EDGEweb's pictures) | **B-1's Look passes** ("Yes": he stands and holds as a big man would). With that every step has passed |

## Heads and marks in a pair (PM4)

For [the pair mode](design/pair-mode.html#marks-as-built-2026-12-18): heads on the animation view's bodies, and marks the mod's script is told. Built 2026-12-18. Checked: `check:pair-game` (24, the marks in order among them), the scripts compile together with a small one written as a modder would, and the view in Chrome on V, a man's and a woman's bodies.

**Before:** Close the game. In the window with E:\Modding\Cyberpunk 2077\REDcode press F5 (**Run REDcode**), open the folder C:\Users\VYRAL\Documents\PairGame, and in REDcode's Project view open source\archive\pairgame\anims\stand_v\stand_v.anims. Its two holds from the last test should still be there. The game needs Codeware; REDnode is not needed.

| Step | Do | Expected |
|---|---|---|
| M-1 | In the view list above the 3D view, change **Orbit** to **Eyes** and drag the slider to about 2 seconds | The woman has a head, and her face is in front of you as V sees it. **Look:** Is it about as close as it was in the game? |
| M-2 | Back to **Orbit**. In the **Pair** tab scroll down to Marks. Drag the slider to about 1 second, type grab in the box and press **Add Mark**. Then the slider to about 5 seconds, type release, **Add Mark** | Two rows, grab and release, and two yellow flags with their names on the timeline under stand_woman's track |
| M-3 | Press **Make for Game**, then **Pack and Install** in the message | The message says the mod is installed |
| M-4 | Start the game, load your save in first person with no weapon in hand, look at a woman of average build within 4 m and press / (slash) | The two hold each other's shoulder as before. At the top of the screen, one after the other: stand_v: grab at about 1 second, stand_v: release at about 5, stand_v: end at 7. **Look:** Does grab show as the hands land, and release as they let go? |

| Run | Result |
|---|---|
| 2026-12-20, EDGEweb's session by script (a4a1cd8 in a scratch copy, REDbridge 0.24.0, copies of the test projects) | **M-1 and M-2 as expected**, M-1's Look the owner's. Fixed after it: the names of marks close together were drawn over each other. An empty name box adds a mark named hit, as its grey text says, and Enter adds too. Open: M-3 and M-4, in the game |
| 2026-12-20, the owner, on the dev PC (ade3302) | **M-1 to M-4 pass** ("RC48 all works now"). On the first try the game stopped with a graphics driver error (nvlddmkm 153, "Gpu Crash for unknown reasons"), two seconds after an Alt+Tab; the second try ran through, and the same error is in Windows' log on two earlier days |
| 2026-12-20, the owner, on EDGEweb's results page (EDGEweb's pictures) | **M-1's Look passes** in EDGEweb's picture too ("Yes": about as close as in the game) |

## The app for the game, offered in VS Code

Asked for by the owner on 2026-12-27: EDGEanim for VS Code says so when REDnode is in the game without EDGEanim's own app (`packs/edgeanim`), and installs it (`extensions/edgeanim/src/gameApp.ts`). The app comes from its newest GitHub release, checked against the SHA-256 GitHub lists, and goes straight into REDnode's apps folder. It is not shipped inside the extension, whose own zip is on Nexus Mods, where the app must not be. One that is there already is never written over: it may be a mod manager's linked file.

Checked: the type check and EDGEanim's unit checks (offered once a window, only with REDnode there and the app not; Don't Ask Again; the game folder set later; no internet; a damaged download; Install; one already there left alone). By script on 2026-12-27 the real release, 0.2.0, was downloaded and installed into a made-up game folder. Not run: VS Code itself, and REDnode taking the app while the game runs.

**Before (GA-1 to GA-6):** a made-up game folder, never the real one: an empty file `bin\x64\Cyberpunk2077.exe` and the empty folder `red4ext\plugins\REDnode\apps` in it. A project folder whose `.vscode\settings.json` sets `redcode.gamePath` to it. EDGEanim's state is fresh (a new profile, or Don't Ask Again never pressed).

| Step | Do | Expected |
|---|---|---|
| GA-1 | Open the project folder and click the EDGEanim icon at the far left | A notification at the bottom right: "EDGEanim's app for the game is not in your REDnode yet. It plays your animations in the running game, on a character or on V.", with **Install**, **What Is It?** and **Don't Ask Again** |
| GA-2 | Press **What Is It?** | The wiki's page EDGEanim in the game opens in a tab. Nothing is in the `apps` folder |
| GA-3 | Run **Developer: Reload Window**, click the EDGEanim icon and press **Install** in the notification | Within a few seconds: "EDGEanim 0.2.0 is in REDnode. In the game press F10, open the Mod Manager, switch EDGEanim on and allow what it asks for." The folder `apps\edgeanim` has `mod.mjs`, `rednode-app.json` and `LICENSE.txt` |
| GA-4 | Reload the window again and click the EDGEanim icon. Then run **EDGEanim: Install or Update the App for the Game** from the Command Palette | No notification about the app. The command says "EDGEanim 0.2.0 is in REDnode already, and there is no newer one." |
| GA-5 | Delete the made-up `apps\edgeanim` folder, reload, click the icon and press **Don't Ask Again**. Reload once more and click the icon | It does not ask again. The command still installs it |
| GA-6 | Delete the made-up `apps` folder's parent, `REDnode`, clear GA-5's choice (the global state `edgeanim.gameApp.dontAsk`, or a new profile), reload and click the icon. Then run the command | No notification. The command says REDnode is not in the game, with **How to Install REDnode** |
| GA-7 | The owner's, with the real game folder, whose REDnode has the app already. Start the game and load a save. In File Explorer move the folder `edgeanim` out of `E:\SteamLibrary\steamapps\common\Cyberpunk 2077\red4ext\plugins\REDnode\apps` to the desktop. In VS Code open the folder E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode and EDGEanim** in Run and Debug and press F5; in the new window click the EDGEanim icon at the far left. Press **Install** in the notification at the bottom right | The notification says EDGEanim's app for the game is not in your REDnode yet. After Install, within a few seconds: "EDGEanim 0.2.0 is in REDnode. In the game press F10, ...". **Look:** Is it clear what the notification offers? |
| GA-8 | In the game press **F10** and open **Mod Manager** in the launcher. Find **EDGEanim** in the list, switch it on if it is off, and allow what it asks for. Then delete the `edgeanim` folder on the desktop | EDGEanim is in the list with no restart of the game, and its window opens |

**Updates and EDGEdeck (GA-9 to GA-14, added 2026-12-28), by script:** the same made-up game folder with GA-3's app in it, and nothing of the owner's. GA-12 to GA-14 need EDGEdeck built from its branch `install-release` (7ccf482; its own test 69 there covers EDGEdeck's side), with `edgedeck.libraryPath` on an empty scratch folder and `edgedeck.gamePath` on the made-up game. The global state `edgeanim.gameApp.asked` is cleared before each reload, since GitHub is asked once a day.

| Step | Do | Expected |
|---|---|---|
| GA-9 | Without EDGEdeck: in the made-up `apps\edgeanim\rednode-app.json` change `"version": "0.2.0"` to `"0.1.0"`. Reload the window and click the EDGEanim icon | "EDGEanim's app for the game has an update: 0.2.0. You have 0.1.0.", with **Update**, **What's New** and **Not This Version**. The files are unchanged |
| GA-10 | Press **Update** | "EDGEanim 0.2.0 is in REDnode. It takes the place of 0.1.0. ..." The manifest says 0.2.0, and no file ends in `.new` |
| GA-11 | Set the version back to 0.1.0 and make a hard link to `mod.mjs` in another folder (`mklink /H`). Run **EDGEanim: Install or Update the App for the Game** | "EDGEanim: a mod manager put the app 0.1.0 in the game. Update it there, with 0.2.0 from its page.", with **Open the Page**. No file is changed |
| GA-12 | With EDGEdeck on: empty the made-up `apps\edgeanim` and delete it, add any other small mod to EDGEdeck and leave it waiting. Reload, click the EDGEanim icon and press **Install** | EDGEdeck's Mods view has EDGEanim 0.2.0, on and in the game. The other mod still waits. EDGEanim says it is in REDnode |
| GA-13 | In EDGEdeck turn EDGEanim off and deploy. Reload and click the EDGEanim icon | No offer from EDGEanim |
| GA-14 | Copy the app into `apps\edgeanim` by hand with the version 0.1.0, as in GA-9, with EDGEanim taken out of EDGEdeck's library. Reload, click the icon and press **Update** | EDGEdeck has EDGEanim 0.2.0, on and in the game, and the old files are in its library's `backup` folder |

2026-12-28, by script outside VS Code: the unit checks cover each row of the design page's table (126 pass), with stand-ins for GitHub, EDGEdeck and VS Code. Not run: VS Code itself, and the real EDGEdeck.

2026-12-28, by EDGEweb's script (edgeanim e623f85, redcode 9616ed3, theme 7e14725, EDGEkit 1.143.4, REDbridge 0.24.0, a copy of PairGame, a scratch Desk, no game), on a made-up game folder: **GA-1 to GA-6 as expected**. GA-3 took about a second and left three files and no temporary folder. GA-6 was run again with GA-5's Don't Ask Again cleared: still no notification, and it came once REDnode was back. The notification leaves the corner after about 10 seconds and stays under the bell.

2026-12-29, **GA-7 and GA-8 closed without a run** (asked by EDGEweb, agreed by REDcode's session). They needed the owner to move a folder out of the real game folder, and what they add to GA-1 to GA-6 is only that REDnode takes up a new app folder while the game runs, which is REDnode's own part (its [Overlay apps](https://edgemodders.github.io/REDnode/overlay-apps.html), New and removed packages). EDGEweb saw EDGEanim 0.2.0 in REDnode's list and running in the real game that day, on REDnode 0.106.1. GA-7's Look was judged by EDGEweb, not the owner: the words say what is offered. Not seen by anyone: Install pressed with the game running.

2026-12-28, **passed by EDGEweb's run** (edgeanim ec948d7, EDGEdeck's test build 7ccf482, a made-up game folder; EDGEdeck will not deploy while any game runs, so that one editor was told that none did): **GA-9**, **GA-10**, **GA-12** (link count 2, the release's page as its source, the other mod still waiting), **GA-13** (no offer in 12 s) and **GA-14** (twice; the three older files in `backup` byte for byte, a file of the modder's own left in place). With EDGEdeck's deploy cancelled, EDGEanim says the app "is in EDGEdeck, and not in the game yet. Your next Deploy there puts it in.", which is right.

**GA-11 found a fault:** as expected in a window with no message waiting (3 of 3), but while the message of an earlier install was unanswered, also under the bell, the command did nothing and said nothing. Cause: the install counted as running until its own last message was answered. Fixed the same night, with a unit check that leaves that message unanswered, and the same in Build World Index. An install that does run now says "EDGEanim is still putting the app in the game."

In GA-14 the result went straight under the bell: VS Code does that when more than a few notifications come within 0.8 s (its spam protection, read in its code), and EDGEdeck shows its own there. EDGEanim now waits 0.9 s after EDGEdeck's deploy. Unverified in VS Code.

| Step | Do | Expected |
|---|---|---|
| GA-11R | As GA-11, in the same window right after GA-10, with GA-10's message left alone, once in the corner and once under the bell | The command answers at once, as in GA-11 |
| GA-14R | GA-14 again | The same, and "EDGEanim 0.2.0 is in REDnode. ..." shows in the corner first |

2026-12-28, **passed by EDGEweb's run on f75fabf** (EDGEanim and REDcode f75fabf, EDGEdeck's test build 7ccf482, a made-up game folder): **GA-11R** and **GA-14R**. GA-9 to GA-14 have all passed.

## EDGEanim's own extension (E1)

For [EDGEanim, an extension of its own](design/edgeanim-extension.html#as-built-2026-12-18): the icon and its five views, Create, Desk, Project, Library and Animations, over REDcode's animation editor. Built 2026-12-18 and built again the same day from the owner's first look. Checked: unit checks (14); `desk-check.mjs` (18) over REDbridge and the game (from scratch for a man and for V, a copy of a game clip, a GLB, a pair into a project, the Library and back); the whole extension run outside VS Code with a stand-in for it, every command; REDcode's own editor code on a Desk clip, with no project open and with another one (edit, Undo, a waiting change, a clip made beside it, its exit clip); Create's states in Chrome. Added 2026-12-19, after a modder and the owner could not pick a bone by clicking: a click on any part of the body, the highlight, and Edit a Copy, checked in Chrome on every part of a body. Not checked: VS Code itself.

**Before:** In VS Code open the folder E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode and EDGEanim** in Run and Debug (the list at the top of that view) and press F5. In the new window use File > Open Folder on C:\Users\VYRAL\Documents\PairGame. The game is not needed. Do every step in that new window.

| Step | Do | Expected |
|---|---|---|
| E1-1 | Click the EDGEanim icon in the column of icons on the left: a small figure waving between two corner brackets | Five views: Create, Desk, Project, Library, Animations. Project lists this project's animations, stand_v and stand_woman each named with the other. **Look:** Would someone new know where to start? |
| E1-2 | In Create, set For to V (man) and press **New** | In a few seconds new_animation shows on the Desk, and the animation editor opens on V standing still. **Look:** Does it feel like a figure ready to be posed? |
| E1-3 | In that editor drag the slider to about 2 seconds, move the mouse over V's body in the 3D view, click V's right hand, drag it up by its arrows, and press **Apply** | The bone under the mouse lights up with its name. The arm follows the hand, and Play raises it. Before Apply the Desk shows a dot and "not applied" on new_animation; after it they are gone |
| E1-4 | Point at new_animation on the Desk and click the first icon on its row, **Add to Project** | A message says it is in PairGame and the Desk keeps its copy. Project lists it too |
| E1-5 | On the same Desk row click the second icon, **Add to Library**, and press Enter in the list of folders | Library shows new_animation. Its row has Add to Project and Edit on the Desk |
| E1-6 | Point at the Desk view's title and click the folder icon, **Import a GLB**. Pick C:\Users\VYRAL\Documents\PairGame\source\raw\pairgame\anims\stand_woman\stand_woman.glb, then Woman (average) | stand_woman shows on the Desk and opens in the editor, standing as in the project |
| E1-7 | Point at the Animations view's title, click the funnel, type dance__02 female and press Enter. Click generic_female_average_work__stand__dance__02 in the list | The list is down to a few files, its folders open. The game's dance opens in the animation editor. Click the dancer: a note says the animation is view-only, with an Edit a Copy button |
| E1-8 | Point at that same row in Animations and click its pencil, **Edit a Copy on the Desk**. Pick stand__dance__02__dancing__01 | stand_dance_02_dancing_01 shows on the Desk and opens with its timeline, ready to change |
| E1-9 | On the Desk, point at stand_woman and click the bin, then **Remove** | It is gone from the Desk, and still in Project. It is in the Windows Recycle Bin |
| E1-10 | Only if you want to spend about $0.50 of your own credit: in Create describe a movement and press **Make** | The button says what it is doing and counts the seconds. In about a minute the animation shows on the Desk and opens |

| Run | Result |
|---|---|
| 2026-12-18, the owner | **E1-1 passes** ("The new EDGEanim layout looks really good"). E1-2 to E1-10 not reported. Found on the way: a Library item with no animation file in it (EDGEdirector's old test, Sample wave) answered with an error when clicked; it now says it has no animation file (c1a8f0b) |
| 2026-12-20, EDGEweb's session by script (a4a1cd8 in a scratch copy, REDbridge 0.24.0, copies of the test projects) | **E1-2 to E1-9 as expected**, E1-2's Look the owner's; E1-10 not run, it spends credit. Fixed after it: Remove on a drive with no Recycle Bin failed (it now asks whether to delete for good), and the Clip tab said a figure from scratch was made with Uthana |
| 2026-12-20, EDGEweb's recheck of Remove with no Recycle Bin (4d38726) | It asks whether to delete for good, and Cancel keeps the animation. Fixed after it: Cancel also left its tab closed (it opens again now), and Create was too short for its New button in a small window (it starts taller) |
| 2026-12-20, the owner, on the laptop (main, by F5) | **E1-2 passes** ("Sitting 1 worked"). E1-10, optional, not reported. With that the test passes |
| 2026-12-20, the owner, on EDGEweb's results page (EDGEweb's pictures) | **E1-2's Look passes** in EDGEweb's picture too ("Yes": a figure ready to be posed) |

## Make for Game and Hold Together (PM2, PM3)

For [the pair mode](design/pair-mode.html#pm2-as-built-2026-12-18): a pair made in the animation view, with each person's hand held on the other's shoulder, played in the game by the script REDcode writes. Built 2026-12-18; PM3 joined PM2's test before it was run, so there is one to do. Checked: anim-core's `check:pair-game` (23, against the game's files; among them, the palm read back from the game's own file is 0.01 cm from its place) and `check:pair-hold` (16: a hand on a shoulder that moves, both at once, a grip on each other's forearms, out of reach told, the wrist's bend, End as It Began), both scripts compile with the game's compiler, and the view in Chrome with the real host code: holds both ways, a place marked by a click, Undo, and the game files made from them.

**Before:** Close the game. In VS Code, open E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode** in Run and Debug and press F5. In the new window use File > Open Folder on C:\Users\VYRAL\Documents\PairGame (a small test project: V, a woman and a man, each standing for 7 seconds). The game needs Codeware; REDnode is not needed.

| Step | Do | Expected |
|---|---|---|
| G2-1 | In REDcode's Project view open source\archive\pairgame\anims\stand_v\stand_v.anims. Click the **Pair** tab on the right, press **Add a Person** and pick stand_woman near the bottom of the list. In Ahead type 0.5 | She stands half a metre in front of V, facing V |
| G2-2 | Pause, and drag the slider under the view to about 1 second. In the Pair tab under Hold Together leave the two lists on stand_v: right hand and left shoulder, top, and press **Hold**. In the new hold's To type 5 | V's right hand lies on her left shoulder, and a bar for it shows at the bottom of the timeline. Press Play: the hand goes there, stays while both sway, and comes away. **Look:** Does the hand lie on the shoulder as a real hand would? |
| G2-3 | Drag the slider back to about 1 second. In the first list pick stand_woman: right hand, press **Hold**, and in that hold's To type 5. Then tick **End as It Began** below | Both hands are on a shoulder now, each person holding the other |
| G2-4 | Press **Make for Game** at the bottom of the tab. In the message that comes up press **Pack and Install** (and deploy in EDGEdeck if it asks) | The tab says Made beside the button. A message says the mod is installed |
| G2-5 | Start the game, load a save in first person, out of combat, in a street with people, and make a new save. Look at a woman of average build within 4 m and press / (slash) | She steps in front of V, and the two hold each other's shoulder as in REDcode, for about 4 seconds. At the top of the screen: stand_v. **Look:** Do the hands sit in the same place as in REDcode, and stay there? |
| G2-6 | Look at a man within 4 m and press / | Nothing moves, and the top of the screen says: stand_v did not start: the pair stand_v is made for a woman of average build |
| G2-R1 | Close the game. Close the REDcode test window, press F5 again, and open stand_v.anims in C:\Users\VYRAL\Documents\PairGame. In the **Pair** tab press **Make for Game**, then **Pack and Install** in the message | Both holds are still there. The message says the mod is installed |
| G2-R2 | Start the game, load the new save, look at a woman of average build within 4 m and press / (slash) | As G2-5: she steps in front of V, and the two hold each other's shoulder for about 4 seconds. **Look:** Do the hands sit in the same place as in REDcode, and stay there? |
| G2-R3 | Look at a man within 4 m and press / | As G2-6: nothing moves, and the message says the pair is made for a woman of average build |

Afterwards: **REDcode: Uninstall** takes it out of the game.

| Run | Result |
|---|---|
| 2026-12-18, the owner | G2-1, while running: "when I clicked the anim and the animator tab opened, there was a stillness for a few seconds while it was loading and no loading indicator on screen." Fixed the same day: the page says Opening the file… while REDbridge answers, and the view names each step with a spinner until its clip shows, and while the second person loads |
| 2026-12-18, the owner | While running, two more: the Pair tab's lists and number boxes were the browser's white ones, and "I pressed "Hold" and then CTRL+Z to undo it and it didn't undo. Because I accidentally hit Hold twice." Fixed the same day: every list and box takes the editor's theme; Ctrl+Z and Ctrl+Y undo and redo in the pair when it was touched last (with a Redo button), and a second press of Hold on the same place adds nothing |
| 2026-12-18, the owner | **G2-1 to G2-4 pass** ("Everything worked up until G2-5"). G2-5: "it says the animation was made for a woman of average build, even though I stand in front of one in the game." The script asked for her gender, which the game leaves at None for people in the street (read from the running game: two women and a man, all None); their build says it, `WomanAverage` and `ManAverage`. Fixed the same day; retests G2-R1 to G2-R3 |
| 2026-12-18, the owner | **G2-R1 to G2-R3 pass:** "G2-R1-R3 all work. The camera was a little close for G2-R2 but I could still tell the NPC's arm raised up." The scripts needed a restart of the game; Pack and Play had swapped the archive only, and said so. At half a metre V's view is filled by the other person's face, which REDcode's Eyes does not show, as its bodies have no heads |

## Two people in the view (PM1)

For [the pair mode](design/pair-mode.html#pm1-as-built-2026-12-18): a second person beside a made clip, on one clock, placed and kept in the project. Built 2026-12-18. Checked: anim-core's `check:pair` (21, with REDbridge), both type checks, the build, the unit checks (106), and the view in Chrome over the real REDbridge with the real host code (VS Code stubbed). Not checked there: the tabs themselves, so PM-4 to PM-6 matter most. Needs VS Code only, REDbridge 0.24.0, nothing spent.

**Before:** Open E:\Modding\Cyberpunk 2077\REDcode in VS Code, pick **Run REDcode** in the Run and Debug view and press F5. In the new window use File > Open Folder on C:\Users\VYRAL\Documents\PairProbe (a small test project with two made clips, handshake_v and handshake_man; a copy does as well). To start again, delete source\raw\pairprobe\pairs and any clip ending in _partner.

| Step | Do | Expected |
|---|---|---|
| PM-1 | In REDcode's Project view open source\archive\pairprobe\anims\handshake_v\handshake_v.anims. Click the **Pair** tab on the right, then **Add a Person**, and pick handshake_man at the bottom of the list | A second, sand-colored man faces V a metre away. The Pair tab lists both, handshake_v leading. His track shows under V's on the timeline |
| PM-2 | In the Pair tab type 1.00 in Ahead and 0.20 in Side, then press Play under the view | Both move on one clock. Around 2.5 s their right palms are level along the line between them, V's about 10 cm higher (the clips were made apart; Hold Together in PM3 joins them). **Look:** Are the palms one above the other, about a hand's width apart in height and no more? |
| PM-3 | Press **Move** and drag the green square at the man's feet; press **Turn** and drag the green ring; press **Undo** twice | He follows the drags over the floor and turns on the spot, the numbers changing with him; after the two Undos they say what they said before (1 and 0.2 in PairProbe as it is now) |
| PM-4 | Pause at about 2.5 s. On the timeline click the name handshake_man | His clip opens in its own tab at the same moment, seen from the same spot: the same picture, now with him grey and V sand-colored |
| PM-5 | In handshake_man's tab, on the timeline, pick **Move a Bone** in the **Add** dropdown, on the right hand, and turn the hand clearly. Do not press Apply. Wait a second and go back to handshake_v's tab | His hand is turned here too, and the Pair tab says he has changes not applied yet |
| PM-6 | Close both tabs, run **Developer: Reload Window**, and open handshake_v.anims again | Both are there, in the same place |
| PM-7 | In the Pair tab press **Swap Lead**, then press it again | The man is listed first as leading, and nobody moves in the view; then V leads again |
| PM-8 | Press **Take Apart** and confirm. Then **Add a Person**, pick **Woman (average)** and keep the name it offers | V is alone; then a woman stands still facing V, and the project has a new clip handshake_v_partner, 5 s long |

| Run | Result |
|---|---|
| 2026-12-20, EDGEweb's session by script (a4a1cd8 in a scratch copy, REDbridge 0.24.0, copies of the test projects) | **PM-1 to PM-8 as expected**, PM-2's Look the owner's. PM-4: the second tab's picture is larger, as its 3D view is taller there (the toolbar fits on one line); the camera is the same: everyone is 1.106 times larger, the two views' heights are 312 and 345 pixels. PM-6: the line "changes not applied yet" stays after a reload, as the changes do |
| 2026-12-20, the owner, on EDGEweb's results page (EDGEweb's pictures) | **PM-2's Look is not met** in that picture: "One hand is above the other by what looks like 6-8 inches." Ahead and Side only move the man over the floor, so they cannot close a gap in height: the two clips were made apart, and their hands meet at different heights. Hold Together (PM3) is what joins them; not yet looked into whether the clips themselves should meet. Everything else in PM1 passed |
| 2026-12-20, this session, measured (anim-core's `worldAt` and `placeMatrix`, cross-checked on the bodies and on REDbridge's read-back, all within 0.01 cm) | **The gap is in the clips, and the view draws them exactly.** From 2 to 3 s V's right wrist is 9.2 to 10.1 cm above the man's (1.334 m against 1.236 m at 2.5 s); the bodies are the same size. 0.93 and 0.28 came from P3's probe, fitted over the floor on the wrists (its note already said 7 to 10 cm in height), so the palms sat 7 cm apart along the line and the knuckles 19 cm apart, which is the owner's 6 to 8 inches. No Ahead or Side can close a gap in height. PM-2 now says 1.00 and 0.20 (the palms level along the line) and expects the 10 cm; the meeting is Hold Together's (PM3), which passed in the game |
| 2026-12-24, by EDGEweb's script on fd9f324, in EDGEkit 1.143.4 with scratch projects, no game | **PM-1 to PM-8 as expected**; the texts of PM-3 and PM-5 were out of date, put right. PM-2's Look is the owner's |
| 2026-12-25, the owner, on EDGEweb's results page | **PM-2's Look accepted:** "The left figure's hand is slightly beyond the other persons hand so they are not plumb to each other, but that may not be a problem since they can be re-positioned." The two clips were made apart; Hold Together or a drag joins the hands |

## A list of pairs of our own (P6)

For [Paired animations](design/paired-animations.html) and [The pair mode](design/pair-mode.html). P3 put our entries in a copy of the game's finisher list, `base\gameplay\strike\finisher.es`. Two mods that each do that clash. Can a mod keep its pairs in a file of its own? `EdgePairTest3.archive` now holds `edge_tests\pair\edge_pairs.es` with our two entries, and no file of the game. The script starts them with the game's `CreateEffect`, which takes a reference to a list; Codeware lets a script fill that reference (`EffectRef.set` and `tag`). It also loads the list and its four workspots when the save loads, so a move need not wait for a file.

**Before:** Close the game, wait about 10 seconds and start it again, so the new archive and script load (archive\pc\mod\EdgePairTest3.archive and r6\scripts\EdgePairTest, 2026-12-18). Load a save in first person, out of combat, in a street with people, and make a new save: this starts a move in a way not tried before. REDnode is not needed.

| Step | Do | Expected |
|---|---|---|
| P6-1 | Face a person about 2 m away, put the middle of the screen on them and press Page Down | The handshake, as before. If a message at the top of the screen says a file is not loaded, wait a second and press again |
| P6-2 | Face another person about 2 m away and press Page Up | The fist finisher with no knockout, as before. **Look:** Did both moves start at once, with no pause or T pose? |
| P6-3 | Face a third person about 2 m away and press the up arrow | The game's own fist finisher, and the person is knocked out: the game's list is whole again |

| Run | Result |
|---|---|
| 2026-12-18, the owner | **Pass, every step:** "Each one worked as written. I saw no issues." So a mod keeps its pairs in a file of its own, replaces nothing of the game's, and can load them ahead of time |
| 2026-12-18, build only | The archive holds 13 files, all under `edge_tests\pair`; the list has our two entries; the script compiles together with the other mods' scripts. Not run in the game |

## Search and Filter in the side bar

The owner's rule of 2026-12-20 for every EDGE tool (EDGEweb's `CLAUDE.md`, "Search and Filter in the tools' side bar views"): **Search...** decides what is in a view, **Filter...** narrows whatever it shows. Built 2026-12-21 on three branches (Game Assets and Project; TweakDB, LocKeys and Library; EDGEanim's four views) and merged into one: one header and empty text for every view (`src/viewSearchFilter.ts`, which EDGEanim bundles), one box (`src/viewInputBox.ts`), and one palette shape (the views' buttons are off the Command Palette, and each view has a command named for it). Checked by script: unit checks in both extensions (the matching, the header, the empty text, the number format, the titles, the palette, EDGEanim's views over a stand-in for VS Code). The counts below were read from the game's archives through REDbridge 0.24.0 on 2026-12-21. Not checked: VS Code itself.

**Before:** In VS Code open the folder E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode and EDGEanim** in Run and Debug (the list at the top of that view) and press F5. In the new window use File > Open Folder on C:\Users\VYRAL\Documents\PairGame. Wait until the status bar at the bottom shows REDbridge with a file count. The game is not needed. Do every step in that new window.

| Step | Do | Expected |
|---|---|---|
| SF-1 | Click the REDcode icon in the column of icons on the left. Point at the **Game Assets** view's title and click the magnifier, **Search...**. Type `osprey mesh` and press Enter | The view holds only the hits: a **Files (38)** group with the Nokota Osprey's folder under it (ep1\weapons\firearms\rifle_sniper\nokota_osprey\entities\meshes). The line above the list reads `Search: "osprey mesh" (38 found)`. While the game's r6 folder is missing, the brackets may also say item names could not be loaded |
| SF-2 | In the same title bar click the funnel, **Filter...**. Type `decal` and press Enter | The list narrows to the 10 paths with decal in them. The line reads `Search: "osprey mesh" (38 found) · Filter: "decal"`, and the title bar has one Clear button, directly right of the funnel: **Clear the Filter** (its name shows when you point at it) |
| SF-3 | Click the funnel again | The box opens with `decal` in it. Change it to `zzz` and press Enter: one row reads `Nothing matches the filter "zzz" among the 38 the search for "osprey mesh" found.` **Look:** Is it clear from the line above the list which of the two is on, and which emptied the list? |
| SF-4 | Press Ctrl+Shift+P, type `Clear the Game Assets Search` and pick **REDcode: Clear the Game Assets Search** | The search goes and the filter stays: the line reads `Filter: "zzz"`, and the list says `Nothing matches the filter "zzz".` |
| SF-5 | Click **Clear the Filter** in Game Assets' title bar. Then search `osprey mesh` and filter `decal` again as in SF-1 and SF-2, and click the Clear button twice, slowly | The whole folder tree is back first, with nothing on the line above it. The second time, the first click takes the filter off and the 38 hits stay, and the same button is now **Clear the Search**; the second click brings the tree back and the button goes |
| SF-6 | Press Ctrl+Shift+P and type `Filter` | The list has **REDcode: Filter Game Assets...**, **REDcode: Filter the Project...**, **REDcode: Filter TweakDB...**, **REDcode: Filter LocKeys...** and **REDcode Library: Filter the Library...** (also in a profile with no Library yet, where it brings the Library view forward and opens no box), and no **REDcode: Filter...** on its own. Pick **REDcode: Filter the Project...**: the Project view comes forward with the box open |
| SF-7 | Type `stand_v` in that box and press Enter | The **Project** view narrows to source\archive\pairgame\anims\stand_v\stand_v.anims and the files beside it with stand_v in their path, the folders on the way open. The line reads `Filter: "stand_v"`. Click the funnel on the Project view's title, change it to `zzz`: one row reads `Nothing matches the filter "zzz".` Click **Clear the Filter**: the whole project is back |
| SF-8 | Press Ctrl+Shift+P, type `Search LocKeys` and pick **Search LocKeys...**. Type `silverhand` and press Enter | The **LocKeys** view comes forward with 100 texts. The line reads `Search: "silverhand" (100 found)` |
| SF-9 | Click the funnel, **Filter...**, on the LocKeys view's title. Type `johnny` | As you type the list narrows to 87 texts, and the line reads `Search: "silverhand" (100 found) · Filter: "johnny"`. Change it to `zzz`: one row reads `Nothing matches the filter "zzz" among the 100 the search for "silverhand" found.` Click **Clear the Filter**, then **Clear the Search**: the view is back to its welcome text |
| SF-10 | Point at the **Library** view's title in REDcode and click the funnel. Type `new_animation` | The Library narrows to the new_animation item from EDGEanim's E1 test, in its folder. The line reads `Filter: "new_animation"`. Change it to `zzz`: one row reads `Nothing matches the filter "zzz".` Click **Clear the Filter** |
| SF-11 | Point at the **TweakDB** view's title, click the funnel and type `quadra type66` | After about 12 seconds the first time, the record types with Quadra Type-66 records, and the line reads `Filter: "quadra type66"`. Change it to `zqxjkv`: the line adds `Nothing matches the filter "zqxjkv".` Click **Clear the Filter** |
| SF-12 | Click the EDGEanim icon on the left. Point at the **Desk** view's title, click the funnel and type `new` | The Desk narrows to new_animation, and the line reads `Filter: "new"`. Change it to `zzz`: the line reads `Filter: "zzz" · Nothing matches the filter "zzz".`, with no text under it (the empty Desk's text, What you are working on is kept here..., does not show). Click **Clear the Filter** |
| SF-13 | Point at EDGEanim's **Project** view's title, click the funnel and type `stand_woman` | Only stand_woman is left, and the line reads `Filter: "stand_woman"`. Change it to `zzz`: the line reads `Filter: "zzz" · Nothing matches the filter "zzz".`, and the empty project's text, No animations in this project yet, does not show. Click **Clear the Filter** |
| SF-14 | Point at EDGEanim's **Library** view's title, click the funnel and type `new_animation` | Only new_animation is left, in its folder. Click **Clear the Filter** |
| SF-15 | Press Ctrl+Shift+P, type `EDGEanim: Filter` and pick **Filter Animations...**. Type `dance__02 female` | The **Animations** view comes forward, narrowed to one file, generic_female_average_work__stand__dance__02, with its folders open; the line reads `Filter: "dance__02 female"`. The palette list also had **Filter the Desk...**, **Filter the Project...** and **Filter the Library...**, and no bare **Filter...**. Click **Clear the Filter** |
| SF-16 | Click the Explorer icon (the top icon in the column on the left), then close this window. In VS Code press F5 again; the new window opens on PairGame with the Explorer showing. Without clicking the REDcode or EDGEanim icons, press Ctrl+Shift+P and type `Filter the` | The list already has **REDcode Library: Filter the Library...**, **EDGEanim: Filter the Desk...**, **EDGEanim: Filter the Project...** and **EDGEanim: Filter the Library...**, before either side bar was opened. Pick **EDGEanim: Filter the Project...**: EDGEanim's side bar opens with its Project view and the box open. Press Escape |
| SF-17 | Click the REDcode icon on the left. In **Game Assets**, with no search or filter on, click **base** to open it, then **characters** inside it. Point at the view's title, click the funnel, **Filter...**, type `zzz` and press Enter. Then click **Clear the Filter** in the same title bar | While filtered the view says `Nothing matches the filter "zzz".` After Clear the whole tree is back with **base** open and **characters** open inside it, as you left them |
| SF-18 | In **Game Assets**, with **base** and **characters** still open, click the magnifier, **Search...**, type `osprey mesh` and press Enter. Then click **Clear the Search** | While searching the view holds only the **Files (38)** group. After Clear the whole tree is back with **base** and **characters** open |
| SF-19 | In REDcode's **Project** view (PairGame), under **Archive**, open **pairgame**, then **anims**, then **handshake_man**. Click the funnel on the Project view's title, type `stand_v` and press Enter. Then click **Clear the Filter** | While filtered handshake_man is gone (only stand_v's files show). After Clear, **pairgame**, **anims** and **handshake_man** are open again, with handshake_man.anims showing under handshake_man |
| SF-20 | Waits for the game folder's repair, as SF-11 does. In **TweakDB**, with no filter on, click **Vehicle** to open it. Click the funnel on the view's title, type `quadra type66` and press Enter, then click **Clear the Filter** | While filtered the list holds only the types with Quadra Type-66 records, open. After Clear the whole list of types is back with **Vehicle** open and the others shut |
| SF-21 | In REDcode's **Library** view, with no filter on, open **Quickhacks**, then **Electric** inside it; leave **Sounds** shut. Click the funnel on the Library view's title, type `front door` and press Enter. Then click **Clear the Filter** | While filtered only **Sounds** > **Doors** > **Front door** shows, its folders opened by the filter. After Clear, **Quickhacks** and **Electric** are open again, and **Sounds** is shut, as you had it before the filter |
| SF-22 | Click the EDGEanim icon on the left. In its **Library** view click the **EDGEdirector test** folder to shut it (its folders start open). Click the funnel on the view's title, type `zzz` and press Enter. Click the funnel again, type `wave` and press Enter, then click **Clear the Filter** | While filtered by `zzz` the view says `Nothing matches the filter "zzz".` Filtered by `wave`, **EDGEdirector test** is open with **Sample wave** showing in it. After Clear **EDGEdirector test** is back shut, with Sample wave hidden inside it |
| SF-23 | In EDGEanim's **Animations** view, with no filter on, click the top folder, **base** (it may read base\ and the one folder inside it), to open it. Click the funnel on the view's title, type `zzz` and press Enter, then click **Clear the Filter**. Click the funnel again, type `dance__02 female` and press Enter, then click **Clear the Filter** | After the first Clear **base** is open again and the folders inside it shut. After the second, the folders the filter opened by itself are shut again, and **base** is still open |
| SF-24 | In each of these views, one at a time, click the funnel, type `stand` and press Enter, then click **Clear the Filter**: in REDcode **Project**, **Game Assets**, **TweakDB**, **LocKeys** and **Library**; in EDGEanim **Desk**, **Project**, **Library** and **Animations**. In LocKeys first click the magnifier and search `door` | The funnel is filled in while the filter is on and hollow again after Clear, in the same place, with **Clear the Filter** directly right of it. A click on the filled funnel opens the same box with the words in it |
| SF-25 | In REDcode's **Project** view (PairGame) click the funnel, type `stand` and press Enter. Click the **anims** folder to fold it. Click the funnel and change the words to `stand_`. Then click **Clear the Filter** and open **pairgame** | The filter opened every folder by itself. **anims** stays folded after the words change, and is still folded after Clear |
| SF-26 | Click the funnel again, type `stand` and press Enter. Then click **Clear the Filter** | A new filter opens **anims** again, so its matches show. After Clear it is folded, as you left it |
| SF-27 | In **Game Assets** click the magnifier, type `osprey mesh` and press Enter. Click the **Files (38)** group to fold it. Click the funnel, type `decal` and press Enter. Then click **Clear the Filter** | **Files** stays folded, with (10) while the filter is on and (38) after |
| SF-28 | In REDcode's **Project** view click the funnel, type `stand` and press Enter. Then the same in EDGEanim's **Library**. In REDcode's **LocKeys** click the magnifier, type `door`, press Enter, then click the funnel, type `lock` and press Enter | Beside the title: **filter** in Project and in Library, and the language, then **search · filter**, in LocKeys. The full line with the words stays above the rows. Clear takes each word away |
| SF-29 | With the REDnode HUD theme from this build: click a folder row in REDcode's **Project** view (a click on a file opens it, and the keyboard goes to its tab), then press the Down arrow; then click the funnel and look at its box | The ring round the chosen row and round the box is cyan, not yellow. The chosen row's text is still yellow |
| SF-30 | In REDcode's **Game Assets** look at the magnifier, **Search...**, on the view's title. Click it, type `osprey mesh` and press Enter. Point at the magnifier, then click it and press Esc. Click **Clear the Search**. Then the same in **LocKeys**, with the word `door` | The magnifier is an outline at first. While the search is on it is filled in, at the same place and size and in the colour of the icons beside it, still named **Search...**, and a click opens the box with the words in it. Esc keeps the hits. After Clear it is an outline again |

| Run | Result |
|---|---|
| 2026-12-21, built (this commit), by script | Typecheck, build and unit checks pass in both extensions; not run in VS Code. SF-11 waits for the game folder's repair |
| 2026-12-21, fixes from a second reading, by script | A filter that empties EDGEanim's Desk or Project no longer also shows the view's "nothing here yet" text (SF-12, SF-13); the palette's Filter the Library... in REDcode and EDGEanim's four Filter commands are listed before their side bar has been opened (SF-16; in EDGEanim, with nothing to filter yet, the command shows the view, whose text says what is missing, and opens no box); a failed LocKeys search drops the earlier search's hits and names its own words in the header (not in the hand test: it needs REDbridge to fail). Unit checks pass in both extensions; not run in VS Code |
| 2026-12-21, EDGEweb's session by script (87b912b in a scratch build, on EDGEkit, REDbridge 0.24.0, a scratch copy of PairGame; the game folder had no r6) | **SF-1 to SF-5 and SF-7 to SF-16 as expected; SF-6 in part; SF-11 not run** (TweakDB, no r6). SF-3's Look is the owner's. SF-1: item names could not load (no tweakdb.bin), and the line says so. SF-6: in a new profile with no Library yet the palette had no Filter the Library... (it showed once a Library was set up). Also seen: at the side bar's starting width the empty row was cut before it named the filter; with a filter on, the Project view's "..." button was pushed past the view's edge (11 buttons); TweakDB's record picker had a magnifier; the Library's empty row had a funnel where the others have an i |
| 2026-12-21, fixes after EDGEweb's run, by script | The palette's Filter the Library... shows always (with no Library it brings the view forward, whose Set Up the Library... says what to do); the empty row names the filter first (`Nothing matches the filter "zzz" among the 38 the search for "osprey mesh" found.`); New Project moves into the Project view's "..." menu while a project is open; Open TweakDB Record... has a go-to-file icon; the Library's empty row has the i. Unit checks 131 pass, EDGEanim's pass. Not run in VS Code. Left for the owner's answer (EDGEweb's question to every tool): the order and icons of the four Search and Filter buttons |
| 2026-12-21, EDGEweb's recheck by script (584ae07 in a scratch clone, on EDGEkit, the side bar 300 px) | **All six points as expected** (11 checks; SF-11 not run). SF-3 and SF-9: the empty row names the filter in the part that shows at 300 px ("Nothing matches the filter "zzz" among t…"), the whole sentence on pointing. SF-6 with no Library: the palette's Filter the Library... brings the Library view forward with Set Up the Library... and opens no box. The Project view with a filter on: ten buttons, "..." inside the edge, New Project in its menu. TweakDB's record picker has the go-to-file icon. The Library's empty row has the i. Seen: New Project lacked the three dots New File... has (fixed after: New Project...). Open: SF-3's Look, retaken in the new wording (the owner, RC52), and SF-11 after the game folder's repair |
| 2026-12-21, built, by script | Open folders across a filter or a search (SF-17 to SF-23; EDGEfx found it, its efccda6): VS Code forgets a row's open state once a filter or a search hid it, so Game Assets, TweakDB, the Library and EDGEanim's four views now keep which folders the modder opened and shut (`src/openRows.ts`, shared, EDGEanim bundles it) and give each its state back after Clear; the folders a filter opened by itself go back to what the modder had. The Project view kept its own already (since 0.10.16, not kept while filtered); LocKeys has no folders. Unit checks: REDcode 141 pass (two new: the helper across a filter, every view following it), EDGEanim's pass (the Animations view over the stand-in: opened, filtered away, cleared, open again; the filter's own rows not kept). Typecheck and build pass in both. Not run in VS Code; EDGEanim's Desk and Project (a clip with exit clips under it, shut, stays shut) have no hand step, as PairGame and the Desk hold no exit clips. SF-20 waits for the game folder's repair |
| 2026-12-21, a fix from a second reading, by script | EDGEanim's Library and its Desk and Project clips drew a folder (or a clip with exit clips) shut while a filter was on, when the modder had shut it and a filter hid it in between, so a match sat inside a shut folder. Filtered, a Library folder is now another row (`f:folder:`), drawn open and not kept as the modder's; a clip is drawn open while filtered (its id stays, so a selected clip stays selected). SF-22 has a `wave` step for it. EDGEanim's unit check runs its Library over a scratch Library across `zzz`, `wave` and Clear (six new checks, all pass); REDcode's unit check (141 pass) looks for both. Typecheck and build pass in both. Not run in VS Code |
| 2026-12-21, the owner, on EDGEweb's results page (the picture retaken on 584ae07) | **SF-3's Look passes** ("Yes": the line above the list makes clear which of the two is on, and which emptied the list). Left: SF-11 and SF-20 (TweakDB) and SF-1's item hits, runnable since the game folder's repair, and SF-17 to SF-23, all by script |
| 2026-12-23, one Clear button (the owner, through EDGEweb), by script | Clear the Filter and Clear the Search share one place and one icon, the filter's first; the palette clears a search alone. SF-2, SF-4 and SF-5 changed with it. Typecheck, build and unit checks pass. Not run in VS Code |
| 2026-12-24, by EDGEweb's script on fd9f324, in EDGEkit 1.143.4 with scratch projects | **SF-1 to SF-23 as expected**, TweakDB and the item hits included (`samurai jacket`: Items (6) above Files (19); `osprey` finds files only, 38). SF-11's word was wrong, since TweakDB has records with zzz in their names; the step uses `zqxjkv` now. SF-11's 12 seconds was not timed. Clear the Filter is directly right of the funnel in all nine views. Seen: a filter on an empty Desk left no line to say so, fixed the same day (the line names it, over the Desk's own text; not run yet) |
| 2026-12-25, built, by script | Two rules of the owner's for every EDGE tool, from EDGEweb's results page: the funnel is filled in while a view's filter is on, and a row folded by hand under a filter stays folded (SF-24 to SF-27). VS Code sends no event for a row drawn open by itself, tried with a small extension, so every fold it reports is the modder's. In a test copy of VS Code with a copy of PairGame: SF-25, and the same in EDGEanim's Library, as expected, the funnel filled and hollow in both views. Unit checks pass in both extensions. Not run: the other views in VS Code, SF-26 and SF-27 |
| 2026-12-26, built | The owner's answers through EDGEweb's results page: the state in full on a line above the rows (as it was) with a short word beside the view's title (SF-28), one cyan focus colour in the theme (SF-29), and a box that narrows rows is called a Filter (the Lip Sync tab's **Filter scenes**, the CR2W editor's **Filter rows** and **Filter parts**). Unit checks and typechecks pass; SF-28 and SF-29 not run in VS Code |
| 2026-12-28, by EDGEweb's script (redcode 9616ed3, theme 7e14725, in EDGEkit 1.143.4, REDbridge 0.25.0, scratch projects, no game) | **SF-24 to SF-29 as expected**, SF-24 in all nine views, the line on a filtered empty Desk too. SF-29's step said to click a file, which opens it; it says a folder row now. Seen: with the side bar 300 px wide and a filter on, pointing at the Project view cuts its title and hides the word, since VS Code gives the room to the buttons; the full line above the rows stays. `stand` left the top folders of Game Assets (3,062 hits) and Animations (1,000) shut: meant so, folders open by themselves up to 300 and 400 hits |
| 2026-12-28, built, by script | The filled magnifier (SF-30; the owner's rule of the day for every EDGE tool, with EDGEweb's icon font). In a test copy of VS Code, in Game Assets and LocKeys: the outline, then the filled one at the same place in the same colour while the search is on, then the outline after Clear. The box opened from the filled one not tried |
| 2026-12-28, **passed by EDGEweb's run on f75fabf** | **SF-30**, in Game Assets and LocKeys, the box from the filled magnifier and Esc too |

## A click through what draws nothing (#65)

From EDGEmat ([REDcode issue #65](https://github.com/Edgemodders/REDcode/issues/65)): the game's dumpster has a part, `off`, that wears an invisible material and lies in front of its graffiti, so a click on the graffiti picked a part nobody can see. A click now goes through a part that is cut out at that spot (`webview/drawnAt.ts`, the same alpha test the picture is drawn with). In the plain shading, where the part is drawn, it can still be clicked.

**Before:** In VS Code with REDcode and EDGEmat installed, open the folder C:\Users\VYRAL\Documents\PairGame (or a copy) and wait until the status bar at the bottom shows REDbridge with a file count. The game is not needed.

| Step | Do | Expected |
|---|---|---|
| CT-1 | In REDcode's **Game Assets** open base\environment\decoration\garbage\bins\medium_dumpster\medium_dumpster_a.mesh. In its 3D view pick the look `appearance_4` and EDGEmat's shading, and wait for the graffiti. Click five spots on the graffiti and stickers, on different sides | Each click marks what you see there in the **Submeshes** list: a decal's row or the metal's, never the row of `off`. A click on a decal's clear edge picks the metal under it |
| CT-2 | Click the row of `off` in **Submeshes**, then press Esc | The row is marked, and its outline shows where the part is. Esc clears it |

| Run | Result |
|---|---|
| 2026-12-28, built | The unit check covers holes, tiled and turned maps, a second UV set and an unreadable image. Not run in VS Code |
| 2026-12-28, by EDGEweb's run on f75fabf | **CT-1 passed.** CT-2: the row, the outline and Esc work, but the outline filled with yellow grain where several parts lie in one plane, as they do on this mesh |
| 2026-12-28, fixed the same night, by script | Each part is drawn for the outline at a depth of its own, by its place in the list (`webview/partOutline.ts`), so parts in one plane no longer take turns pixel by pixel. In a test copy of VS Code on this mesh, in the plain shading: rows 6, 7, 2 and 5 (`off`) and 0 (the metal) each with a clean line and no grain. Not looked at in EDGEmat's shading. CT-2 to run again |
| 2026-12-28, **passed by EDGEweb's run on 01402c9** | **CT-2** (rows 5, 6, 7, 2 and 0, each from four angles, in EDGEmat's shading and in the flat colours: no grain, no fill) and CT-1 again. Seen: row 2's outline cut by the `off` parts over it, where nothing is drawn |
| 2026-12-28, fixed the same night, by script | A decal or glass no longer cuts the outline of what is behind it, and a cut-out part does so only where it draws something. In a test copy of VS Code in EDGEmat's shading with `appearance_4`, the graffiti side: rows 0, 2, 4 and 6 each with one clean line, cut only by the padlock and the handles that stand in front. Not looked at: hair and glass |
| 2026-12-29, by EDGEweb's run on 8497cf5, in EDGEmat's shading | **Glass passed** (`neon_24_open_arrow_a.mesh`: the frame keeps its full line behind the glass, the glow and the glass each outlined alone). **The dumpster passed** (row 2 from eight angles: clean, no dots). Hair (`hh_085_ma__takemura.mesh`): usable, but where strands cut the line it clumped into yellow smears |
| 2026-12-29, mended, by script | Only a solid part cuts the outline of what is behind it now; hair, leaves and other cut-outs do not. In a test copy of VS Code: all four parts of that hair have one clean line, and the dumpster's rows 0 and 2 are as before |
| 2026-12-30, by EDGEweb's run on 3fc4c0a with EDGEmat e1e5afa, in EDGEkit, no game | **The outline's last parts as expected**: hair (`hh_033_wa__player.mesh`, flat colours) clean with no smears, the hidden cap a faint thin line; the Arasaka window's glass clean; `z_decals_a` on `medium_dumpster_a.mesh` a whole, solid line, over the metal rim too. The upright row of pale dots left of the middle is `z_decals_f`'s own picture |

## Packing any project, with others added (#67)

From EDGEfactory ([REDcode issue #67](https://github.com/Edgemodders/REDcode/issues/67)): `REDcodeApi.pack` with a project, other projects to add, and a folder for the result. The test tool makes three tiny projects in a temp folder of its own and packs them twice at the same time.

**Before:** In VS Code open the folder E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode with Opens Test (no other extensions)** in Run and Debug (the list at the top of that view) and press F5. Do the steps in the new window, with no project open, once the status bar at the bottom shows REDbridge with a file count. The game is not needed.

| Step | Do | Expected |
|---|---|---|
| PK-1 | Press Ctrl+Shift+P and run **Opens Test: Pack Projects Together** | A tab opens with the result. Its last line reads `All as expected.` Above it: two packs asked for at once, both done, with 3 files in the archive; `base\test\shared.txt` in more than one project, `two` and then `master`; the projects' folders unchanged |
| PK-2 | Look at REDcode's **Project** view | No project is open there, as before the command |

| Run | Result |
|---|---|
| 2026-12-28, built, by script | The unit check covers who wins, the ArchiveXL files, tweaks, custom sounds, a REDmod and the errors in words. With the real REDbridge 0.24.0, two scratch projects of a game mesh each: one archive of 2 files, read back, the added project's folder written `Base` in capitals in the archive as `base`. In a test copy of VS Code, with a project open: PK-1's command says `All as expected.` PK-2 not run |
| 2026-12-28, **passed by EDGEweb's run on f75fabf** | **PK-1 and PK-2** |

## Actions on a clicked part (#57)

From EDGEfab, for its GM3 ([REDcode issue #57](https://github.com/Edgemodders/REDcode/issues/57)): a tool opens a model with `openModel(file, { partActions })`, the modder right-clicks a part in the 3D view and picks one of the tool's actions, and `onPartAction` tells that tool the part's material, submesh, level of detail and the point clicked, in the model's own space. Built 2026-12-21 (`src/partActions.ts`, the menu in `webview/meshViewer.ts`, the hosts in `src/meshViewer.ts` and `src/cr2wEditor.ts`, `REDcodeApi.onPartAction`; [Extension API](api.html#actions-on-a-clicked-part)). The Opens Test makes its own crate, a GLB of two parts (`tools/test-extensions/opens-test/crate.js`), so steps PA-1 to PA-8 need no game and no project. Checked by script: unit checks (the list, the menu, the event, the point through a known transform and back to the game's axes, the caller read off a call stack, who hears a pick, the crate's bytes); the GLB viewer page in Chrome with the crate and a stand-in host (the menu on the lid and on the body, the keyboard, Escape, no menu after a right drag, on empty space or with the actions taken away; the lid's pick gave y 0.9, its top). No hover highlight: it would raycast on every mouse move and fight the shading's shared materials; the part's box is outlined while its menu is open instead. Not checked: VS Code itself, and the `.mesh` path (PA-9) at all.

**Before:** In VS Code open the folder E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode with Opens Test (no other extensions)** in Run and Debug (the list at the top of that view) and press F5. Do every step in the new window. The game and a project are not needed until PA-9.

| Step | Do | Expected |
|---|---|---|
| PA-1 | Press Ctrl+Shift+P, run **Opens Test: Open a Model with Part Actions** and pick **The test crate** | A tab titled **Test crate** opens on a 3D view of a box with a thinner slab on top. The side list on the right reads `0 body` and `1 lid` (the start the names share is left out; the tooltip has the whole name) |
| PA-2 | Right-click the top face of the slab on top (the lid), not its thin side, without moving the mouse while the button is down | A small menu opens at the cursor: `crate_lid` in yellow on top, then **Paint This Part** and **Show Position**. The lid has the selection's yellow outline, and Paint This Part has the keyboard (a thin cyan ring). **Look:** Is it clear from the name on top and the yellow outline which part you clicked? |
| PA-3 | Click **Show Position** | The menu goes; the lid stays selected, with its yellow outline. A message at the bottom right reads `Opens Test got openstest.where on crate_lid (submesh 1, LOD 1) at (x, 0.900, z) in the GLB's axes, Y up, in crate.glb`, x and z between -0.52 and 0.52. A click on the lid's thin side is a right pick too: its middle number is then between 0.800 and 0.900 |
| PA-4 | Right-click the side of the big box (the body). Press the Down arrow key, then Enter | The menu is named `crate_body`. Down moves the ring to Show Position; Enter picks it: the message names `openstest.where on crate_body (submesh 0, LOD 1)`, with its middle number between 0 and 0.8 |
| PA-5 | Right-click the body and press Escape. Right-click it again and click on the dark background of the view | The menu closes each time, with no message |
| PA-6 | Hold the right mouse button down on the body, drag about 5 cm sideways and let go. Then right-click the dark background, away from the crate | The view pans, and no menu opens. On the background no menu opens either |
| PA-7 | Press Ctrl+Shift+P and run **Opens Test: Take the Part Actions Away**. Right-click the lid | A message reads `Opens Test took the part actions off crate.glb.` The right-click opens no menu: the view is as it was before part actions |
| PA-8 | Run **Opens Test: Open a Model with Part Actions** again and pick **The test crate**. Right-click the lid | The same Test crate tab comes forward, and the right-click opens the menu with the two actions again |
| PA-9 | Needs REDbridge running (the status bar at the bottom shows it with a file count). Use File > Open Folder on C:\Users\VYRAL\Documents\PairGame and wait for REDbridge. Click the REDcode icon in the column of icons on the left, then in **Game Assets** open base > environment > decoration > garbage > bins > medium_dumpster, right-click medium_dumpster_a.mesh and pick **Add to Project**. Run **Opens Test: Open a Model with Part Actions**, pick **A model I pick...** and choose C:\Users\VYRAL\Documents\PairGame\source\archive\base\environment\decoration\garbage\bins\medium_dumpster\medium_dumpster_a.mesh. When its 3D view shows, right-click the dumpster's body and pick **Show Position** | The mesh opens in REDcode's editor on its 3D view. The menu is named after the material the appearance shown gives that part. The message names that material, a submesh, `LOD 1` and the appearance, at a point `in the game's axes, Z up`, the last number the height above the dumpster's base |

| Run | Result |
|---|---|
| 2026-12-21, built (this commit), by script | Typecheck, build and unit checks pass; the GLB viewer page with the crate in Chrome as in PA-2 to PA-7. Not run in VS Code; PA-9 not run at all |
| 2026-12-24, by EDGEweb's script on fd9f324, in EDGEkit 1.143.4 with scratch projects, no game | **PA-2 to PA-9 as expected**, PA-1 too but for the names in the list, which leave out what they share since #64 (the step says so now). PA-2's Look is the owner's |
| 2026-12-25, the owner, on EDGEweb's results page | **PA-2's Look: no plain yes.** "I'm not sure what the menu option "Say Where I Clicked" means and it has too many words." That row is the Opens Test's own, a test tool nobody else has; REDcode's own part of the menu is the part's name on top and the look. It is **Show Position** now, and the Look is asked again |
| 2026-12-28, by EDGEweb's script (redcode 9616ed3, theme 7e14725, in EDGEkit 1.143.4, REDbridge 0.25.0, scratch projects, no game) | **PA-3's new message as expected.** PA-2: since #64 a right-click selects the part too, so the yellow outline was drawn and #57's cyan box showed only as thin lines inside it. The box is gone now: the one mark is the selection's outline, and the Look asks about that |
| 2026-12-28, by EDGEweb's script on fb1efd2 | **PA-2 as expected**: the name in yellow on top, and only the yellow outline, on the lid and on the body. The Look is the owner's, with two new pictures on EDGEweb's results page |
| 2026-12-28, the owner, on EDGEweb's results page | **PA-2's Look passed**: "Yes", it is clear which part was clicked. That closes the test |

## A tool's section and live materials in the 3D view (#62)

From EDGEfab, for its Match Materials demo ([REDcode issue #62](https://github.com/Edgemodders/REDcode/issues/62)): a tool that opened a `.glb` or `.gltf` with `openModel` shows its own section in the side panel, on a tab beside **Submeshes** since 2026-12-24 (a title, a line, a bar, buttons, a row per part) and sets the parts' materials in place, with the camera left where it was. A working row's part pulses in cyan, pointing at a row outlines its part, **Before** and **After** switch between the model's own materials and the set ones, and the section's buttons come back to the tool through `onModelEvent`. Built 2026-12-22 (`src/modelSection.ts`, the section in `webview/meshViewer.ts`, the host in `src/meshViewer.ts`, `REDcodeApi.setModelMaterials`, `setModelSection`, `updateModelRow`, `onModelEvent`; [Extension API](api.html#a-tools-section-and-live-materials)). The Opens Test makes its own crate, so the steps need no game and no project. Checked by script: unit checks (a section and its rows checked, bad input refused, a row merged, the event only from a button shown, only the opener changes and hears, closing drops it, the test's PNG); the GLB viewer page in Chrome with the crate and a stand-in host (a section with a working row: the body outlined through the lid; the body set orange in place with the camera unmoved; a done row with a swatch, a picture and Again; Again and Stop sent the right presses; Before showed the flat colours, After the set ones; pointing at each row outlined its part; the file sent again kept the section and its material; null put the flat colour back; a null section emptied the side list's top; the part menu still opened). Not checked: VS Code itself. A `.mesh` is refused for now.

**Before:** In VS Code open the folder E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode with Opens Test (no other extensions)** in Run and Debug (the list at the top of that view) and press F5. Do every step in the new window. No game and no project are needed. A run of **Opens Test: Match the Crate's Materials** takes about 25 seconds: 3 seconds with both rows waiting, then about 10 seconds for each part. To see a step again, run the command again (Ctrl+Shift+P); while a run is going it says so, so press **Stop** first.

| Step | Do | Expected |
|---|---|---|
| MS-1 | Press Ctrl+Shift+P and run **Opens Test: Match the Crate's Materials** | A tab titled **Test crate: Match Materials** opens on a 3D view of a box with a thinner slab on top. The side panel on the right has two tabs, **Match Materials** (underlined in yellow) and **Submeshes**. Under Match Materials: `Matching 2 parts to game materials`, an empty bar, a **Stop** button, and two rows, `crate_body` and `crate_lid`, both **WAITING**. After about 3 seconds the crate_body row reads **WORKING** in yellow, with `Looking at the picture` under it and a cyan bar filling over about 10 seconds |
| MS-2 | Watch the big box (the body) in the view while its row says WORKING | A cyan box outline around the body, a little larger than it, fades in and out about once a second, and shows through the lid. **Look:** Does the eye go to the part being worked on, without the outline hiding it? |
| MS-3 | Before the body's row is done, turn the view by dragging with the left mouse button and zoom in a little with the wheel. Wait until the row says **DONE** | The body turns brown in place: the view stays where you turned and zoomed it, with no jump back. The row reads **DONE** in cyan, `Picked #b5651d`, a brown square on its right, a small brown picture captioned `the pick` under it, and an **Again** button. The bar at the top is half full and reads `Matched 1 of 2`, and **Before** and **After** appear under Stop, After lit. Then the crate_lid row works the same way and the lid turns dark blue: `Both parts matched`, the bar full |
| MS-4 | Point at the crate_body row in the side list without clicking, then at the crate_lid row | The row gets a cyan line on its left. A cyan box outline (not fading) is around the body while you point at its row, then around the lid |
| MS-5 | Click **Before**, then **After** | Before: the crate shows its own pale colours again and Before is lit. After: brown and dark blue again. The view does not move either time |
| MS-6 | Click **Again** on the crate_lid row | A message at the bottom right reads `Opens Test got the button openstest.again on the row crate_lid, in crate.glb`. The lid's row works again and ends DONE with `Picked #c0392b`, and the lid turns red in place. The crate_lid row is marked in yellow as well: a row's button selects its row |
| MS-7 | When the lid's row is done, turn the view a little. Press Ctrl+Shift+P, run **Opens Test: Match the Crate's Materials** again, and as soon as the crate_body row says WORKING click **Stop** | The same tab comes forward with the rows back to waiting, and the view stays where you turned it (the crate is not read again). A message reads `Opens Test got the button openstest.stop in the section, in crate.glb`. Both rows then read **KEPT** with `Stopped before it was matched`. The crate keeps the colours it had (brown body, red lid): Stop changes no material |
| MS-8 | Right-click the lid without moving the mouse | No menu opens (this crate was opened without part actions) and the view does not pan |
| MS-9 | Press Ctrl+Shift+P and run **Opens Test: Take the Section Away** | A message reads `Opens Test took its section and materials off the crate.` The two tabs are gone: the side panel shows only SUBMESHES with `0 body` and `1 lid` (the `crate_` both names start with is left out; pointing at a row shows the whole name), and the crate has its own pale colours |
| MS-10 | Run **Opens Test: Match the Crate's Materials** and wait for both rows to be done. Then close the **Test crate: Match Materials** tab and run the command once more | The run fills the section again. After closing and opening, the new tab starts with both rows waiting and the crate in its pale colours: nothing from before is left |
| MS-11 | Run **Opens Test: Match the Crate's Materials** once more. While the crate_body row says WORKING click the **Submeshes** tab, untick the box of `1 lid`, tick it again, and wait about 20 seconds. Then click the **Match Materials** tab | Submeshes lists `0 body` and `1 lid` with no second title; the lid goes and comes back with its box. The side panel stays on Submeshes while the body and then the lid change colour in the view. Match Materials then shows both rows **DONE**, with each part's name whole beside its colour square |
| MS-12 | On the **Match Materials** tab, with both rows **DONE**, click the words `crate_lid`. Then click the **Submeshes** tab | The crate_lid row gets a yellow line on its left and a faint yellow fill, and the lid in the view gets a yellow outline along its own edges, fainter where the lid is behind something, that stays when the mouse leaves. On Submeshes the row `1 lid` is marked the same way. Its checkbox is still ticked. **Look:** Do the row and the outline stand out enough to see at a glance which part is selected? |
| MS-13 | In the 3D view click the body (the big box) with the left mouse button, without dragging. Then turn the view by dragging with the left button | The body gets the yellow outline, drawn along the lid where the lid covers it, and `0 body` is marked in place of the lid. Turning the view leaves the selection as it is. The Match Materials tab, when you click it, has the crate_body row marked |
| MS-14 | Press **Esc**. Click the body again, then click the empty space beside the crate | Esc takes the outline and the marks away. The click on the body brings them back, and the click beside the crate takes them away |
| MS-15 | On the **Submeshes** tab point at the two small square icons at the top right of the list. Click the empty square, then the ticked square | Their tooltips read `De-select All: hide every part` and `Select All: show every part`. The empty square unticks both boxes and the crate disappears; the ticked square ticks both and it comes back. The one that would change nothing is faded |
| MS-16 | Zoom out with the mouse wheel until the crate is small, then double-click the words `1 lid`. Then press the Up arrow key, and then Space twice | The camera moves close to the lid, still looking from the same side. Up marks `0 body` instead. Space unticks its box and hides the body, and Space again brings it back |

| Run | Result |
|---|---|
| 2026-12-22, built, by script | Typecheck, build and unit checks pass (151); the GLB viewer page with the crate in Chrome as in MS-1 to MS-5 and MS-9, with a stand-in host. Not run in VS Code |
| 2026-12-22, a second reading's fixes, by script | Typecheck, build and unit checks pass (153: materials converted and checked whole, a bad one keeps nothing, the head alone, the picture cache). The Opens Test run with a stand-in vscode and API: Stop ends the run at once, both rows go to kept, the command runs again, the crate is not written again, Take the Section Away stops a run. In Chrome with the stand-in host: with row and head updates about 10 times a second, 6 of 6 mouse presses on Stop and Again arrived, the buttons, the row and its picture stayed the same elements and the keyboard stayed on Stop; the lid's outline went when the pointer left its row; live WebGL textures 6 before, 8 with two materials after 60 changes (some in bursts), 6 after clearing; the last of a burst won (purple); after Before and every material taken back, a new one showed with After lit; a truncated image and an unknown material name each wrote a line to the log. Not run in VS Code |
| 2026-12-24, the section and Submeshes as tabs ([REDcode issue #63](https://github.com/Edgemodders/REDcode/issues/63)), by script | Typecheck, build and unit checks pass (153). In Chrome with the stand-in host, 17 checks at the usual width and with the panel 200 pixels wide: no tab bar without a section; 27 rows scroll under the line, bar and buttons; a new section shows its tab; section, head, row and material updates and the file sent again keep the tab picked; a null section gives the plain list back, with Before and After over it while a material is set; "front" is whole beside three swatches, and a long name puts them on a line of their own. Not tried: a model with several levels of detail, VS Code itself |
| 2026-12-24, one selection for the rows, Submeshes and the model ([REDcode issue #64](https://github.com/Edgemodders/REDcode/issues/64)), by script | Typecheck, build and unit checks pass (156; three for what a click marks and clears, and the keys). In Chrome with the stand-in host: 28 checks on a made model of 30 parts, 28 materials and two levels of detail (a row marks every submesh of its material, a submesh its material's row; kept over row, section and material updates and a change of level; the box answers only its own click; Select All and De-select All; the other tab opens scrolled to the selection; arrows, End, Space, Esc), #63's 17 again, and real mouse clicks on the crate (a part, a drag that changes nothing, beside the model, the part menu, whose closing click selects nothing). Not run in VS Code |
| 2026-12-24, by EDGEfab in VS Code on 6db4eb0, with a prop of six parts | #64 works as asked, real clicks on the model included. Three suggestions, built the same day: the part itself marked, the names' shared start left out, a row's button selecting its row |
| 2026-12-24, those three, by script | Typecheck, build and unit checks pass (157). In Chrome: the 28 and 17 checks again; seen: the body outlined along the lid's lower edge with its hidden back faint, three parts of one material each outlined, a part a few pixels wide with a box of about 40 pixels. The outline took under 1 ms a frame on a model of 3 million triangles at 2342 by 1454 (RTX 4090). Not run in VS Code |
| 2026-12-28, by EDGEweb's script (redcode 9616ed3, theme 7e14725, in EDGEkit 1.143.4, REDbridge 0.25.0, scratch projects, no game) | **MS-1 to MS-16 as expected**, in order in one window. MS-2's and MS-12's Looks are the owner's. MS-16 zooms out first now, since the lid is as wide as the framed crate. Seen: the Again button's border was almost lost on a selected row; it is lighter there now |
| 2026-12-28, the owner, on EDGEweb's results page | **MS-2's and MS-12's Looks passed**: "Yes" to both. That closes the test |

## A tool's 3D tab after a window reload (#66)

From EDGEfab, found by the owner on 2026-12-25 ([REDcode issue #66](https://github.com/Edgemodders/REDcode/issues/66)): a prop opened from EDGEfab's Desk lost its tab when the VS Code window reloaded. `openModel`'s tabs come back now, and the tool that opened them is told (`onModelRestored`, `openModels()`, `openModel`'s `reveal: false`). A script ran every step; the owner's look at it comes with EDGEfab's half.

**Before:** in VS Code open the folder E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode with Opens Test (no other extensions)** in Run and Debug and press F5. Do every step in the new window. The game is not needed.

| Step | Do | Expected |
|---|---|---|
| RS-1 | Press Ctrl+Shift+P, run **Opens Test: Match the Crate's Materials** and wait until both rows say done. Run **Opens Test: Open a Model with Part Actions** and pick **The test crate**. In **Test crate** turn the wheel to come closer and untick `0 body`. Open any text file to the side and click in it. Press Ctrl+Shift+P and run **Developer: Reload Window** | The tabs are where they were, and the cursor is still in the text file. **Test crate** shows the lid alone, from as near as before |
| RS-2 | Right-click the lid in **Test crate** | The menu has **Paint This Part** and **Show Position**: the Opens Test gave them again |
| RS-3 | Click the tab **Test crate: Match Materials** | It comes back with the **Match Materials** tab, two rows done and the crate in the matched colours |
| RS-4 | Click **Test crate**, reload the window, run **Opens Test: Match the Crate's Materials** without clicking its old tab, then click the old tab (the left one of the two) | The old tab closes and the newer one comes forward |

| Run | Result |
|---|---|
| 2026-12-25, by script in a test copy of VS Code | **RS-1 to RS-4 as expected**, the camera and the hidden part the same to the millimetre. Also: with the file deleted the tab says it is not there any more and shows the model again when it is back; `closeModel` closes a tab that came back. Typechecks, build and 168 unit checks pass. Not tried: EDGEfab's own props, a window restored after VS Code was closed |

## Simple motions on a model a tool opened (#68)

From EDGEfab, for its Add Motion ([REDcode issue #68](https://github.com/Edgemodders/REDcode/issues/68)): `setModelMotions` makes a part, or the whole of a model a tool opened, spin, swing, bob or slide in the 3D view as the game will play it. Built 2026-12-30 (`src/modelMotions.ts` the maths, `webview/partMotions.ts` the parts; [the API page](api.html#simple-motions)). The owner's look at it comes with EDGEfab's half.

**Before:** in VS Code open the folder E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode with Opens Test (no other extensions)** in Run and Debug and press F5. Do every step in the new window. No game and no project are needed. The test crate is a big box (the body) with a thin slab on top (the lid).

| Step | Do | Expected |
|---|---|---|
| MO-1 | Press Ctrl+Shift+P, run **Opens Test: Move the Crate** and pick **Lid: bob and spin** | A tab **Test crate: Motion** opens. The lid floats up and down and turns while the body stands still. In the row above the 3D view a button says **Pause**, after **Frame** |
| MO-2 | Turn the view by dragging with the left mouse button and zoom out a little with the wheel. Run **Opens Test: Move the Crate** again and pick **Lid: bob and spin, three times faster** | The lid goes on from where it is, faster, with no jump. The view stays as you turned it |
| MO-3 | Press **Pause** while the lid is up. Click the lid. Then right-click it and pick **Show Position** | The lid stops and the button says **Play**. The lid gets the yellow outline where it is now, and `1 lid` is marked in the list. The message's position has a second number (up) between 0.8 and 0.9, the lid's height at rest, however high it floats |
| MO-4 | Press **Play**. Untick the box of `1 lid` in the side list, then tick it | The lid moves with its outline on it. It goes, and comes back still moving |
| MO-5 | Run **Opens Test: Move the Crate** and pick **Lid: swing on its back edge**, look at it, then run it again and pick **Whole crate: spin, the lid slides** | First the lid tips up and down about its long back edge, which stays on the body. Then the whole crate turns, and the lid slides from end to end while it is carried round |
| MO-6 | Press **Pause**. Press Ctrl+Shift+P and run **Developer: Reload Window**. When the tab is back press **Play**. Then run **Opens Test: Move the Crate** and pick **Stop** | After the reload the crate is at rest and the button says **Play**. Play makes the lid bob and spin (the Opens Test gives that one again). Stop puts the lid back on the body and the button goes |

| Run | Result |
|---|---|
| 2026-12-30, built, by script | Typechecks, build and 180 unit checks pass (4 new: the checks on what a tool gives, each motion's place at a time, several together, who may set them). **In a test copy of VS Code, 16 of 16:** no button without a motion; a bob paused near its top, the lid found by right-click higher up, and its spot answered at its height at rest; replaced while paused with no jump; the same with the whole crate turned; a motion with no direction refused by name; `null` puts the lid back where it was; the Opens Test's command; paused over a window reload, then played on. Seen in the pictures: the outline and a working row's box on the parts where they are. MO-1 to MO-6 not run as written |
| 2026-12-30, by EDGEweb's run on 3fc4c0a, in EDGEkit, no game | **MO-1 to MO-6 as expected.** MO-3's spot read (0.520, 0.849, 0.014). That nothing jumps in MO-2 was judged from pictures, not measured (REDcode's own script measured it with the motion paused). The bob goes as far below rest as above it, so the lid dips into the body |

## A tampered record stays inside the project (a modder's report)

A modder reported on 2026-12-21, from reading the code, that EDGEanim 0.1.0 (and REDcode 0.10.20's shared code) took a clip's name from inside its `.edgefab.json`, and that `copyClip` built a folder from that name and emptied it: a name with `..\` parts, in someone else's Library item, could point outside the project. Confirmed by reading the code. Fixed the same day in anim-core: a clip's or a pair's name is its file's, letters, digits, `_` and `-` only, and `copyClip`, `savePair`, `layerGlb` and `removePairForGame` refuse a name that is not safe or a path outside the project.

**Check** (`npm run check:safe-names` in `packages/anim-core`, no game): a record whose name climbs out of the project is copied under its file's name and the folder it aimed at is untouched; a record file named `...edgefab.json` is skipped; `copyClip` refuses a clip whose name is a path; a pair file's name field cannot place a file outside the project; `savePair` refuses a new pair whose name is a path. The check works out where the unfixed code would have aimed before calling anything, and stops if that is outside its own temporary folder.

**Seen while confirming it** (2026-12-21): running the unfixed `copyClip` on such a record, to prove the report, aimed its recursive delete at the owner's user folder, `C:\Users\VYRAL`: the name sits twice in the path, so it climbed twice as far as worked out. Windows refused at once and nothing was deleted (checked). From then on a delete or write bug is confirmed by reading the code and by path arithmetic alone, never by running the code that deletes.

| Run | Result |
|---|---|
| 2026-12-21, by script | **check:safe-names 20 of 20**; check:pair, check:pair-body, check:pair-game, check:pair-hold, check:timeline and check:draft pass; REDcode 141 unit checks and EDGEanim's pass |

## The wiki's books: in the side bar's header, and in the integrated browser

Two of the owner's asks of 2026-12-22, passed on through EDGEweb, for every EDGE tool. A book in the top header of REDcode's and of EDGEanim's side bar opens the tool's wiki front page; and every wiki book opens in a tab of the editor's integrated browser. The header's menu (`viewContainer/title`) is a proposed API that only EDGEkit offers, from its main 6b5845e (its next release); each tool names only its own container, with no `enabledApiProposals`, so publishing is unchanged. VS Code does not show that book and calls the entry an error of the extension: a notification at every start under F5 (the owner, 2026-12-24), a line in the log and on the extension's Runtime Status page for an installed copy. So VS Code never sees the entry any more: it is not in the source, and only the copy for EDGEkit gets it (`tools/package-extension.mjs`: Open VSX and EDGEkit's local builds). The Marketplace, GitHub and Nexus get the plain copy. `src/openWiki.ts` (EDGEanim bundles it) tries `workbench.action.browser.open`, then the Simple Browser, then the system browser. EDGEhack's test of the same calls passed in VS Code 1.151.1 on 2026-12-22.

If a book seems dead, wait a minute and click again: right after a start the extensions can be busy.

**Before:** for BK-1 to BK-4, VS Code: open the folder E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode and EDGEanim** in Run and Debug and press F5. In the new window use File > Open Folder on C:\Users\VYRAL\Documents\PairGame. No game is needed. For BK-5, an EDGEkit built from its main at 6b5845e or later (ask EDGEkit's session), with REDcode and EDGEanim installed from the .vsix files that `npm run redcode:package` and `npm run edgeanim:package` write into `dist` (F5 does not show the header's book).

| Step | Do | Expected |
|---|---|---|
| BK-1 | Click the REDcode icon on the left. Point at the title of the Project view and click the book there | A browser tab opens in the editor with the wiki's page on projects, at The Project view. It has an address bar and its own way to open the page in your browser |
| BK-2 | In Project open source\archive\pairgame\anims\stand_v\stand_v.anims. Click the book at the top right of the editor, level with the tab's name, beside the split button and "..." | The wiki's page The animation view, in EDGEanim's section |
| BK-3 | Click the EDGEanim icon on the left (a small figure, waving). Point at the title of the Desk view and click the book | The wiki's page EDGEanim in VS Code, at The five views |
| BK-4 | Point at the title of the Library view under it and click the book | The wiki's page The Library |
| BK-5 | In EDGEkit: click the REDcode icon and look at the top header of the side bar; click the book beside "...". Then the same with the EDGEanim icon | REDcode's wiki front page opens in a tab, then EDGEanim's |

| Run | Result |
|---|---|
| 2026-12-22, built, by script | Typecheck, build and unit checks pass in both. Not run in VS Code or EDGEkit |
| 2026-12-24, the entry out of the source (ca5ec7a) | **Passed, the owner**: after a reload of the F5 window (Run REDcode and EDGEanim) neither extension shows the error any more. By script: the plain copy has no entry, EDGEkit's has it. The release workflow's extra step has not run yet |
| 2026-12-24, by EDGEweb's script on fd9f324, in EDGEkit 1.143.4, BK-5 included | **BK-1 to BK-5 as expected.** EDGEanim has its book on the Desk (its page covers the five views) and the Library, as built. The plain copy in VS Code 1.151.1: no book in the header, no error and no line about it in the log |

## An open file is one tab, and a mesh follows its file (#61, #59)

Two requests from EDGEmat ([REDcode issue #61](https://github.com/Edgemodders/REDcode/issues/61), [REDcode issue #59](https://github.com/Edgemodders/REDcode/issues/59)). A file that is open comes forward in the pane it is in, whichever tool asks for it. A `.mesh` open in the editor with nothing unsaved is read again when another program changes the file; tools check `api.readsMeshAgain === true` and then need not close the tab.

**Run by script, no step for the owner.** A test copy of VS Code with REDcode from this checkout, its own profile and settings, a stand-in game folder and made copies of one game mesh (a look with another material, a renamed look, the first look removed, another shape), read through the pages themselves.

| Check | Expected |
|---|---|
| FO-1 | `openFile` and `openMesh` on a mesh open in the second pane, asked from the first: its own tab comes forward, and there is no second one |
| FO-2 | A new look written into the file: in the Appearance list within about a second, the look on show wearing its new material, the camera as it was, the tab not marked as edited |
| FO-3 | `openMesh` right after writing a look: shows that look once the file is read. A look that is gone falls back to the first one |
| FO-4 | Another shape in the file: the model is drawn again, a part hidden before still hidden |
| FO-5 | A mesh with an unsaved edit is left alone; REDcode's own save is not read again; Undo of an edit from before the file was read again changes nothing and says so |

| Run | Result |
|---|---|
| 2026-12-24, by script in VS Code | FO-1 to FO-5: **22 of 22 checks pass**, after one fix the first run raised: a file older than the last export did not draw again, so an export now notes the size and date of the file it was made from. Typecheck and unit checks pass (161, three new) |

## Pack and Play with REDnode's MCP server off (#55)

From REDnode, asked by the owner on 2026-12-16 ([REDcode issue #55](https://github.com/Edgemodders/REDcode/issues/55)): a modder who uses no assistant can leave the MCP server off. Pack and Play sends its swap to REDnode's editor channel (`archives.reload`, REDnode 0.101.0), which asks the player once per game session. An older REDnode gets it through its MCP server as before. The sector view's Show in Game calls EDGEbuilder the same way (`service.call`, REDnode 0.70.0); a pick alone never opens the question. To be released after REDnode 0.101.0 or later is out.

**Before:** Start the game with REDnode 0.101.0 or later (the one in the game now is newer) and load a save. In VS Code open the folder E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode and EDGEanim** in Run and Debug (the list at the top of that view) and press F5. In the new window: File > Open Folder..., C:\Users\VYRAL\Documents\PairGame, and click the REDcode icon at the far left. PairGame's archive is in the game already, so the swap puts the same mod back.

| Step | Do | Expected |
|---|---|---|
| EC-1 | In the game press **F10**, open the launcher's **Settings** drawer and switch **MCP server** off | The switch is off |
| EC-2 | In VS Code press the flame button at the top of REDcode's **Project** view (**Pack and Play**) and wait about 5 seconds | A notification at the bottom right: `REDcode: swapping through REDnode`, and after about 3 seconds `If the game asks, press F10 there and allow REDcode.` In the game an **Editor request** window names REDcode and PairGame |
| EC-3 | In the game press **F10** for the mouse, then **Allow** in the **Editor request** window | Within a few seconds VS Code says `REDnode swapped PairGame.archive into the running game in ... ms`. It may add that scripts are not in the game yet, with **Install for Next Start**: leave that. The game runs on |
| EC-4 | Press the flame button again | The same message, with no question in the game |
| EC-5 | In the game open **EDGEbuilder** from the launcher (F10). In VS Code click the magnifying glass at the top of **Game Assets**, type `exterior_-6_4_0_2`, press Enter, and click the file **exterior_-6_4_0_2.streamingsector**. When the 3D view shows the place, click any object in it and press **Show in Game** | In the game an **Editor request** window names REDcode and EDGEbuilder. After **Allow**, EDGEbuilder's camera flies to the object. A second object with **Show in Game** goes there with no question |
| EC-6 | In the game press **F10**, open **Settings** and switch **MCP server** on again | The switch is on, as it was |

| Run | Result |
|---|---|
| 2026-12-24, built, by script | Typecheck, build and unit checks pass (167, six new, with a stand-in server). REDcode's calls against REDnode's own `editor.js` (0.103.0, its host made up): a swap, a Deny, no game linked, a bad token, EDGEbuilder's focus and a missing package all read right. **In VS Code, a test copy with a stand-in channel, 12 of 12:** the F10 hint while it waits, `rednode` after a late Allow with nothing installed, no save said in REDnode's words, a Deny and an older REDnode install for the next start and say why. Not run in the game |

## Colour only in the 3D view (#56)

From EDGEmat ([REDcode issue #56](https://github.com/Edgemodders/REDcode/issues/56), its second point): the colour maps as they are, to compare a colour with the game apart from the light. Built 2026-12-24 (`setColourOnly` in `webview/renderedMaterial.ts`). The first point, how hair shines and shades itself, waits until the game's own hair shading is measured.

**Before:** In VS Code open the folder E:\Modding\Cyberpunk 2077\REDcode, pick **Run REDcode with Opens Test and EDGEmat (no other extensions)** in Run and Debug (the list at the top of that view) and press F5. Do every step in the new window. CO-1 and CO-2 need no project; CO-3 needs REDbridge running (the status bar at the bottom shows it with a file count). The game is not needed.

| Step | Do | Expected |
|---|---|---|
| CO-1 | Press Ctrl+Shift+P, run **Opens Test: Match the Crate's Materials** and wait about 25 seconds, until both rows say they are done. In the row above the 3D view press **Colour only**, then turn the crate by dragging with the left mouse button | Each part is one flat colour, with no shine and no darker side, and it stays the same while the crate turns. The light's brightness, **Fixed light** and **Room** are faded |
| CO-2 | Press **Colour only** again | The light, the shading and the three light controls are back as they were |
| CO-3 | Click the magnifying glass at the top of **Game Assets**, type `hh_085_ma__takemura.mesh`, press Enter and click the file. On its 3D view pick **EDGEmat** in the list of looks if it is not picked already (with EDGEmat installed it starts there, else on **Flat colours**), and wait for the hair to be drawn. Press **Colour only**, change **Light 1×** if you can, then click **Tree** and **3D** | The hair shows its colours with no highlight. The light cannot be changed. Back from the tree, **Colour only** is still on |

| Run | Result |
|---|---|
| 2026-12-24, built, by script | Typecheck and build pass. In Chrome on the 3D view's own page, read by the pixel: two parts with the colours `#d9822b` and `#2bb5d9` draw exactly those (217, 130, 43 and 43, 181, 217), the first with a full coat and a glow; a live EDGEmat shader's colour comes out as its own number; off again, the picture is the same as before to the pixel; a view built again keeps it. No page errors |
| 2026-12-24, by script in a test copy of VS Code, on a game mesh | On: 39 colours in the whole picture where the lit one has 1,585, and the light controls faded. Through Tree and back it stays on and draws the same. Off: the light is back. CO-1 to CO-3 with the Opens Test and EDGEmat not run |
| 2026-12-28, by EDGEweb's script (redcode 9616ed3, theme 7e14725, in EDGEkit 1.143.4, REDbridge 0.25.0, scratch projects, no game), with EDGEmat 50c7b03 | **CO-1 to CO-3 as expected**. CO-3: with EDGEmat installed the view starts on EDGEmat, which the step says now |

## REDbridge ends when idle

EDGEweb counted 54 REDbridge processes on the owner's PC on 2026-12-30, about 59 GB: 20 from REDcode's windows, 20 from EDGEdeck's, 10 from redcode-mcp in assistant sessions. Since then `BridgeClient` takes `idleMs` (REDcode 30 minutes, redcode-mcp 15): the process ends when no call has run for that long and no document is open, and the next call starts it again.

| Run | Result |
|---|---|
| 2026-12-30, unit check in `scripts/unit.mjs` | Pass: ended when idle, started by the next call, kept by a call that runs or an open document, a loaded game folder loaded again, `stop()` stays an end |
| 2026-12-30, by script against REDbridge 0.24.0 and the game's files, with 3 seconds for the idle time | Pass: the process is gone, a search starts it again in 6.9 s, an open document keeps it for 5 s, and a call in the very moment it ends gets its answer with no exit reported. Not tried: a VS Code window left alone for the full 30 minutes |

| Step | Do | Should see |
|---|---|---|
| IB-1 | In VS Code with REDcode (2b87bbd or later) and no game file open in an editor tab, search once in Game Assets, note the process id of its REDbridge.exe, and leave the window alone for 31 minutes. Then search again | The process is gone after the wait, with no message. The second search answers after about 7 seconds, from a new REDbridge.exe |

2026-12-31, IB-1 **passed by EDGEweb's run** on 2b87bbd, in EDGEkit: left alone from 00:06:10, its REDbridge.exe was gone at 00:36:27, with no message. The next search showed its 16 files from a new one in under 8 seconds, typing included.

## Perk Trees (PT1)

The Perk Trees tab, which shows the game's six perk screens (`docs/design/perk-trees.md`, PT1 as built).

| Step | Do | Should see |
|---|---|---|
| PV-1 | In VS Code with REDcode, press **Ctrl+Shift+P** and run **REDcode: Open Perk Trees** | A notification with a moving bar for about half a minute the first time, then the Body tree in gold |
| PV-2 | Click each of the six names at the top, then **Locked**, **Ready** and **Bought** at the top right | Each tree with its own perks and circuits; red, blue and gold looks |
| PV-3 | In Body, click the large perk in the middle of the bottom row | A thin cyan frame around it. The panel on the right says **Painkiller**, **Rookie, Body 4**, what it does, and the perks it opens |
| PV-4 | In the panel click a name under **Opens**, then **TweakDB Record** | The other perk is selected; its TweakDB record opens in a tab of its own |
| PV-5 | Turn the wheel over the tree, drag it, then press **F** | It zooms at the pointer, moves, and is whole again |
| PV-6 | Close the tab and open Perk Trees again | It is there at once |

| Run | Result |
|---|---|
| 2026-12-30, unit checks | 6 new in `scripts/unit.mjs`: the rules for cells and wires, the previews and the red line, the texts, the layout. All pass |
| 2026-12-30, by script in a test copy of VS Code 1.151.1 (REDbridge 0.24.0, REDnode HUD theme, scratch project) | **PV-1 to PV-6 as expected**: 33 s the first time, 0.7 s after; 18 different pictures for the six trees in their three looks; a real key press for F. The tab is there again after Reload Webviews |
| 2026-12-30, against the game's own pictures (taken by EDGEweb the same day) | All six trees: the same places, icons, wires and looks. Technical Ability at level 15 and Relic by the pixel: 94% and 96% within 8 of 255 |

## Changing the perk trees (PT2)

The Perk Trees tab changes the game's trees in the open project (`docs/design/perk-trees.md`, PT2 as built).

**In the editor.** Before: a scratch WolvenKit project that may be thrown away, and REDcode: Open Perk Trees run once, so that its first read of half a minute is done. In the tab, "the panel" is the part at the right.

| Step | Do | Should see |
|---|---|---|
| PE-1 | In a window with no project open, press **Ctrl+Shift+P**, run **REDcode: Open Perk Trees** and drag the small perk left of **Painkiller** (the large one in the middle of Body's bottom row) | The picture moves, not the perk. The panel says **Open a project to change the perks.** and has **New Project...** |
| PE-2 | Open the scratch project's folder and the tab again. In **Body**, drag the small perk at the right of Painkiller over the picture, hold it, then let go on an empty dashed place | While it is held, dashed frames stand at every empty place and its picture is under the pointer. Let go: it stands there, with a small cyan dot, and a dot is beside **Body** at the top. At the top right **Not applied yet** |
| PE-3 | Press **Ctrl+Z**, then **Ctrl+Y** | It is back in its place, then in the new one |
| PE-4 | Drag one small perk onto a large one | They change places: the small one's picture is in a large cell now, and the other way round |
| PE-5 | Point at **Painkiller**: a round handle is at its top edge. Drag from the handle to **Fury Road** (the large perk at the right of the bottom row) | A white line follows the pointer. After it: a dotted yellow line between the two, and in Fury Road's panel **Painkiller** under **Needs**, with **no line** beside it |
| PE-6 | Point at **Fury Road** and drag from its handle to **Painkiller** | A line of text over the picture says that neither could be bought, and nothing changes |
| PE-7 | Click **Painkiller**. In the panel press **Icon...** and pick another picture, then type another name in the box under it and press Enter | The picture in the tree and in the panel is the new one. The name is under **Needs** of the perks that need it |
| PE-8 | In the panel press **Add Level**, then **Stats** under **Level 2**, **Add Stat...**, type `health` in the Filter and press Enter. Put 50 in the number box | The cell says 2/2. Level 2 starts as Level 1's own numbers, and **Health +50** is the last line of its text, by itself |
| PE-9 | Under **Level 1** press **From a Perk...**, type `stamina` in the Filter and click a row | Level 1's text is that perk's, and a line says whose it is |
| PE-10 | Press **Legend** under **Tier** | **Asks for Body 20**, and a note that its row on the screen still says 4 |
| PE-11 | Click another perk and press **Delete**. Click beside the perks, then **Put Back** in the panel | It is gone from the tree, listed under **Taken out**, and then back with every line it had |
| PE-12 | Press **Apply** and look in the Explorer under `source/resources/r6` | At the top right **In the project**. `tweaks/<mod>/perk_trees.yaml` holds only the perks you changed, and `scripts/<mod>/perk_trees.reds` is there |
| PE-13 | Close the tab and open it again | Your changes are there, and **In the project** |
| PE-14 | Press **Back to the Game's** and answer the question | Both files are gone from `source/resources`. Your changes are still in the tab, as **Not applied yet** |
| PE-15 | Press **Reset Tree** in the panel with no perk picked (Esc), then click **Relic** and drag one perk onto another | Body is the game's again. On Relic the two perks change places |

PE-1 to PE-15 passed by EDGEweb's run on 2026-12-31 (28eb1fb, VS Code, REDbridge 0.25.0), pictures looked at for each. Asked there: a level of the modder's own is written with `pointsCost: 0`. So are all 236 of the game's.

| Run | Result |
|---|---|
| 2026-12-31, unit checks | 7 new in `scripts/unit.mjs`: moving and swapping, circles and needs without a line, taking out and putting back, cleaning, the tweak, the script, Apply and Back. All pass |
| 2026-12-31, by script | On the game's real perks (REDbridge 0.25.0): 2,400 random changes over the six trees never put two perks in one place or a need in a circle, and a reset of every perk leaves nothing behind. The script compiles with the installed game's own compiler. The page in Chrome over a scratch project: dragging, swapping, linking, the pickers, stats, typing as one step of Undo, Apply, no error. Not run in VS Code |

**In the game.** Before: `node tools/probes/perk-trees/build.mjs <new folder>` with `REDCODE_GAME_PATH` and `REDBRIDGE_EXE` set, after REDcode is built, makes `EDGE Perk Edit Test.zip`, which the editor's own code wrote. None of the four EDGE Perk Test mods may be on. Use an old save with Body between 4 and 8, one that may be lost, and never save over a save that matters.

| Step | Do | Should see |
|---|---|---|
| PG-1 | Without the mod: load the save, open the menu, **Character**, **BODY**. Buy **Painkiller** and **Comeback Kid** if they are not bought. Write down the perk points left and V's highest health. Save as a new save, call it save P, and quit | Both are gold |
| PG-2 | In EDGEdeck add and turn on **EDGE Perk Edit Test**, deploy, start the game, load save P and open **BODY** | In the bottom row: **Fly Swatter** in a large cell at the left, **Fury Road** in a small cell where **Speed Junkie** was, **Speed Junkie** in the large cell at the right, and **Comeback Kid** gone. **Army of One** has the fist of **Quake** and is called **EDGE Renamed** |
| PG-3 | Read the perk points left | One more than in PG-1: Comeback Kid's came back |
| PG-4 | Point at **Dorph-head** | It looks closed, not ready to buy: it needs EDGE Renamed in full now |
| PG-5 | Point at **EDGE Renamed** and read its three levels. Buy it three times and write down V's highest health after each | The texts: the game's words for more health (+35), **Health +100**, and **The third level, in words of our own. Health +10%.** Highest health goes up by about 35, then 100, then a tenth |
| PG-6 | Point at **Dorph-head** again, and buy it | It is ready now and can be bought |
| PG-7 | Buy **Fly Swatter** | It can be bought at Body 4, and needs nothing before it |
| PG-8 | Save as a new save, call it save Q, and load it | Everything as before the save, points and health too |
| PG-9 | Quit, turn the mod off, deploy, start and load save Q | It loads and nothing breaks. Write down what is bought, the points left and V's highest health |

After: take EDGE Perk Edit Test out of EDGEdeck and deploy. Go on from a save made before the test.

| Run | Result |
|---|---|
| 2026-12-31, built, by script | The mod's script compiles with the installed game's own compiler. Nothing has run in the game |
| 2027-01-01, EDGEweb's run (game 2.51, REDnode 0.107.5) | **PG-1 to PG-8 passed**, with new saves only. PG-1 without the mod: both gold, 6 points and a Relic point left, health 447.9. PG-2: the bottom row as written. PG-3: 7 points. PG-4: Dorph-head red with a lock and no **Acquire**. PG-5: the three texts as written, health 482.9, 582.9, 641.19. PG-6: open at 3 of 3, and bought. PG-7: bought, at Body 6. PG-8: after the load everything bought is still gold, 2 points, health 641.19. |
| 2027-01-01, EDGEweb's run (15:50, REDnode 0.107.6), the mod out | **PG-9 passed:** save Q (ManualSave-1616) loads, nothing breaks and the perk screen works. 2 perk points and 1 Relic point left, health 447.9 as in PG-1 (641.19 with the mod). Bought: **Painkiller**, **Army of One** (the game's own name, icon and text, one level) and **Dorph-head**; the cell of **Fly Swatter** is dim, but its line is lit, so the game seems to hold it as bought. **Comeback Kid**, **Speed Junkie** and **Fury Road** are back in their cells, not bought. **The points of EDGE Renamed's levels 2 and 3 are gone:** the game knows one level of that perk, and nothing gives back the others once the mod is out. A player gets them back by refunding such a perk before the mod goes |

## A perk screen of one's own (PT3)

The Perk Trees tab draws new perk screens (`docs/design/perk-trees.md`, PT3 as built).

Before: a scratch WolvenKit project that may be thrown away, open in VS Code with REDcode. Press **Ctrl+Shift+P** and run **REDcode: Open Perk Trees** once, and wait for its first read (about half a minute). "The panel" is the part at the right; "the bar" is the row of buttons on top.

| Step | Do | Should see |
|---|---|---|
| PS-1 | Press **New Screen...** in the bar, pick **Empty**, type `Netrunning` and press Enter | A dark screen with **NETRUNNING** at the top left and **POINTS 1** at the top right, and a **Netrunning** tab in the bar. The project has `source/perks/netrunning.redcode-perkscreen.json` |
| PS-2 | In the panel press **Medium** under **Add a perk** | A perk in the middle, picked, with its settings in the panel |
| PS-3 | Drag the round handle on its top edge to an empty spot up and to the left | A new small perk there, joined to the first by a circuit that touches both |
| PS-4 | Drag the small perk slowly all around the medium one | The circuit changes by itself and always joins the two. Close to the same height or the same column a cyan line shows and the perk snaps to it |
| PS-5 | Click the circuit. Press **Next Circuit** a few times, **Turn**, then **Automatic** | Other circuits between the same two perks; the last one is the first again |
| PS-6 | Press **New Screen...**, pick **Body** and press Enter at the name it offers. Press the game's **Body** tab and the new one in turn | The same perks in the same places, with the same circuits. The new one has a plain background, a title and points |
| PS-7 | On the new Body screen hold Shift and drag a box around four perks from an empty spot. Drag one of them, then press an arrow key | All four move together, and their circuits follow |
| PS-8 | Press Delete, then Ctrl+Z until the undo button is grey | They go with their links, and everything comes back step by step |
| PS-9 | Press Esc. Under **Colors** set **Bought** to pink and **Ready** to green, then press **Bought**, **Ready** and **Locked** in the bar | Cells, icons and circuits in pink, then in green. The dark parts stay dark. In **Locked** the perks with no needs are green |
| PS-10 | Press **Circuit...** in the panel and pick one. In its panel change **Length** or **Height**, press **Mirror** and **Bought**. Press Esc and **Text**, and type a few words | A loose circuit that gets longer with its plugs and corners as they were. A text on the screen |
| PS-11 | Click a perk. Type another name, press **Icon...** and pick one, press **Add Level**, and set one level to **Own Code** | The cell shows the icon. The panel has a second level, and **Own Code** is yellow on the one it was pressed for |
| PS-12 | Close the tab and open Perk Trees again. Open the new Body screen, press Esc, then **Delete Screen...** and say yes | Everything as it was left. Then the tab is gone and its file is in the recycle bin |

| Run | Result |
|---|---|
| 2026-12-31, unit checks | 7 new in `scripts/unit.mjs`: reading a circuit's picture, fitting, keeping clear and picking, cleaning a design, moving and renaming, colors, the files. All pass |
| 2026-12-31, by script and in Chrome over the game's real pictures (REDbridge 0.25.0) | 97 of 105 circuits read. 93 of the game's 102 links get the game's own circuit first. Between the kinds of cells, every distance tried up to 700 has at least one. The six trees as screens of one's own: no link without a circuit, and 42 perks redraw in about 20 ms during a drag. PS-1 to PS-5 and PS-7 to PS-10 tried on the page as expected, no error; the game's own trees can still be changed, linked, applied and undone. Not run in VS Code |
| 2026-12-31, EDGEweb's run by script in EDGEkit on 39c8825 | **PS-1 to PS-5 and PS-7 to PS-12 pass.** **PS-6 passes but for three of Body's 31 circuits**, which were not quite the game's. PE-2 to PE-5 and PE-13 to PE-15 again: pass. Also found: a screen from Body was called Body too; a picked loose circuit could be dragged only by its thin lines; **Length** took every half written number. All four fixed with PT4 (PS-13 to PS-15) |

## A perk screen of one's own in the game (PT4)

**Apply** brings the screens into the game (`docs/design/perk-trees.md`, PT4 as built).

**In VS Code.** Before: a scratch WolvenKit project that may be thrown away, open in VS Code with REDcode, and **REDcode: Open Perk Trees** (Ctrl+Shift+P). "The panel" is the part at the right; "the bar" is the row of buttons on top.

| Step | Do | Should see |
|---|---|---|
| PS-13 | Press **New Screen...** in the bar and pick **Body** | The name it offers is **My Body**. Press Enter. Compare it with the game's **Body** tab: every circuit is the same, at the same spot |
| PS-14 | On My Body drag one perk away, then back to where it was with Ctrl+Z | Its circuits change while it is away and are the game's again |
| PS-15 | Press Esc, **Circuit...** in the panel, and pick one. Drag it from an empty part of its frame. Click in **Length**, type `900` slowly, then press Enter | It moves. Nothing changes while you type; at Enter the circuit has the new length |
| PS-16 | Press Esc and look at **In the game** in the panel | **Button on the Character screen** is on. Below it `Perks.Open(n"my_body")`, and that players need redscript, Codeware and TweakXL |
| PS-17 | Press **Apply** | The bar says **In the project**. The project has `source/resources/r6/scripts/<mod>/perk_screens.reds` and `source/resources/r6/tweaks/<mod>/perk_screens.yaml` |
| PS-18 | Change the title, then press **Apply** again. Press **Back to the Game's** and say yes | **Not applied yet** after the change, **In the project** after Apply. After Back both files are gone and the screen is still in the bar |
| PS-19 | Under **Points** press **Perk Points** | A line says that points spent stay spent when a player takes the mod out, and that Reset gives them back |

**In the game.** Before: `node tools/probes/perk-trees/build.mjs <new folder>` with `REDCODE_GAME_PATH` and `REDBRIDGE_EXE` set, after REDcode is built, makes `EDGE Perk Screen Test.zip`: three screens written by the editor's own code, and a small script that uses them. Add it in EDGEdeck and deploy. Use an old save that may be lost, with at least 3 perk points left, and never save over a save that matters.

| Step | Do | Should see |
|---|---|---|
| PO-1 | Load the save, open the menu and click **Character** | Two buttons at the right, above **SKILLS**: **EDGE SCREEN** and **EDGE REFLEXES**. No button for EDGE Hidden |
| PO-2 | Click **EDGE REFLEXES**, and compare it with the game's own **REFLEXES** screen. **Look:** are the perks and circuits the same but for what is bought? | The same perks in the same places with the same circuits, on a plain background. The points at the top right are the game's perk points |
| PO-3 | Close it with Esc, click **EDGE SCREEN**. **Look:** do all circuits reach their perks, with even lines and sharp plugs and corners, the long one on top and the turned one at the right too? | Five perks, a long loose circuit in green on top, a turned one in pale blue at the right, **MADE IN REDCODE**. Steel Skin and its frame look ready, the rest locked |
| PO-4 | Write down the points at the top right and V's level | 3 points and one more for each of V's levels after the first |
| PO-5 | Point at **Steel Skin**, at the left | A box beside it with its name, **Level 0/3**, three texts (Health +50, Health +50, and the game's own words for the third) and the cost |
| PO-6 | Buy Steel Skin three times. Write down V's highest health before, and after each | The count under it goes 1/3, 2/3, 3/3. Highest health goes up by 50, 50 and about 35. The points go down by one each time. After the third it is green, and the circuits to **Pay Day** and **Side Step** look ready |
| PO-7 | Write down V's money, and buy **Pay Day**, the upper small one | A line on the screen names it, and V has 100 more |
| PO-8 | Buy **Side Step**, then **Giant** and **Core** | Giant costs 2 and opens only after both small ones, Core only after Giant. Their circuits turn green |
| PO-9 | Try to give **Giant** back (R or the middle mouse button; the key is named at the bottom right), then **Core**, then **Giant** | Giant cannot be given back while Core is bought. Then both go, and their points come back |
| PO-10 | Press Esc until you are playing. Press **F8**, then Esc, then **F7** | **EDGE HIDDEN** with one large perk, then **EDGE SCREEN**. The game slows or stops behind them, the mouse pointer shows, and after Esc V can walk and shoot as before |
| PO-11 | Close it. Press **Ctrl+F7** and open EDGE SCREEN with F7 | 5 points more |
| PO-12 | Save as a new save, quit to the main menu, load that save, and open EDGE SCREEN | The same perks are bought, the points are the same, and V's highest health is what it was |
| PO-13 | Press **RESET** at the bottom left twice | It asks at the first press. Then no perk is bought, all points are back, and V's highest health is what it was before PO-6 |
| PO-14 | With REDnode: call the static function `Open;CName` of the class `EdgePerkScreens.edge_perk_screen_test.Perks` with `edge_screen` (its MCP tool `api_call`), then read the quest fact `edge_perk_screen_test_edge_screen_pay_day` | The screen opens; the fact is how often Pay Day is bought |

After: take EDGE Perk Screen Test out of EDGEdeck and deploy. Load the save from before the test.

| Run | Result |
|---|---|
| 2026-12-31, unit checks | 3 new in `scripts/unit.mjs`: the game's own circuits in a copied tree, the script and the tweak, Apply and Back with screens. All 268 pass |
| 2026-12-31, by script and in Chrome (REDbridge 0.25.0) | All 172 circuits the game shows on the five attribute trees are in a copied tree, at the same spots. The test mod and a project applied on the page compile with the installed game's own compiler. Tried on the page as expected: the names, dragging a circuit by its frame, Length, the button's switch, Apply, a change after it, Undo, no error. Not run in VS Code, nothing run in the game |
| 2027-01-01, EDGEweb's run (a test VS Code on 065cccd) | **PS-13 to PS-19 passed**, numbers read and pictures looked at: **My Body** has the 33 perks and 31 links of the game's Body at the same spots |
| 2027-01-01, EDGEweb's run in the game, EDGE Perk Screen Test as first made | **As expected:** PO-1, PO-4, PO-6 to PO-8 and PO-11. PO-9 with the R key. PO-10 but for the screen's edges. PO-12's levels and points, and PO-13 through `Perks.Reset` (the button's question not pressed). PO-14's call and its fact, with no picture of the screen. **Seven faults:** a screen asked for behind a loading screen never closed, and none opened after it; no key hints, and the middle mouse button did nothing; the box beside a perk was cut off, its lines upside down and marks such as `<Rich>` in its texts; the turned circuit at the right was missing; each count stood about 25 too high; one perk of Reflexes and its circuit 9 and 18 off; opened while playing, the edges were out of sight |
| 2027-01-01, all seven mended, by script | The seven test scripts compile with the installed game's own compiler. Of the game's Reflexes only the last Rookie perk and its circuit moved, to where the game's picture has them. Unit checks 291 pass. **Not run in the game since: PO-2, PO-3, PO-5, PO-9, PO-10 and PO-12 to PO-14 again** |
| 2027-01-01, EDGEweb's second run in the game, on 117d830 | The first of the seven is still there: asked for on a loading screen, `Perks.Open` answers true, and the world stands still with a pointer and no screen until a save is loaded (that now frees it). The loading bar is made once at the start of the game, so its making says nothing. Mended again by script: the bar's moving and the game's own list of why it cannot save now say that it loads, and a screen that has not shown after three seconds, or after the sixth key, is taken back with its pause. Compiles; to be seen in the game |
| 2027-01-01, the rest of that run | **Passed:** PO-2 (the last Rookie perk within a pixel, as all the others), PO-3, PO-6's counts, PO-9 (the key hints, R and the middle mouse button), PO-10 (everything inside the picture), PO-12 and PO-13 with the button, and PO-14 once V is in the world. A save loaded while the screen stood: it opens again afterwards. While a save loads, the game's list of why it cannot save names the loading screen, and is empty in the world. **PO-5 in part:** the texts are whole and in order, but nothing was drawn behind them. Mended by script: the box now asks for its size at every beat. **Still to be seen: PO-5's box, and PO-14 on a loading screen** |
| 2027-01-01, EDGEweb's run of the next build | **Passed:** PO-5's box, and PO-14 on a loading screen (refused at 7 and 25 percent of the bar and on **Press Space to continue**, opens in the world). **Failed, new: PO-10's end.** After Esc time runs but V cannot walk, and M, C and Esc do nothing, until a save is loaded |
| 2027-01-01, mended, by script | The likely cause, read from the code and not proven: our script kept its hold on the screen's notification after the screen closed, and the game gives V back only when nobody has one. It lets go now once the screen is in its place. The test scripts compile, unit checks 293 pass. **To be seen again: PO-10, and PO-14 on a loading screen** |
| 2027-01-01, EDGEweb's run of that build | **Passed: PO-10, and PO-14 on a loading screen, so PO-1 to PO-14 all pass.** F8, Esc, F7, Esc: V walks and crouches, M and Esc work, and no pointer is left in the world. On the loading screen `Perks.Open` answers false twice and nothing opens afterwards; in the world it answers true and the screen opens |

## New perks in the game's trees (PT5)

**New Perk** puts a perk of the modder's own into one of the game's six trees, and its points are not lost (`docs/design/perk-trees.md`, PT5 as built).

**In VS Code.** Before: a scratch WolvenKit project that may be thrown away, open in VS Code with REDcode, and **REDcode: Open Perk Trees** (Ctrl+Shift+P). "The panel" is the part at the right; "the bar" is the row of buttons on top.

| Step | Do | Should see |
|---|---|---|
| PN-1 | Click **Body** in the bar, then **New Perk** in the panel | The button turns yellow, every empty place of the tree gets a cyan box, and a line says **Click an empty place.** |
| PN-2 | Press Esc | The boxes and the line go |
| PN-3 | Press **New Perk** again and click the small empty place at the left of the large perk **Fury Road** (bottom right) | A perk with an icon stands there, picked. The panel has its name **New Perk**, **Rookie** lit, **Stats** lit, and under **In code** `TreePerks.Level(n"perk_1")`. No **Reset** and no **TweakDB Record** |
| PN-4 | Type `Deep Breath` as its name and press Enter. Press **Add Stat...**, pick **Health** and give it 40. Drag from the round handle on **Fury Road** to the new perk | The panel of Deep Breath lists **Fury Road** under **Needs**, and the game's own circuit joins the two |
| PN-5 | Drag Deep Breath to another empty place, then press Ctrl+Z | It moves with its needs, and comes back |
| PN-6 | Press **Apply** | **In the project**. The project has `source/resources/r6/tweaks/<mod>/perk_trees.yaml` with Deep Breath in it, and `r6/scripts/<mod>/perk_trees.reds` |
| PN-7 | Click Deep Breath, press **Take Out**, then click an empty part of the picture | Under **Taken out** in the panel: **Deep Breath** with **Forget**, and that the mod gives its points back |
| PN-8 | Press **Apply**, then put another new perk anywhere and look at its **In code** | It is `perk_2`, not `perk_1` |
| PN-9 | Press **Forget** beside Deep Breath, take the other one out, and forget it too after an **Apply**. Press **Apply** once more | The bar says **The game's own**, and both files are gone from the project |
| PN-10 | Click **Relic** in the bar | **New Perk** is grey; pointing at it says that every place has a perk |
| PN-11 | Click a Relic perk, **Take Out**, then **New Perk** and click the cyan box. Click an empty part of the picture | The new perk is blue as the others. In the panel **Put Back** is grey beside the one taken out |
| PN-12 | Press **Reset Tree** | The Relic tree is the game's again |

**In the game.** Before: `node tools/probes/perk-trees/build.mjs <new folder>` with `REDCODE_GAME_PATH` and `REDBRIDGE_EXE` set, after REDcode is built, makes `EDGE Perk Fresh Test.zip` and `EDGE Perk Fresh Test 2.zip`, its next version. **Never both in the game at once**, and no other EDGE Perk mod with them. Both need TweakXL, redscript and Codeware. Use a save that may be lost, with Body and Cool at 4 or more, 6 perk points or more, and 1 Relic point or more if it has Phantom Liberty. Every save in these steps is a new one; never save over a save that matters.

| Step | Do | Should see |
|---|---|---|
| PR-1 | Before the mod is in: load the save. Write down the perk points, the Relic points and V's highest health, and take a picture of the **Body**, **Cool** and **Relic** trees | |
| PR-2 | Quit. Put **EDGE Perk Fresh Test** in, start the game and load the save. Open **Body** | Three new small perks in the bottom row: **EDGE Code** and **EDGE Second** at the left, with an empty place between them, and **EDGE First** at the left of **Fury Road**, the large one at the right, joined to it. Everything V had is as in PR-1, points too. **Look:** do the new ones look like the game's own? |
| PR-3 | Buy **Fury Road** if V lacks it, then **EDGE First**, **EDGE Second** twice and **EDGE Code**. In **Cool** buy **EDGE Cool**. Write down the highest health after each | EDGE Second opens only after EDGE First. Health goes up by 100, 50, 50, 0 and 10. Each costs 1 point a level |
| PR-4 | In **Relic**, if V has points there: buy **EDGE Relic** (it needs the large one in the middle) | One of the game's Relic perks is not there, and its points are back if V had it. Health goes up by 5, for 1 Relic point |
| PR-5 | With REDnode: read the quest fact `edge_perk_fresh_test_perk_2`, and call the static function `Level;CName` of the class `EdgePerks.edge_perk_fresh_test.TreePerks` with `perk_2` (its MCP tool `api_call`) | 2, both times |
| PR-6 | Save as a new save, **save B**. Go to the main menu and load it | The same perks are bought, with the same points and the same highest health |
| PR-7 | Try to give back **EDGE First**, then one level of **EDGE Second**. Read the fact of PR-5 again, and buy the level again | EDGE First cannot be given back while EDGE Second needs it. The level's point comes back, and the fact is 1, then 2 |
| PR-8 | Reset all perks (the button at the bottom of the Character screen), do not save, and look at Body and Cool | All points are back, those of the new perks too. None of the new perks is bought, and health is down by what they gave |
| PR-9 | Quit. Take the mod out, start the game and load **save B**. Look at the trees and the points, then save as **save C** | The new perks are not there, and the game's own are as they were. Write down anything that is bought and was not, and the points |
| PR-10 | Quit. Put **EDGE Perk Fresh Test** back in, and load **save C** | The new perks are bought again, as often as in PR-6, with the points and the highest health of PR-6. No perk of the game's was lost |
| PR-11 | Quit. Put **EDGE Perk Fresh Test 2** in its place, and load **save B** | **EDGE First** is gone and its point is back. **EDGE Second** has one level, bought, and the other level's point is back: 2 points more than in PR-6, and 150 less health. EDGE Code and EDGE Cool are still bought |
| PR-12 | With the same mod, load **save C** | The same as PR-11 |

After: take both mods out of EDGEdeck and deploy. Load the save from before the test, and delete saves B and C in the game's own list if they are in the way.

| Run | Result |
|---|---|
| 2026-12-31, unit checks | 2 new in `scripts/unit.mjs`: a new perk through the file, its moves and its taking out; the tweak and the script, with names that are never used twice. All 270 pass |
| 2026-12-31, by script and in Chrome (REDbridge 0.25.0) | Both test mods compile with the installed game's own compiler, also beside the screen of PT4 and another mod's new perk. Tried on the page as expected: PN-1 to PN-3, moving, linking, Undo, Apply, Take Out, Forget, the files going away, and PN-10 to PN-12. Found and mended: **Put Back** did nothing, without a word, when no place was free; the line **Click an empty place.** stayed after Esc. PN-8 and PN-9's second perk were not tried. Not run in VS Code, nothing run in the game |
| 2027-01-01, EDGEweb's run (a test VS Code on 065cccd) | **PN-1 to PN-12 passed**. Found: the list of stats has some names twice, and only the tooltip told them apart (**Health** is also the name of Poise). Mended the same day: the record's own word stands beside each such name, in the list and in the panel (271 pass, seen on the page in Chrome) |
| 2027-01-01, EDGEweb's first run in the game, on 117d830 | **PR-2 passed** (the step said right of Fury Road where the place is at its left). **PR-3 passed for Body**, Cool not bought yet. **PR-5 failed:** the three quest facts stayed 0 after buying, and `TreePerks.Level` called from REDnode ended the game. By the dump it stopped in the script's own `Find`, in the game's database call, which needs an object behind the caller. `Find` and the facts also went by the game's function from a number to a name, which most likely does not know a name added to the list. Mended the same day: `Level` goes through the script's service, and a perk is known by its number in the list. Compiles, 291 pass. **To run again from PR-3 on** |
| 2027-01-01, EDGEweb's second run in the game, with both mended | **PR-3 to PR-8 passed.** Health 447.9 to 647.9 in Body and 657.9 with EDGE Cool, 662.9 with EDGE Relic; 6 points to 0. The facts are there at once, and `TreePerks.Level` answers 2 with no crash. Save B keeps all five perks, the facts and the points. EDGE First cannot be given back, a level of EDGE Second can. Reset Attributes gives the points back and empties the new perks. Whether its 77 points are all V ever had was not counted. **Left: PR-9 to PR-12** |
| 2027-01-01, EDGEweb's third run, without the mod | **PR-9 passed.** Save B loads with no warning. The five new perks are gone from Body, Cool and Relic, the game's own are bought as before, and health is 447.9, as before the new perks. Perk, Relic and attribute points are 0. The quest facts stay (1, 2, 1). Saved as save C. The 77 points counted: a save from before any new perk gives the same 77 perk points and 11 Relic points at Reset Attributes, so none was lost. **Left: PR-10 to PR-12** |

## Perk Trees (PT0)

Three tests of `docs/design/perk-trees.md` in the game, with files made by hand (`tools/probes/perk-trees`), before the editor is built. They answer: does moving a perk by TweakXL alone work, and do the circuits follow; does a brand new perk work, and does a save keep it by its name or by its number; does a screen of our own look like the game's.

Before: `node tools/probes/perk-trees/build.mjs <new folder>` with `REDCODE_GAME_PATH` set makes four zips. Add `EDGE Perk Test.zip`, `EDGE Perk Test Move.zip` and `EDGE Perk Test New 900.zip` in EDGEdeck, deploy, and start the game. Use an old save with Body at 4 or more, one that may be lost: the new perk goes into every save made during the test, autosaves too. Never save over a save that matters.

| Step | Do | Should see |
|---|---|---|
| PK-1 | Load the old save. Open the game's menu and click **Character**, the screen with the five attributes round V's level | A button **EDGE PERK TEST** at the right, above **SKILLS** |
| PK-2 | Click **EDGE PERK TEST**. **Look:** do the six perks and the circuits between them look like the game's own perk screen? | A dark screen titled EDGE PERK TEST with six perks: a large one above, two of middle size, three small ones, joined by circuits. **POINTS 5** under the title |
| PK-3 | Click the middle-sized perk in the centre, then the small one left of it, then the one at the far left. Esc closes the screen; open it again | Each turns gold as it is clicked, and so does the circuit before it. The circuits to what can be bought next turn pale blue. The points go 5, 4, 3, 2, and it is all still there when the screen opens again |
| PK-4 | Click **+10 PERK POINTS** on that screen, press Esc, and click **BODY** | **Army of One** is at the right beside **Fury Road**, joined to it by a circuit. **Dorph-head** has a circuit from **Comeback Kid**. **Speed Junkie** is where it always was, with no circuit |
| PK-5 | Buy **Fury Road**, then **Army of One** and **Speed Junkie**. Buy **Painkiller**, then try **Dorph-head** before and after buying **Comeback Kid** | Each can be bought only after the perk it needs. Circuits light up as in the rest of the tree |
| PK-6 | On the same screen, find **EDGE Test Perk** beside Fury Road, point at it, and buy it. Note V's highest health before and after (menu, **Inventory**, the stats) | Its name and the text "A brand new perk. Health +100." V's highest health goes up by 100 or a little more |
| PK-7 | Save as a new save, call it save A, and load it. Open **EDGE PERK TEST** and read the two lines at the bottom | The perks bought in PK-3 are still gold. The second line says **900:1**. EDGE Test Perk is still bought on the BODY screen |
| PK-8 | Quit the game. In EDGEdeck turn off **EDGE Perk Test New 900**, add and turn on **EDGE Perk Test New 901**, deploy, start the game and load save A. Read the second line on EDGE PERK TEST | **901:1** means a save keeps a perk by its name, **900:1** by its number. Anything else is written down as it stands |
| PK-9 | Quit. Turn off **EDGE Perk Test New 901**, deploy, start and load save A. Read both lines, then look at the BODY screen. Save as a new save, call it save B. Quit, turn **EDGE Perk Test New 900** back on, deploy, start, load save B and read the lines again. Last, on the Character screen, reset all perks and read them once more | The save loads without the mod and the other Body perks are as they were. The lines say what became of the new perk, both times. After the reset, whether 900 is still there |

After: turn off and remove all four EDGE Perk Test mods in EDGEdeck and deploy. Go on from a save made before the test.

| Run | Result |
|---|---|
| 2026-12-30, built, by script | The scripts compile with the installed game's own compiler (in a folder of its own): the screen alone, with the new perk under 900 and under 901, and beside every script mod installed on the dev PC. A copy with a mistake put in on purpose fails, so the check works. Nothing has run in the game |
| 2026-12-31, EDGEweb's run (game 2.51, REDnode 0.107.2, AutoSave-0, Body 6) | **PK-1 to PK-8 as expected**. **PK-8: a save keeps a perk by its name** (`0:1 901:1 189:0`, save A = ManualSave-1609). V's highest health went from 447.9 to 547.9 with the new perk. After loading save A the second line reads `0:1 900:1 189:0`; `0:1` and `189:0` were there before anything was bought. Two things for the editor: a moved perk whose old parent was bought before looks ready to buy too early, though the click is refused (why: the design page), and the test's own screen lets the Character screen show through behind it |
| 2026-12-31, EDGEweb's run, the second half | **PK-9 answered, so all nine steps are run.** Save A without any EDGE Test Perk mod loads and nothing breaks: the other perks are as they were, the new one is not drawn, and V's highest health is back at 447.9. The second line reads `0:1 0:1 189:0`: the bought perk is an entry without a name. Saved so (save B) and loaded with the mod back, it reads `0:1 0:1 900:0 189:0`: **a save made without the mod loses the new perk for good**, and the point spent on it stays spent. After a reset of the attributes the second line reads `900:0 0:1` and the first `none`; the test screen's own three perks stay gold, since they are its own data. Not saved |

## The Ad, Startup and Theme Editors: what the game takes (SU0, TH0, AD0)

Tests of `docs/design/startup-editor.md`, `theme-editor.md` and `ad-editor.md` with files made by a script (`tools/probes/editors`), before the editors are built. They answer which way each part works in the game. Two starts of the game, and a third for one start option. After the first start (2026-12-31) the steps SU-2, SU-6, TH-1, TH-4 and AD-4 were changed to what is asked now.

Before: `node tools/probes/editors/build.mjs <new folder>` with `REDCODE_GAME_PATH` and `REDBRIDGE_EXE` set makes six zips. With the game closed, add **EDGE Startup Test**, **EDGE Theme Test** and **EDGE Ad Test** in EDGEdeck and deploy. No other mod may change the start videos or the menu's background: on the owner's PC turn **Fast Launch** off for these tests, as it empties the same start videos. Any save will do: these tests put nothing into a save.

**First start** (EDGE Startup Test, EDGE Theme Test and EDGE Ad Test on)

| Step | Do | Should see |
|---|---|---|
| SU-1 | Start the game and touch nothing until **Press any key** | No logos, no warning about flashing lights, no trailer, and none of their sounds. Write down how long it is black |
| SU-2 | Press a key and wait for the main menu | Another video moves behind the menu in place of the game's picture: the game's own trailer, at full strength, from the start again when it ends. The line at the top reads `EDGE STARTUP TEST   video file found: true   the game's video found: true   its cover found: true` |
| SU-3 | Listen in the main menu for a minute | A song that is not the menu's own. Write down if it stops, starts again or is silent |
| TH-1 | Look at the main menu's lines and buttons, then load a save and press Esc | Violet where the game is red means that the list of colors replaced as a file works. Lime where it is pale blue means that the list changed by a script works. Write down which of the two you see, and the numbers in the line at the bottom right, `EDGE THEME TEST   colors loaded: ...`. The text is a blocky pixel font |
| TH-2 | Load a save and press Esc, then open **Inventory**, **Cyberware** and **Character**, each from the game's menu | Behind each, blue at the top left to orange at the bottom right with a grid of white lines, in place of the dark red. Write down any screen that keeps the game's |
| TH-3 | On those screens and in the HUD (health, minimap, quest text), look at headings and at normal text. **Look:** are headings in wide, square letters and normal text in pixel letters? | Headings wide (the font file replaced), normal text pixels (the font by script) |
| TH-4 | With **Inventory** open press **F9**. Then close and open it again | Orange where the game is red and white where it is pale blue: a theme of our own laid over everything. Write down whether it changes at once, after opening again, or not at all. Then open the Esc menu anew and write down the number behind `F9 heard`: at 0 the key did not reach the game's scripts. Press **F9** again before you quit, so the line says `theme: false` |
| AD-1 | Go to Kabuki (fast travel **Kabuki: Central**) and look at the screens and billboards near and far | The ad `EDGE AD TEST` on every ad screen that is near: yellow title, `2077`, an orange disc, a box, a violet and blue ground |
| AD-2 | Watch one such ad for 24 seconds, two rounds | The ground wipes in; the title moves down and back past its place, grows and gets a light over it; the disc turns, blurs and flickers; the box goes red to green, leans and jumps; `2077` comes at 2 s and breaks up near 8 s. Write down each that does not happen |
| AD-3 | Walk away from one large billboard until it is far, then back | Write down when our ad gives way to a still picture of a game ad, and when it comes back |
| AD-4 | Look at ten ad screens in the city center. Then, with the newer **EDGE Ad Test**, at the near screens in Kabuki | City center: `EDGE AD TEST` on some of them, the game's own on the rest. Write down how many. Kabuki: every near screen reads `IN PLACE OF ABYDOS` (the game's file replaced) or `IN PLACE OF GOTCHROME` (its record changed, which is how the Ad Editor's **Instead of** works), and none shows the game's own of these two |
| AD-5 | With **EDGE Ad Test** and **EDGE Ad Screen Test** both on (new, for the third start): in Little China, go to these three places, each by its X, Y and Z: a billboard at -1405, 1311, 16; a street stand at -1403, 1394, 18; a street ad at -1290, 1305, 19. Look at each from both sides where it has two, walk 100 m away and back, and look at the screen beside it: at -1408, 1318, 16 for the first, and at -1308, 1307, 19 for the third | The three show `EDGE AD TEST`, once, with nothing flickering or drawn twice, and light up what is around them as before. The screens beside them show the game's own ads. Write down for each of the three whether it is so: they are the three kinds of screens the game has |

**Second start** (quit; turn EDGE Startup Test off; add **EDGE Startup Test Team**, **EDGE Startup Test Menu** and **EDGE Startup Test Key**; deploy). EDGE Startup Test is never on together with Team or Menu. SU-2 is looked at again here.

| Step | Do | Should see |
|---|---|---|
| SU-4 | Start the game and touch nothing | `TEAM CARD ONE` in yellow on blue, sliding in from the left (5 s); a video of about 5 s; `OUR OWN NOTICE` on dark red (5 s). None of the game's logos, warning or trailer |
| SU-5 | Then touch nothing at **Press any key** for ten seconds | The game goes on to the main menu by itself. If it hangs or shows an error, write down where and press a key |

**Third start** (quit; turn EDGE Startup Test Key off; deploy)

| Step | Do | Should see |
|---|---|---|
| SU-7 | Start the game with the start option `-skipStartScreen`, and press a key during `TEAM CARD ONE` | Write down what the key skips: the card alone, or everything. Then whether **Press any key** is passed over |

**The Startup Editor's own menu video** (in the same start as SU-7, or one of its own: turn EDGE Startup Test Menu off and **EDGE Menu Video Test** on; deploy). Only one of the two is on at a time. This one is written by the editor's own code, which puts the video where the game has its own instead of in front of everything.

| Step | Do | Should see |
|---|---|---|
| SU-8 | Start the game, go to the main menu and wait a minute. Open **Settings** and come back, then **Load Game** and come back | The game's trailer behind the menu, a little darker than in SU-2 (70 percent), squeezed to a narrow picture with black at its left and right, and from the start again when it ends. No loading screen over it. **Look:** are the panel, the logo, the lines and the flicker over them as in the game without the mod, and do the two windows open and close as always? |

**A song in the main menu** (**EDGE Menu Music Test**; in the same start as SU-8, or any other, but not with EDGE Startup Test, which has another song). It is a REDmod, so start the game with REDcode's **Run Game**, which starts it with its REDmods. The song is made for this test, 12 seconds long, over and over: four short high notes, one a second, then a low note of three seconds, then four seconds of nothing. A line at the top of the menu counts.

It can be checked without listening: `powershell -NoProfile -File tools/probes/editors/levels.ps1 -Seconds 40` prints how loud the game is in each fifth of a second. It reads Windows' volume meter for the game's program, never the sound. The game has to be in front, since it is silent behind other windows.

| Step | Do | Should see or hear |
|---|---|---|
| SU-9 | With the game's own video in the menu, so no mod on that puts another one there (**EDGE Menu Look Test** and the video tests off: their video has its own sound, which the meter would read): go to the main menu and stay for 40 seconds | Only the test's song: the four notes, the low one, the silence, and again. No music of the game's under it: the meter is near 0 in the four seconds of nothing. The line says `playing: true`, and `rounds` goes up by one each 12 seconds. If it says `no system here`, write that down |
| SU-10 | Open **Settings**, stay for 20 seconds and come back | The song goes on in there and is not doubled when the menu is back. `menu opened` is one more |
| SU-11 | Click **New Game** and go on to the page where a life path is picked, then go back to the main menu | On that page the game's own music for making a new V, and not the test's song. In the menu the test's song again |
| SU-12 | Click **Continue** (or load any save), and stand in the game for 30 seconds | The song ends when the game loads, and the four notes are not heard in the game. Its own music and sounds are as always |
| SU-13 | With **EDGE Menu Song Test** in place of **EDGE Menu Music Test** (both are REDmods, never on together), and the game started with its REDmods (`-modded`): stay in the main menu for 45 seconds | A steady low tone that goes on without a gap, and a short high note each 10 seconds. With REDnode's sound trace: `edge_menu_song_test_menu_music` starts every 10.0 s. The meter stays about level where the rounds meet (each 10 s, for 2 s). **Look:** no click, gap or bump is heard there, for somebody who can listen |

**The menu's panel and logo** (**EDGE Menu Look Test**, then **EDGE Menu Bare Test**; one at a time, and neither with EDGE Startup Test, EDGE Startup Test Menu or EDGE Menu Video Test). They need redscript and nothing else, so either start of the game will do.

| Step | Do | Should see |
|---|---|---|
| SU-14 | With **EDGE Menu Look Test** on, start the game and stay in the main menu for 30 seconds. Open **Settings** and come back. Then load a save and press Escape | In the menu: the game's trailer plays behind, a blue band with a bright cyan edge at its left stands behind the menu's lines, and an orange arrow over a white line stands where the game's name was. Nothing of the red panel, its small signs or the game's logo shows, at the start, after a while or after **Settings**. The lines can be picked as always. In the game, the Escape menu has the game's own red band and logo. **Look:** are the band and the arrow sharp, and not stretched? |
| SU-15 | With **EDGE Menu Bare Test** in its place, the same | The newest save's loading screen with only the menu's lines over it and a soft shadow behind them: no red, no small signs, no logo, also after 30 seconds and after **Settings**. The Escape menu as always |

After: turn off and remove them all in EDGEdeck, turn **Fast Launch** back on, and deploy.

| Run | Result |
|---|---|
| 2026-12-31, built, by script | All six mods build. The scripts compile with the installed game's own compiler beside Codeware's. Read back through REDbridge: the game's own part of the start screen is unchanged in both of its copies, with our card, video and notice in front; the font's bytes are those of its file; both copies of the ad are alike. Nothing has run in the game |
| 2026-12-31, EDGEweb's run (game 2.51, REDnode 0.107.2), first start | **As expected: SU-1** (about 7 s of black, then **Press any key**; sounds not checked), **TH-2** (every screen), **TH-3's fonts** (both ways; a long heading such as TECHNICAL ABILITY runs onto its icon; the HUD was hidden and not seen), **AD-1** (the screens; the tall street light boxes and the posters on walls keep the game's: they are not from the ad list) and **AD-2** (the blur is drawn as several copies side by side, cut at the disc's own box; at night the colors shift). **Partly: TH-1** (the font yes, the colors no) and **AD-4** (Little China: 6 of about 11 screens in one place, none of 5 in another; city center: 1 of about 9; the two **IN PLACE OF** ads not seen, as the step named a district without them). **Not as asked: SU-2** (the game's picture stayed, see below), **TH-4** (F9 changed nothing). **AD-3:** no still picture at 57 m or at 87 m, so the distance is not found. **SU-3** was not run: it needs ears |
| 2026-12-31, why, and the mends | **SU-2:** the game lays the loading screen of the newest save over the menu's own video, in a box of its own (`backgroundContainer`). The test hid the video only. The mended script hides the box too. The mod that replaced the video's file (**EDGE Startup Test Swap**, SU-6) could show nothing for the same reason, and is gone. **Colors:** not known yet. The mended mod tries a replaced file, the script and a theme of our own at once, each with its own colors, and says in a line what the script saw. **AD-4:** Kabuki and Little China have short lists now. Built, and the scripts compile. Not run in the game yet |
| 2026-12-31, EDGEweb's run, second start, on 79cb94c's mods | **SU-4 passed:** black to about 36 s after the start of the game, the team's card 5 s, its video about 4 s, its notice about 4 s, **Press any key** at 53 s, and nothing of the game's own between. **SU-2 passed:** the trailer moves behind the menu at full strength and starts again when it ends (a round is about 56 s). **SU-5: no.** The script does not pass **Press any key**: nothing happened for 65 seconds, with no error, and a key went on as always. **TH-1 answered:** the reds are violet, so a replaced list of colors works; the pale blues stay, so the script does not (`colors loaded: 1   changed: 0   kept: 0`: when the script is handed the list, the colors are no longer in it to be found). TH-4, AD-4 and AE-9 to come in the same start |
| 2026-12-31, EDGEweb's run, the same start (game 2.51) | **TH-4 passed:** F9 with the inventory open changes the colors at once, and they stay after closing and opening it: the reds become orange, the pale blues white. The line: `COLORS LOADED: 1 CHANGED: 0 KEPT: 0 F9 HEARD: 1 THEME: TRUE`. A second F9 brings them back. The small icons (Related, the heart boxes on the weapons) stay blue and the Level's number white in both. **AD-4 passed:** every screen found that names Kabuki's list shows only ours (shop windows and the 4:3 sign near -1248, 2037, 12, the bench screens near -1240, 2040, 12, three signs down the street). A screen names its own list, not its district's: beside those stand screens with all ads or Little China's. On 4:3 and 3.3:1 the test's text is cut at both edges, since it is as wide as on 16:9 |
| 2026-12-31, EDGEweb's run, third start (`Cyberpunk2077.exe -modded -skipStartScreen`) | **SU-7, its main question answered:** **Press any key** is passed over. The team's card at 33 to 39 s, its video, its notice at 44 to 51 s, then the main menu at 51 s with nothing pressed. A key during the card was not tried. **SU-8 so far:** the video plays narrow with black at both sides, as it should, and no loading screen lies over it; **Settings** and **Load Game** are still to do. **SU-9 so far:** `playing: true`, 8 rounds after about 100 s, `menu opened` 1; the silence is not proven, since the game was behind other windows. An earlier start crashed at 35 s in a graphics add-on of the owner's, not in anything of ours |
| 2026-12-31, EDGEweb's run, the same start | **SU-8 passes:** **Settings** and **Load Game** open and close as always, the video is back behind the menu each time, and no loading screen lies over it. **SU-9, SU-10 and SU-11, all but the silence:** the song starts every 12.000 s (REDnode's sound trace), goes on through **Settings** without doubling, does not play on the life path page, and is back in the menu. But the meter never gets near 0 in the four seconds of nothing (0.04 to 0.12), so another sound of the game's plays under it. In the game's sound files we found a looping sound of the menu's beside the music, `ui_main_menu_loop_start`, which the test's script did not stop. It does now: SU-9 to SU-11 are to be run again for the silence. Nobody listened |
| 2026-12-31, EDGEweb's run, the same start | **SU-12 passes:** our song was not started once in the 38 s of loading nor in 32 s in the world. **AD-5, two of three:** the billboard and the street ad show `EDGE AD TEST`, and the screens beside them the game's ads. The street stand shows the game's ad on both sides. Why: the numbers of its parts (`docs/design/ad-editor.md`, AD5, Part numbers). Fixed the same day, with the unit check (247 pass), and a new **EDGE Ad Screen Test** built and read back: the stand has a template of its own that names our ad. To be run again for the stand |
| 2026-12-31, EDGEweb's run, fourth start (20:38) | **AD-5 passes, now whole:** both sides of the street stand show `EDGE AD TEST`, with its own 12 second round and nothing else flickering, and again after V went 104 m away and back (by teleport). **SU-13 as expected by numbers:** a round starts each 10.0 s and the meter never falls under 0.23 (about 0.3 on the whole), so there is no gap. Where two rounds meet it is about 25% higher for a second or two: our even test tone falls in step with itself there, which music does not. Whether a click or a bump is heard is left for the owner |
| 2026-12-31, EDGEweb's run (game 2.51, REDnode 0.107.4) | **SU-14 passes:** our panel, our logo and the trailer in the main menu, also after **Settings**, and the Escape menu with the game's own red band and logo |
| 2027-01-01, EDGEweb's run (game 2.51, AutoSave-13, Kabuki at night) | **AD-3 answered.** A billboard about 14.7 m wide (node `0xa5a9f3267374a9e2:606`, at -1113.8, 2084.3, 22.3) shows our ad up to 126.2 m and the game's still picture from 127.8 m. Walking back it changes within a metre of 127 m, blending over a few frames, and runs on at the same moment as the screens beside it. No flicker, and none stayed wrong. A neighbour about 12.9 m wide (603) was still ours at 109 m, the farthest anyone stood from it, so its own distance is not known |
| 2027-01-01, EDGEweb's run (game 2.51, REDnode 0.107.5) | **SU-15 passes.** The main menu: right after the start, after 40 seconds and after **Settings** only the menu's lines stand over the picture, with a soft shadow; no red, no small signs, no logo. The PHANTOM LIBERTY plate (top right) and the CD PROJEKT RED account plate (bottom right) stay, as they should: they are not part of the panel. The Escape menu (14:37, ManualSave-1611) is as always: the red panel, the logo with PHANTOM LIBERTY, the small signs and all nine lines |

## Ad Editor: the game's ads (AD1)

`docs/design/ad-editor.md`, AD1 as built. No game and no project needed. You need the game folder set and REDbridge running. Some of the game's ads show naked people: the steps name ads that do not.

| Step | Do | Should see |
|---|---|---|
| AE-1 | Press F1 and run **REDcode: Open Ad Editor** | "Reading the game's ads" for up to half a minute the first time. Then a list on the left with small pictures filling in, "The game's ads 303" at the top, and one ad playing |
| AE-2 | Type `combatcab animated` in **Filter** and click **Combatcab Animated** | "1 of 303, filtered" or a few more at the top. The ad plays. When its big letters are together they read COMBATCAB, with no letter cut wrong |
| AE-3 | Click each shape above the picture, such as **9:16** and **3.3:1** | The same ad laid out for each, always whole inside the tab |
| AE-4 | Press Space, then drag the slider under the picture | It stops; the picture follows the slider. Space plays on |
| AE-5 | Type `gotchrome` in **Filter** and click **Gotchrome** | "Does not move" under it, texts in the ad's own wide letters, darker towards the top and the bottom with no hard edge |
| AE-6 | Click **Open File** | `gotchrome.inkwidget` opens in REDcode, read-only |
| AE-7 | Type `palladia` in **Filter** and click **Palladia Center Billboard** | A black picture and "A video, not played here: palladia_center.bk2" |
| AE-8 | Clear **Filter**, click **All Foods 2 Animated**, then run **Developer: Reload Window** from F1 | The tab comes back with the same ad picked, and the list at once, with the small pictures it had |

In the game, with AD0's tests or on any other day: AE-9, find the billboards of **Combatcab**, **Tiancha** and **All Foods 2** and take a picture of each beside the editor's. **Look:** are they the same? Write down each difference, first of all in colors, in the glitch and the light passing over, and whether the moving Tiancha ad has a box with hard edges around the face.

| Run | Result |
|---|---|
| 2026-12-31, by script | Unit checks: the easings, the steps, wipes, gradients, masks, effects, reading and keeping. The page in Chrome over the real REDbridge 0.25.0: 303 ads listed and every file read, no error. 118 moving ads compared with their still twins by numbers: most the same to the last pixel at some moment, those that differ and were looked at differ by design. Perk Trees' six screens the same to the last pixel as before. Not run in VS Code |
| 2026-12-31, EDGEweb's run on ff13df7 (EDGEkit, REDbridge 0.25.0) | AE-1 to AE-8 pass; the first list came after 13 seconds. In 1:1, 4:3 and 3:4 **Combatcab Animated** shows a brighter orange block at the lower left while the taxi drives in or out. That is in the game's own file: a plain rectangle lies there under a picture that ends above it. AE-9 waits for the game |
| 2026-12-31, EDGEweb's run in the game, third start | **AE-9 run.** **Combatcab** is the same drawing with the same 9.4 s round; the game shows it brighter and paler, and its teal band darker (mostly the game's exposure and glow: with less of it, All Foods 2 was nearly the editor's yellow-orange). **Tiancha** and **All Foods 2** stood still in the game while they were watched (near -1482, 1501 to 1531, 31, V about 36 m away), Combatcab in the same place moved. The box around Tiancha's face has hard edges in the game too, fainter than in the editor. Looked at again the same day: about 10 m away along the ground All Foods 2 moves, with the editor's round; from about 35 m it holds at the picture of the veggie man for all of 24 s, while two Combatcabs move, one of them farther away |

## Ad Editor: a still ad of your own (AD2)

`docs/design/ad-editor.md`, AD2 as built. No game needed: AD0's steps show it in the game. You need the game folder set, REDbridge running, a project of your own that may be changed, open as the folder (`Documents\EdgeTest`, or a new one from **REDcode: New Project...**), and two pictures, one of them a `.png` that is see-through in places.

| Step | Do | Should see |
|---|---|---|
| AO-1 | Press F1, run **REDcode: Open Ad Editor**, click **New Ad** beside **Yours**, type `Noodle Night` and press Enter | A dark empty ad opens, **Noodle Night** under **Yours**, "Empty" at the top right and **Apply** grey |
| AO-2 | Under the picture click **Gradient**, then **Text**. At the right change **Words** to `NOODLE NIGHT` | The gradient fills the screen behind the text. The text changes as you type, and its yellow frame fits it |
| AO-3 | At the right pick another **Font** and **Style**, and a **Color** | The text changes at once, or within two seconds the first time a font is used |
| AO-4 | Click **Picture** under the picture and choose both of yours | Both are in the ad, in front. The see-through one shows what is behind it, with no dark or white rim |
| AO-5 | Drag a picture slowly to the middle, drag one of its corners, then drag the round handle above it | A pink line shows where it snaps to the middle; it keeps its form as it grows; it turns, and stops for a moment when straight |
| AO-6 | Press Ctrl+Z three times, then Ctrl+Y three times | Each change goes back one by one, then comes again |
| AO-7 | Drag the text's row below a picture's row in the list under the ad, then clear the tick box at the start of that picture's row and set it again | The picture covers the text where they meet; it goes and comes back |
| AO-8 | Click **All Shapes** above the ad, then **9:16**, and drag the text there. Click **16:9** | Nine shapes, each with everything inside. The text moves in 9:16 only; in 16:9 it is where it was. **Look:** do the nine look like an ad you could use? |
| AO-9 | Click beside the ad so nothing is picked. At the right under **Instead of** click **Choose Ads**, type `gotchrome`, tick **Gotchrome** and press Enter | "Gotchrome" stands under **Instead of** with **Remove** beside it |
| AO-10 | Click **Apply** and look into the project's folder | A progress message, then "In the project" at the top right. New files: `source/archive/<your mod>/ads/noodle_night.*` (six) and `source/resources/r6/tweaks/<your mod>/ad_noodle_night.yaml` |
| AO-11 | Change the text's color, then run **Developer: Reload Window** from F1 | "Changed since Apply" before and after, with the same ad open and everything in it |
| AO-12 | Click **Take Out** and answer the question | The seven files are gone, the ad and its pictures stay, and **Apply** can be clicked |
| AO-13 | Click **Delete** and answer **Delete** | It is gone from **Yours**. Its file is in the recycle bin; the pictures are still in `source/raw/ads` |
| AO-14 | Click **New Ad**, type `Too Wide` and press Enter. Click **Text** and type `THIS TEXT IS FAR TOO LONG FOR THE SCREEN OF ONE AD` in **Words**, then set **Size** to `120`. Then set **Size** to `20` | A line under **Words**: "Larger than the screen in 16:9: its ends are cut off there." With the small size it goes away |

| Run | Result |
|---|---|
| 2026-12-31, EDGEweb's run (EDGEkit, the working folder of about 18:00) | **AO-14 passed by EDGEweb's run:** the line shows at size 120 and is gone at 20 |
| 2026-12-31, EDGEweb's run on 9ed4475 (EDGEkit, REDbridge 0.25.0) | **AO-6 passed by EDGEweb's run**, so all 13 are. Ctrl+Z was tried in the Startup Editor and the Theme Editor too: both good |
| 2026-12-31, EDGEweb's run on d1dd349 (EDGEkit, REDbridge 0.25.0) | **12 of 13 passed by EDGEweb's run:** AO-1 to AO-5 and AO-7 to AO-13; the nine shapes were looked at and could be used as they are. Apply took 2.4 seconds. Not checked: two pictures chosen at once in Windows' own box. **AO-6 failed:** the first Ctrl+Z worked, the next did nothing. VS Code heard the key too and undid the last typing in the Filter box, which then had the cursor. Fixed the same day here and in the Startup and Theme Editors, which had the same fault; AO-6 is to be run again. Also changed: a new ad stays in the list when a filter is on |
| 2026-12-31, by script | Unit checks: the sheet, cleaning a foreign ad, Apply and Take Out, the preview, moving, sizing and turning. Over the real REDbridge 0.25.0 in a scratch project: Apply took 7 seconds; its files read back draw the same as the editor in all nine shapes, number by number, and a see-through picture comes back with the edges the preview shows. The page in Chrome: a new ad, a text, a picture, dragging, sizing, Undo, a second shape, All Shapes, Apply, Delete, and back to the game's ads, with no error of the page's own. Not run in VS Code, nothing run in the game |

## Ad Editor: an ad that moves (AD3)

`docs/design/ad-editor.md`, AD3 as built. No game needed. You need the game folder set, REDbridge running, and a project of your own that may be changed, open as the folder (`Documents\EdgeTest`, or a new one from **REDcode: New Project...**).

| Step | Do | Should see |
|---|---|---|
| AM-1 | Press F1, run **REDcode: Open Ad Editor**, click **New Ad** beside **Yours**, type `Moving Night` and press Enter. Under the picture click **Gradient**, **Box**, then **Text** | A timeline under the picture with three tracks, **TEXT** on top, each with a bar from 0 to 10 s |
| AM-2 | With **TEXT** picked, click **Add Move** above the timeline, then **Slide In from Left** | A clip **Slide in from left** in the text's track, hatching over the last second of all tracks, **Loop** 1. The text is gone from the picture, since it waits outside |
| AM-3 | Click on an empty part of the page's picture area, then press Space | The ad plays: the text slides in, stands, and in the last second goes back out; then it starts again. **Look:** does it play smoothly, with no jump where it starts again? |
| AM-4 | Press Space. Click **Record** (it turns red), click `3s` on the ruler, drag the text in the picture to the lower right, then drag one of its corners outwards | Two clips end at 3 s in the text's track, a **Slide** and a **Grow**. Click **Record** again and play: the text goes there and grows |
| AM-5 | In the timeline drag the right end of the **Box** track's bar to about 6 s | The bar ends there with a hatched half second. At 7 s the box is not in the picture, at 5.7 s it is half there |
| AM-6 | Drag the **Slide** clip of AM-4 about 2 s to the right. Click it, then drag the text in the picture | The clip stops at other clips' ends and at the time marker as it passes them. The time marker jumps to the clip's end and the text follows the mouse; the clip's **To** numbers at the right change |
| AM-7 | At the right change **Easing** to **Overshoot** and play | The text goes a little too far and comes back |
| AM-8 | Right-click the **TEXT** track at about 7 s, click **Color**, and at the right pick another **To** color. Press Ctrl+C, click `1s` on the ruler, press Ctrl+V | A **Color** clip at 7 s and a copy of it at 1 s |
| AM-9 | Press Ctrl+Z six times, then Ctrl+Y six times | Each change goes back one by one and comes again. The **Filter** box at the left stays empty |
| AM-10 | Drag the small white triangle at the ruler's right end to 8 s. Then click beside the ad so nothing is picked, and at the right type `12` into **Length** and press Enter | The bars that went to the end still do, both times. The clips stay where they were |
| AM-11 | Click **All Shapes** and press Space | All nine play together. **Look:** does the text come from outside the screen in each of them? |
| AM-12 | Click **Apply**, then run **Developer: Reload Window** from F1 | "In the project" at the top right. After the reload the same ad opens with all its clips |

| Run | Result |
|---|---|
| 2026-12-31, EDGEweb's run on 9ed4475 (EDGEkit, REDbridge 0.25.0) | **All 12 passed by EDGEweb's run**, the two looks among them. It noted that a clip of a second is too narrow for its name in a small window, so all kinds look alike; since then a narrow clip shows a small sign for its kind |
| 2026-12-31, by script | Unit checks: bars, clips, snapping, new moves, Record, the ad's length. The page in Chrome: a slide in, Record with a slide and a grow, a shortened bar, moved clips, Undo and Redo, a picked clip changed in the picture, a pasted Color clip, the loop and the end dragged, All Shapes playing (25 ms a picture for all nine), an empty ad and a small window, with no error of the page's own. Over the real REDbridge 0.25.0: the files Apply wrote, read back, draw the same as the editor in nine shapes at 91 moments. Not run in VS Code, nothing run in the game |

## Ad Editor: one of the game's ads as a copy (AD3b)

`docs/design/ad-editor.md`, AD3b as built. No game needed. You need the game folder set, REDbridge running, and a project of your own that may be changed, open as the folder (`Documents\EdgeTest`, or a new one from **REDcode: New Project...**).

| Step | Do | Should see |
|---|---|---|
| AC-1 | Press F1, run **REDcode: Open Ad Editor**, type `all foods 2` into the box at the top left and click **All Foods 2 Animated** under **The game's ads** | The ad plays. At the top beside its name: **Edit a Copy** |
| AC-2 | Click **Edit a Copy**, type `My Foods` and press Enter | "Taking it apart", then a progress message, within about 5 seconds. **My Foods** is under **Yours** and open, with a timeline of 11 tracks and **50 More** under their names |
| AC-3 | Press Space and let it play once (16 seconds). Then click **All Foods 2 Animated** in the list again and watch the same | **Look:** do the two play the same? |
| AC-4 | Click **My Foods**. Click **9:16**, then **All Shapes** | In 9:16 the time above the timeline says 23.78 s, in 16:9 it says 16.37 s. **Look:** in **All Shapes**, does every shape have its whole figure, its logo and its words, as the game's ad has in that shape? Press Space: nothing is missing or out of place while it plays |
| AC-5 | Click **16:9**. In the timeline click the track **logo**, the only one of that name, and in the picture drag the logo to the lower left corner | The logo is there, and slides in and out from there |
| AC-6 | Click beside the ad so nothing is picked and look at the right under **Instead of** and **In the City** | **All Foods 2 Animated** stands under **Instead of**; no district is ticked |
| AC-7 | Click **Apply** | "In the project" at the top right |
| AC-8 | Click **All Foods 2 Animated** under **The game's ads**, then **Edit a Copy**, type `Second Foods` and press Enter | A second copy. It has nothing under **Instead of**, and all districts ticked, since the first has the game's ad's place |
| AC-9 | In the list type `vending` and click any of the ads | **Edit a Copy** is grey, and its tooltip says that the screen has a shape of its own |
| AC-10 | Type `combatcab` into the box, click **Combatcab**, click **Edit a Copy** and then press Escape in the box that asks for the name | Nothing is made. **Edit a Copy** can be clicked again |
| AC-11 | Click **My Foods** under **Yours**, then **9:16**, and click beside the ad so nothing is picked. At the right, under **Time in 9:16**, type `20` into **Length** and press Enter. Click **16:9** | In 9:16 the ad is 20 s long; in 16:9 still 16.37 s |
| AC-12 | Click **9:16** and untick **Own Time in 9:16**. Then press Ctrl+Z twice | Unticked, 9:16 runs 16.37 s, as 16:9 does. After Ctrl+Z twice it is 23.78 s again, and the tick is back |
| AC-13 | Under the names of the tracks click **31 More**, then **Hide Others** | All 61 tracks, those that are not in 9:16 in grey; then 30 again |
| AC-14 | Click **New Ad**, type `Loop` and press Enter. Click **Box**, then **Add Move** and **Turn**. Click on the ruler exactly at `9s`, where the hatched part begins | The time marker goes to 9 s. The hatched part stays as it was |

| Run | Result |
|---|---|
| 2026-12-31, by script | All 215 ads that can be copied, against the game's drawing: 192 within 2 %, 208 within 10 %. Unit checks: an ad to a copy and back, the pictures' pixels, masks, cleaning what the page asks for. The page in Chrome over the real REDbridge 0.25.0: All Foods 2 Animated (61 layers, 858 clips, 31 pictures, made in a second) and Combatcab Animated look like the game's; Apply of the first, read back, draws the same in nine shapes at 41 moments. Not run in VS Code, nothing run in the game |
| 2026-12-31, EDGEweb's run in EDGEkit (05082ab, REDbridge 0.25.0) | **AC-1 to AC-3 and AC-5 to AC-10 pass** (AC-3's Look: yes). **AC-4 failed**: in the shapes other than 16:9 figures were missing or stood wrong, since the copy had one timeline for shapes the game stages each by itself. Fixed the same day: a shape can have its own time. Also from its notes: only the tracks of the shape in sight are listed, the question for the name says which shape becomes the copy's own, and a click on the ruler where the loop begins moves the time marker |
| 2026-12-31, by script, after the fix | All 215 ads in every shape against the game's drawing: 176 within 2 %, 203 within 10 %. In Chrome over the real REDbridge: a copy of All Foods 2 Animated is whole in all nine shapes; length, Own Time, Undo, order and the hidden tracks as in AC-11 to AC-14; Apply, read back, draws the same in nine shapes at 61 moments. |
| 2026-12-31, EDGEweb's run in EDGEkit (a2ecd4a, REDbridge 0.25.0) | **AC-2, AC-4, AC-5 and AC-11 to AC-14 pass**, so the test passes (AC-4's Look: yes). The copy beside the game's ad in nine shapes, 14 to 21 moments each: the same lengths, and nearly every moment differs in under 2 % of the pixels; the most, 7 %, for a moment while the logo slides in. Its note, fixed after it: with **All Shapes** in sight the clock said the length of the shape shown before, not the longest's |
| 2027-01-01, by script | Parts with more than one wipe, such as the letters of Combatcab Animated, lost all but one of them: the copy read COMBATBAB. Wipes that stand still are cut into the picture now. Unit check (291 pass). All 215 ads measured before and after: nothing worse, and four ads come over whole that did not. In Chrome the copy of Combatcab Animated and the game's ad at 4.95 s look the same |

## Ad Editor: the effects (AD4)

`docs/design/ad-editor.md`, AD4 as built. No game needed. You need the game folder set, REDbridge running, and a project of your own that may be changed, open as the folder (`Documents\EdgeTest`, or a new one from **REDcode: New Project...**).

| Step | Do | Should see |
|---|---|---|
| AF-1 | Press F1, run **REDcode: Open Ad Editor**, click **New Ad** beside **Yours**, type `Effects` and press Enter. Under the picture click **Text** and give it a red **Color** at the right (on white the light of AF-4 cannot be seen). Click **Add Move** above the timeline, then **Wipe In** | A clip **Wipe in** at the start of the text's track. The text is gone from the picture |
| AF-2 | Click on the ruler a little before `1s` | The left letters stand there, cut off straight; the rest is not there yet |
| AF-3 | At the right type `90` into **Angle** and press Enter | The right letters stand there instead |
| AF-4 | Click `3s` on the ruler, then **Add Move** and **Light** | A clip **Light** from 3 to 4 s. In the middle of it a leaning band of light lies over the letters. After 4 s it is gone |
| AF-5 | Click `5s` on the ruler, then **Add Move** and **Glitch** | Two very small clips with a wavy sign at 5 s. Between them the text jumps sideways in strips |
| AF-6 | Click `6s` on the ruler, then **Add Move** and **Blur**. Click `8s`, then **Add Move** and **Blur** again | The text goes soft from 6 to 7 s and sharp again from 8 to 9 s |
| AF-7 | Click beside the ad so nothing is picked and press Space | **Look:** does the ad play all four effects, and does the light pass only once each round? |
| AF-8 | Click **Apply** | "In the project" at the top right |

| Run | Result |
|---|---|
| 2026-12-31, by script | Unit checks: where the clips start and end, the shared angle, the way back, and that each effect's steps in the game's files run without a gap. The page in Chrome over the real REDbridge 0.25.0: every effect on a picture and a text, and Apply; its files, read back, have the same effect values as the preview in nine shapes at 91 moments, but for the light's strength, which was lowered after that Apply. Not run in VS Code, nothing run in the game |
| 2026-12-31, EDGEweb's run in EDGEkit (9738c7a, REDbridge 0.25.0) | **AF-1 to AF-8 pass** (AF-7's Look: yes). It asked for a color on the text before the light: AF-1 says so now, and so do a Light clip's settings on a white layer |

## Ad Editor: a video in an ad (AD4)

`docs/design/ad-editor.md`, AD4 as built: video. No game needed. You need the game folder set, REDbridge running, a project of your own that may be changed, open as the folder (`Documents\EdgeTest`, or a new one from **REDcode: New Project...**), an MP4 of three to ten seconds (H.264, the common kind) in which something moves, and RAD Video Tools on the PC (`C:\Program Files (x86)\RADVideo`).

| Step | Do | Should see |
|---|---|---|
| AV-1 | Press F1, run **REDcode: Open Ad Editor**, click **New Ad** beside **Yours**, type `Video` and press Enter. Under the picture click **Video** and pick the MP4 | The video's first picture fills the screen as far as its form allows. The ad is as long as the video. At the right: its length, that billboards have no sound, and "Apply makes the game's Bink video from it, with your RAD Video Tools." |
| AV-2 | Click in the middle of the ruler, then near its end | The picture shows the video at that moment each time |
| AV-3 | Click beside the ad so nothing is picked and type twice the length into **Length** at the right, then press Enter. Press Space | **Look:** does the video play smoothly, twice over, before the ad starts again? |
| AV-4 | Press Space to stop. Click **9:16**, then **All Shapes** and press Space | In the tall shape the video fills the screen and loses its sides, not squeezed. With all shapes in sight it plays in every one |
| AV-5 | Press Space, click **16:9**, click the video, drag a corner to make it smaller, then click **Add Move** and **Wipe In** | It keeps its form while it is dragged, and is uncovered from the left |
| AV-6 | Click **Apply** | A notification counts up in percent (too short to see for a small file), no window of RAD's appears, then **In the project**. `source/archive/<mod>/ads/video` has a `.bk2` with the video's name |
| AV-7 | Drag the layer a little, then **Apply** again | **In the project** at once: the video is not made again |
| AV-8 | Drag another MP4 from Windows Explorer onto the page and hold Shift while letting go | A second video layer, in sight |
| AV-9 | Click **Delete Layer**, then **Take Out** at the top right | The `.bk2` is gone from `source/archive`; the MP4s are still in `source/raw/ads` |

| Run | Result |
|---|---|
| 2026-12-31, by script | Unit checks: a video's files, its size, made once, made again when it changed, and gone with its layer. The page in Chrome over the real REDbridge 0.25.0: AV-1, AV-2 and AV-8; the video playing over and over in one shape, at most 0.17 s off; standing in all nine shapes; a wipe and a glitch on it. Not tried: playing in all shapes at once (AV-4), dragging a corner (AV-5), Take Out (AV-9). AV-6 with the real RAD Video Tools not run: the game was running. Not run in VS Code, nothing run in the game |
| 2026-12-31, by EDGEweb's run | A test EDGEkit on 66f9631 and 64d4c1a with a scratch project and the real RAD Video Tools: **AV-1 to AV-9 passed**. Seen with it: a click within about 14 px of the length marker did nothing while the ad played, and a drag at a corner while it plays moves the video, since the corners are hidden then. The first is mended the same day: such a click stops the ad and goes there, as elsewhere on the ruler (type check and build only, not run again) |

## Ad Editor: one screen of the city (AD5)

`docs/design/ad-editor.md`, AD5 as built. AP-1 to AP-6 need no game; AP-7 needs it running with REDnode and a save loaded, and AP-8 needs the world index too (**REDcode: Build World Index**). You need the game folder set, REDbridge 0.25.0 running, and a project of your own that may be changed, open as the folder (`Documents\EdgeTest`, or a new one from **REDcode: New Project...**), with no copy of the sector named below in it. AD-5 above shows in the game what Apply writes.

| Step | Do | Should see |
|---|---|---|
| AP-1 | Press F1, run **REDcode: Search Game Files...**, type `exterior_-22_20_0_0.streamingsector` and open the file | The sector's tab, on **3D** |
| AP-2 | Type `poor_digital_billboard_g` into the search at the bottom ("search, or a path") and press Enter | Two billboards are selected; click the first one in the view. The picked panel's **Links** row has **Show My Ad**; its tooltip says the screen takes its ads from the list Little China |
| AP-3 | Click something else in the view, a dumpster for one | No **Show My Ad** |
| AP-4 | Select the billboard of AP-2 again, click **Show My Ad**, pick **New Ad** (or, with no ad in the project, go straight on), type `Only Here` and press Enter | The Ad Editor opens on **Only Here**, in the shape 16:9. At the right, further down, under **On This Screen**: "These screens show only this ad:" and one row, 16:9 with its place. No district is ticked under **In the City** |
| AP-5 | Under the picture click **Text**, then click **Apply** at the top right | **In the project**. `source/archive/<mod>/ads` has `only_here.streamingsector` and `only_here.streamingblock`; `source/resources/archive/pc/mod` has `<mod>_ad_only_here.archive.xl`, which names `exterior_-22_20_0_0.streamingsector` and one `worldAdvertisementNode`. The last line at the right says players need TweakXL and ArchiveXL |
| AP-6 | In the row click **Show**. Go back to the Ad Editor, click **Remove**, press Ctrl+Z, then Ctrl+Y, then click **Take Out** | The sector's tab comes forward with the billboard selected. The row goes, comes back and goes. After **Take Out** the three files of AP-5 are gone |
| AP-7 | Click **New Ad** beside **Yours**, type `Near Me` and press Enter. In the game stand near any billboard. In the Ad Editor click **Pick a Screen** at the right, under **On This Screen** | A notification, then a list "Pick a Screen", nearest first, each with its shape, how far it is from V and what it shows. Tick two and press Enter: two rows |
| AP-8 | With the game closed, click **Pick a Screen** again | After some seconds: "The game did not say where V is", with **Run Game** and **Search Game Files**, and how to do it from a sector. Leave that notice open and click **New Ad**: the box for its name opens at once |

| Run | Result |
|---|---|
| 2026-12-31, by script | Unit check with a stand-in for REDbridge: which entries are screens and what each shows, the copy with this ad named on it, a template of the mod's own where only the template names the ad, a screen found again by its place, Take Out. The page in Chrome over the real REDbridge 0.25.0 and the real world index: 107 screens found around the billboard in 16 seconds, three of them picked, Remove, Undo and Redo, and Apply's sector, block and ArchiveXL file with the two left. **Show My Ad**, **Show** and the lists are VS Code's own and were not run. Nothing run in the game |
| 2026-12-31, EDGEweb's run in VS Code with the game running (18a2b20, REDbridge 0.25.0) | **AP-1 to AP-6 pass.** AP-7 passes for the sector V stands in: there was no world index in that profile, which the list said, and V's place was answered by the script. AP-8's notice has the right words and both buttons, but until somebody answered it every later press waited behind it: fixed the same day, there and in the notice about RAD Video Tools. **Still open:** AP-7's list with the world index and the game's own answer, and AP-8 again |
| 2026-12-31, EDGEweb's run (009f6aa) | **AP-8 passes:** the notice after 6.2 s with both buttons, and with it left open **New Ad**'s box opens in 72 ms. Beside it: during those six seconds, while REDcode asks the game where V is, **New Ad** waits and shows nothing. Small, not changed |
| 2027-01-01, EDGEweb's run in VS Code 1.151.1 with the game running (9081db6, REDbridge 0.25.0, a copy of the world index, V in the City Center) | **AP-7 passes, so all eight do.** After 3.7 s the list, nearest first, from several sectors and with no word of a missing index; two ticked are two rows with **Show** and **Remove**. V's place came from the `redcode` package in the game, but was handed over by the script: that editor had a REDcode folder of its own, which the game does not read. The request and its answer as files are the same code as **Open Sector Here**'s; seen with this list the same day, in RC66's run on the real folder: 9 screens in 5.9 s |

## Theme Editor, the background (TH1)

`docs/design/theme-editor.md`, TH1 as built. No game needed: TH0's steps show it in the game. You need the game folder set, REDbridge running, a project of your own that may be changed, open as the folder (`Documents\EdgeTest`, or a new one from **REDcode: New Project...**), and any photo as a `.jpg` or `.png`.

| Step | Do | Should see |
|---|---|---|
| TE-1 | Press F1 and run **REDcode: Open Theme Editor** | The game's own dark red background, **Game's Own** picked on the left, "The game's own" at the top right |
| TE-2 | Under **Start from**, click **Harbor** | A blue-green gradient with a dashed line over it, three colors on the right, "Not applied yet" |
| TE-3 | On the preview, drag the circle at the line's top left end to the middle, then click **Round** on the right | The gradient follows the drag, then runs outwards from the circle |
| TE-4 | Click the preview's empty part, press Ctrl+Z twice, then Ctrl+Y twice | Back to straight and to the corner, then both again |
| TE-5 | Click **Picture** on the left and pick your photo | The photo fills the preview, half as light as it is |
| TE-6 | Drag the photo on the preview, turn the mouse wheel over it, then move **Blur** on the right | It moves, grows and shrinks, and goes soft |
| TE-7 | Move **Darker** to 0 with a light photo | The line under the preview says that it is light and may be hard to read on |
| TE-8 | Press and hold **Before** at the top | The game's own background while it is held |
| TE-9 | Click **Apply** and wait about half a minute | "In the project". `source/archive/base/gameplay/gui/fullscreen` has two files in `pause_menu/tex` and three in `perks`. The editor stays quick while it paints |
| TE-10 | Double-click `menu_bg_texture.xbm` in the project | The picture as on the preview |
| TE-11 | Close the Theme Editor's tab and run **REDcode: Open Theme Editor** again | The same picture and settings, "In the project" |
| TE-12 | Click **Back to the Game's**, then **Take Out** | The five files and their empty folders are gone; the photo stays in `source/raw/theme` |

| Run | Result |
|---|---|
| 2026-12-31, by script | Unit checks: the painter, a theme from somebody else, Apply and Back. The page in Chrome over a scratch project and the real REDbridge 0.25.0: TE-1 to TE-9 and TE-12 as expected. The five textures read back at the game's sizes and setups, the perk screen's copy 0.80 as bright, the rest of its sheet as it was. Not run in VS Code |
| 2026-12-31, by EDGEweb's run | **TE-1 to TE-12 passed** on b8862c9, in EDGEkit with REDbridge 0.25.0, on a scratch project. Apply took 45 s on a busy PC, and the editor never took more than 27 ms to answer meanwhile |

Since TH2 the editor opens on **Colors**: click **Background** at the top left before TE-1 to TE-12.

## Theme Editor, the colors (TH2)

`docs/design/theme-editor.md`, TH2 as built. No game needed. You need the game folder set, REDbridge running, a scratch project open as the folder, and a colorful photo.

| Step | Do | Should see |
|---|---|---|
| TE-13 | Press F1 and run **REDcode: Open Theme Editor**. Click **Colors** at the top left if **Background** is on | After about ten seconds the first time: the game's Escape menu with **SAVE GAME** picked in yellow, six main colors on the left, "The game's own" at the top right |
| TE-14 | Under **Start from**, click **Violet**, then **HUD** above the preview | Lines and frames are violet, then the health bar, the quest and the weapon too. "Not applied yet" |
| TE-15 | On the HUD, click the number `0180` at the bottom right | **Red** is picked in the list on the left and on the right side. Its pieces have white outlines for a moment |
| TE-16 | On the right, in the lower part (**Main, with all that follow**), drag **Glow** to the end and back, then type `#00c0ff` in its box and press Enter | The glow of the swatches grows and shrinks. All that was violet becomes blue |
| TE-17 | On the right, in the upper part (**Red**), type `#ff8000` in the box and press Enter, then click **Reset** in that part | Only what takes Red turns orange, "Set by itself." and a dot in the list. Reset makes it blue again |
| TE-18 | Type `panel blue` in **Filter** on the left, then click the × in it | Two rows are left, then all of them again |
| TE-19 | Click **Dark** under **Main colors** and type `#b0a090` in the box on the right, Enter. Then press Ctrl+Z, without a click in between | The line under the preview says that Dark is too light. Undo takes the line away |
| TE-20 | Click **From a Picture...** and pick the photo | Six colors of the photo. The photo is not in the project |
| TE-21 | Press and hold **Before** at the top | The game's own colors while it is held |
| TE-22 | Click **Background**, pick **Harbor**, click **Colors**, press Ctrl+Z | The editor goes to **Background** by itself, where the gradient is gone again |
| TE-23 | Click **Apply** | "In the project", after up to a minute the first time. `source/archive/base/gameplay/gui/common` has `main_colors.inkstyle`, and `source/archive/base/gameplay/gui/fullscreen/main_menu` has `menu_background_pl.xbm` |
| TE-24 | Close the tab, run **REDcode: Open Theme Editor** again | The same colors, "In the project" |
| TE-25 | Click **Back to the Game's**, then **Take Out** | The files and their empty folders are gone. The colors stay in the editor, "Not applied yet" |
| TE-26 | In the Theme Editor (**REDcode: Open Theme Editor**), click **Colors**, **Menu**, then **Violet** under **Start from** | The band behind the menu's lines turns violet. The yellow Cyberpunk logo stays as it is. **Look:** is any red left in the band? |
| TE-27 | Press and hold **Before** at the top, then let go | Red while it is held, violet after |
| TE-28 | Click **HUD**, then click the thin bar over the health bar at the top left | **Second** gets the frame in the list on the left, and its color shows on the right |
| TE-29 | Click **Menu**, then drag **Glow** and the color of **Main** on the right | The band and the menu's lines change while you drag, without a wait |
| TE-30 | In the Theme Editor (**REDcode: Open Theme Editor**), click **Colors**, then **Inventory**, **Cyberware** and **Character** over the preview | Weapons, clothes and implants in their slots; ten groups of implants with a meter at each side; six attributes round a middle with the level. All in the theme's colors. **Look:** do the three look like the game's own screens? |
| TE-31 | On **Character**, click the word **REFLEXES**. On **Cyberware**, click the bars of the left meter | **Blue**, then **Yellow** gets the frame in the list on the left |
| TE-32 | Click **Background** and pick **Lamp**, then click **Colors** and **Inventory** | The inventory lies over the new background. While **Before** is held it lies over the game's |
| TE-33 | In the Theme Editor (**REDcode: Open Theme Editor**), click **Fonts** at the top left, then **Menu** over the preview | Six rows, each with "Night City 2077" in its font. **Main** has the frame. On the right four sample lines, **Choose Font...**, **From This PC...**, **Size** at 100% and four weights that say "The game's" |
| TE-34 | Click **From This PC...**, type `trebuchet`, tick **Trebuchet MS** and **Trebuchet MS Bold**, press OK | The menu's lines and the notice are in Trebuchet. **Size** is 90%, "Its text is as wide as the game's.". **Regular** and **Medium** say Trebuchet MS Regular, **Semi-Bold** and **Bold** say Trebuchet MS Bold |
| TE-35 | Click **HUD**, **Inventory**, **Cyberware** and **Character** | All five screens are in Trebuchet. **Look:** does every text still fit where it stands? |
| TE-36 | On **Character**, drag **Size** to 150% and let go, then press Ctrl+Z | The text grows while you drag, and the line under it says 67% wider. Undo brings 90% back in one step |
| TE-37 | Press and hold **Before** at the top, then let go | The game's font while it is held |
| TE-38 | Click **Code**, then **Bold** under **Weights** on the right, and choose `C:\Windows\Fonts\impact.ttf` | Only **Bold** says Impact. **Size** stays at 100% |
| TE-39 | Click **Choose Font...** and choose `C:\Windows\Fonts\cambria.ttc` (type the name; the list shows only .ttf and .otf) | A message in plain words that it is not a font the game takes. Nothing changes |
| TE-40 | Click **Apply** | "In the project". `source/archive/base/gameplay/gui/fonts` has `raj`, `arame` and `foreign/russian`; `source/raw/theme` has the fonts |
| TE-41 | Close the tab, run **REDcode: Open Theme Editor** again, click **Fonts** | The same fonts, "In the project" |
| TE-42 | Click **Main**, then **Reset** at the bottom of the right side, then **Apply** | Main says Rajdhani. `raj` and `foreign` are gone from the project, `arame` stays |
| TH-5 | In the game, with a theme made in the editor installed (the test mod **EDGE Theme Colors Test** is one, with **EDGE Theme Test** switched off): open the Esc menu, the inventory and the map, and look at the HUD | The new colors in all of them. **Look:** do the Esc menu and the HUD look like the editor's preview? Take a picture of each beside it, and write down each place that kept the game's color |
| TH-6 | In the game, with the test mod **EDGE Theme Fonts Test** on and **EDGE Theme Test** off (**EDGE Theme Colors Test** may be on too): open the main menu, the Esc menu, the inventory and the character screen, and look at the HUD and a subtitle | Nearly all text is in Comic Sans, at a width where it still fits. The small code-like lines are in another font, not Arame. No empty boxes for letters. **Look:** does any text run out of its place? Take a picture of each |
| TH-7 | The same, with the game's text language set to Russian (Settings, Language), then to Polish, then back | Both read, in Comic Sans |
| TH-8 | In the game, with the test mod **EDGE Theme Colors Test** built after TH3's third part, and **EDGE Theme Test** off: load a save, press Esc's hub key and open **Map**. Turn and zoom it a little, and look at a landmark such as the Ferris wheel in Pacifica | The houses are violet with lighter edges, the roads a pale blue, the ground a dark violet with lines. **Look:** does the map look like the editor's **Map** screen with **Violet**? Write down anything still red |
| TH-9 | Can the running game take other colors? The second run, needs REDnode and a test session in it (`test_call` with `archives_reload` and `api_call`). **EDGE Theme Try 2 Test** is deployed before the start; **EDGE Theme Test** and **EDGE Theme Colors Test** are off. Save first. Its second archive, `edge_theme_try_2_themes.archive`, is the one to swap, with those in the folder `EDGE Theme Try 2 Test swaps`, in `1` and `2`. All calls are on `GameInstance.GetUISystem`. (f) Load a save, open **Inventory**, and call `SetGlobalThemeOverride("EdgeTryA")`, then `("EdgeTryB")`, then `ClearGlobalThemeOverride()`. (g) Set A again and swap in `1`. Look; clear and set A, look; set B and then A, look; close and open the inventory, look. (h) Set `EdgeTryC`, which was never on before. (i) Clear, swap in `2`, load the same save, open the inventory and set A. Clear it before you quit | For each letter write down the color of what is red in the game, at once and after opening the inventory again. (f) lime, blue, the game's reds. (g) white at one of the four looks; say which (lime all along: the game keeps a theme it has read). (h) yellow: a theme is read when it is first switched on, which is enough for Try in Game; violet: it was read at the start. (i) orange: loading a save reads it again. Write down a crash or a hang with the letter it came at |
| TE-43 | In the Theme Editor, click **Map** over the preview, then **Violet** on the left | Red houses, blue roads and a dark blue ground turn violet, pale blue and dark violet. The filters, pins and the hub's line of screens lie over them |
| TE-44 | Click a house on the map. On the right, type `#c04010` in the box and press Enter, then click **Reset** | **City Map Buildings** has the frame in the list, all houses get an outline for a moment, and there is no **Glow**. The houses turn orange, the rest stays. After Reset they are violet again |
| TE-45 | Click **Apply** and wait, then look in the project at `source/archive/base/entities/cameras/3dmap`. Change **Good**, and click **Apply** again | Eight files. The second time Apply takes well under the first time, and the eight files keep their time |
| TE-46 | Click **Inventory**, then **Character** | The line at the top says CYBERWARE, INVENTORY, MAP, CHARACTER, JOURNAL, with the open one in the second color. **Inventory** has **WARDROBE** under **STATS**. Texts are in capitals |
| TE-47 | In the Theme Editor, **Colors**, click **Harbor**, then **Keep** under **Versions**. Click **Violet**, then **Keep**. Click in the name **Version 2**, type `Night` and press Enter | Two rows, each with its six colors. The second is called Night and has the frame. **Keep** is grey, since these colors are kept already |
| TE-48 | Click the colors of **Version 1**, then those of **Night**. On the right, type `#20ff40` and press Enter, click **Update**, then press Ctrl+Z twice | The preview turns blue, then violet, then green. **Update** gives Night the green. The first Ctrl+Z gives Night its violet back, the second the theme too |
| TE-49 | In a window without REDnode in `redcode.gamePath`, click **Try in Game** | A message says that it needs REDnode. Nothing is written |
| TE-50 | Close the tab, run **REDcode: Open Theme Editor** again | The versions are still there |
| TH-10 | In the game, needs REDnode. Save first. In a project of its own do TE-47, then click **Violet**, **Try in Game** and **Try in Game** in the question, and **Run Game** in the message. Load a save and open **Inventory**. In REDcode click the colors of (a) **Version 1**, (b) **Night**, (c) **Game's Own**. (d) Close and open the inventory, press Esc, and do (a) again. (e) Change a color on the right, click **Update**, then click the version again. (f) **Stop Trying**, then **Pack and Install** in its message, and start the game again | The line under the versions says "In the game after its next start. Then click a version." After a click it says "The game shows ...", and the inventory changes at once: (a) blue, (b) violet, (c) the game's reds. (d) The same in every menu. (e) The version has a **!**, and the game shows it as it was. (f) Violet only, as a player gets it. **Look:** with (a) blue over the violet start, do the parts that stay violet (the band in the Escape menu, tooltips, the map's city) make it hard to judge the blue? |

| Run | Result |
|---|---|
| 2026-12-31, by script | Unit checks: how colors follow, a theme from somebody else, colors from a picture, Apply and Back. The page in Chrome over a scratch project and the real REDbridge 0.25.0: TE-13 to TE-20, TE-22, TE-23 and TE-25 as expected. The written list read back: 72 of 160 colors changed, 88 the same to the last digit, none lost. Not run in VS Code, nor in the game |
| 2026-12-31, by script | What is outside the list (TH3, first part): two unit checks (243 pass). The page in Chrome: TE-26 to TE-29 as expected with Violet and Steel, 32 ms a picture while Glow is dragged. Apply of Violet into a scratch project over the real REDbridge: 24 files, 37 s the first time, 0.4 s when nothing changed. Not run in VS Code, nor in the game |
| 2026-12-31, EDGEweb's run | EDGEkit, the working folder of about 18:00 (18a2b20 with part of TH3), the scratch project SvTest. TE-13 to TE-18 and TE-21 to TE-25 as expected; Apply took between 49 and 60 s. TE-19 failed: Ctrl+Z straight after Enter did nothing, since the cursor was still in the box. Fixed the same day in the Theme, Startup and Ad Editors (Enter leaves the box), to be run again. TE-22 with a set used before goes back to that set, not to no gradient. TE-20 not run (it needs the file dialog) |
| 2026-12-31, by script | Three more screens (TH3, second part): a unit check of the panel rules (244 pass). The page in Chrome: TE-19 and TE-30 to TE-32 as expected, about 12 ms to draw a screen. Not run in VS Code |
| 2026-12-31, EDGEweb's run | EDGEkit, the working folder at 009f6aa, the scratch project SvTest. TE-19 again, TE-20 and TE-26 to TE-32 as expected. No red was left in the band (TE-26). In TE-29 only **Glow** was dragged: the color opens the system's own window, which a script cannot drag. Whether TE-30's screens look like the game's is judged against TH-5's pictures |
| 2026-12-31, by script | The fonts (TH3b): three unit checks (247 pass). The page in Chrome over a scratch project and the real REDbridge: TE-33 to TE-38 and TE-40 to TE-42 as expected, with test files in place of the dialogs; a damaged font is named and left out. Files read back after Apply: the widths and all else as meant, for .ttf and .otf. Fixed on the way: a font used in two places at two sizes got the first size in both, and a font the page could not read was left out without a word. Not run in VS Code, nor in the game |
| 2026-12-31, EDGEweb's run (game 2.51, 19:13 to 19:37) | **TH-5, the menus:** the Esc menu, the hub, the map, the inventory, cyberware and the character screen are violet, with nothing hard to read and no flicker. Left red or pink: the account label in the Esc menu, the map's buildings and the tracked quest's text, the money sign, the Level Up badge and the perk points, cyberware's capacity, and a favourite weapon's heart and card. **The HUD** is not judged: most of it is switched off in the game's settings on this PC |
| 2026-12-31, EDGEweb's run (game 2.51, 19:45) | **TH-5, the HUD, passed:** the minimap's frame, the health corner, the scanner's marks, the loading screen and subtitle names are violet, slots, keys and the clock cyan, the tracked quest and a picked line of a talk pink (Violet's Highlight). Ammo, wanted level and markers were not seen |
| 2026-12-31, by script | The city on the map (TH3, third part): two unit checks (249 pass). The page in Chrome over a scratch project and the real REDbridge: TE-43, TE-45's files and TE-46 as expected, and a click picks a house. The eight files read back: only colors differ. Of what TH-5 listed as pink, most are Highlight colors, as they should be. Not run in VS Code, nor in the game |
| 2026-12-31, EDGEweb's run (game 2.51, 20:38) | **TH-8 passes:** violet houses with lighter edges, teal to pale roads, a dark blue-violet ground with its lines, and Pacifica's landmarks violet. Still red: the outlines and emblems of some districts, and a faint dark red under some roads. **TH-6 passes:** Comic Sans in the main menu, the loading subtitle, the map, the inventory, character, journal, the hub, the Esc menu and the HUD; all readable, no empty boxes, nothing running out of its place as far as seen. The small code-like lines are in the other font |
| 2026-12-31, why, and a mend | Each district's outline takes a color of its own from the list (Watson's is **Combat Red**), so it stays unless that color is changed by hand; the emblems are pictures. The faint red was the game's half clear color for roads behind houses, which REDcode left alone. It turns with the houses now (251 pass), with a new **EDGE Theme Colors Test** built. Not seen in the game yet |
| 2026-12-31, by EDGEweb's run | A test EDGEkit on 66f9631 and 64d4c1a, a scratch project: **TE-33 to TE-46 passed**. The first Apply of the fonts took 33 s, the next 1.0 s; in TE-45 a map color and its Reset took 0.6 s, a new **Good** 25.8 s, with the map's eight files untouched. Seen with it: one drag of **Size** did not take (not found why), and **Before** stayed pressed once. The second is mended the same day: **Before** ends wherever the button is let go, and when the window is left (checked on the page in Chrome) |
| 2026-12-31, EDGEweb's run (23:23 to 23:27, REDnode 0.107.4, REDswap 1.1.3) | **TH-9, first run, answered: no.** The mod had no list of its own before the start, and three lists with other reds and two themes of ours were swapped in, one after the other. The game's own reds at every letter, also after closing and opening the inventory, and setting a theme changed nothing; no crash. REDswap's log: nothing was loaded again. So the game reads its list of colors once, when it starts. That does not say whether a theme the list has from the start can be read again: the second run asks that |
| 2027-01-01, EDGEweb's run (11:10 to 11:16, game 2.51, REDnode 0.107.4, AutoSave-15) | **TH-9, second run, answered: no.** With the inventory open, each call changed the screen in the same frame or the next. (f) Lime, blue, then the game's own reds, as expected. (g) With `1` swapped in: lime at all four looks, never white. (h) **EdgeTryC**, never on before: violet, so it was read at the start too. (i) With `2` swapped in and the save loaded again: still lime, then the reds. No crash, no hang. So the game reads every theme of the list once, when it starts. A script can switch between those at once, and a color changed since then needs a restart |
| 2027-01-01, EDGEweb's run (game 2.51, REDnode 0.107.5) | **TH-7 passes:** Russian, then Polish (Settings, the Graphics page too), then English again. Every letter is there, all in Comic Sans |
| 2027-01-01, EDGEweb's run (the same save; Watson, Westbrook and City Center, near and far) | **TH-8's roads pass:** teal to pale, also behind and under the houses, no faint red anywhere; the houses violet with lighter edges. Only the districts' outlines and emblems keep red |
| 2027-01-01, by script | Versions and Try in Game (TH4): one new unit check and one made longer (290 pass). The page in Chrome over a scratch project and the real REDbridge 0.25.0: TE-47 and TE-48 as expected, and **Try in Game** and **Stop Trying** with the host's part by script. Read back: the list has its ten themes and ours, its styles are the game's, and each theme has its own red. Found with it: since 65ffb95 (the same day) the right side stayed empty once the game's colors were read; mended. TE-49, TE-50 and TH-10 not run |
| 2027-01-01, by EDGEweb's run | **TE-47 to TE-50 passed** on 82d1c77 (VS Code 1.151.1, REDbridge 0.25.0, a new scratch project). In TE-49 no file of the project or of the empty game folder changed. TH-10 not run |

## What the editors' manuals turned up

Writing the wiki's manuals showed some faults of the Ad, Startup and Theme Editors. They are mended, and this checks it. MF-1 to MF-5 need no game.

Before: a REDcode built from main in VS Code, a scratch REDcode project open, a PNG picture, and an MP4 of a wide film (2560 x 1080 or the like).

| Step | Do | Should see |
|---|---|---|
| MF-1 | Run **REDcode: Open Theme Editor**, click **Violet** and **Apply**. Close the tab, delete `source/archive/base/gameplay/gui/common/main_colors.inkstyle` from the project, and open the editor again | The top bar says "Not applied yet" and **Apply** can be clicked. After it, the file is back and the bar says "In the project" |
| MF-2 | Close the tab. In `source/theme.json` change the number of `"game"` to `"1"` and save. Open the Theme Editor | The top bar says "Game updated". **Apply** takes as long as the first time and ends in "In the project" |
| MF-3 | Click **Background**, **Gradient**, type `#2b6bff` into the text field beside the first color and press Enter. Press Ctrl+Z | The gradient turns blue, and Ctrl+Z gives the old color back. Then under **Colors**: set one color of the list by itself and click **Steel**: the top bar says that Ctrl+Z brings that color back |
| MF-4 | Run **REDcode: Open Startup Editor**, press **Add Card**, and drag the PNG from Windows Explorer onto the page with Shift held | The picture is a new layer of the card, and no tab opens with it |
| MF-5 | Run **REDcode: Open Ad Editor**, make a new ad, press **Box**, type `1024` into **Width**, `80` into **Height**, `512` into **Across**. Press **All Shapes**. Then press **Picture**, choose the PNG, and type another **Width** | The band reaches both edges in all nine shapes. The picture's **Height** follows its **Width** |
| MF-6 | In the Startup Editor add the wide MP4 with **Video...**, **Apply**, then pack, install and start the game | The film plays whole in the middle of the screen with black above and below. **Look:** is it as wide as the screen, and not pulled out of shape? |

| Run | Result |
|---|---|
| 2027-01-01, by script | Unit checks (289 pass) of what counts as applied, of a wide and a tall video's place, and of bands in the nine shapes. The theme page in Chrome: "Game updated", the line about Ctrl+Z, and a typed color with its undo. Not run in VS Code, nor in the game |
| 2027-01-01, by EDGEweb's run | **MF-1 to MF-5 passed** on 82d1c77 (VS Code 1.151.1, REDbridge 0.25.0). The first Apply took 42.7 s, the one after a game update 35.0 s. In MF-4 the drag was made with browser events with Shift held, not by a hand from Explorer. MF-6 not run |

## Startup Editor (SU1)

The tab that sets what plays before the main menu (`docs/design/startup-editor.md`, SU1 as built). No game needed.

Before: a REDcode built from main in VS Code, a REDcode project open that has no `source/startup.json`, and any `.bk2` file outside the game folder (copy one out with **Extract To...** in Game Assets, such as `base\movies\misc\main_menu_splash_screen-solid.bk2`).

| Step | Do | Should see |
|---|---|---|
| SE-1 | Press F1 and run **REDcode: Open Startup Editor** | Logos, Warning and Trailer, each **Skipped**. "Nothing plays before the menu. Skips about 78 s of the game's own." Top right: **Not applied yet** |
| SE-2 | Click **Add Notice**, type a heading. Click the second text in the picture and type two lines. Click the empty black of the picture and pick another **Background** at the right | The picture shows each at once, in the game's own letters |
| SE-3 | Click **Add Video...** and pick the `.bk2` | A row with its name and length, under the notice |
| SE-4 | Drag the video's row above **Logos**. Press Ctrl+Z, then Ctrl+Y | It moves there, back, and there again |
| SE-5 | Click **Play** in the header | The strip under the preview goes from the video to the notice, which comes and goes softly |
| SE-6 | Click **Apply** | After a few seconds **In the project**. The project's `source/archive` has the two files in `base/gameplay/gui/fullscreen/splash_screen_loading` and the video in a `startup` folder of the mod's own |
| SE-7 | Close the tab and run **REDcode: Open Startup Editor** again | The same list, **In the project** |
| SE-8 | Open `splash_screen_loading.inkwidget` from the project, change any value, save, then click **Warning**'s button and **Apply** in the Startup Editor | It asks before it replaces the changed file. **Cancel** leaves it |
| SE-9 | Click **Back to the Game's**, then **Take Out** | The files Apply wrote are gone; the one changed in SE-8 stays, and a message names it |

| Run | Result |
|---|---|
| 2026-12-31, by script | Unit checks: the list, Apply, Back, and a list from somebody else. The page in Chrome over a scratch project and the real REDbridge 0.25.0: SE-1 to SE-6 as expected, and the files read back right. Not run in VS Code |
| 2026-12-31, by EDGEweb's run | **SE-1 to SE-9 passed** in EDGEkit with REDbridge 0.25.0 (d6e7c6f), on a scratch project. Three small things, fixed the same day: **Take Out** listed the changed file that stays, the message said "stay" for one file, and an empty `startup` folder was left in `source/archive`. The fixes are covered by the unit checks, not run in an editor |
| 2026-12-31, by EDGEweb's run | **SE-1, SE-5 and SE-9 passed** again on b8862c9, with the three small things put right |
| 2026-12-31, by EDGEweb's run | **SE-2 passed** again, now with the card's own picture and timeline (64d4c1a) |

### Cards with pictures and moves (SU1b)

SE-2's words changed with it: a notice is a card now. It needs a WolvenKit project open and a PNG picture of any size on the PC.

| Step | Do | Should see |
|---|---|---|
| SE-10 | Run **REDcode: Open Startup Editor** and click **Add Notice** | A row **Notice** in the list. At the right its picture with two texts, a timeline under it, and the settings with **YOUR HEADING** marked, so typing replaces it |
| SE-11 | Click **Add Card**, then **Picture** above the timeline, and pick the PNG | A second row **Card**, and the picture in the middle of it. The settings have **Replace**, **Fill Screen** and **Own Size** |
| SE-12 | With the picture picked, click **Add Move** and then **Slide In from Left**. Click **Play** above the timeline | The picture slides in once. At the end it stops: it does not begin again |
| SE-13 | Press Ctrl+Z three times, then Ctrl+Y three times | The move, the picture and the card go, one after the other, and come back in turn. The list shows the row that changes |
| SE-14 | Click **Card** in the list and press Alt+Up twice, then Alt+Down once | The row moves each time and stays the picked one. The picture in the card does not move |
| SE-15 | Click **Play** at the top right of the page | The rows that play run one after the other, with the card's move |
| SE-16 | Click **Apply** | **In the project**. The mod's own `startup` folder in `source/archive` has `card.inkatlas` and three `card` pictures (`.xbm`), and none for the notice, which has no picture |
| SE-17 | Close the tab and open it again. Click **Card** | The card as you left it, with its move, and **In the project** |
| SE-18 | Click **Down** in the card's settings until it is under **Trailer** | A line says that it plays there only when the game would play its trailer |
| SE-19 | Click **Remove** | The card is gone and the row above or below it is picked. Ctrl+Z brings it back |
| SE-20 | Run **REDcode: Open Ad Editor**, click **New Ad**, add a **Box** and click **Apply** | As before: the ad has its shapes above the picture, loops, and is **In the project** |

| When | Result |
|---|---|
| 2026-12-31, by script | Unit checks: a card's pictures get their own sheet, and its moves reach the game's file. The pages in Chrome over scratch projects and the real REDbridge 0.25.0: what SE-10 to SE-18 ask for, mostly on a notice with a picture. Not tried: a card playing to its very end (SE-12), the **Remove** button (the Delete key was, SE-19) and a new ad (SE-20; one made before was changed and applied). The two game files read back with the notice, the card, the sheet and the moves. Not run in VS Code |
| 2026-12-31, by EDGEweb's run | A test EDGEkit on 64d4c1a with a scratch project: **SE-10 to SE-20 passed** |

### MP4 videos (SU1b)

It needs an MP4 of a few seconds (H.264, the common kind), and RAD Video Tools on the PC (`C:\Program Files (x86)\RADVideo`). No game needed.

| Step | Do | Should see |
|---|---|---|
| SE-21 | In the Startup Editor click **Add Video...** and pick the MP4 | A row with its name and length, and a still of it in the picture. At the right: "Apply makes the game's Bink video from it, with your RAD Video Tools." |
| SE-22 | Click **Play** at the top right of the page | The MP4 plays when its turn comes, without sound |
| SE-23 | Click **Apply** | A notification counts up in percent (too short to see for a small file), no window of RAD's appears, then **In the project**. The mod's `startup` folder in `source/archive` has a `.bk2` with the row's name (and a number when the project had a video of that name already) |
| SE-24 | Click **Skipped** on **Trailer**, then **Apply** again | No percent this time: the video is not made again |
| SE-25 | Drag an MP4 from Windows Explorer onto the page and hold Shift while letting go | A second row for it |
| SE-26 | Add an MP4 of a minute or more, click **Apply**, and click **Cancel** in the notification | It stops at once. The page says **Not applied yet**, no `radvideo64.exe` is left running (Task Manager), and `source/raw/startup` has no file with `making` in its name |
| SE-27 | Rename a text file to `bad.mp4` and add it with **Add Video...** | A message that it is neither a Bink video nor an MP4 that REDcode can read. No row |

| When | Result |
|---|---|
| 2026-12-31, by script | Unit checks with a stand-in for RAD's tool: made, made once, made again for a newer MP4, a refusal, nothing for too long, Cancel, no tool. The real RAD Video Tools: two MP4s made, one cancelled, one broken file refused with the reason. The page in Chrome: SE-21 to SE-23, what it says without RAD Video Tools, and a dropped file's bytes sent (SE-25's first half). Not run in VS Code |
| 2026-12-31, by EDGEweb's run | A test EDGEkit on 64d4c1a with a scratch project and the real RAD Video Tools: **SE-21 to SE-27 passed**, but SE-26 left a half made file behind (`long.making.bk2.tmp`, which the tool keeps beside its video). Fixed the same day; **SE-26 is to be run again**. Its video was 12 s long, cancelled at 64%. SE-25's drop was a script's, not from Explorer |
| 2026-12-31, by EDGEweb's run | **SE-26 passed** on 17de5dc: a video of 62 s, cancelled at 12%. No file with `making` in its name is left, and `radvideo64.exe` ended about a second later |

### The main menu's video (SU2)

It needs an MP4 of some seconds in 16:9, one of another shape (4:3, or a phone's), and a `.bk2` (one that SE-23 made will do). No game needed: the menu in the game is SU-8, above.

| Step | Do | Should see |
|---|---|---|
| SE-28 | Open the Startup Editor and click **Menu Video**, under **Main menu** | The game's main menu in the picture: the red panel, the logo and its lines (CONTINUE, NEW GAME, LOAD GAME, SETTINGS, CREDITS, QUIT GAME). At the right **Choose Video...** |
| SE-29 | Click **Choose Video...** and pick the 16:9 MP4 | It plays behind the menu and starts again when it ends, without sound. **Strength 70%**, no **Fill** or **Fit**, and a line that players need redscript |
| SE-30 | Drag **Strength** down and up, then press Ctrl+Z twice and Ctrl+Y twice | The video gets fainter and stronger. Undo takes the strength back, then the video; Redo brings them again |
| SE-31 | Click **Choose Another...** and pick the MP4 of another shape, then click **Fit**, then **Fill** | Fit shows it whole with black at two sides, Fill cuts its edges |
| SE-32 | Click **Apply** | The percent, then **In the project**. `source/archive` has the video in the mod's `startup` folder, and `source/resources/r6/scripts/<mod>` has `startup_menu.reds` |
| SE-33 | Click **Choose Another...** and pick the `.bk2` | The menu without a moving picture, and a line that a Bink video cannot play here. **Not applied yet** |
| SE-34 | Click a row of the start, press the Down arrow until **Menu Video** is picked, then press Delete | The video goes. Ctrl+Z brings it back |
| SE-35 | Click **Back to the Game's** and then **Take Out** in its question | The files of SE-32 are gone from `source/archive` and `source/resources`. The list and the menu's video are still in the editor. Close the tab and open it again: they still are |

| When | Result |
|---|---|
| 2026-12-31, by script | A unit check of what Apply writes and takes out again. The script compiles with the installed game's own compiler, alone and beside Codeware. The page in Chrome over a scratch project and the real REDbridge 0.25.0: SE-28 to SE-34, with a stand-in for RAD's tool as the game was running; the menu compared by eye with pictures of the game's. Not run in VS Code, nor in the game |
| 2026-12-31, by EDGEweb's run | A test EDGEkit on 64d4c1a with a scratch project: **SE-28 to SE-35 passed** |

## Startup Editor: the main menu's music (SU3)

Built 2026-12-31. Needs a project and no game: an MP3 or M4A of a song of half a minute or more, an MP4 with sound, and an OGG if there is one. No RAD Video Tools needed but for SE-41.

| ID | Do | Should see |
|---|---|---|
| SE-36 | Open the Startup Editor and click **Menu Music**, under **Main menu** | The game's menu in the picture, and at the right **Choose Music...**, with a line about redscript and REDmod |
| SE-37 | Click **Choose Music...** and pick the song | Two or three seconds, then the song as a wave, its name and length, **Starts**, **Ends**, **Join** 1 and **Strength** 100%. The row says **Yours** and its length |
| SE-38 | Drag the left end of the wave to the right and the right end to the left. Press Ctrl+Z twice, then Ctrl+Y twice | The part between the ends is bright and the numbers follow. Undo takes back one drag at a time, Redo brings them again |
| SE-39 | Click the row's name **Menu Music** and press Space. Let it play past its end, then press Space again | The song plays and a line runs along the wave. At the end a second line starts at the left while the first runs out. Space stops it. **Look:** is the join smooth to hear? |
| SE-40 | Type 99 into **Join** and press Enter, then 0.5 and Enter | 99 becomes a third of the part, at most 10. Then 0.5 |
| SE-41 | Click **Menu Video**, choose the MP4 with sound, go back to **Menu Music** and click **From the Video** | The video's sound takes the song's place, by the video's name |
| SE-42 | Drop a text file on the page, then an OGG, then a text file renamed to `.mp3` | The first two are refused in a line at the left that says what to drop. For the third a message says to save it as an MP3 or a WAV. The song stays |
| SE-43 | Click **Apply** | **In the project**, and a message that offers **Pack as REDmod** (not when the setting `redcode.pack.redmod` is on). `source/customSounds` has `<mod>_menu_music.wav`, `source/resources/info.json` names it, and `source/resources/r6/scripts/<mod>` has `startup_music.reds` |
| SE-44 | Click **Pack as REDmod**, then run **REDcode: Pack** | `packed/mods/<mod>/customSounds` has the WAV and `packed/mods/<mod>/info.json` its line; `packed/r6/scripts/<mod>` has the script |
| SE-45 | Click **Remove**, then **Apply** | The WAV and the script are gone and the list has no line of it. Ctrl+Z brings the song back in the editor |

| Date | Result |
|---|---|
| 2026-12-31, by script | A unit check of the cut, the fades (the join is as loud as the rest) and what Apply writes and takes out, beside another sound in the list (250 pass). Windows' reader on MP3, M4A, FLAC, WAV of 24 bits, MP4 with and without sound, OGG and Opus (not read, and said so). The page in Chrome over a scratch project and the real REDbridge 0.25.0: SE-36 to SE-43 but for the message, with the sound off. The script compiles with the installed game's own compiler. Nobody listened. Not run in VS Code, nor in the game |
| 2026-12-31, EDGEweb's run | A test EDGEkit on 64d4c1a with a scratch project: SE-36 to SE-45 pass, **Pack as REDmod** and its pack included; a song of 40 s was read in 2.3 s. SE-42 expected another line for an OGG: the step was wrong and is put right above; its third file passed in the next run. Files were dropped by a script, not from Explorer. SE-39's **Look** is left for the owner's ear |

## Startup Editor: the main menu's panel and logo (SU4)

Built 2026-12-31. Needs a project and no game: two pictures, best PNGs with see-through parts, one tall for the panel and one wide for the logo.

| ID | Do | Should see |
|---|---|---|
| SE-46 | Open the Startup Editor and click **Menu Panel**, under **Main menu** | The game's menu in the picture. At the right **Game's Own** (chosen), **Hide** and **Picture...** |
| SE-47 | Click **Hide**. Then click **Menu Logo** and **Hide** | First the red band and its small signs go, then the game's name. The menu's lines stay, with a soft shadow. Both rows say **Hidden** |
| SE-48 | On **Menu Logo** click **Picture...** and pick the wide picture. On **Menu Panel** do the same with the tall one | The logo stands over the menu's lines, the panel behind them from the top of the screen to its bottom, neither stretched. Both rows say **Yours**, and the right side has the picture's name and size, **Across**, **Down** and **Width** |
| SE-49 | With **Menu Logo** picked, drag the logo in the picture to the right. Press Ctrl+Z, then Ctrl+Y | It follows the pointer and the numbers follow it. Undo puts it back in one step, Redo moves it again |
| SE-50 | Type 99999 into **Width** and press Enter. Press Ctrl+Z. Click **Fit** | 99999 becomes 7680. Undo brings the width back. **Fit** puts the logo over the lines again |
| SE-51 | Press Delete, then Ctrl+Z | The game's logo is back, then yours again |
| SE-52 | Drop another picture on the page, then a text file | The picture takes the logo's place. For the text file a line under the list says that it cannot be read |
| SE-53 | Choose a menu video too (**Menu Video**), then click **Apply** | **In the project**. `source/archive/<mod>/startup/menu` has `pictures.inkatlas` and three `.xbm`, and `source/resources/r6/scripts/<mod>` has `startup_menu.reds` |
| SE-54 | Close the tab and open it again. Then click **Back to the Game's** and **Take Out** | After opening: the same panel, logo and video. After **Take Out**: the files of SE-53 are gone from the project, and the editor still has your choices |

| Date | Result |
|---|---|
| 2026-12-31, by script | A unit check of the places, the script, the sheet and what Apply writes and takes out (251 pass). The page in Chrome over a scratch project, the game's real menu and the real REDbridge 0.25.0: SE-46 to SE-54, with a stand-in for RAD's tool and without the tab's own windows (**Picture...** took a set file, **Take Out** was not asked). The scripts of both game tests compile with the installed game's own compiler. Not run in VS Code, nor in the game |
| 2026-12-31, EDGEweb's run | A test EDGEkit on 64d4c1a with a scratch project: SE-46 to SE-54 pass, **Picture...** and **Take Out** in their own windows included. Apply took 3.5 s. Files were dropped by a script, not from Explorer |

## The editors in a narrow tab

Found 2027-01-01 in the first start of the 0.10.21 package, with VS Code's Chat panel open: the Startup Editor's right panel was cut off at the edge, and the Theme Editor's **Menu**, **HUD**, **Inventory** and the rest ran over its right panel. Fixed the same day (11a2639): the columns shrink under 860 px. Needs a project (an empty one will do) and no game.

Before: open the project, close VS Code's own bar at the right, and make the editor area about 780 px wide: open the Chat panel (Ctrl+Alt+I), or drag the side bar wider.

| ID | Do | Should see |
|---|---|---|
| NW-1 | **REDcode: Open Startup Editor** | Three columns. The names **Logos**, **Warning** and **Trailer** can be read, each with its length under it, and the panel at the right is whole, with its right edge showing |
| NW-2 | **REDcode: Open Theme Editor** | The buttons **Menu** to **Map** stand in two rows over the picture, and none lies over the panel at the right, which is whole |
| NW-3 | **REDcode: Open Ad Editor**, **New Ad**, type a name, Enter, then **Text** | The list, the picture with its timeline, and the text's settings beside each other, all whole. The timeline's clip shows its times |
| NW-4 | Close the Chat panel, so the tab is wider than 860 px, and look at the three again | As before the change: the lengths stand beside the names in the Startup Editor, and the screens' buttons are in one row in the Theme Editor |

| Date | Result |
|---|---|
| 2027-01-01, by REDcode's own script (the 0.10.21 package with the changed styles, VS Code 1.151.1, REDbridge 0.26.0) | **NW-1 to NW-3 as expected** at 785 px, seen in pictures. At 1,081 px nothing runs past the edge, by numbers |

## Remove in the sector view (#35)

Built 2027-01-02 on the branch `remove-in-sector` ([design](design/sector-plugins.html), Remove in the sector view, as built). Needs EDGEbuilder 0.14.2 or later in the game's REDnode apps. RM-1 to RM-9 need no game.

- Three unit checks: an action for marked things, for copies and not for some classes; a removal drawn only where the entry still is what was removed; and the whole of Remove, Restore, Hide, Bake, Take Out and the refusals with a stand-in for EDGEbuilder's command.
- EDGEbuilder 0.14.3's own command, on `exterior_-22_7_0_0.streamingsector` in a made-up project: one copy of three, an entity, a refused stand-in mesh, a restore and a bake.
- REDcode's own look in VS Code 1.151.1 in the HUD theme: RM-1 to RM-7 as expected, with three things put right after it (the row's name, the bake's count, collision counted as more things).

**Before:** the branch `remove-in-sector` built (`npm ci`, then `npm run build` in `extensions/redcode`), VS Code with a new, empty REDcode project open and `redcode.rednode.installPackage` off. Open `base\worlds\03_night_city\_compiled\default\exterior_-22_7_0_0.streamingsector` from Game Assets (**Search Game Files...**, type `exterior_-22_7_0_0`) and wait until its line says 105 meshes. To pick an entry by number: **Tree**, `nodeData`, the entry, then **3D**; or a script's `openSector(path, { select: [67] })`.

| # | Do | Should see |
|---|---|---|
| RM-1 | Pick entry 67, the concrete bench (`megabuilding_deco_bench_a_dst.mesh`), and press **Remove** under the view | A notification "removing it" for 10 to 20 s, then the bench is see-through, the button is **Restore**, and a **Tools** tab is there. The project has `source/scenes/removals.scene.json` |
| RM-2 | Open the **Tools** tab | **Removals**, "Scene: Removals", "Nothing changes in the game until you bake, pack and install.", **Bake**, **Hide Them**, **Other Scene...**, and a row with the bench's name and **Restore** |
| RM-3 | Press **Hide Them**, then **Ghost Them** | The bench goes (its steel bars stay: they are things of their own), then it is back see-through |
| RM-4 | Pick entry 411 (`rebar_i.mesh`, three copies) and press **Remove** | Only that copy is see-through; its row says "copy 1 of 3"; the buttons are **Restore** and **Restore All Copies** |
| RM-5 | Pick entry 16 (`ventilation_street_b.mesh`) | **Remove** is grey, and its tooltip says it is a stand-in mesh for far views |
| RM-6 | Press **Bake** in the Tools tab | In about half a minute "Baked 2 removals into the project."; the tab says "Baked."; the project has `source/resources/archive/pc/mod/removals.archive.xl`. Do not press Pack and Install |
| RM-7 | Restore the rebar with **Restore All Copies**, then the bench with its row's **Restore**. Then pick the bench and **Remove** it again | After each, the thing is whole again. With nothing removed the tab says the last bake is still in the project, with **Take Out**. The second Remove works as the first |
| RM-8 | Restore the bench. Select it, entry 411 and entry 16 together (Ctrl+click), with 411 the last, and press **Remove** | "removing 2 things" or "1 of 2" counting up; then a warning that one thing of the selection stayed, and why |
| RM-9 | Press **Add to Project** for the sector, go back to the game's copy, pick another thing and press **Remove** | A warning that the project has its own copy of the sector, with **Open My Copy** and **Remove Anyway**. Close it: nothing is removed |
| RM-10 | In the game, with the owner's yes to Pack and Install: a baked project with the bench and its three copies of rebar removed; V goes to the bench, at about -1350, 452, 9 | The bench is gone and V walks through its place. With the mod taken out it is back |

| Date | Result |
|---|---|
| 2027-01-02, by EDGEweb's run (f53d468, and e3f5faf for the end; VS Code test copy, REDbridge 0.26.0) | **RM-1 to RM-6 and RM-9 pass.** **RM-7 failed:** after a Bake, Remove and Restore waited without a word until the "Baked" message was answered or closed. **RM-8 failed:** both things were removed, but nothing said that the stand-in stayed |
| 2027-01-02, the mends, by REDcode's own script (on `sector-proxies`) | No button waits for a message any more: with "Baked" unanswered, Remove ran. Of the three selected, "1 thing of 3 stayed: A stand-in mesh for far views..." came after the two were removed. With the stand-in picked last, Remove is no longer grey while something it can take is selected too |
| 2027-01-02, by EDGEweb's run again (5518647, 01:47 to 01:54) | **RM-7 and RM-8 pass**, so RM-1 to RM-9 have all passed. With "Baked" left unanswered throughout, two kinds of Restore, Restore All Copies, Remove All Copies and Remove each ran |

## The Proxies switch (O3)

Built 2027-01-02 on the branch `sector-proxies`, which holds `remove-in-sector` too ([design](design/sector-overlaps.html), O3 as built). No game needed.

- A unit check: which things are marked as stand-in meshes, by class and by the distance they show from.
- REDcode's own look in VS Code 1.151.1 in the HUD theme, on `exterior_-22_7_0_0`: PX-1 to PX-4 as expected. PX-5 was tried without framing the fan: by clicks on 100 spots over the view, only those on entry 17 changed between **shown** and **ghost**.

**Before:** the branch `sector-proxies` built (`npm ci`, then `npm run build` in `extensions/redcode`), VS Code with a REDcode project open and `redcode.rednode.installPackage` off. Open `base\worlds\03_night_city\_compiled\default\exterior_-22_7_0_0.streamingsector` from Game Assets (**Search Game Files...**, type `exterior_-22_7_0_0`) and wait until its line says 105 meshes. To pick an entry by number: **Tree**, `nodeData`, the entry, then **3D**; or a script's `openSector(path, { select: [16] })`.

| # | Do | Should see |
|---|---|---|
| PX-1 | Look at the bar above the view, after **Streamed** | A list that says **Proxies: shown**; the line says 8,986 of 8,986 copies shown |
| PX-2 | Pick entry 16 (`ventilation_street_b.mesh`), then set the list to **Proxies: off** | The picked vent stays, in blue; the list says **2 off** and the line 8,984 of 8,986 |
| PX-3 | Clear the selection (the X beside "1 selected") | The stand-in goes and the detailed vent in its place is clean, with no second shape cutting through it; **3 off**, 8,983 of 8,986 |
| PX-4 | Set the list to **Proxies: ghost** | The stand-in is a see-through shape over the vent; 8,986 of 8,986 |
| PX-5 | Pick entry 17 (`ventilation_fan_6m_v1.mesh`), **Frame** the selection, clear it, and click the middle of the fan, with **ghost** and then with **shown** | Ghost: something other than 17 is picked, most often a part of the fan inside (`ventilation_fan_6m_cover`, `_base` or the fan itself). Shown: entry 17 is picked |
| PX-6 | Set **Proxies: off**, turn on **Coarser levels** and wait, then open `exterior_-6_4_0_2` in a tab of its own | The number beside **off** grows with the coarser sectors, and no stand-in of theirs shows. The other sector's tab opens with **Proxies: shown** |

| Date | Result |
|---|---|
| 2027-01-02, by EDGEweb's run (e3f5faf, VS Code test copy, REDbridge 0.26.0) | **PX-1 to PX-6 pass.** PX-6: off grew from 3 to 29,324 with every coarser sector in, 214,904 of 244,228 copies shown, and no stand-in on the screen; loading took about 11 minutes |

## Stop REDbridge

The owner's ask of 2026-12-31: free the memory of every REDbridge nobody is using (that day 54 of them held 59 GB on the owner's PC: 20 of REDcode windows on 0.10.20, 20 of EDGEdeck, 13 of assistants' servers, 1 of REDnode).

Before: a REDcode built from main in two VS Code windows, each with a REDcode project open. Windows on an older REDcode do not answer; the message counts them.

| Step | Do | Should see |
|---|---|---|
| SB-1 | In both windows open the **Game Assets** view and wait for its folders. In the first, press F1 and run **REDcode: Stop REDbridge** | A line that it is stopping, then "2 REDbridges stopped, ... GB freed. Each starts again by itself when it is needed.", and any others by whose they are |
| SB-2 | In the second window, open another folder in **Game Assets** | It opens after about 5 to 7 seconds |
| SB-3 | In the second window, double-click any `.mesh` in **Game Assets**, and leave its tab open. In the first window run **REDcode: Stop REDbridge** again | The second window is named as in use, "game files open", and its tab still works |

| Run | Result |
|---|---|
| 2026-12-31, by script | Unit checks: the client's rules, the request and its answers, the message. Against a real REDbridge 0.25.0: kept while a file was open in it, then ended (1.2 GB) and its process gone, and the next search woke it in 4.6 s. SB-1 to SB-3 in VS Code not run |
| 2026-12-31, by EDGEweb's run | **SB-1 to SB-3 passed** in EDGEkit with REDbridge 0.25.0 (2abdfe4): "2 REDbridges stopped, 2.6 GB freed", awake again in 5.2 to 5.4 s, kept while a mesh was open and freed once its tab was closed. Seen once: a window that started with a `.streamingsector` tab from last time still said "game files open" after every tab was closed. The file could be opened twice at the start, or open after its tab had gone; fixed the same day, covered by a unit check, not run in an editor |
| 2026-12-31, by EDGEweb's run on b8862c9 | SB-3 with a sector tab from last time: **failed when the tab is closed within about 4 s of the start** (4 of 4 stay "game files open"), freed when closed after 14 s (2 of 2). VS Code never lets go of a document whose tab closes while it opens. Fixed the same day: REDcode closes such a file itself 5 seconds after its tab is gone |
| 2026-12-31, by EDGEweb's run on 88f1c33 | **SB-3 with a sector tab from last time passed**, its tab closed at once (freed 3 of 3, 1.4 GB). A project's mesh with Properties beside it still stands after 15 s and is named as in use |

**Only the window in front starts one (WB-1 to WB-4).** On 2027-01-01 an update to REDbridge 0.26.0 in one window of 0.10.20 started it in all 22 in the same second, about 11 GB, while the game was loading.

Before: a REDcode built from main in two windows of a test profile, each with a scratch project open, both with another view than REDcode's in the side bar, and a second folder with REDbridge in it (a copy of the whole folder of the one in use, such as `C:\EdgeTest\REDbridge-copy`). Look at which REDbridge runs with `Get-CimInstance Win32_Process -Filter "Name='REDbridge.exe'"`, by parent process.

| Step | Do | Should see |
|---|---|---|
| WB-1 | Close the test editor with both windows open and start it again, so that both come back. Click nothing for 20 seconds | One REDbridge at the most, in the window in front. The other window's status line says **REDcode** or its project's name, and points to "REDbridge starts when this window is used." |
| WB-2 | Click into the second window and wait 10 seconds | Its REDbridge runs, and the status line shows the number of files |
| WB-3 | In the first window, open Settings (Ctrl+,), find `redcode.bridgePath` and put the copy's `REDbridge.exe` there. Wait 10 seconds | The first window runs the copy. The second runs none now, and its status line is as before |
| WB-4 | Click into the second window, and open the **Game Assets** view and a folder in it | It opens after about 5 to 7 seconds, and the copy runs in this window too |

| Run | Result |
|---|---|
| 2027-01-01, by script | Unit check: nothing runs until a call, the window greets it before that call, one that runs is left alone (286 pass). WB-1 to WB-4 in an editor not run |
| 2027-01-01, by EDGEweb's run on c79eefa | **WB-1 to WB-4 passed** in a test VS Code with REDbridge 0.25.0 and two scratch projects: one REDbridge after the start, in the window in front; the second window's started as it came to the front (592,108 files within 10 s); a new path ended the second window's and started none there; **Game Assets** started the copy in 1 to 2 s. The path was written into the settings file, and windows came to the front by a message, not a click |
