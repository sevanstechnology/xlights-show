"""Work the Pixel Workshop queue from your PC (Show Doctor, sevans.io/xlights/help/).

Signs in with the show key (the one FPP uses for sevans-show-sync.sh). Set it once in PowerShell:
    setx XLIGHTS_SHOW_KEY "the-key"

    python tools/workshop.py list                       # open requests, oldest first
    python tools/workshop.py show <id>                  # everything, and saves their layout summary to <id>-layout.txt
    python tools/workshop.py status <id> working        # queued | working | done | closed
    python tools/workshop.py reply <id> "Here you go!" --link https://... [--status done]

For "fit" requests the saved layout summary lists their prop names and sizes: build the import map with
AutoSequencer (auto_import.py / import_maps/), upload the result somewhere they can download it, then reply with the link.
"""
import argparse
import json
import os
import sys
import urllib.request

BASE = os.environ.get("XLIGHTS_SITE", "https://sevans.io") + "/xlights/doctor/api/"


def call(path, body=None):
    key = os.environ.get("XLIGHTS_SHOW_KEY")
    if not key:
        sys.exit("Set XLIGHTS_SHOW_KEY first (the show key FPP uses).")
    req = urllib.request.Request(BASE + path, method="POST" if body is not None else "GET",
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": "Bearer " + key, "Content-Type": "application/json",
                                          "User-Agent": "xlights-workshop/1"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        sys.exit(f"{e.code}: {e.read().decode(errors='replace')}")


def find(rid):
    for r in call("queue")["requests"]:
        if r["id"] == rid:
            return r
    sys.exit("No open request with that id.")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("list")
    s = sub.add_parser("show"); s.add_argument("id")
    s = sub.add_parser("status"); s.add_argument("id"); s.add_argument("status", choices=["queued", "working", "done", "closed"])
    s = sub.add_parser("reply"); s.add_argument("id"); s.add_argument("text"); s.add_argument("--link", default="")
    s.add_argument("--status", default="done", choices=["queued", "working", "done", "closed"])
    a = ap.parse_args()

    if a.cmd == "list":
        reqs = call("queue")["requests"]
        if not reqs:
            print("Nothing in the queue.")
        for r in reqs:
            print(f"{r['id']}  {r['status']:<9} {r['kind']:<9} {r.get('song') or '':<30} {r.get('name') or ''} {r.get('contact') or ''}")
    elif a.cmd == "show":
        r = find(a.id)
        layout = r.pop("layout", "")
        print(json.dumps(r, indent=2))
        if layout:
            fn = f"{a.id}-layout.txt"
            with open(fn, "w", encoding="utf-8") as f:
                f.write(layout)
            print(f"\nLayout summary saved to {fn}")
    elif a.cmd == "status":
        print(json.dumps(call(f"request/{a.id}/reply", {"status": a.status}), indent=2))
    elif a.cmd == "reply":
        print(json.dumps(call(f"request/{a.id}/reply", {"reply": a.text, "link": a.link, "status": a.status}), indent=2))


if __name__ == "__main__":
    main()
