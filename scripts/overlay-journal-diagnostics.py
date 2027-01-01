"""Replace only two journal diagnostic assets in the verified deployed artifact."""
import hashlib, pathlib, shutil, sys, tarfile
archive,dest=map(pathlib.Path,sys.argv[1:])
assert not dest.exists()
dest.mkdir()
with tarfile.open(archive,"r:*") as f:
    assert all(m.isfile() or m.isdir() for m in f.getmembers())
    f.extractall(dest,filter="data")
def hashes():
    return {str(x.relative_to(dest)):hashlib.sha256(x.read_bytes()).hexdigest() for x in dest.rglob("*") if x.is_file()}
before=hashes()
changed={"research/note-owner.html","research/note-owner-browser-session.mjs"}
assert changed|{"index.html","portfolio-sync.js","research/note-owner-ui-client.mjs","research/note-owner-ui-adapter.mjs"} <= before.keys()
for k in changed:
    shutil.copyfile(k,dest/k)
after=hashes()
assert before.keys()==after.keys()
assert all(after[k]==v for k,v in before.items() if k not in changed)
assert all(after[k]==hashlib.sha256(pathlib.Path(k).read_bytes()).hexdigest() for k in changed)
print("PASS: only two journal diagnostic assets replaced")
