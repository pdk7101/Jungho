import {extractKRXFields} from './history-krx-fields.mjs';
export function adaptKRX({row,symbol,date}={}){
 const fail=reason=>({status:'WAIT',reason,adjustmentVerified:false});
 if(!row||! /^[0-9A-Z]{6}$/.test(symbol??'')||!/^\d{8}$/.test(date??''))return fail('IDENTITY');
 const codes=[row.ISU_SRT_CD,row.ISU_CD,row.ISU_SHORT_CD,row.SRT_CD].map(v=>String(v??'').trim().toUpperCase().replace(/^A(?=[0-9A-Z]{6}$)/,'')).filter(v=>/^[0-9A-Z]{6}$/.test(v));
 if(!codes.includes(symbol)||codes.some(v=>v!==symbol))return fail('IDENTITY');
 if(String(row.BAS_DD??'').replace(/-/g,'')!==date)return fail('DATE');
 return extractKRXFields({row:{...row,ISU_CD:symbol,BAS_DD:date},symbol,date});
}
