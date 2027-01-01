// IEUM INVEST — 박정호 / AI 보조 이음.
// Release entrypoint: preserve all legacy routes and scheduled jobs verbatim.
import portfolio from './private-portfolio-sync-worker.js';
import {createProductionJournalRuntime} from './research/note-cloud/production-runtime.mjs';
const runtimes=new WeakMap();
export default {
 scheduled:portfolio.scheduled,
 fetch(request,env,ctx){
  if(new URL(request.url).pathname!=='/owner/notes')return portfolio.fetch(request,env,ctx);
  let runtime=runtimes.get(env);
  if(!runtime){runtime=createProductionJournalRuntime({env,portfolioWorker:portfolio});runtimes.set(env,runtime)}
  return runtime.handle(request);
 }
};
