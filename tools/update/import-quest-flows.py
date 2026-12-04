"""Build duty quest flows from a single Chinese client data revision."""
import argparse
import csv
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlretrieve

DATA = Path(__file__).resolve().parents[1] / "data"
REVISION = "ae29be8b21a32329e3356709422427540bf7e364"
SHEETS = ("Quest", "ScenarioTree", "ENpcResident", "Level", "Map", "PlaceName")


def read_sheet(folder, name):
    with (folder / f"{name}.csv").open(encoding="utf-8-sig", newline="") as source:
        next(source)
        rows = csv.DictReader(source)
        next(rows)
        # Quest has over 1,600 columns. Keep only those used during traversal.
        keys = ["Name", "PreviousQuestJoin", "Issuer{Start}", "Issuer{Location}"]
        keys += [f"PreviousQuest[{n}]" for n in range(4)]
        return {int(row["#"]): {k: row[k] for k in keys} if name == "Quest" else row
                for row in rows}


def build(folder, revision):
    quests, scenario, npcs, levels, maps, places = [read_sheet(folder, s) for s in SHEETS]
    duties = json.loads((DATA / "duty-unlocks.json").read_text())
    nodes, flows = {}, {}

    def visit(qid, ordered, visiting):
        if qid in visiting:
            raise ValueError(f"Cyclic quest prerequisite: {qid}")
        if qid in ordered:
            return
        q = quests[qid]
        parents = [] if qid in scenario else [int(q[f"PreviousQuest[{n}]"]) for n in range(4)
                                               if int(q[f"PreviousQuest[{n}]"])]
        join = q["PreviousQuestJoin"]
        if len(parents) > 1 and join not in ("1", "2"):
            raise ValueError(f"Unknown join {join} for quest {qid}")
        for parent in parents:
            visit(parent, ordered, visiting | {qid})
        ordered.append(qid)
        if qid in nodes:
            return
        node = {"name": q["Name"], "parents": parents}
        if qid in scenario:
            node["main"] = True
        if len(parents) > 1:
            node["join"] = "any" if join == "2" else "all"
        npc = npcs.get(int(q["Issuer{Start}"]), {}).get("Singular")
        if npc:
            node["npc"] = npc
        level = levels.get(int(q["Issuer{Location}"]))
        if level and int(level["Map"]):
            key = int(level["Map"])
            m = maps[key]
            scale = int(m["SizeFactor"]) / 100
            # Game map X/Y correspond to world X/Z.
            def coord(axis, offset):
                world = float(level[axis]) + int(m[offset])
                return round(1 + 41 / scale * (world * scale / 2048 + 0.5), 1)
            node.update(mapKey=key, map=places[int(m["PlaceName"])]["Name"],
                        position=[coord("X", "Offset{X}"), coord("Z", "Offset{Y}")])
        nodes[qid] = node

    for duty in duties.values():
        root = duty.get("questId")
        if not root or duty.get("mainScenario") or root in flows:
            continue
        if root in scenario or quests[root]["Name"] != duty["quest"]:
            raise ValueError(f"Recheck duty mapping for {root}")
        flows[root] = []
        visit(root, flows[root], set())
        # Main-story gates are leaves and can safely be shown together first.
        flows[root].sort(key=lambda qid: qid not in scenario)
    return {"revision": revision, "nodes": nodes, "flows": flows}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--revision", default=REVISION)
    parser.add_argument("--csv-dir", type=Path, help="local CSVs from the specified revision")
    args = parser.parse_args()
    with TemporaryDirectory() as tmp:
        folder = args.csv_dir or Path(tmp)
        if not args.csv_dir:
            for sheet in SHEETS:
                urlretrieve(f"https://raw.githubusercontent.com/thewakingsands/ffxiv-datamining-cn/"
                            f"{args.revision}/{sheet}.csv", folder / f"{sheet}.csv")
        data = build(folder, args.revision)
        output = DATA / "quest-flows.json"
        staged = output.with_suffix(".tmp")
        staged.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        staged.replace(output)
        print(f"{len(data['flows'])} flows, {len(data['nodes'])} quests")
