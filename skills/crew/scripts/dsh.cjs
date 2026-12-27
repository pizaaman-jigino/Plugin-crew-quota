'use strict';
const https=require('node:https');
const host=require('./host.cjs');
const {capture}=require('./meter.cjs');
function available(){return /^[\x21-\x7e]{16,512}$/.test(process.env.CREW_DEEPSEEK_API_KEY||'')&&!process.env.NODE_DEBUG&&!process.env.NODE_DEBUG_NATIVE;}
function reasoningFor(effort='standard'){
  if(effort==='standard')return 'low';
  if(effort==='high')return 'high';
  if(effort==='deep')return 'max';
  throw Error();
}
function request(payload,signal){
  if(!available()||signal?.aborted)throw Error();
  const body=payload?JSON.stringify(payload):null;
  const opts={protocol:'https:',hostname:'api.deepseek.com',port:443,agent:false,
    method:body?'POST':'GET',path:body?'/chat/completions':'/user/balance',signal,
    rejectUnauthorized:true,headers:{Authorization:'Bearer '+process.env.CREW_DEEPSEEK_API_KEY,
      Accept:'application/json',...(body?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)}:{})}};
  return new Promise((resolve,reject)=>{
    const fail=()=>reject(Error('无法完成 DeepSeek 请求。'));
    const req=https.request(opts,res=>{
      res.on('error',fail);res.on('aborted',fail);
      if(res.statusCode!==200){res.destroy();fail();return;}
      let chunks=[],size=0;
      res.on('data',part=>{
        size+=part.length;
        if(size>16*1024*1024){res.destroy();fail();return;}
        chunks.push(part);
      });
      res.once('end',()=>{try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch{fail();}});
    });
    req.once('error',fail);
    req.end(body);
  });
}
async function quota(){
  const r=await request(null,AbortSignal.timeout(15000));
  return {available:r.is_available,balances:r.balance_infos.map(x=>({currency:x.currency,amount:x.total_balance}))};
}
async function ask(prompt,{signal,effort,paid}={}){
  host.guard('dsh');
  if(paid!==true||typeof prompt!=='string'||!prompt.trim())throw Error();
  const record=capture('dsh');
  const r=await request({model:'deepseek-flash',stream:false,thinking:{type:'enabled'},
    reasoning_effort:reasoningFor(effort),messages:[{role:'user',content:prompt}]},signal);
  record(r.usage);
  const c=r.choices?.[0];
  if(c?.finish_reason==='length')throw Object.assign(Error(),{code:'DSH_OUTPUT_LIMIT'});
  if(c?.finish_reason!=='stop'||c.message?.tool_calls?.length||typeof c.message?.content!=='string'||!c.message.content.trim())throw Error();
  return c.message.content;
}
module.exports={available,quota,ask,reasoningFor};
