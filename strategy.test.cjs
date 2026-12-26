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
const {rankedHints,groupHand,AI,canBeat,hintMessage} = new Function(
  section('const suitOrder','function estimateHandStrength') +
  'const handTypeName=c=>detectHandType(c).type;const CONFIG={aiDifficulty:"medium"};function personaOf(){return {passRate:0,bombReluctance:0}};' +
  section('const AI =','/* =========================') +
  'return {rankedHints,groupHand,AI,canBeat,hintMessage}')();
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
