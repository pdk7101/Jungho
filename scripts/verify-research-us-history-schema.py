import sqlite3
from pathlib import Path
db=sqlite3.connect(':memory:')
db.execute('CREATE TABLE us_daily_v17(symbol TEXT PRIMARY KEY,payload TEXT)')
db.execute("INSERT INTO us_daily_v17 VALUES ('SCHD','original')")
sql=Path('research/us-history-schema.sql').read_text()
db.executescript(sql)
db.executescript(sql)
insert='INSERT INTO research_us_history_v17 VALUES (?,?,?,?,?,?,?,?,?,?,?)'
row=('SCHD','20261224','r1','split-adjusted','Alpaca SIP split daily',100,102,98,101,1000,'2026-12-25T00:00:00Z')
db.execute(insert,row)
def reject(index,value):
    bad=list(row);bad[index]=value
    try: db.execute(insert,bad)
    except sqlite3.IntegrityError: return
    raise AssertionError((index,value))
reject(2,'r1')
reject(1,'2026-12-24')
reject(2,'')
reject(3,'raw')
reject(4,'Yahoo')
reject(5,0)
reject(6,99)
reject(7,102)
reject(8,-1)
reject(9,-1)
reject(9,1.5)
second=list(row);second[2]='r2';db.execute(insert,second)
assert db.execute('SELECT COUNT(*) FROM research_us_history_v17').fetchone()==(2,)
assert db.execute('SELECT * FROM us_daily_v17').fetchall()==[('SCHD','original')]
db.execute("INSERT INTO research_us_history_revision_v17 VALUES ('SCHD','r1','synthetic','2026-12-25')")
assert db.execute('SELECT h.adjustment_revision FROM research_us_history_v17 h JOIN research_us_history_revision_v17 r USING(symbol,adjustment_revision)').fetchall()==[('r1',)]
print('PASS 14 schema checks; isolated SQLite only')
