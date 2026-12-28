// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
import {historyCalendar} from './history-calendar.mjs';
import {planHistoryGaps} from './history-gap-plan.mjs';
export function prepareHistory({market,calendar,expected,instruments,maxTasks,inventoryVerified,inventorySource}={}){
 const fail=reason=>({status:'WAIT',reason,tasks:[],providerCalls:0,orders:[]});
 if(inventoryVerified!==true||typeof inventorySource!=='string'||!inventorySource.trim())return fail('INVENTORY_SOURCE');
 const dates=historyCalendar({calendar,expected});
 if(dates.status!=='CALENDAR_READY')return fail(dates.reason);
 const plan=planHistoryGaps({market,sessions:dates.sessions,expected,calendarVerified:true,instruments,maxTasks});
 if(plan.status!=='PLAN_READY')return fail(plan.reason);
 return {...plan,calendarSource:dates.source,inventorySource,expected,executionAuthorized:false};
}
