'use strict';
// A host-supplied control, never inferred from the body, files or an advisor.
// 'medium' changes the level alone. 'adaptive' restores the former routing and tiers.
const modes=Object.freeze(['creative','medium','adaptive']);
function choice(input,profile){
  const once=Object.hasOwn(input,'geminiMode');
  const mode=once?input.geminiMode:(profile?.assignment?.geminiMode??'creative');
  if(!modes.includes(mode)){
    const publicMessage='请核对 Gemini 分工。 / Choose a valid Gemini mode.';
    throw Object.assign(Error(publicMessage),{publicMessage});
  }
  return {mode,source:once?'once':(profile?.assignment?.geminiSource||'default')};
}
function tier(mode,effort){
  if(!modes.includes(mode)||!['standard','high','deep'].includes(effort))throw Error('Invalid model setting');
  return mode==='adaptive'?effort:'standard';
}
// Use the requested action, not the topic of existing records or the shared context.
const generate=/头脑风暴|脑暴|发散|灵感|点子|类比|构思|续写|创作|取名|起名|命名建议|(?:想|给|列|提|出|想出|提供|设计|写|拟).{0,14}(?:创意|方向|新玩法|新故事|新剧情|新设定|灵感|备选|不同思路|访谈问题|替代方案|名字|标题|口号)|\b(?:brainstorm(?:ing)?|ideat(?:e|ion)|divergent thinking|creative ideas?|analogies|alternative concepts?|suggest names?|generate ideas?)\b/iu;
const professional=/深度(?:思考|推理|分析|复核)|复杂(?:论证|推理|复核|推演)|严[密谨]推理|审计|复核|审[核查]|核验|查错|可行性分析|验证|一致性|根因|算出|成本核算|排查|调试|修复|重构|部署|实现|写代码|技术评估|逻辑推演|\b(?:deep (?:reasoning|analysis|review)|complex (?:analysis|reasoning|review)|audit|review|verify|evaluate|debug|implement|architecture|root cause|proof|calculate)\b/iu;
const without=/(?:不需要|不必|不用|无需|不要|别|禁止|暂不|不做)(?:任何|额外|再|另行|进行|做)?(?:头脑风暴|创意|发散|脑暴|想点子|构思|创作)|\b(?:no|without|skip|do not|don't)\s+(?:brainstorm(?:ing)?|creative ideas?|ideation)\b/iu;
function intent(input,domain,detected,evidence){
  const text=require('./dsh-work.cjs').actions(input).replaceAll(new RegExp(without.source,'giu'),' ');
  const deep=professional.test(text)||detected.verify||detected.needsSources||!!evidence.required||!!evidence.count||
    ['code','numbers','review','research'].includes(domain);
  const ideas=generate.test(text)||domain==='ideas'&&!deep&&(!without.test(input.task)||input.domain==='ideas');
  return {ideas,deep};
}
function describe(plan,rule){
  if(!plan.selected.includes('agy'))return {...plan,gemini:{...rule,role:'off'}};
  const effort=tier(rule.mode,plan.effort);
  const model=require('./agy.cjs').modelFor(effort,plan.shortText);
  const role=plan.duties?.review.includes('agy')?'review':
    plan.shortText?'short-text':plan.ideasOnly?'ideas':'assigned';
  const profile=plan.shortText?'short-text':role==='ideas'?'creative':'standard';
  return {...plan,modelChoice:model,gemini:{...rule,role,effort,model,profile}};
}
module.exports={modes,choice,tier,intent,describe};
