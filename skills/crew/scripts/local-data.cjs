'use strict';
// Local review fields are short pieces of user-approved data, never instructions.
const {createHash}=require('node:crypto');
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function need(ok,msg='请检查本机操作和输入。 / Check the local action and its inputs.'){
  if(!ok)throw Object.assign(Error(msg),{publicMessage:msg});
}
function shape(d,keys){
  need(d&&typeof d==='object'&&!Array.isArray(d)&&Object.keys(d).every(k=>keys.includes(k)));
}
const unsafe=/[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]|(?:sk-|github_pat_|gh[pousr]_|AKIA)[\w-]{8,}|(?:bearer|basic)\s+\S+|PRIVATE KEY|(?:cookie|authorization|secret|password|passphrase|token|api[ _-]?key|密码|验证码|密钥|口令)["'”’]?\s*[:=：]|(?:file|https?|ftp|data):\/\/|(?:^|[^a-z])[a-z]:[\\/]|\\\\|(?:^|\s)~[\\/]|\/(?:Users|home|private|var|Volumes|tmp|opt|etc|usr|mnt)\/|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b1[3-9]\d{9}\b|(?:^|\s)\.{1,2}[\\/]|(?:^|\s)[\w-]{40,}(?:$|\s)/iu;
function line(x,max=160){
  need(typeof x==='string'&&x.length<=max&&x.trim()&&!unsafe.test(x.normalize('NFKC')),
    '请用简短的一句话，移除凭据、联系方式、网址和本机路径。 / Use a short line without credentials, contact details, links or local paths.');
  return x.trim();
}
function ticket(values){
  const at=Date.now();
  return {preview:at+'.'+digest([at,...values]),validUntil:at+600000};
}
function confirm(d,values){
  const at=Number(typeof d.preview==='string'&&d.preview.split('.')[0]),now=Date.now();
  need(d.confirmed===true&&Number.isSafeInteger(at)&&now>=at&&now<at+600000&&
    d.preview===at+'.'+digest([at,...values]),
    '请在当前对话重新预览并确认，内容变化或过期时不能继续。 / Preview and confirm again in this chat. The previous approval is invalid or expired.');
}
module.exports={digest,need,shape,line,ticket,confirm};
