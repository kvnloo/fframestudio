# Storyboard mode (Director's Cut)

`#/storyboard/<id>` shows any library project as a Director's Cut storyboard: a colour-script scrubber, a 16:9 Stage with Frame A / Frame B, a Script / Notes / Dynamics inspector, a Board of all beats with tag filters, and Auto-Tour. Data is `projects/<id>/storyboard.json` (`fframestudio.storyboard-case-study/1`, see `web/src/storyboard-schema.js`). A project without that file gets a baseline built from its own shots.

## Sub-features

- `storyboard-card` each library `.card` has a `[data-storyboard]` pill that routes to `#/storyboard/<id>`; the card context menu has "Open storyboard".
- `storyboard-switch` `#crumbs [data-mode-switch=workspace|storyboard]` toggles `#/p/<id>` and `#/storyboard/<id>`.
- `storyboard-scrubber` `#sb-scrub .sb-seg` is one button per beat, sized by duration and tinted by the colour script; ←/→ move beats.
- `storyboard-frames` `[data-frame]` switches A/B; changing beat resets to A.
- `storyboard-tabs` `.sb-tab[data-tab=script|notes|dynamics]` fill `#sb-panel`; meters are `.sb-fill` widths in %.
- `storyboard-board` `#sb-mode-board` shows `.sb-cell` per beat; `[data-sbtag]` chips dim non-matching cells (`.dim`); a cell click opens Stage on that beat.
- `storyboard-tour` `#sb-tour` advances a beat every 3.2 s and toggles Pause.
- `storyboard-recreate` `#sb-recreate` downloads `SHOTS.md` (locked beat timings, colour script, shot table) and, when source media is readable and under 200 MB, creates an editable approximation.
- `storyboard-baseline` no `storyboard.json` → beats from shots; unknown id → back to `#/` with a toast.
- `storyboard-reference` Reference desk import also writes `storyboard.json` (shot boundaries → beats, palette → colour script, RMS → pacing).

## Commands

```
python3 tools/import_storyboard.py CASE_STUDY.json   # media referenced by path, never copied
PW_CHANNEL=chrome node test/storyboard-journey.mjs   # needs python3 >= 3.11 first on PATH
node --test test/storyboard/*.test.mjs
```

The journey writes `verify-out/<timestamp>-storyboard/report.json` plus screenshots (library, stage, frame B, dynamics, board filter, baseline, and stage/board for studio+paper × desktop+390px phone). Open the PNGs.

## What counts as verified

- Library card click lands on `#/storyboard/cofounder3-launch-film` with 8 scrubber segments and loaded frames.
- Clicking beat 5, then →, ←, ← lands on beat 4; Frame B src differs from Frame A.
- Hardware filter dims the non-hardware cells; All clears it.
- No horizontal scroll, no broken `<img>`, switch not clipped at 390px, console clean, no 4xx.

## Not covered

Recreate's editable-copy path needs a project with a readable source video; the journey only asserts the `SHOTS.md` download. Auto-Tour is asserted by observable beat change, not timing precision.
