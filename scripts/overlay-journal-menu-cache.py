"""Patch only dashboard menu cache version and button styling in deployed artifact."""
import hashlib, pathlib, sys, tarfile
archive,dest=map(pathlib.Path,sys.argv[1:])
assert not dest.exists()
dest.mkdir()
with tarfile.open(archive,"r:*") as f:
    assert all(m.isfile() or m.isdir() for m in f.getmembers())
    f.extractall(dest,filter="data")
def hashes():
    return {str(x.relative_to(dest)):hashlib.sha256(x.read_bytes()).hexdigest() for x in dest.rglob("*") if x.is_file()}
before=hashes()
p=dest/"index.html"
old=p.read_bytes()
a=b'src="./research/v17-note-entry.mjs"'
b=b'src="./research/v17-note-entry.mjs?v=20270102-formal-menu"'
assert old.count(a)==1
import re
pattern=re.compile(rb'<style id="ieum-note-menu-theme">.*?</style>',re.S)
assert len(pattern.findall(old))==1
new=old.replace(a,b)
new=pattern.sub(lambda m:m.group().replace(b'#v17-invest-note-entry',b'#v17-management-hub .v17-management-actions>a'),new)
p.write_bytes(new)
assert b'./research/note-owner.html' in (dest/"research/v17-note-entry.mjs").read_bytes()
assert (dest/"research/v17-note-entry.mjs").read_bytes()==pathlib.Path("research/v17-note-entry.mjs").read_bytes()
after=hashes()
assert before.keys()==after.keys()
assert all(after[k]==v for k,v in before.items() if k!="index.html")
assert new!=old
print("PASS: only dashboard cache version and menu style changed")
