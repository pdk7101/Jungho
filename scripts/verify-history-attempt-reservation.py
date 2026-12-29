from pathlib import Path
import sqlite3, tempfile, concurrent.futures
schema=Path('research/history-attempt-reservation.sql').read_text()
sql=Path('research/history-attempt-reservation.mjs').read_text().split('RESERVE_ATTEMPT_SQL=`')[1].split('`')[0]
with tempfile.TemporaryDirectory() as d:
    path=d+'/test.db'
    with sqlite3.connect(path) as db:
        db.executescript(schema)
        db.execute("INSERT INTO kr_history_attempt_budget_v17(window_id,max_attempts,min_interval_ms) VALUES ('2026-12-29',3,60)")
    def attempt(now,cap=3):
        with sqlite3.connect(path,timeout=10) as db:
            return db.execute(sql,(now,'2026-12-29',cap,60,cap,now)).rowcount
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        assert sum(pool.map(attempt,[1000]*16))==1
    assert attempt(1059)==0
    assert attempt(1060,4)==0
    assert attempt(1060)==1
    assert attempt(1120)==1
    assert attempt(1180)==0
    with sqlite3.connect(path) as db:
        assert db.execute('SELECT attempts,last_attempt_at FROM kr_history_attempt_budget_v17').fetchone()==(3,1120)
print('Atomic attempt reservation SQLite concurrency checks passed')
