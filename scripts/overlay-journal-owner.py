"""Static owner-journal overlay; never regenerate market data."""
import hashlib, pathlib, re, shutil, sys, tarfile
archive,dest=map(pathlib.Path,sys.argv[1:])
source=pathlib.Path(".")
assert not dest.exists()
dest.mkdir()
with tarfile.open(archive,"r:*") as f:
    assert all(m.isfile() or m.isdir() for m in f.getmembers())
    f.extractall(dest,filter="data")
def hashes(p):
    return {str(x.relative_to(p)):hashlib.sha256(x.read_bytes()).hexdigest() for x in p.rglob("*") if x.is_file()}
before=hashes(dest)
required={"index.html","quotes.json","us-quotes.json","metric-history.json","portfolio-sync.js","research/invest-note.mjs","research/note-ui-preview.html","research/note-trash-ui-client.mjs","research/note-trash-ui-adapter.mjs","research/v17-note-entry.mjs"}
assert required <= before.keys()
for k in ("portfolio-sync.js","research/invest-note.mjs","research/v17-note-entry.mjs","research/note-trash-ui-client.mjs","research/note-trash-ui-adapter.mjs"):
    assert (dest/k).read_bytes()==(source/k).read_bytes(), k
added={"research/note-owner.html","research/note-owner-ui-client.mjs","research/note-owner-ui-adapter.mjs","research/note-owner-browser-session.mjs"}
assert not (before.keys() & added)
for k in added:
    shutil.copyfile(source/k,dest/k)
p=dest/"index.html"
old_index=p.read_bytes()
marker=re.compile(rb'<style id="ieum-note-menu-theme">.*?</style>',re.S)
styles=marker.findall((source/"index.html").read_bytes())
assert len(styles)==1 and not marker.search(old_index)
assert old_index.count(b"</head>")==1 and b"research/v17-note-entry.mjs" in old_index
p.write_bytes(old_index.replace(b"</head>",styles[0]+b"</head>"))
assert p.read_bytes().replace(styles[0],b"",1)==old_index
p=dest/"research/note-ui-preview.html"
old_preview=p.read_bytes()
pattern=re.compile(rb"<style>.*?</style>",re.S)
new_preview=(source/"research/note-ui-preview.html").read_bytes()
assert len(pattern.findall(old_preview))==len(pattern.findall(new_preview))==1
assert pattern.sub(b"",old_preview)==pattern.sub(b"",new_preview)
p.write_bytes(new_preview)
after=hashes(dest)
assert after.keys()==before.keys()|added
assert all(after[k]==v for k,v in before.items() if k not in {"index.html","research/note-ui-preview.html"})
assert all(after[k]==hashlib.sha256((source/k).read_bytes()).hexdigest() for k in added)
print("PASS: 4 isolated owner assets added, 2 style-only changes, all other deployed files byte-identical")
