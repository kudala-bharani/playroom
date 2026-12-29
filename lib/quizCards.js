import { sampler } from './quizRound.js';

/**
 * @typedef {import('./quizRound.js').Level} Level
 * @typedef {'math'|'sequence'|'count'|'odd'|'clock'|'balance'|'cipher'|'path'|'order'|'dice'} Kind
 * @typedef {Readonly<{
 *   kind:Kind, label:string, ask:string, data:number[], choices:string[]
 * }>} Question
 * @typedef {Readonly<{question:Question, correct:number, explanation:string}>} Card
 */

export const SHAPES = Object.freeze(['star', 'heart', 'moon', 'flower', 'drop']);
/** @type {readonly Kind[]} */
export const TOPICS = Object.freeze(['math','sequence','count','odd','clock','balance','cipher','path','order','dice']);
export const QUIZ_LENGTH = 10;
export const LETTERS = 'ABCDE';

/** @param {number} time */
export function clockText(time) {
  const wrapped = (time + 720) % 720;
  return (Math.floor(wrapped / 60) || 12) + ':' + String(wrapped%60).padStart(2,'0');
}

/** @param {number} size @param {number} cell */
export function gridName(size, cell) {
  return LETTERS[cell%size] + (Math.floor(cell/size)+1);
}

/** @param {number} x */
function signed(x) {
  return (x < 0 ? '−' : '+') + Math.abs(x);
}

/**
 * Build a card from its own independent sample stream. All distractors are
 * different and the geometric prompts are generated from the same values
 * used to grade the answer, including clocks that wrap around twelve.
 * @param {Kind} kind @param {Level} level @param {number} seed
 * @returns {Card}
 */
function makeCard(kind,level,seed) {
  const rnd = sampler(seed);
  const d = level === 'easy' ? 0 : level === 'medium' ? 1 : 2;
  /** @param {number} lo @param {number} hi */
  const pick = (lo,hi) => lo + rnd.pick(hi-lo+1);
  /** @param {number} n */
  const range = n => Array.from({length:n},(_,i)=>i);
  /**
   * @param {string} label @param {string} ask @param {number[]} data
   * @param {string} key @param {string[]} others @param {string} explanation
   * @returns {Card}
   */
  const card=(label,ask,data,key,others,explanation)=>{
    const pool = [...new Set(others)].filter(option=>option!==key);
    if (pool.length < 3) throw new RangeError('Missing answer choices');
    const choices = kind==='odd' || kind==='order' ? [...'ABCD'] :
      rnd.shuffle([key,...rnd.shuffle(pool).slice(0,3)]);
    Object.freeze(choices);
    Object.freeze(data);
    return Object.freeze({ question:Object.freeze({kind,label,ask,data,choices}),
      correct:choices.indexOf(key), explanation });
  };
  /**
   * @param {string} label @param {string} ask @param {number[]} data
   * @param {number} key @param {string} explanation @param {number[]} [offsets]
   * @returns {Card}
   */
  const numberCard=(label,ask,data,key,explanation,offsets=[-1,1,-2,2,-3,3,-5,5])=>
    card(label,ask,data,String(key),offsets.map(x=>key+x).filter(x=>x>=0).map(String),explanation);

  if (kind === 'math') {
    const a=pick(3,9), b=pick(2,9), c=pick(3,15);
    const key=d===0 ? a+b : d===1 ? a*b+c : (a+b)*c;
    const why=d===0 ? a+' + '+b+' = '+key+'.' : d===1 ?
      a+' × '+b+' = '+a*b+'. Add '+c+' to get '+key+'.' : 'Add first. '+(a+b)+' × '+c+' = '+key+'.';
    return numberCard('Quick math','What’s the result?',[d,a,b,...(d?[c]:[])],key,why,
      [-a,a,-b,b,-c,c,-1,1,-10,10]);
  }
  if (kind === 'sequence') {
    const first=pick(1,18), step=pick(2,7), extra=pick(1,4);
    const increments=range(4).map(i=>d===0 ? step : d===1 ? i%2 ? -extra : step+extra : step+i*extra);
    const seq=[first];
    increments.forEach(x=>seq.push(seq[seq.length-1]+x));
    const key=/** @type {number} */ (seq.pop());
    const why=d===0 ? 'Add '+step+' each time.' : d===1 ?
      'Repeat '+signed(increments[0])+' and '+signed(increments[1])+'.' :
      'The jumps grow by '+extra+'. The next jump is '+signed(increments[3])+'.';
    return numberCard('Number trail','What comes next?',seq,key,why);
  }
  if (kind === 'count') {
    const n=3+d, shape=rnd.pick(SHAPES.length), count=pick(2,Math.floor(n*n/2));
    const board=rnd.shuffle(range(n*n).map(i=>i<count ? shape : (shape+1+rnd.pick(SHAPES.length-1))%SHAPES.length));
    const rows=range(n).map(row=>board.slice(row*n,(row+1)*n).filter(x=>x===shape).length);
    return card('Spot the shape','How many '+SHAPES[shape]+'s?',[n,shape,...board],String(count),
      range(7).map(i=>i+count-3).filter(x=>x>=1).map(String),'By row, '+rows.join(' + ')+' = '+count+'.');
  }
  if (kind === 'odd') {
    const n=d===0 ? 2 : 3, shapes=d===2 ? 3 : 5;
    const original=range(n*n).map(()=>rnd.pick(shapes));
    const altered=original.slice(), diff=rnd.pick(altered.length);
    altered[diff]=(altered[diff]+1+rnd.pick(shapes-1))%shapes;
    const out=rnd.pick(4), key=LETTERS[out];
    return card('Odd one out','Which card is different?',[n,...range(4).flatMap(i=>i===out?altered:original)],key,
      [...'ABCD'],'Look at row '+(Math.floor(diff/n)+1)+', column '+(diff%n+1)+' on card '+key+'.');
  }
  if (kind === 'clock') {
    const time=pick(0,11)*60 + (d===2 ? pick(0,11)*5 : pick(0,3)*15);
    const change=d===0 ? 0 : d===1 ? pick(1,3)*15 : pick(3,19)*5*(rnd.pick(2)?1:-1);
    const ask=change===0 ? 'What time is it?' : 'What time was it '+(-change)+' min ago?';
    const key=clockText(time+change);
    const why=change===0 ? 'The shorter hand shows the hour.' :
      clockText(time)+(change<0?' minus ':' plus ')+Math.abs(change)+' min is '+key+'.';
    return card('Clockwork',change>0 ? 'What time will it be in '+change+' minutes?' : ask,[time,change],key,
      [-60,60,-15,15,-30,30,45,-45].map(value=>clockText(time+change+value)),why);
  }
  if (kind === 'balance') {
    const a=pick(2,9), b=pick(1,8);
    const first=d===2 ? 2*a+b : 2*a, second=d===2 ? a+2*b : a+b;
    const key=d===0 ? a : d===1 ? 2*b : a*b;
    const why=d===0 ? 'Half of '+first+' is '+a+'.' : d===1 ?
      'The star is '+a+'. The heart is '+b+', so two make '+key+'.' :
      'The star is '+a+' and the heart is '+b+'. '+a+' × '+b+' = '+key+'.';
    return numberCard('Shape algebra','What replaces the question mark?',[d,first,...(d?[second]:[])],key,why);
  }
  if (kind === 'cipher') {
    const n=3+d;
    const digits=rnd.shuffle(range(9)).slice(0,n).map(x=>x+1);
    const order=rnd.shuffle(range(n));
    if (order.every((i,j)=>i===j)) order.reverse();
    const code=order.map(i=>digits[i]);
    const key=code.join('');
    const other=range(n).map(i=>{
      const copy=code.slice(), j=(i+1)%n;
      [copy[i],copy[j]]=[copy[j],copy[i]];
      return copy.join('');
    });
    return card('Code breaker','Which code fits the key?',[n,...digits,...order],key,other,
      'Read '+order.map(i=>LETTERS[i]).join(', ')+' in order to get '+key+'.');
  }
  if (kind === 'path') {
    const n=3+d, start=rnd.pick(n*n);
    /** @type {number[]} */
    const steps=[];
    let cell=start;
    for (let i=0;i<2+2*d;i++) {
      const valid=[-n,1,n,-1].map((step,k)=>({step,k})).filter(({step,k})=>
        cell+step>=0 && cell+step<n*n && !(step===1 && cell%n===n-1) && !(step===-1 && cell%n===0) &&
        (i===0 || k!==(steps[i-1]+2)%4));
      const {step,k}=valid[rnd.pick(valid.length)];
      steps.push(k);
      cell+=step;
    }
    const key=gridName(n,cell);
    return card('Follow the path','Where does the star land?',[n,start,...steps],key,range(n*n).map(i=>gridName(n,i)),
      'Move one square per arrow from '+gridName(n,start)+' to '+key+'.');
  }
  if (kind === 'order') {
    const order=rnd.shuffle(range(4));
    const which=d===0 ? 0 : d===1 ? 3 : pick(1,2);
    const pairs=range(3).map(i=>{
      const flip=d && rnd.pick(2);
      return flip ? [order[i+1],1,order[i]] : [order[i],0,order[i+1]];
    });
    const ask=['Which letter is largest?','Which is second largest?','Which is second smallest?','Which letter is smallest?'][which];
    return card('Letter logic',ask,[which,...(d ? rnd.shuffle(pairs):pairs).flat()],LETTERS[order[which]],[...'ABCD'],
      'From largest to smallest, '+order.map(i=>LETTERS[i]).join(', ')+'.');
  }
  const dice=range(d+2).map(()=>pick(1,6));
  const sum=dice.reduce((a,b)=>a+b,0);
  if (d===1) {
    const missing=/** @type {number} */ (dice.pop());
    return card('Dice detective','Which roll brings the total to '+sum+'?',[d,...dice],String(missing),
      ['1','2','3','4','5','6'],sum+' − '+dice.join(' − ')+' = '+missing+'.');
  }
  const key=d===0 ? sum : sum-Math.min(...dice);
  return numberCard('Dice detective',d===0 ? 'How many dots in all?' : 'Add the three highest rolls.',
    [d,...dice],key,d===0 ? dice.join(' + ')+' = '+sum+'.' : 'The total is '+sum+'. Take away '+Math.min(...dice)+' to get '+key+'.');
}

/**
 * Each solo round covers all ten puzzle types. In a duel, everyone gets
 * the same five types but the order and the values are different.
 * @param {Level} level @param {boolean} solo @param {number} seed @param {number} index
 */
export function quizCard(level,solo,seed,index) {
  const rnd = sampler(seed);
  const deck=rnd.shuffle([...TOPICS]);
  const offset=2+rnd.pick(2);
  const topicIndex=solo ? index : (Math.floor(index/2)+offset*(index%2))%5;
  const topic=deck[topicIndex];
  /** @param {number} i */
  const stream=i=>(seed+Math.imul(0x9e3779b9,i+1)) >>> 0;
  const card=makeCard(topic,level,stream(index));
  if (solo || index%2===0) return card;
  // Never pass the same puzzle across the table. In the rare event of a
  // repeat, the high-bit shift moves the first draw by half the sample range.
  const opposite=stream(topicIndex*2);
  const other=makeCard(topic,level,opposite);
  return card.question.data.join()===other.question.data.join() ?
    makeCard(topic,level,(opposite^0x80000000) >>> 0) : card;
}
