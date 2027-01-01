'use strict';
// Text can request a discussion. It cannot authorize a paid call or change
// which services are enabled. The host must supply any approvals separately.
const localOnly=/(?:不要|不用|不许|不准|禁止|勿|别|无需|暂不|不|停止)(?:再|去|让|使用|调用|开启|开)?(?:外发|发送|请求|联网|找助手|协作|派工|共享|调用(?:模型|助手|顾问))|(?:仅|只)(?:限|用|在)?(?:本地|本机|你自己|当前窗口|自己处理|预览)|离线(?:处理|完成|测试|模式)|(?:本地|本机)(?:处理|完成|执行|即可)|\b(?:locally only|local only|offline|no (?:calls?|network|sharing)|preview only|do not (?:send|dispatch|share))\b/iu;
const namedLimit=/(?:只|仅|别|不许|禁止|不要|限定|最多|请勿)(?:再|能|找|让|邀请|喊|用|问|叫|请|派|调用|咨询|动用|麻烦|交给|使用|需要|保留|有|发|可|准|限){0,3}(?:(?:一|两|二|1|2)(?:个|人|位|次)|gemini|agy|codex|claude|dsh|deepseek|gpt|ds|你(?!们|的)|我(?!的)|小组|其他助手)|(?:停用|禁用|排除|跳过|不用|不要)(?:再|使用|请|找|让|调用)?(?:gemini|claude|deepseek|dsh|agy|ds|gpt|codex)|\b(?:skip|only (?:one|two|ask|use)|exclude|without) (?:an? )?(?:advisor|model|call|gemini|claude|codex|deepseek|dsh|agy)\b/iu;
const noCharge=/订阅(?:版)?(?:即可|就好|就行|模式|优先)|(?:只|仅)(?:用|限|走|要|使用|请|能|允许|可用|已有|现有|开通的|我的|免费){0,5}订阅|免费|不花|省钱|不扣|零费|零花费|不付|不计费|不收|(?:不要|不能|不用|不许|不想|别|免|不准|禁止|不允许|无需|不|避免|取消|停用|关掉|不再)(?:再|用|走|发生|额外|有|产生|使用|开启|调用|任何){0,5}(?:费用|消费|付费|按量|收费|花钱|扣款|扣费|付钱|计费|花费|消耗余额|调用付费接口)|付费前|先问我|先确认|等我同意|\b(?:subscriptions?[- ]only|only use subscriptions?|free only|no (?:paid|payments?|costs?|charges?|billing)|do not (?:charge|spend)|without (?:cost|payment|billing))\b/iu;
const normalize=s=>s.normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'').trim();
// Distinguish a request for opinions from the instructions being edited.
// A quoted phrase, an old discussion, or a shared attachment never opts in.
const quoted=/“[^”]*”|「[^」]*」|『[^』]*』|"[^"]*"|‘[^’]*’|(?<![a-zA-Z])'[^']*'(?![a-zA-Z])|\x60[^\x60]*\x60/g;
const decline=/(?:不必|不是|不想|不许|不准|请勿|禁止|不|无需|不要|不用|别|停止|不再|不想|取消|先不|暂不|跳过|结束|不用再|不需要|免去|省掉|拒绝)(?:再|叫|找|喊|邀请|请|帮忙|四位|大家|各位|所有人|一起|全员|继续|集体|各自|去|给|征求|开会|来|你们|多|任何|进行|让|听|的|都){0,7}(?:讨论|商量|交流|发言|脑暴|头脑风暴|意见|建议|参与|出主意|开会)|(?:讨论|商量)(?:到此为止|结束|完了|过了|好了|好了就)|\b(?:no|skip|stop|without|do not|don't)\s+(?:a |the |more )?(?:discussion|discuss|debate|brainstorming)\b/iu;
const carryOut=/^(?:好[的嘞滴啊]?[，,。]?)?(?:就|先|请|帮我|那|现在|大家|直接|按照|接着|继续|麻烦){0,6}(?:按(?:照)?(?:这个|上面|各位|大伙|刚才|刚刚|之前|你们|你|讨论|前面|方案|建议|原|上次|大家)|执行|实施|开始做|开工|动手|各司其职|分头干|采纳|落实|照做|照着|继续做|改成|修复|改好|提交|保存|生成文件|直接改|直接做|直接写)|(?:按|照|采纳|就用).{0,12}(?:意见|建议|想法|结果).{0,10}(?:做|改|办|执行|调整|写|修|落地|开工)|(?:按|照).{0,12}(?:讨论|商量|定好|敲定).{0,12}(?:做|改|办|执行|调整|写|修|落地|开工)|(?:把|将).{0,26}(?:讨论(?:记录|纪要|结果|内容|稿)|意见|建议).{0,10}(?:整理|去重|归档|导出|翻译|改成|写入|保存|复制)|\b(?:implement|apply|execute|follow)\s+(?:our |the |that |your |this )?(?:earlier |previous )?(?:discussion|decision|plan|suggestion|proposal)/iu;
// Match an invitation to people. “每个页面的意见” and “给大家做个建议箱” are objects.
const people=/(?:大家|各位|你们|各自|每个(?:人|助手|模型)?|每[位人](?:助手|模型)?|每一位|全员|大伙|全体|伙计们|各个助手|四(?:个人|位|人)|[三四]个(?:助手|模型)|咱们|一人|让他们|咱们几个)/u;
const invitation=/(?:来|一起|也|帮忙|帮我|帮|先|再|就|都|各|给我|试试|能不能|能否|可以|请|从自己的角度|分别|各自|独立|一个个|简单|自由|共同|再来|一人|每人|各位|几个|一下|开会|们){0,6}/u;
const opinions=/(?:各抒己见|抒发|发表|讨论|商量|聊聊|聊一聊|探讨|交流|想想|建言|拿主意|发言|出[点个出]?(?:主意|点子)|怎么看|有[没有什么哪些]*(?:想法|意见|建议|看法)|觉得|认为|怎么想|说说|各说|给.{0,8}(?:思路|意见|建议|观点|看法|方案)|提.{0,6}(?:意见|建议|看法|方案)|评评|参谋|脑暴|头脑风暴|说一句|集思广益)/u;
const group=new RegExp(people.source+invitation.source+opinions.source,'u');
const invite=/(?:听取|听听|听到|说说|征求|听一下|想听|请教).{0,9}(?:你们|大伙|大家|各位|每个人|各自|四位).{0,8}(?:见解|想法|意见|建议|看法|观点)|各说各的|\b(?:everyone|each of you|all of you|whole team|all four)\b.{0,50}\b(?:ideas?|opinions?|suggestions?|views?|discuss|thoughts?|think|weigh in|advice)\b/iu;
const reference=/(?:解释一下|请问.{0,6}怎么|演示|找出|找一下|回放|转发|提醒|通知|安排|预约|模拟|举例|举个例子|引用|复述|转述|翻译|记录|回忆|回顾|汇总|归档|统计|总结|收集|整理|提取|概括|解读|打印|列出|分析一下这句话|检查这句话|改写|写一篇|写一句|写一段|编辑|发送|发给|保存|改成|复制|替换|写上|命名|设为|读出|显示|标题|标语).{0,30}(?:大家|各位|一起|讨论|你们|每位|每个人|四位|各自)|(?:讨论|商量|各位怎么看|给.{0,3}建议)(?:一下)?(?:这句话|这几个字|这句|四个字|这个词|这个指令|这行字|的文章|的例句|过的|出来的|的(?:结论|方案|建议|内容|结果)|的记录|纪要|记录|文档|结果|稿)|(?:上次|之前|以前|刚才|昨天|已经|刚刚|说过|刚提到).{0,8}(?:大家|各位|你们|一起).{0,8}(?:讨论|商量|提的|说过)/u;
const talk=/^(?:(?:那|好|来|先|我们|咱们|想|麻烦|请|帮我|可以|能不能|能否|一起|来个|再次|继续|简单|再|都|就|不如|开个|大家)[，,。！!]*){0,7}(?:集思广益|群策群力)|(?:一起|共同|集体)(?:来|先|再)?(?:讨论|商量|探讨|脑暴|集思广益)|(?:征求|给我|提一提|给点|给出).{0,5}(?:各自|不同角度|每人|大家).{0,6}(?:看法|意见|想法|建议)|(?:大家|四位|你们|各位)(?:呢|怎么说|的观点呢)|\b(?:let['’]s discuss|brainstorm together|discuss (?:it |this )?(?:together|as a team)|what do you all think)\b/iu;
const reported=/(?:把|将)(?:大家|你们|各位|四位|每个人).{0,30}(?:整理|归档|改|写|做|修|保留|删除|换|分享|发给|复制|列出)|(?:我要|我想|帮我|请你)?给(?:大家|每个人|你们|各位)(?:提|给|发|写)|(?:同学们|别人|他们|他|她|老师|群里|有人|文档中?|原文里?)(?:说|写|觉得|提到|问)(?:的是|了|过|要)?[,：:，]?(?:大家|各位|一起|你们)|(?:讨论|商量).{0,16}(?:怎么说的|什么意思|如何触发|怎么触发|这条命令|这个指令|这话|啥意思|要收费吗|有啥用|怎么用)|\b(?:translate|summarize|quote|rewrite|replace|explain)\b.{0,26}\b(?:discuss|everyone|all of you)\b/iu;
const resume=/^(?:好[的滴]?[，,。]?)?(?:再|就)?(?:按|沿着|基于|根据)(?:照)?(?:上面|这个|之前|刚才|刚刚|大家|你们).{0,10}(?:方向|建议|想法|思路|方案|意见)[，,。](?:请|再|让)?(?:大家|各位|你们|四位)(?:再|来|一起|继续|都){0,4}(?:讨论|说说|商量|出主意|聊聊)/u;
function isDiscussion(input){
  if(input.discussion===false)return false;
  const task=normalize(input.task).replace(quoted,' ').trim();
  const text=task.replace(/\s+/g,'');
  if(!text||decline.test(text)||decline.test(task)||reference.test(text)||reported.test(text)||reported.test(task))return false;
  if((carryOut.test(text)||carryOut.test(task))&&!resume.test(text))return false;
  if(/(?:原文|句子|示例|翻译|改写|润色|引用|复述|文案|改成|写成|标题|字符串|输入内容|提示词)[:：]/.test(text)&&input.discussion!==true)
    return /讨论|商量|意见|怎么看|建议/.test(text.split(/[:：]/)[0])&&group.test(text.split(/[:：]/)[0]);
  if(/^(?:请|帮我|把|将|请把|请帮我)*(?:翻译|改写|缩写|复述|写一句|润色|改错|缩短|提取|解释一下这句话|分析这句话|复制|要把|把这句)/.test(text))return false;
  return input.discussion===true||group.test(text)||talk.test(text)||invite.test(text)||invite.test(task)||talk.test(task);
}
// A model name followed by “休息” is an exclusion, not an invitation.
const sitOut=/(?:本次|这轮|这回|这次|暂时|先|今天|就|请|可以|不用){0,4}(?:不来|休息|不用来|不用参加|不参加|不讨论|不出席|不用参与|不参与|别来|别参加|别参与|除外|旁听|跳过|不发言|不必参加|不要参加|不要参与|别发言|先歇|歇一歇|歇着)/iu;
const withoutAdvisor=/(?:不带上?|别带上?|勿请|别叫|不请|除去|除了|除开|不让|不叫|不要叫|绕过|不要用|别用|不找|暂不邀请|无需叫|不邀请|少叫|免去|不用叫|不喊|不用请|不用邀请|先别请|不要请|不要邀请|不要找|不允许|不希望|不想让|拒绝|避开|请勿联系|不安排)(?:再|继续|叫|请|用|让|邀请|找|联系|咨询|使用|调用|包括|带上|和|给){0,3}[@$]?/iu;
const absent=id=>new RegExp('(?:'+withoutAdvisor.source+'(?:'+id+')|(?:'+id+')'+sitOut.source+')','iu');
const noDsh=absent('dsh|deepseek|ds|深度求索|深度求索助手');
const limited=absent('gemini|claude|codex|gpt|agy|antigravity|其他助手|其他人');
function check(input){
  const all=normalize(input.task)+'\n'+normalize(input.context||'');
  const compact=all.replace(/\s+/g,'');
  const {need}=require('./local-data.cjs');
  need(!localOnly.test(compact)&&!localOnly.test(all),'请留在本机处理，未派工。 / Local work only.');
  need(!limited.test(compact)&&!namedLimit.test(compact)&&!namedLimit.test(all)&&!noDsh.test(compact),
    '请把参加名单放在成员栏，重新预览。 / Use an explicit participant list and preview it.');
  if(noCharge.test(compact)||noCharge.test(all))
    need(input.allowPaid!==true&&!input.paidProviders?.length,'不计费要求与付费参数冲突。 / Paid access conflicts with this request.');
}
function roles(id){
  return ({
    agy:'这轮只讨论。用聊天口吻提出你自己的创意、替代思路或新角度，并简短说说好处。先不执行。',
    claude:'这轮只讨论。结合代码实现、界面和美感，提出你自己的具体建议和理由。非技术题关注结构和表达。先不动手。',
    dsh:'这轮只讨论。独立核对条件、数字和遗漏，给出你自己的具体建议和依据。没有数字就关注逻辑和风险，不凑问题。不要假定看过其他答复。'
  })[id];
}
module.exports={isDiscussion,check,roles};
