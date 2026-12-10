#!/usr/bin/env python3
"""Pull-request gate: behaviour changes must come with a spec change.

Runs in CI on pull requests. Standard library only.
- The PR title must follow Conventional Commits: <type>[(scope)][!]: <text>
- PRs by bots (e.g. Dependabot) are allowed.
- feat/fix/perf (and anything else that changes production code) must change files under specs/:
  feat/perf -> specs/features/, fix -> specs/bugs/ or specs/features/.
- chore/ci/docs/build/deps/test/refactor/style/revert may change code without a spec change;
  the reviewer checks that they really do not change behaviour.

Usage: check_change_scope.py --base <base-ref> --title "<PR title>" [--author <login>]
"""
import argparse
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from check_specs import is_test_path  # noqa: E402

TITLE = re.compile(r"^(?P<type>[a-z]+)(\([^)]+\))?!?: \S")
BEHAVIOUR_TYPES = {"feat", "fix", "perf"}
NO_SPEC_TYPES = {"chore", "ci", "docs", "build", "deps", "test", "refactor", "style", "revert"}
NON_CODE_PREFIXES = ("specs/", ".github/", ".claude/", "docs/")


def changed_files(base: str):
    out = subprocess.run(["git", "diff", "--name-only", f"{base}...HEAD"],
                         check=True, capture_output=True, text=True).stdout
    return [line for line in out.splitlines() if line]


def is_code(path: str) -> bool:
    if path.startswith(NON_CODE_PREFIXES) or "/" not in path and path.endswith(".md"):
        return False
    return not is_test_path(Path(path))


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base", required=True)
    ap.add_argument("--title", required=True)
    ap.add_argument("--author", default="")
    args = ap.parse_args()

    if args.author.endswith("[bot]"):
        print(f"OK: PR von {args.author}, keine Spec-Pflicht.")
        return 0
    m = TITLE.match(args.title)
    if not m:
        print(f"FEHLER: PR-Titel '{args.title}' folgt nicht Conventional Commits, z. B. 'feat(REQ-012): …' oder 'fix(BUG-3): …'.")
        return 1
    kind = m.group("type")
    if kind not in BEHAVIOUR_TYPES | NO_SPEC_TYPES:
        print(f"FEHLER: Unbekannter Typ '{kind}'. Erlaubt: {sorted(BEHAVIOUR_TYPES | NO_SPEC_TYPES)}")
        return 1

    files = changed_files(args.base)
    code = [f for f in files if is_code(f)]
    spec_features = any(f.startswith("specs/features/") for f in files)
    spec_bugs = any(f.startswith("specs/bugs/") for f in files)

    if kind in NO_SPEC_TYPES:
        print(f"OK: Typ '{kind}', {len(code)} Code-Datei(en) geändert, keine Spec-Pflicht.")
        return 0
    if not code:
        print(f"OK: Typ '{kind}' ohne Änderungen am Produktivcode.")
        return 0
    if kind == "fix" and not (spec_bugs or spec_features):
        print("FEHLER: 'fix' ändert Produktivcode, aber weder specs/bugs/ noch specs/features/. Lege die Bug-Datei an oder ergänze die Spec.")
        return 1
    if kind in ("feat", "perf") and not spec_features:
        print(f"FEHLER: '{kind}' ändert Produktivcode, aber nicht specs/features/. Verhalten ändert sich nur mit der Spec (Verfassung, Artikel 1).")
        return 1
    print(f"OK: Typ '{kind}', Spec-Änderung vorhanden.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
