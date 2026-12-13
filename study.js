(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const fmt = n => n.toLocaleString('en-US');
  const pct = n => n.toFixed(1)+'%';
  const signed = n => (n > 0 ? '+' : '')+pct(n);
  const allocations = ['Equal', 'Fitted', 'Pool'];

  function group(id, onChange) {
    const buttons = [...el(id).querySelectorAll('button')];
    function select(i) {
      buttons.forEach((b,j) => b.setAttribute('aria-pressed', j === i));
      onChange(i);
    }
    buttons.forEach((b,i) => b.onclick = () => {
      if (b.getAttribute('aria-pressed') !== 'true') select(i);
    });
    return select;
  }

  // One tab stop per chart, with the same readout for pointer and keyboard input.
  function inspect(id, start, describe, columns) {
    const plot = el(id);
    const min = Number(plot.getAttribute('aria-valuemin'));
    const size = Number(plot.getAttribute('aria-valuemax')) - min + 1;
    const marks = Array.from({length:size}, (_,i) => {
      const mark = document.createElement('i');
      mark.dataset.index = i;
      plot.append(mark);
      return mark;
    });
    let index = start;
    function select(i=index,manual=false) {
      marks[index].classList.remove('selected');
      index = Math.max(0, Math.min(i, size-1));
      marks[index].classList.add('selected');
      plot.setAttribute('aria-valuenow',index+min);
      plot.setAttribute('aria-valuetext',describe(index,manual));
    }
    function locate(event) {
      const i = Number(event.target.dataset.index);
      if (Number.isInteger(i) && i !== index) select(i,true);
    }
    plot.addEventListener('pointerover',locate);
    plot.addEventListener('click',locate);
    plot.onpointermove = e => {
      if (e.pointerType !== 'touch') return;
      const target = document.elementFromPoint(e.clientX,e.clientY);
      if (target && target.parentElement === plot) locate({target});
    };
    plot.onkeydown = e => {
      const step = {ArrowRight:1,ArrowLeft:-1,ArrowUp:columns?-columns:1,ArrowDown:columns||-1,
                    Home:-size,End:size,PageUp:columns?-2*columns:5,PageDown:columns?2*columns:-5}[e.key];
      if (step) {
        e.preventDefault();
        if(columns && Math.abs(step)===columns && (index+step<0 || index+step>=size)) return;
        select(index+step,true);
      }
    };
    return {select,marks};
  }

  // The first frame inherits the cache state after replaying steps 0–501.
  const trace = KV.trace;
  const slider = el('step');
  const play = el('run');
  const sound = document.querySelector('.sound');
  const firstIndex = slider.valueAsNumber - trace.start;
  const tracked = trace.example;
  let frame = trace.steps[firstIndex];
  let fitted = false;
  const bars = trace.steps.map(step=>{
    const bar = document.createElement('i');
    bar.style.setProperty('--equal',step.equal.length/64*100+'%');
    bar.style.setProperty('--fitted',step.fixed.length/step.equal.length);
    el('timeline').append(bar);
    return bar;
  });
  let timer;
  let audio;
  const line = el('lifeline');
  // A segment is blue for every step that ends with this page in the cache.
  for (const [key,track] of [['equal','equalLine'],['fixed','fixedLine']]) {
    tracked[key].forEach(position=>{
      const cell = document.createElement('i');
      if (position !== null) cell.className = 'resident';
      el(track).append(cell);
    });
  }
  const positionPct = i => (i+.5)/trace.steps.length*100+'%';
  const stops = [502,506,512,518,528,535].map(step=>{
    const b = document.createElement('button');
    b.textContent=step;
    b.setAttribute('aria-label','Jump to step '+step);
    b.style.left=positionPct(step-trace.start);
    b.onclick=()=>showStep(step);
    line.append(b);
    return b;
  });
  function updateHistory(index) {
    const step = index+trace.start;
    line.style.setProperty('--position',positionPct(index));
    stops.forEach(b=>b.setAttribute('aria-pressed',Number(b.textContent)===step));
    const event = tracked.equalEvents[step];
    let text;
    if (event==='fetch') text='Equal reloads page 1087. Fitted still has it.';
    else if(event==='hit') text='Quest selects page 1087 at rank '+tracked.rank[index]+'. Both caches hit.';
    else if(event==='evict') text='Equal evicts page 1087. Fitted keeps it.';
    else if(tracked.fixedEvents[step]==='evict') text='Fitted evicts page 1087. Neither cache holds it now.';
    else if(tracked.equal[index]!==null) text='Both caches still hold page 1087.';
    else if(tracked.fixed[index]!==null) text='Only the fitted cache holds page 1087.';
    else text='Page 1087 is absent from both caches.';
    el('pageStory').innerHTML='<strong>Step '+step+'</strong> '+text;
  }
  // Keep the selected page across steps even if it briefly leaves the request set.
  let pinned = tracked.page;
  const pages = inspect('pages',19,(i,manual) => {
    if (manual) pinned = frame.pages[i];
    const status = key => frame[key].includes(i) ? 'fetch' : 'hit';
    const label = i === 127 ? 'Newest' : 'Rank '+(i+1);
    const info = 'Page '+frame.pages[i];
    const equal = 'Equal '+status('equal');
    const fixed = 'Fitted '+status('fixed');
    el('pageInfo').innerHTML='<b>'+info+'</b><span>'+label+'</span><span>'+equal+'</span><span>'+fixed+'</span>';
    return [info,label,equal,fixed,frame.cold.includes(i)?'first historical fetch':''].join(' ');
  },16);

  function note(count) {
    if(!audio || audio.state !== 'running') return;
    const pitch = [196,220,262,294,330,392,440,523,587,659,784,880,1046];
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const now = audio.currentTime;
    osc.frequency.value = pitch[Math.min(pitch.length-1,Math.floor(count/5))];
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(.055,now+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,now+.32);
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(now+.33);
  }
  function renderStep() {
    const index = slider.valueAsNumber - trace.start;
    frame = trace.steps[index];
    const misses = frame[fitted?'fixed':'equal'];
    if ((!index && document.activeElement===el('prev')) ||
        (index===trace.steps.length-1 && document.activeElement===el('nextStep'))) play.focus();
    el('prev').disabled = !index;
    el('nextStep').disabled = index === trace.steps.length-1;
    el('position').value = slider.value;
    updateHistory(index);
    slider.setAttribute('aria-valuetext','Step '+slider.value+', '+misses.length+' pages fetched');
    el('misses').textContent = misses.length;
    el('capacity').textContent = fmt(fitted?trace.fixedTokens:trace.equalTokens)+' tokens';
    bars.forEach((bar,i)=>bar.classList.toggle('now',i===index));
    el('timeline').classList.toggle('fitted',fitted);
    const saved = frame.equal.length-frame.fixed.length;
    el('savedKey').hidden=!fitted;
    el('difference').textContent = 'The fitted split saves '+saved+' '+(saved===1?'fetch':'fetches')+' at this step.';
    pages.marks.forEach((tile,i) => {
      const state = i===127 ? 'latest' : frame.cold.includes(i)?'fresh':misses.includes(i)?'miss':'hit';
      if (!tile.classList.contains(state)) tile.className = state;
      tile.classList.toggle('saved',fitted && state==='hit' && frame.equal.includes(i));
    });
    const rank = frame.pages.indexOf(pinned);
    pages.select(rank>=0 ? rank : undefined);
    note(misses.length);
  }
  function stop() {
    clearInterval(timer);
    timer = null;
    play.setAttribute('aria-label','Play trace');
    play.querySelector('use').setAttribute('href','#play');
  }
  function jump(delta) {
    slider.value = slider.valueAsNumber+delta;
    renderStep();
    if(el('nextStep').disabled) stop();
  }
  play.onclick = () => {
    if(timer) return stop();
    if(el('nextStep').disabled) showStep(trace.start);
    play.setAttribute('aria-label','Pause trace');
    play.querySelector('use').setAttribute('href','#pause');
    renderStep();
    timer = setInterval(()=>jump(1),650);
  };
  el('prev').onclick = () => {stop();jump(-1)};
  el('nextStep').onclick = () => {stop();jump(1)};
  slider.oninput = () => {stop();renderStep()};
  const strategy = group('strategy',i => {fitted=!!i;renderStep()});
  function showStep(step) {
    stop();
    pinned=tracked.page;
    slider.value=step;
    renderStep();
  }
  el('example').onclick = () => {
    stop();
    pinned=tracked.page;
    slider.value=512;
    strategy(0);
    el('pages').focus({preventScroll:true});
    const target = el('player').offsetHeight + document.querySelector('header').offsetHeight > innerHeight ? 'pages' : 'player';
    el(target).scrollIntoView({block:'center'});
  };
  function mute() {
    if(audio) audio.close();
    audio = null;
    sound.setAttribute('aria-pressed',false);
    sound.querySelector('span').textContent='off';
  }
  if (!window.AudioContext) sound.hidden = true;
  sound.onclick = async () => {
    if(audio) return mute();
    try {
      audio = new AudioContext();
      sound.setAttribute('aria-pressed',true);
      sound.querySelector('span').textContent='on';
      await audio.resume();
      note(frame[fitted?'fixed':'equal'].length);
    } catch {mute()}
  };
  function quiet() {stop();mute()}
  new IntersectionObserver(entries=>{if(!entries[entries.length-1].isIntersecting) quiet()}).observe(el('player'));
  document.addEventListener('visibilitychange',()=>{if(document.hidden) quiet()});
  window.addEventListener('pagehide',quiet);
  renderStep();

  function scale(id,max,places=0) {
    const axis = el(id);
    axis.replaceChildren();
    for(let i=0;i<=4;i++){
      const label = document.createElement('span');
      label.style.top = 25*i+'%';
      const value = max*(4-i)/4;
      label.textContent = places ? value.toFixed(places) : fmt(value);
      axis.append(label);
    }
  }
  let domain = 'pg19';
  let budget = 1;
  let row;
  const layers = inspect('layers',45,i => {
    const values = ['Layer '+i,'Equal '+fmt(row.budget),'Fitted '+fmt(row.fixed[i]),'Pool '+fmt(row.pool[i])];
    el('layerInfo').innerHTML = '<b>'+values[0]+'</b><span>'+values[1]+'</span><em>'+values[2]+'</em><span class="pool-color">'+values[3]+'</span>';
    return values.join(', ')+' tokens';
  });
  function allocate() {
    row = KV[domain][budget];
    const max = [6000,8000,16000,24000][budget];
    scale('layerScale',max);
    el('layers').style.setProperty('--equal',row.budget/max*100+'%');
    layers.marks.forEach((bar,i)=>{
      bar.style.setProperty('--fixed',row.fixed[i]/max*100+'%');
      bar.style.setProperty('--pool',row.pool[i]/max*100+'cqh');
    });
    const w = row.wins;
    const ties = row.n-w.fixedVsPool-w.poolVsFixed;
    el('results').innerHTML = ['lru','fixed','pool'].map((key,i)=>{
      const main = row.rates[key].toFixed(2)+'%';
      const title = ['Equal split','Fitted split','Shared pool'][i];
      const detail = i ? pct(row.reduction[key])+' fewer misses' : 'Baseline miss rate';
      return '<div><span>'+title+'</span><strong>'+main+'</strong><small>'+detail+'</small></div>';
    }).join('');
    const unit = domain==='pg19' ? 'books' : 'prompts';
    const [leader,other] = w.poolVsFixed > w.fixedVsPool
      ? ['shared pool','fitted split'] : ['fitted split','shared pool'];
    const wins = Math.max(w.poolVsFixed,w.fixedVsPool);
    const sample = wins===row.n ? 'all '+row.n : wins+' of '+row.n;
    const outcome = 'The '+leader+' had fewer misses than the '+other+' on '+sample+' '+unit+'.';
    const tie = ties ? ' The '+other+' had fewer on '+(row.n-wins-ties)+'. The two tied on one.' : '';
    const example = domain==='pg19' && budget===1
      ? ' Layer 45 received '+(row.fixed[45]/row.fixed[40]).toFixed(1)+' times as much space as layer 40 under the fitted split.' : '';
    el('whoWins').innerHTML = '<strong>'+outcome+'</strong>'+tie+example+
      ' Layers with larger fitted caches also tended to use more of the pool (r = '+row.corr.toFixed(3)+').';
    layers.select();
  }
  group('domain',i=>{domain=i?'other':'pg19';allocate()});
  group('budget',i=>{budget=i;allocate()});
  allocate();

  el('results').setAttribute('aria-live','polite');
  const savings = el('savings');
  const [otherWork,fetchTime] = document.querySelectorAll('.meter i');
  let bench;
  function estimate() {
    const share = bench.fetchShare/100;
    const fraction = savings.valueAsNumber/100;
    el('fraction').value = pct(savings.valueAsNumber);
    el('projected').textContent = signed(100/(1-share*fraction)-100);
    el('timeSaved').textContent = (bench.ms[0]*share*fraction).toFixed(2)+' ms saved';
    fetchTime.style.transform = 'scaleX('+(1-fraction)+')';
  }
  function baseline() {savings.value=bench.reduction.toFixed(1);estimate()}
  const gpu = group('gpu',i=>{
    bench = i?KV.timing.a6000:KV.timing.h200;
    otherWork.style.width = (100-bench.fetchShare)+'%';
    fetchTime.style.width = bench.fetchShare+'%';
    el('model').textContent = bench.model+' · Batch 32 · 32K context · 4,096 tokens/layer';
    el('bench').innerHTML = allocations.map((name,j)=>'<tr><th scope="row">'+name+'</th><td>'+bench.ms[j].toFixed(2)+'</td><td>'+bench.tps[j].toFixed(1)+'</td><td>'+(j?signed(bench.gain[j]):'—')+'</td></tr>').join('');
    baseline();
  });
  savings.oninput = estimate;
  el('reset').onclick = baseline;
  gpu(0);
  const sweep = inspect('sweep',0,i=>{
    const p = KV.points[i];
    const label = [signed(p.gain),p.gpu,p.model,'batch '+p.batch,(p.context/1024)+'K context',fmt(p.budget)+' tokens/layer',p.overlap?'overlap':'serial'].join(' · ');
    el('setting').textContent = label;
    return label;
  });
  sweep.marks.forEach((m,i)=>{
    m.style.setProperty('--gain',Math.abs(KV.points[i].gain)*22+'%');
    m.classList.toggle('overlap',KV.points[i].overlap);
  });
  sweep.select();

  const rules = [
    'We skip half of the eligible misses at random. The model attends to the remaining pages.',
    'We skip the half of eligible misses with the lowest Quest scores.',
    'A small score bonus for cached pages changes 2.9% of Quest’s choices among earlier pages.',
    'We keep the score bonus and use learned eviction to decide which pages stay in the cache.'
  ];
  const order = KV.quality[1].values.map((_,i)=>i).sort((a,b)=>KV.quality[1].values[a]-KV.quality[1].values[b]);
  let quality;
  const whisker = document.querySelector('.interval');
  const books = inspect('books',0,i=>{
    const book = order[i];
    const value = quality.values[book];
    const delta = (value>0?'+':'')+value.toFixed(4);
    const label = value>.01?'Above tolerance':'Within tolerance';
    const name = 'PG-19 test '+String(book).padStart(2,'0');
    el('bookInfo').innerHTML = '<b>'+name+'</b> <span>'+delta+'</span> <span class="'+(value>.01?'warm':'')+'">'+label+'</span>';
    return [name,delta,label].join(' ');
  });
  const method = group('method',i=>{
    quality = KV.quality[i];
    const above = quality.values.filter(n=>n>.01).length;
    el('rule').textContent = rules[i];
    el('tradeoff').innerHTML =
      '<div><strong>'+pct(quality.fewer)+'</strong>fewer tokens fetched</div>'+
      '<div><strong>+'+quality.mean.toFixed(4)+'</strong>mean ΔNLL</div>'+
      '<div><strong>'+above+'<span> / 20</span></strong>books above tolerance</div>'+
      '<small>95% interval for mean ΔNLL · '+quality.ci.map(n=>n.toFixed(4)).join('–')+'</small>';
    books.marks.forEach((bar,j)=>{
      const value = quality.values[order[j]];
      bar.style.setProperty('--value',value/.04*100);
      bar.classList.toggle('high',value>.01);
    });
    for (const [key,v] of Object.entries({lower:quality.ci[0],upper:quality.ci[1],mean:quality.mean})) {
      whisker.style.setProperty('--'+key,v/.04*100+'%');
    }
    books.select();
  });
  scale('lossScale',.04,2);
  method(2);
  books.select(order.indexOf(0));
  el('tradeoff').setAttribute('aria-live','polite');

  const commands = [
    ['./reproduce.sh',el('requirements').textContent,el('coverage').textContent],
    ['./reproduce.sh --full --jobs 16','CPU-hours · 13 GB download · 40 GB disk','Runs replay across workloads and budgets, including score-based eviction. Full-model evaluations require a GPU.'],
    ['./reproduce.sh --gpu','GPU with room for the 61 GB model','Records traces and runs replays and full-model experiments. See the README for model access and setup.']
  ];
  let resetCopy;
  function resetLabel() {
    clearTimeout(resetCopy);
    el('copy').textContent='Copy';
    el('copied').textContent='';
  }
  group('tier',i=>{
    resetLabel();
    ['cmd','requirements','coverage'].forEach((id,j)=>el(id).textContent=commands[i][j]);
  });
  el('copy').onclick = async () => {
    resetLabel();
    try{
      await navigator.clipboard.writeText(el('cmd').textContent);
      el('copy').textContent='Copied';
      el('copied').textContent='Copied command';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(el('cmd'));
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      el('copied').textContent='Command selected. Use the copy shortcut.';
      el('copy').textContent='Selected';
    }
    resetCopy = setTimeout(resetLabel,2400);
  };

  const dialog = document.querySelector('dialog');
  const movie = dialog.querySelector('video');
  const demo = document.querySelector('.demo');
  let captions;
  function openDemo(e) {
    if(!dialog.showModal || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    quiet();
    dialog.showModal();
    movie.src = demo.href;
    const track = document.createElement('track');
    track.kind='captions';
    track.srclang='en';
    track.label='English';
    captions = URL.createObjectURL(new Blob([el('cc').textContent.trim()],{type:'text/vtt'}));
    track.src=captions;
    track.default=true;
    movie.append(track);
    movie.play().catch(()=>{});
  }
  document.querySelectorAll('a[href="demo.mp4"]').forEach(a=>a.onclick=openDemo);
  dialog.querySelector('button').onclick = ()=>dialog.close();
  dialog.onclose = () => {
    movie.pause();
    movie.replaceChildren();
    movie.removeAttribute('src');
    movie.load();
    URL.revokeObjectURL(captions);
  };
  const menu = document.querySelector('.menu');
  function showNav(show){
    menu.setAttribute('aria-expanded',show);
    el('nav').classList.toggle('open',show);
  }
  menu.onclick = ()=>{
    const open = menu.getAttribute('aria-expanded')==='false';
    showNav(open);
    if(open) links[0].focus();
  };
  document.querySelector('header').addEventListener('focusout',e=>{
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) showNav(false);
  });
  document.addEventListener('click',e=>{
    if (menu.getAttribute('aria-expanded')==='true' && !menu.contains(e.target)) showNav(false);
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && el('nav').classList.contains('open')){showNav(false);menu.focus()}
  });
  const links = [...el('nav').querySelectorAll('a')];
  const chapter = new IntersectionObserver(entries=>{
    for(const entry of entries) {
      if(!entry.isIntersecting) continue;
      for(const a of links){
        if(a.hash==='#'+entry.target.id) a.setAttribute('aria-current','location');
        else a.removeAttribute('aria-current');
      }
    }
  },{rootMargin:'-15% 0px -45% 0px'});
  for(const link of links) chapter.observe(document.querySelector(link.hash));
  chapter.observe(document.querySelector('.intro'));
})();
