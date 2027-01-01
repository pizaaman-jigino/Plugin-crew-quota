'use strict';
// Private transport for the host, not a loggable command line. The Drive
// connector issues a short-lived file reference on platforms without text
// previews. Only a verified request for this exact revision can consume it.
const {need,shape}=require('./local-data.cjs');
const {MAX_BYTES,sha}=require('./relay-format.cjs');
const closed='这份接力文件还没读完整。请核对云盘连接与版本，未自动重试。';
async function materialize(want,meta,source,read){
  need(source&&source.id===want.driveId&&meta.id===want.driveId&&
    source.file_name===want.title&&meta.title===want.title&&source.mime_type==='application/json'&&
    Number(source.file_size_bytes)===Number(meta.size)&&Number(meta.size)<=MAX_BYTES,closed);
  const ref=source.file_uri;
  need(ref&&ref.file_name===want.title&&ref.mime_type==='application/json'&&
    typeof ref.download_url==='string'&&ref.download_url.length<=8192,closed);
  const url=new URL(ref.download_url);
  need(url.protocol==='https:'&&/^[a-z0-9][a-z0-9-]*\.oaiusercontent\.com$/.test(url.hostname)&&
    !url.username&&!url.password&&!url.port&&!url.hash&&url.search.length>1&&url.pathname.length>1,closed);
  const response=await read(url,{method:'GET',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(25000)});
  need(response.ok&&response.status===200&&!response.redirected,closed);
  const advertised=response.headers.get('content-length');
  need(advertised===null||Number(advertised)===Number(meta.size),closed);
  const buffers=[];let size=0;
  for await(const chunk of response.body){
    size+=chunk.byteLength;
    need(size<=Number(meta.size)&&size<=MAX_BYTES,closed);buffers.push(chunk);
  }
  const bytes=Buffer.concat(buffers);
  need(size===Number(meta.size)&&sha(bytes)===meta.sha256_checksum,closed);
  const result=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
  bytes.fill(0);return result;
}
async function use(input,read=globalThis.fetch){
  const {command}=require('./relay.cjs');
  shape(input,['request','sources']);
  const {request:d,sources}=input;
  if(sources===undefined)return command(d);
  const withRecord=d?.action==='commit'&&['restore','bind'].includes(d.change?.op)&&!d.frame?.wires?.length;
  need((withRecord||['preview','history','resume','version','find','receipt'].includes(d?.action))&&
    d.frame&&Array.isArray(sources)&&sources.length>=1&&sources.length<=8,closed);
  const plan=command(d);
  if(plan.state!=='fetch')return plan;
  // Resolve only the references explicitly requested by the installed reader,
  // never a link in a card, a supplied arbitrary URL, or an arbitrary local file.
  need(sources.length===plan.files.length&&new Set(sources.map(x=>x.id)).size===sources.length,closed);
  const bodies=[];
  try{
    for(const item of plan.files){
      const source=sources.find(s=>s.id===item.driveId),meta=d.frame.files.find(f=>f.id===item.driveId);
      bodies.push(await materialize(item,meta,source,read));
    }
  }catch{need(false,closed);}
  return command({...d,frame:{...d.frame,wires:[...(d.frame.wires||[]),...bodies]}});
}
async function input(){
  const stdin=process.stdin;
  need(stdin.isTTY&&typeof stdin.setRawMode==='function',closed);
  stdin.setRawMode(true);stdin.setEncoding('utf8');
  try{
    const text=await new Promise((resolve,reject)=>{
      let s='';
      const stop=()=>{clearTimeout(timer);stdin.off('data',data);stdin.off('end',abort);stdin.pause();};
      const abort=()=>{stop();reject(Error());};
      function data(chunk){
        if(s.length+chunk.length>12582912||/[\x00-\x09\x0b\x0c\x0e-\x1f]/.test(chunk))return abort();
        s+=chunk;
        if(/[\r\n]/.test(s)){stop();resolve(s.trim());}
      }
      const timer=setTimeout(abort,120000);
      stdin.on('data',data);stdin.on('end',abort);
      process.stdout.write('CREW_RELAY_READY\n');
    });
    return JSON.parse(decodeURIComponent(text));
  }finally{stdin.setRawMode(false);stdin.pause();}
}
function encode(out){
  // Keep every line shorter than a Windows console row. A wrapped surface
  // can replay column 80 while scrolling and corrupt an otherwise valid reply.
  const text=encodeURIComponent(JSON.stringify(out));
  const size=Math.max(8,Math.min(54,(process.stdout.columns||80)-4));
  const parts=['CREW_RELAY_LENGTH='+text.length,'CREW_RELAY_OK='];
  for(let i=0;i<text.length;i+=size)parts.push(text.slice(i,i+size));
  return [...parts,'=CREW_RELAY_END',''].join('\n');
}
async function cli(){
  const out=await use(await input());
  process.stdout.write(encode(out));
}
module.exports={use,cli,encode,input};
