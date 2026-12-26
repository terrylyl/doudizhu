// node --test strategy.test.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const html = require('node:fs').readFileSync(__dirname+'/index.html','utf8');
const script = html.split('<script>')[1].split('</script>')[0];
new Function(script);
function section(from,to){
  const start=script.indexOf(from), end=script.indexOf(to,start);
  assert.ok(start>=0 && end>start);
  return script.slice(start,end);
}
const {rankedHints,groupHand,AI,canBeat,hintMessage,smoothSelection,legalReplies,remainingRanks,risksFor,reviewFrames} = new Function(
  section('const RANK_LABEL','function createDeck') + section('const suitOrder','function estimateHandStrength') +
  'const handTypeName=c=>detectHandType(c).type;const CONFIG={aiDifficulty:"medium"};function personaOf(){return {passRate:0,bombReluctance:0}};' +
  section('const AI =','/* =========================') +
  'return {rankedHints,groupHand,AI,canBeat,hintMessage,smoothSelection,legalReplies,remainingRanks,risksFor,reviewFrames}')();
const ranks='3456789TJQKA2xy';
const cards=s=>Array.from(s,(r,id)=>({id,rank:ranks.indexOf(r)+3,suit:'C'}));
const label=cs=>cs.map(c=>ranks[c.rank-3]).sort().join('');
const first=(hand,table='')=>label(rankedHints(cards(hand),cards(table))[0]);
test('不拆开局对子，有三带对可压时保留王炸，残局直接走完',()=>{
  assert.notEqual(first('xyKKQJJJT99966544433'),'3');
  assert.equal(first('xyKKQJJJT999665','88855'),'66999');
  assert.equal(first('JJJKK'),'JJJKK');
  assert.equal(first('xyJJJKK','K'),'xy');
});
test('提示去重、合法，理牌保留全部原始牌',()=>{
  for(const s of ['34567899TTJJQQKKAAxy','3334445566778999','3333456789TJQKA2xy','33344455566677788899']){
    const hand=cards(s), groups=groupHand(hand);
    assert.deepEqual(groups.flat().map(c=>c.id).sort(),hand.map(c=>c.id).sort());
    assert.ok(groups.every(g=>canBeat(null,g)));
    const options=rankedHints(hand,null);
    assert.equal(new Set(options.map(label)).size,options.length);
    assert.ok(options.every(c=>canBeat(null,c)));
  }
});
test('农民让队友、给下家送对、拦报单、能赢就走',()=>{
  const play=(h,t,owner,lord,mate)=>AI.choosePlay(cards(h),cards(t),1,{
    landlordId:0,lastOwner:owner,players:[lord,h.length,mate].map(length=>({hand:{length}}))
  });
  assert.equal(play('88855K','77733',2,10,4),null);
  assert.equal(label(play('3344A','',null,5,2)),'33');
  assert.equal(label(play('49K','3',0,1,6)),'K');
  assert.equal(label(play('88855','77733',2,10,4)),'55888');
});
test('顺子、连对和飞机主体不能带2，四带二不能压单牌',()=>{
  for(const s of ['JQKA2','KKAA22','AAA222','3334445678','33334567']) assert.equal(canBeat(null,cards(s)),false,s);
  assert.equal(canBeat(cards('A'),cards('333345')),false);
  assert.equal(canBeat(null,cards('TJQKA')),true);
});
test('本局跟单会拆顺子时提醒，最后一张J能压6时提示获胜',()=>{
  const hand=cards('TJQKA');
  const opts=rankedHints(hand,cards('J'));
  assert.match(hintMessage(hand,opts[0],0,opts.length),/可考虑不出/);
  assert.match(hintMessage(cards('J'),rankedHints(cards('J'),cards('6'))[0],0,1),/出完即胜/);
});
test('滑选去掉重复点数，保留合法连对和飞机，四带二可跟',()=>{
  assert.equal(label(smoothSelection(cards('344567'),null)),'34567');
  for(const s of ['334455','33344456']) assert.equal(label(smoothSelection(cards(s),null)),s);
  assert.ok(legalReplies(cards('444456789'),cards('333345')).some(c=>c.length===6));
  assert.deepEqual(legalReplies(cards('3456'),cards('A')),[]);
});
test('记牌排除手牌和已出的王、2，推演只读对手张数',()=>{
  const h=cards('3A');
  const played=['BJ','SJ','15H','15S','15C','15D'];
  const left=remainingRanks(h,played);
  assert.deepEqual(left.slice(14),[3,0,0,0]);
  assert.equal(risksFor(cards('A'),left,[2,3]).length,0);
  const secret=new Proxy({length:3},{get(t,k){assert.equal(k,'length');return t.length}});
  const move=AI.choosePlay(h,null,0,{players:[{hand:h},{hand:secret},{hand:secret}],landlordId:0,played});
  assert.equal(label(move),'A');
});
test('残局可以压住再收尾，保留对方报单时的对子',()=>{
  const h=cards('334');
  const move=AI.choosePlay(h,null,1,{players:[1,3,5].map(length=>({hand:{length}})),landlordId:0,played:[]});
  assert.equal(label(move),'33');
});
test('复盘倒推手牌，连续两次不出后清桌，标注本可走完的牌',()=>{
  const moves=[{pid:0,cards:cards('3')},{pid:1,cards:[]},{pid:2,cards:[]},{pid:0,cards:cards('3')}];
  const players=['','4','5'].map(s=>({hand:cards(s)}));
  const frames=reviewFrames(moves,players,0);
  assert.deepEqual(frames[0].counts,[2,1,1]);
  assert.match(frames[0].note,/本可直接出完/);
  assert.equal(frames[2].current[0].rank,3);
  assert.equal(frames[3].current,undefined);
  assert.equal(players[0].hand.length,0);
});
test('无牌才计时，取消、浮层、切后台和新局均不会误过',()=>{
  const pass={disabled:false,classList:{toggle(){}}};
  const doc={hidden:false,querySelector:()=>null};
  const st={autoPass:true,phase:'playing',turn:0,autoPlay:false};
  let pending=null,passed=0;
  const schedule=new Function('document','state','el','setTimeout','clearTimeout','onHumanPass',
    'let passTimer;function setTableHint(){};return (noReply,passCancelled=false)=>{'+
    section('function schedulePass','function enablePlayerControls')+'schedulePass()}'
  )(doc,st,()=>pass,(fn,ms)=>{assert.equal(ms,800);pending=fn},()=>{pending=null},()=>passed++);
  schedule(false);assert.equal(pending,null);
  schedule(true);assert.equal(pass.textContent,'取消过牌');
  schedule(true,true);assert.equal(pending,null);
  schedule(true);doc.hidden=true;pending();assert.equal(pending,null);
  doc.hidden=false;doc.querySelector=()=>({});schedule(true);assert.equal(pending,null);
  doc.querySelector=()=>null;st.autoPass=false;schedule(true);assert.equal(pending,null);
  st.autoPass=true;schedule(true);st.phase='bidding';pending();assert.equal(passed,0);
  st.phase='playing';schedule(true);pending();assert.equal(passed,1);
});
