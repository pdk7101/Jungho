export function d1Reservation(db){
 return async function reserve(windowId,n){
  if(typeof windowId!=='string'||!windowId.trim()||windowId.length>128||!Number.isSafeInteger(n)||n<1||n>100||typeof db?.prepare!=='function')return false;
  const result=await db.prepare('UPDATE kr_supplement_reservation_v17 SET reserved=reserved+? WHERE window_id=? AND ?>0 AND ?<=capacity-reserved').bind(n,windowId,n,n).run();
  return result?.success===true&&result.meta?.changes===1;
 };
}
