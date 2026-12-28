import sqlite3,tempfile,concurrent.futures
from pathlib import Path
with tempfile.TemporaryDirectory() as d:
    path=str(Path(d)/'test.db')
    with sqlite3.connect(path) as db:
        db.executescript(Path('research/history-storage-reservation.sql').read_text())
        db.execute("INSERT INTO kr_supplement_reservation_v17 VALUES('test',100,0)")
    sql=Path('research/history-storage-reservation.sql').read_text().split('-- UPDATE ')[1].strip()
    sql='UPDATE '+sql
    def reserve(n):
        with sqlite3.connect(path,timeout=10) as db:
            return db.execute(sql,(n,'test',n,n)).rowcount
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        results=list(pool.map(reserve,[10]*20))
    assert sum(results)==10
    assert reserve(0)==0 and reserve(-1)==0 and reserve(1)==0
    with sqlite3.connect(path) as db:
        assert db.execute('SELECT reserved FROM kr_supplement_reservation_v17').fetchone()==(100,)
print('Concurrent SQLite reservation: 20 requests, 10 accepted, capacity preserved.')
