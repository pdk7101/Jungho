import {evaluateKRClose} from './kr-close-entry-v17.mjs';
import {krPairQuantities} from './kr-pair-engine-v17.mjs';
// Next-session review, not an order. Unknown SOL blocks REIT increases.
export function krLinkedClosePlan({robot,space,sol,reitReady=false}={}){
 const rows={robot:evaluateKRClose(robot),space:evaluateKRClose(space),sol:evaluateKRClose(sol)};
 const pair=krPairQuantities({robot:rows.robot.type,space:rows.space.type},{state:rows.sol.type,reason:rows.sol.reason});
 if(!pair.known)rows.sol={type:'wait',qty:0,reason:'로봇·우주 판단 확인 대기'};
 else if(!pair.solNeeded)rows.sol={type:'stop',qty:0,reason:'대체매수 미발동'};
 rows.reit=!reitReady||!pair.known||(pair.solNeeded&&pair.solQty===null)?{type:'wait',qty:0,reason:'리츠 종가 또는 연동 조건 확인 대기 · 기본 1주 계획 별도 유지'}:{type:'buy',qty:pair.reitQty,reason:'기존 연동 적립 수량 검토'};
 return {rows,pair};
}
