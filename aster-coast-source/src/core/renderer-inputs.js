// Start independent renderer inputs together but expose none until every
// required job has settled. A rejection never leaves an OSM decode or bitmap
// racing a subsequent boot; cleanup owns only unpublished resources.
export async function prepareRendererInputs({rows,visual,assets,coast,materials}){
 const jobs=[rows,visual,assets,coast,materials].map(start=>Promise.resolve().then(start));
 const results=await Promise.allSettled(jobs);
 const failed=results.find(r=>r.status==='rejected');
 if(failed){
  const cleanup=[];
  for(const result of results){if(result.status==='fulfilled'&&result.value?.discard)cleanup.push(Promise.resolve().then(result.value.discard));}
  await Promise.allSettled(cleanup);throw failed.reason;
 }
 return results.map(r=>r.value);
}
