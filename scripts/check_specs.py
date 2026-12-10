#!/usr/bin/env python3
"""Spec checks for spec-driven development. Stack-independent, standard library only.

Checks specs/features/**/spec.md and specs/bugs/BUG-*.md against the rules in specs/README.md:
- every REQ-ID and BUG-ID is unique; every status is valid
- approved/active requirements have no open [KLÄREN ...] and at least one SOLL criterion
- every active requirement has a test that names its ID (unless `Verifikation: manual`)
- every fixed bug has a regression test that names its BUG-ID
Warnings: approved/active requirements without a FALLS (error-case) criterion,
tests that reference unknown or deprecated IDs, open clarifications elsewhere in released specs.

Test files are found by name in any language: a path component containing test/tests/spec
as a word (test_x.py, x_test.go, x.test.ts, x.spec.js, __tests__/, tests/, spec/) or a
CamelCase `Test` (FooTest.kt, androidTest/). Use --tests to name test directories instead.
Exit code 1 on any error.
"""
import argparse
import re
import sys
from pathlib import Path

REQ_HEADING = re.compile(r"^###\s+(REQ-\d+)\b")
SECTION_END = re.compile(r"^#{1,3}\s")
STATUS = re.compile(r"^\s*Status:\s*(\S+)", re.IGNORECASE)
MANUAL = re.compile(r"^\s*Verifikation:\s*manual", re.IGNORECASE)
CLARIFY = "[KLÄREN"
CRITERION = re.compile(r"\bSOLL\b")
ERROR_CASE = re.compile(r"\bFALLS\b.*\bSOLL\b")
REQ_REF = re.compile(r"\bREQ-\d+\b")
BUG_REF = re.compile(r"\bBUG-\d+\b")
BUG_FILE = re.compile(r"^(BUG-\d+)\b")
TEST_NAME = re.compile(r"(?<![a-z])(tests?|spec)(?![a-z])|Test")
SKIP_DIRS = {".git", "specs", "node_modules", "build", "dist", "target", "out", "vendor",
             ".gradle", ".venv", "venv", "__pycache__", ".idea", ".github", ".claude"}
REQ_STATUSES = {"draft", "approved", "active", "deprecated"}
BUG_STATUSES = {"open", "fixed", "wontfix"}
MAX_BYTES = 2_000_000


def parse_requirements(features_dir: Path, errors, warnings):
    reqs = {}
    for path in sorted(features_dir.rglob("spec.md")):
        current = None
        file_has_released = False
        clarify_outside = False
        for line in path.read_text(encoding="utf-8").splitlines():
            m = REQ_HEADING.match(line)
            if m:
                current = m.group(1)
                if current in reqs:
                    errors.append(f"{current} ist mehrfach definiert ({reqs[current]['file']} und {path})")
                reqs[current] = {"status": None, "manual": False, "clarify": False,
                                 "criteria": 0, "error_case": False, "file": path}
                continue
            if current and SECTION_END.match(line):
                current = None
            if current is None:
                if CLARIFY in line:
                    clarify_outside = True
                continue
            r = reqs[current]
            s = STATUS.match(line)
            if s and r["status"] is None:
                r["status"] = s.group(1).lower()
            if MANUAL.match(line):
                r["manual"] = True
            if CLARIFY in line:
                r["clarify"] = True
            if CRITERION.search(line):
                r["criteria"] += 1
            if ERROR_CASE.search(line):
                r["error_case"] = True
        for rid, r in reqs.items():
            if r["file"] == path and r["status"] in ("approved", "active"):
                file_has_released = True
        if file_has_released and clarify_outside:
            warnings.append(f"{path}: offene [KLÄREN] außerhalb der Requirements, obwohl Requirements freigegeben sind")

    for rid, r in sorted(reqs.items()):
        if r["status"] is None:
            errors.append(f"{rid} hat keine Zeile 'Status:' ({r['file']})")
            r["status"] = "draft"
        elif r["status"] not in REQ_STATUSES:
            errors.append(f"{rid} hat ungültigen Status '{r['status']}' ({r['file']}); erlaubt: {sorted(REQ_STATUSES)}")
        if r["status"] in ("approved", "active"):
            if r["clarify"]:
                errors.append(f"{rid} ist {r['status']}, enthält aber noch [KLÄREN] ({r['file']})")
            if r["criteria"] == 0:
                errors.append(f"{rid} ist {r['status']}, hat aber kein Akzeptanzkriterium mit SOLL ({r['file']})")
            elif not r["error_case"]:
                warnings.append(f"{rid} hat kein Fehlerfall-Kriterium (FALLS …, DANN SOLL …) ({r['file']})")
    return reqs


def parse_bugs(bugs_dir: Path, errors):
    bugs = {}
    if not bugs_dir.exists():
        return bugs
    for path in sorted(bugs_dir.glob("BUG-*.md")):
        m = BUG_FILE.match(path.name)
        if not m:
            continue
        bid = m.group(1)
        if bid in bugs:
            errors.append(f"{bid} ist mehrfach vergeben ({bugs[bid]['file']} und {path})")
        status = None
        for line in path.read_text(encoding="utf-8").splitlines():
            s = STATUS.match(line)
            if s:
                status = s.group(1).lower()
                break
        if status not in BUG_STATUSES:
            errors.append(f"{bid} hat ungültigen oder fehlenden Status '{status}' ({path}); erlaubt: {sorted(BUG_STATUSES)}")
        bugs[bid] = {"status": status, "file": path}
    return bugs


def is_test_path(rel: Path) -> bool:
    return any(TEST_NAME.search(part) for part in rel.parts)


def iter_test_files(root: Path, explicit_dirs):
    if explicit_dirs:
        for d in explicit_dirs:
            if d.exists():
                yield from (p for p in d.rglob("*") if p.is_file())
        return
    for p in root.rglob("*"):
        rel = p.relative_to(root)
        if any(part in SKIP_DIRS for part in rel.parts[:-1]) or not p.is_file():
            continue
        if is_test_path(rel):
            yield p


def collect_refs(root: Path, explicit_dirs):
    refs = {}
    for path in iter_test_files(root, explicit_dirs):
        if path.stat().st_size > MAX_BYTES:
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except (UnicodeDecodeError, OSError):
            continue
        for rid in REQ_REF.findall(text) + BUG_REF.findall(text):
            refs.setdefault(rid, set()).add(path)
    return refs


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--root", default=".")
    ap.add_argument("--tests", nargs="*", default=None, help="Testverzeichnisse statt Namenserkennung")
    args = ap.parse_args()
    root = Path(args.root)

    errors, warnings = [], []
    reqs = parse_requirements(root / "specs" / "features", errors, warnings)
    bugs = parse_bugs(root / "specs" / "bugs", errors)
    refs = collect_refs(root, [root / t for t in args.tests] if args.tests else None)

    for rid, r in sorted(reqs.items()):
        if r["status"] == "active" and rid not in refs:
            if r["manual"]:
                warnings.append(f"{rid} wird nur manuell verifiziert ({r['file']})")
            else:
                errors.append(f"{rid} ist active, hat aber keinen Test, der die ID nennt ({r['file']})")
    for bid, b in sorted(bugs.items()):
        if b["status"] == "fixed" and bid not in refs:
            errors.append(f"{bid} ist fixed, hat aber keinen Regressionstest, der die ID nennt ({b['file']})")
    for ref, files in sorted(refs.items()):
        names = sorted(str(f) for f in files)
        if ref.startswith("REQ-"):
            if ref not in reqs:
                warnings.append(f"{ref} wird in Tests genannt, steht aber in keiner Spec: {names}")
            elif reqs[ref]["status"] == "deprecated":
                warnings.append(f"{ref} ist deprecated, wird aber noch getestet: {names}")
        elif ref not in bugs:
            warnings.append(f"{ref} wird in Tests genannt, hat aber keine Datei in specs/bugs/: {names}")

    by_status = {s: sum(1 for r in reqs.values() if r["status"] == s) for s in sorted(REQ_STATUSES)}
    print("Requirements: " + ", ".join(f"{k} {v}" for k, v in by_status.items())
          + f" | Bugs: {len(bugs)} (fixed {sum(1 for b in bugs.values() if b['status'] == 'fixed')})")
    for w in warnings:
        print(f"WARNUNG: {w}")
    for e in errors:
        print(f"FEHLER: {e}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
