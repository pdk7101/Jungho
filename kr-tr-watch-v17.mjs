// Legacy 200TR watch price, never an order or automatic BUY.
export function krTRWatch(base,qty,close=null){
 if(typeof base!=='number'||!Number.isFinite(base)||base<=0||!Number.isInteger(qty)||qty<=0)return {state:'wait',target:null,qty:null,reached:null};
 const target=Math.floor(base*.95/5)*5;
 if(target<=0)return {state:'wait',target:null,qty:null,reached:null};
 return {state:'watch',target,qty,reached:typeof close==='number'&&Number.isFinite(close)&&close>0?close<=target:null};
}
