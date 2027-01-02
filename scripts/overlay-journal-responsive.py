"""Overlay only the verified responsive journal HTML onto a known deployed artifact."""
import hashlib
import pathlib
import sys
import tarfile

archive, dest = map(pathlib.Path, sys.argv[1:])
assert not dest.exists(), "Destination must be new"
dest.mkdir()
with tarfile.open(archive, "r:*") as f:
    assert all(m.isfile() or m.isdir() for m in f.getmembers())
    f.extractall(dest, filter="data")

def hashes():
    return {str(x.relative_to(dest)): hashlib.sha256(x.read_bytes()).hexdigest()
            for x in dest.rglob("*") if x.is_file()}

def git_blob(data):
    return hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()

before = hashes()
relative = "research/note-owner.html"
p = dest / relative
old = p.read_bytes()
new = pathlib.Path(relative).read_bytes()
assert git_blob(old) == "a0ebd8224d4738d17ffaa37468cbafd486da6f93", "Unexpected deployed journal base"
import re
expected = old.decode("utf-8").replace('<details open><summary>작성 도움말</summary><p id="draftHint"></p></details>', '').replace("$('draftHint').textContent=hints[i]??'';", '').replace("#body,#draftHint,#draftStatus", "#body,#draftStatus")
expected = re.sub(r"^const hints=.*;\n", "", expected, flags=re.M)
assert new == expected.encode("utf-8"), "Unexpected changes beyond writing help"
assert b"draftHint" not in new
assert old != new
p.write_bytes(new)
after = hashes()
assert before.keys() == after.keys()
assert {k for k in before if before[k] != after[k]} == {relative}
print("PASS: only research/note-owner.html changed; all other deployed files byte-identical")
