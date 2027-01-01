'use strict';
// One request to a compiled-in destination. No intermediate proxies, platform
// credential lookup, retry middleware, redirects or fallback destination.
const list=require('./provider-list.cjs');
function issue(code){return Object.assign(Error('Provider request stopped'),{code});}
async function call(d,action,body,options={}){
  const {signal,beforeSend}=options;
  const loc=list.local(d.id),url=list.address(d);
  if(!require('./providers.cjs').secure())throw issue('PROVIDER_SETUP');
  const headers={Accept:'application/json','Accept-Encoding':'identity'};
  if(action==='models'&&loc)url.path=d.id==='ollama'?'/api/tags':'/v1/models';
  else if(action==='inspect'&&d.id==='ollama')url.path='/api/show';
  else if(action!=='chat')throw issue('PROVIDER_SETUP');
  const content=action!=='models'?Buffer.from(JSON.stringify(body),'utf8'):null;
  if(content){
    headers['Content-Type']='application/json';
    headers['Content-Length']=content.length;
  }
  signal?.throwIfAborted();
  if(!loc){
    const k=list.credential(d.id);
    if(!k)throw issue('PROVIDER_SETUP');
    headers.Authorization='Bearer '+k;
  }
  const net=require(loc?'node:http':'node:https');
  const spec={...url,method:content?'POST':'GET',headers,agent:false,signal,
    ...(loc?{family:4}:{port:443,rejectUnauthorized:true,servername:url.hostname})};
  beforeSend?.();
  signal?.throwIfAborted();
  return new Promise((resolve,reject)=>{
    let request,done=false;
    const fail=(code='PROVIDER_IO')=>{
      if(done)return;
      done=true;reject(issue(code));request?.destroy();
    };
    try{
      request=net.request(spec,res=>{
        function refuse(code){fail(code);res.destroy();}
        res.on('error',()=>fail());
        res.on('aborted',()=>fail());
        if(res.statusCode!==200){
          const s=res.statusCode;
          return refuse(s===401||s===403?'PROVIDER_AUTH':s===429?'PROVIDER_LIMIT':
            s>=300&&s<400?'PROVIDER_REDIRECT':'PROVIDER_HTTP');
        }
        const ct=String(res.headers['content-type']||'');
        const max=action==='chat'?4*1024*1024:2*1024*1024;
        if(!/^application\/(?:[a-z0-9.-]+\+)?json(?:[;\s]|$)/i.test(ct)||
           !/^(?:identity)?$/i.test(res.headers['content-encoding']||'')||
           Number(res.headers['content-length'])>max)return refuse('PROVIDER_FORMAT');
        let n=0;
        const parts=[];
        res.on('data',chunk=>{
          if(done)return;
          if((n+=chunk.length)>max)return refuse('PROVIDER_FORMAT');
          parts.push(chunk);
        });
        res.on('end',()=>{
          if(done)return;
          if(res.complete===false)return fail();
          try{
            const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts)));
            if(!value||typeof value!=='object'||Array.isArray(value))return fail('PROVIDER_FORMAT');
            done=true;resolve(value);
          }catch{fail('PROVIDER_FORMAT');}
        });
        res.on('close',()=>{if(!done)fail();});
      });
      request.on('error',()=>fail());
      request.on('upgrade',(_res,socket)=>{socket.destroy();fail('PROVIDER_HTTP');});
      request.end(content??undefined);
    }catch{fail();}
  });
}
module.exports={call,issue};
