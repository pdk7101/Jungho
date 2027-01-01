"""Preserve every deployed asset; apply only the reviewed research link and new files."""
import hashlib
import pathlib
import subprocess
import sys
import tarfile
import tempfile

archive, destination = map(pathlib.Path, sys.argv[1:])
assert not destination.exists(), "site must not pre-exist"
destination.mkdir()
with tarfile.open(archive, "r:*") as bundle:
    bundle.extractall(destination, filter="data")

def hashes(root):
    return {str(p.relative_to(root)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in root.rglob("*") if p.is_file()}

before = hashes(destination)
assert {"index.html", "quotes.json", "us-quotes.json", "metric-history.json"} <= before.keys()
index = destination / "index.html"
old = b'</a></div><details id="v17-unified-panel"'
link = '<p class="sub"><a href="./research/allocation-screen/">매수 비중 · 백테스트 연구</a> (가상 계산)</p>'.encode()
new = b'</a></div>' + link + b'<details id="v17-unified-panel"'
original = index.read_bytes()
assert original.count(old) == 1 and link not in original
assert (pathlib.Path("index.html").read_bytes().count(new) == 1), "source link differs"
with tempfile.TemporaryDirectory() as tmp:
    staging = pathlib.Path(tmp)
    subprocess.run(["bash", "scripts/package-night-research.sh", str(staging)], check=True)
    additions = hashes(staging)
    assert len(additions) == 18 and not (before.keys() & additions.keys()), "unexpected file count or overwrite"
    for rel in additions:
        target = destination / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes((staging / rel).read_bytes())

index.write_bytes(original.replace(old, new, 1))
after = hashes(destination)
assert after.keys() == before.keys() | additions.keys()
assert all(after[k] == v for k, v in before.items() if k != "index.html")
assert all(after[k] == v for k, v in additions.items())
assert index.read_bytes().replace(new, old, 1) == original
print(f"PASS: {len(before)-1} existing files byte preserved; {len(additions)} reviewed research assets added; single link patched; no market API calls")
