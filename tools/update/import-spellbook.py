"""Import Chinese Blue Magic Spellbook entries from a pinned game-data revision."""
import argparse
import csv
import io
import json
from pathlib import Path
from urllib.request import urlopen

DATA = Path(__file__).resolve().parents[1] / "data"
DEFAULT_REVISION = "ae29be8b21a32329e3356709422427540bf7e364"


def sheet(revision, name):
    url = f"https://raw.githubusercontent.com/thewakingsands/ffxiv-datamining-cn/{revision}/{name}.csv"
    with urlopen(url, timeout=60) as response:
        with io.TextIOWrapper(response, encoding="utf-8-sig") as source:
            next(source)  # Column indices precede the header.
            rows = csv.DictReader(source)
            next(rows)  # Column types follow it.
            return {row["#"]: row for row in rows}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--revision", default=DEFAULT_REVISION, help="upstream commit SHA")
    revision = parser.parse_args().revision
    actions = sheet(revision, "AozAction")
    entries = sheet(revision, "AozActionTransient")
    spells = json.loads((DATA / "spells.json").read_text(encoding="utf-8"))
    by_action = {str(s["action"]): s for s in spells}
    descriptions = {}
    for key, row in actions.items():
        action = row["Action"]
        if action not in by_action:
            continue
        entry = entries[key]
        if int(entry["Number"]) != int(by_action[action]["no"]):
            raise ValueError(f"Spellbook number mismatch for action {action}")
        if action in descriptions or not entry["Description"].strip():
            raise ValueError(f"Duplicate or empty entry for action {action}")
        descriptions[action] = entry["Description"]
    missing = by_action.keys() - descriptions.keys()
    if missing:
        raise ValueError(f"Missing spellbook entries for actions {sorted(missing)}")
    payload = {"revision": revision, "descriptions": descriptions}
    (DATA / "spellbook.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Imported {len(descriptions)} spellbook entries.")


if __name__ == "__main__":
    main()
