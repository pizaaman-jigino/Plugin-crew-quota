'use strict';
const {requireValue:need}=require('./routing.cjs');
const own=(o,k)=>Object.hasOwn(o,k);
const normalize=s=>s.normalize('NFKC').replace(/[\u200B-\u200F\uFEFF]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
function fields(obj){
  if(typeof obj==='string')return [obj];
  return obj&&typeof obj==='object'?Object.values(obj).flatMap(fields):[];
}
// A separate payload is a restriction, never a routing signal or new grant.
// Task, shared instructions and verified excerpts remain common. No raw text
// is returned by a preview, or stored in a project journal.
function packets(input,plan,data,brief,providers){
  const single=own(input,'dshMaterial'),split=own(input,'dshBatches');
  if(!single&&!split)return [];
  need(!input.work&&!(single&&split)&&input.workload!=='normal',
    '专用材料、分批和分文件交付请分别使用。 / Use one payload mode. File work must stay separate.');
  need(plan.metered&&plan.selected.includes('dsh')&&plan.workload,
    '本次批量任务未选择获准的 DSH。专用材料未发送。 / Select and authorize DSH for this bulk task first.');
  need(single||Array.isArray(input.dshBatches)&&input.dshBatches.length>=2,
    '分批至少需要两组不同材料。单份请用 dshMaterial。 / Supply two or more batches or use dshMaterial for one.');
  const seen=new Set(),shared=JSON.parse(data),parts=single?[input.dshMaterial]:input.dshBatches;
  const common=fields(shared).map(normalize);
  const lines=new Set(fields(shared).flatMap(s=>s.split(/\r?\n/)).map(normalize));
  const result=[];
  for(const part of parts){
    need(typeof part==='string'&&!!part.trim());
    const key=normalize(part);
    need(!!key&&!seen.has(key),'批次内容为空或重复。 / Empty or duplicate batch. Nothing sent.');
    seen.add(key);
    // Also catch an accidental copy in a common field. Avoid interpreting
    // short labels such as "A" inside another word as a copied data row.
    need(!lines.has(key)&&!common.some(s=>key.length>=6&&s.includes(key))&&
      !part.split(/\r?\n/).map(normalize).some(row=>row.length>=6&&common.some(s=>s.includes(row))),
      '专用材料在共享内容中重复。请把原始条目仅放在 DSH 专用字段。 / Remove duplicate DSH rows from the shared brief.');
    brief({task:shared.task,context:shared.context+'\n'+part,allowPaid:input.allowPaid},providers);
    const packet=JSON.stringify({...shared,batch:part.trim()});
    need(packet.length<=12000,'请把每批材料整理成较短的脱敏摘要。 / Shorten each sanitized batch.');
    result.push(packet);
  }
  return result;
}
function forMember(id,part,shared,batches){
  if(id!=='dsh'||!batches.length)return shared;
  const packet=batches[part-1];
  need(Number.isSafeInteger(part)&&part>0&&typeof packet==='string');
  return packet;
}
module.exports={packets,forMember};
