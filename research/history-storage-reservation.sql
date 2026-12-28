CREATE TABLE IF NOT EXISTS kr_supplement_reservation_v17 (
 window_id TEXT PRIMARY KEY,
 capacity INTEGER NOT NULL CHECK(typeof(capacity)='integer' AND capacity>=0),
 reserved INTEGER NOT NULL DEFAULT 0 CHECK(typeof(reserved)='integer' AND reserved>=0 AND reserved<=capacity)
);
-- Capacity must be provisioned from independently verified quota evidence.
-- Reserve before attempting writes; never refund uncertain outcomes.
-- UPDATE kr_supplement_reservation_v17 SET reserved=reserved+? WHERE window_id=? AND ?>0 AND ?<=capacity-reserved;
