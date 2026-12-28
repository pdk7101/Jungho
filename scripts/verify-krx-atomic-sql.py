import sqlite3,re
from pathlib import Path
source=Path('private-portfolio-sync-worker.js').read_text()
sql=re.search(r"prepare\('(INSERT INTO kr_history_supplement_v17[^']+)'\)",source).group(1)
db=sqlite3.connect(':memory:')
db.execute('CREATE TABLE kr_daily_history_v17(symbol TEXT,trade_date TEXT,close REAL,PRIMARY KEY(symbol,trade_date))')
db.executescript(Path('research/history-krx-supplement.sql').read_text())
db.execute("INSERT INTO kr_daily_history_v17 VALUES('0167B0','20261224',100)")
def insert(symbol,close,change=0):
    return db.execute(sql,(symbol,'20261224',close,change,0,1000,'KRX-ETF','2026-12-24T12:00:00Z',symbol,'20261224',close)).rowcount
assert insert('0167B0',99)==0
assert insert('0167B0',100)==1
assert insert('0167B0',100,5)==0
assert insert('003280',200)==1
assert db.execute("SELECT close,change_price FROM kr_history_supplement_v17 WHERE symbol='0167B0'").fetchone()==(100,0)
assert db.execute('SELECT * FROM kr_daily_history_v17').fetchall()==[('0167B0','20261224',100)]
print('Actual SQLite worker SQL: mismatch, duplicate, missing history and preservation passed.')
