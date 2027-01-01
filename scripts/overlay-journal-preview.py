import pathlib,hashlib,tarfile,sys,tempfile,subprocess
archive,dest=map(pathlib.Path,sys.argv[1:])
assert not dest.exists()
dest.mkdir()
with tarfile.open(archive,"r:*") as f: f.extractall(dest,filter="data")
def hashes(p): return {str(x.relative_to(p)):hashlib.sha256(x.read_bytes()).hexdigest() for x in p.rglob("*") if x.is_file()}
before=hashes(dest)
assert {"index.html","quotes.json","us-quotes.json","metric-history.json"} <= before.keys()
p=dest/"index.html"; old=p.read_bytes()
script="<script type=\"module\" src=\"./research/v17-note-entry.mjs\"></script>".encode()
css="<style>.v17-management-actions.v17-note-actions{grid-template-columns:repeat(4,minmax(0,1fr))}@media(max-width:650px){.v17-management-actions.v17-note-actions{grid-template-columns:repeat(2,minmax(0,1fr))}.v17-management-actions.v17-note-actions>a{grid-column:auto}}</style>".encode()
assert old.count(b"</body>")==1 and old.count(b"</head>")==1 and script not in old
with tempfile.TemporaryDirectory() as tmp:
 s=pathlib.Path(tmp);subprocess.run(["bash","scripts/package-journal-preview.sh",tmp],check=True)
 added=hashes(s);assert len(added)==20 and not (before.keys() & added.keys())
 for k in added:
  q=dest/k;q.parent.mkdir(parents=True,exist_ok=True);q.write_bytes((s/k).read_bytes())
p.write_bytes(old.replace(b"</body>",script+b"</body>").replace(b"</head>",css+b"</head>"))
after=hashes(dest)
assert after.keys()==before.keys()|added.keys()
assert all(after[k]==v for k,v in before.items() if k!="index.html")
assert all(after[k]==v for k,v in added.items())
assert p.read_bytes().replace(script,b"",1).replace(css,b"",1)==old
print("PASS: existing assets preserved; 20 synthetic-only journal preview assets added")
