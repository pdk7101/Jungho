import sqlite3
from pathlib import Path
db=sqlite3.connect(':memory:')
db.execute('CREATE TABLE kr_daily_history_v17(symbol TEXT, close REAL)')
db.execute("INSERT INTO kr_daily_history_v17 VALUES ('0167B0',100)")
sql=Path('research/history-krx-supplement.sql').read_text()
db.executescript(sql)
db.executescript(sql)
row=('0167B0','20261224',100,0,0,1000,'KRX-ETF','2026-12-24T08:00:00Z')
db.execute('INSERT INTO kr_history_supplement_v17 VALUES (?,?,?,?,?,?,?,?)',row)
for invalid in [row,(*row[:5],0,*row[6:]),(row[0],'bad-date',*row[2:]),(*row[:6],'unknown',row[7])]:
    try:
        db.execute('INSERT INTO kr_history_supplement_v17 VALUES (?,?,?,?,?,?,?,?)',invalid)
    except sqlite3.IntegrityError:
        pass
    else:
        raise AssertionError('invalid row accepted')
assert db.execute('SELECT * FROM kr_daily_history_v17').fetchall()==[('0167B0',100)]
assert db.execute('SELECT count(*) FROM kr_history_supplement_v17').fetchone()==(1,)
print('Additive schema checks passed')
