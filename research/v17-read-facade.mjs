// Read-only facade over existing V17 interfaces. No storage, network or DOM access.
const CONTRACT=Object.freeze({
 totals:['ISA_PORTFOLIO_TOTALS','totals'],
 accounts:['ISA_ACCOUNT_SUMMARY','getTotals'],
 dividends:['ISA_ACCOUNT_SUMMARY','getDividends'],
 domesticDividends:['ISA_KR_DIVIDENDS','accountTotal']
});
export function createReadFacade(host){
 if(!host||typeof host!=='object')throw new TypeError('HOST_REQUIRED');
 const read=(name,...args)=>{
   if(!Object.hasOwn(CONTRACT,name))return {status:'UNSUPPORTED'};
   try{
    const [key,method]=CONTRACT[name],service=host[key];
    if(typeof service?.[method]!=='function')return {status:'UNAVAILABLE'};
    const value=service[method](...args);
    return value===undefined?{status:'UNAVAILABLE'}:{status:'OK',value};
   }catch{return {status:'ERROR'};}
  };
 return Object.freeze({read, snapshot(){
 const totals=read('totals');
 let accounts;
 try{
  const service=host.ISA_ACCOUNT_SUMMARY;
  if(typeof service?.getTotalsWithPortfolio==='function'){
   const value=service.getTotalsWithPortfolio(()=>{if(totals.status==='ERROR')throw Error('PORTFOLIO_ERROR');return totals.status==='OK'?totals.value:undefined;});
   accounts=value===undefined?{status:'UNAVAILABLE'}:{status:'OK',value};
  }else accounts=read('accounts');
 }catch{accounts={status:'ERROR'};}
 return {totals,accounts,dividends:read('dividends')};
}});
}
