#!/usr/bin/env python3
"""Import a fframestudio.storyboard-case-study/1 JSON (for example an @director case study) into the library.

Writes projects/<id>/{storyboard.json, project.json, <frames>} and one library.json entry with
hasStoryboard=true. The source video is never copied: its absolute `mediaPath` is only referenced,
so no media binary ends up in git or in the library folder.

Usage: python3 tools/import_storyboard.py CASE_STUDY.json [--id ID] [--library DIR]
Frames: each beat.frames[].file is resolved relative to the JSON's folder and copied under the same relative path.
"""
import argparse, datetime as dt, json, os, pathlib, shutil, sys

SCHEMA = "fframestudio.storyboard-case-study/1"


def fail(msg):
    sys.exit(f"import_storyboard: {msg}")


def validate(sb):
    if sb.get("schema") != SCHEMA: fail(f"schema must be {SCHEMA}")
    if not sb.get("id") or not sb.get("title"): fail("id and title are required")
    beats = sb.get("beats") or []
    if not beats: fail("beats must be non-empty")
    prev = 0.0
    for b in beats:
        if not b["endSec"] > b["startSec"] >= prev - 1e-6: fail(f"beat {b.get('id')}: timings must be ordered and not overlap")
        prev = b["endSec"]
        if not 1 <= len(b.get("frames", [])) <= 2: fail(f"beat {b['id']}: frames must hold 1 or 2 entries")
        for f in b["frames"]:
            p = pathlib.PurePosixPath(f["file"])
            if p.is_absolute() or ".." in p.parts: fail(f"beat {b['id']}: frame path must stay inside the project: {f['file']}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("case_study"); ap.add_argument("--id"); ap.add_argument("--library", default=os.path.expanduser("~/fframestudio/projects"))
    a = ap.parse_args()
    src = pathlib.Path(a.case_study).resolve()
    sb = json.loads(src.read_text()); validate(sb)
    pid = a.id or sb["id"]
    if not __import__("re").fullmatch(r"[a-zA-Z0-9][\w.-]{0,127}", pid): fail(f"invalid project id {pid!r}")
    lib = pathlib.Path(a.library); pdir = lib / pid; pdir.mkdir(parents=True, exist_ok=True)

    missing = []
    for b in sb["beats"]:
        for f in b["frames"]:
            s = src.parent / f["file"]
            if not s.exists(): missing.append(f["file"]); continue
            d = pdir / f["file"]; d.parent.mkdir(parents=True, exist_ok=True); shutil.copyfile(s, d)
    if missing: print(f"warning: {len(missing)} frame file(s) not found next to the JSON, cards will show 'no frame': {', '.join(missing[:4])}", file=sys.stderr)
    (pdir / "storyboard.json").write_text(json.dumps(sb, indent=1))

    media = pathlib.Path(sb["mediaPath"]) if sb.get("mediaPath") else None
    res = sb.get("resolution") or [1920, 1080]
    fps = round(sb.get("fps") or 30, 3)
    poster = next((f["file"] for b in sb["beats"] for f in b["frames"] if (pdir / f["file"]).exists()), None)
    project = {
        "schema": "fframestudio.project/0", "id": pid, "title": sb["title"], "kind": "storyboard case study",
        "tags": sb.get("tags", []), "canvas": {"width": res[0], "height": res[1], "fps": fps}, "duration_s": sb["durationSec"],
        "shots": [{"id": f"{pid}:beat:{b['id']}", "name": b["title"], "t0": b["startSec"], "t1": b["endSec"], "text": {}, "origin": "storyboard beat",
                   **({"thumb": b["frames"][0]["file"]} if (pdir / b["frames"][0]["file"]).exists() else {})} for b in sb["beats"]],
        "renders": [{"label": "source", "file": str(media), "width": res[0], "height": res[1], "fps": fps, "duration_s": sb["durationSec"]}] if media and media.is_file() else [],
        "media": {"poster": poster, "proxy": str(media) if media and media.is_file() else None},
        "notes": ["Storyboard case study. Media is referenced from its original location, not copied." + ("" if media and media.is_file() else " The source media was not found on this machine.")],
        "source": {"kind": "storyboard-case-study", "label": sb.get("author") or "case study", "url": sb.get("sourceUrl")},
    }
    (pdir / "project.json").write_text(json.dumps(project, indent=1))

    lf = lib / "library.json"
    data = json.loads(lf.read_text()) if lf.exists() else {"schema": "fframestudio.library/0", "projects": []}
    entry = {"id": pid, "title": sb["title"], "kind": "storyboard case study", "tags": sb.get("tags", []), "duration_s": sb["durationSec"], "shots": len(sb["beats"]),
             "renders": len(project["renders"]), "poster": f"{pid}/{poster}" if poster else None, "hasStoryboard": True,
             "updated": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")}
    data["projects"] = sorted([p for p in data["projects"] if p["id"] != pid] + [entry], key=lambda p: p["id"])
    lf.write_text(json.dumps(data, indent=1))
    print(f"ok   {pid}: {len(sb['beats'])} beats, {sum(len(b['frames']) for b in sb['beats'])} frames, media {'referenced' if project['renders'] else 'absent'} -> {pdir}")


main()
