// Research-only instrument metadata. Registration is explicit; never implies verified data or trading approval.
export const requiredEvidence=Object.freeze({
 SCHD:Object.freeze(['dividendGrowth','earningsQuality','fundDiversification']),
 AGNC:Object.freeze(['bookValue','leverage','rateExposure','dividendCoverage']),
 JEPQ:Object.freeze(['nav','totalReturn','distributionQuality','techConcentration']),
 SPYM:Object.freeze(['earnings','valuation','diversification'])
});
const types=Object.freeze({
 EQUITY:Object.freeze(['earnings','cashFlow','leverage','valuation','disclosure']),
 ETF:Object.freeze(['nav','totalReturn','diversification','fundStructure']),
 REIT:Object.freeze(['assetQuality','leverage','rateExposure','distributionCoverage']),
 INCOME_FUND:Object.freeze(['nav','totalReturn','distributionQuality','fundStructure'])
});
export function resolveResearchInstrument({symbol,instrument}={}){
 if(typeof symbol!=='string'||symbol==='CONY')return null;
 if(instrument===undefined&&Object.hasOwn(requiredEvidence,symbol))return {id:'US:'+symbol,symbol,market:'US',currency:'USD',requiredEvidence:requiredEvidence[symbol]};
 if(!instrument||instrument.registered!==true||instrument.symbol!==symbol||!Object.hasOwn(types,instrument.assetType))return null;
 const {market,currency,assetType}=instrument;
 if(market==='US'?(currency!=='USD'||! /^[A-Z][A-Z0-9.-]{0,14}$/.test(symbol)):market==='KR'?(currency!=='KRW'||! /^[A-Z0-9]{6}$/.test(symbol)):true)return null;
 const keys=market==='US'&&Object.hasOwn(requiredEvidence,symbol)?requiredEvidence[symbol]:types[assetType];
 return {id:market+':'+symbol,symbol,market,currency,assetType,requiredEvidence:keys};
}
