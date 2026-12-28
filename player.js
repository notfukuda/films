(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const presets = {
    selected: ['typo','sept','tint'],
    fashion: ['radius','sept','merry'],
    animation: ['half','seat','letter'],
    cinema: ['season','firstphoto','yearend']
  };
  const shorts = new Set(['sept','rain','glass','nobok','migration','couture','bighat','pedestrian','transfer']);
  const covers = new Set('sept tint radius merry season half flash autumn ama firstphoto green seat yearend letter mismatch dress coat destination breakfast gift bighat rain glass migration monster photo pedestrian pantone sound everyone naohisa shadow'.split(' '));
  const gallery = 'https://notfukuda.com/edition/';
  const pageSize = 24;
  const fmt = n => String(n).padStart(2,'0');
  const clock = seconds => fmt(Math.floor(seconds/60)) + ':' + fmt(seconds%60);
  const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[\s’'.,!?、。・\-]/g,'');
  const idFrom = source => {
    if (/^[\w-]{11}$/.test(source)) return source;
    const url = new URL(source);
    if (url.protocol!=='https:') return '';
    if (url.hostname==='youtu.be') return url.pathname.slice(1);
    if (!['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname)) return '';
    if (url.pathname==='/watch') return url.searchParams.get('v') || '';
    return url.pathname.match(/^\/(?:shorts|embed)\/([\w-]{11})\/?$/)?.[1] || '';
  };
  const byKey = new Map(), ids = new Set(), films = [];
  for (const [source, length, genre, key, title, words = ''] of window.FILM_CATALOG) {
    let yt;
    try { yt = idFrom(source); } catch { continue; }
    if (!/^[\w-]{11}$/.test(yt) || !/^\d+:[0-5]\d$/.test(length) || !/^[a-z0-9-]+$/.test(key)
        || byKey.has(key) || ids.has(yt)) continue;
    const [m,s] = length.split(':').map(Number);
    const seconds = m*60+s;
    const film = {key,yt,title,genre,seconds,time:clock(seconds),short:shorts.has(key),
      search:normalize(title+' '+genre+' '+words+' '+(genre==='Music'?'MV 音楽 ミュージックビデオ':genre==='Fashion'?'ファッション':genre==='Animation'?'アニメ カートゥーン':genre==='Beauty'?'ビューティ 美容':genre==='Cinema'?'映画 短編':'モーション'))};
    ids.add(yt);
    byKey.set(key,film);
    films.push(film);
  }
  const find = key => byKey.get(key);
  const sum = keys => clock(keys.reduce((n,key) => n+find(key).seconds,0));
  const opening = $('#opening'), library = $('.library'), chooser = $('#choose');
  const input = $('.search input'), genre = $('#genre'), lengthSelect = $('#length');
  const dialog = $('#screen'), stage = $('.stage');
  let editing = false, picks = [], lead = [], matches = [], page = 0;
  let sequence = [], position = 0, returnTarget = null;
  const make = (parent,tag,cls,txt='') => {
    const el = document.createElement(tag);
    el.className=cls; el.textContent=txt; parent.append(el);
    return el;
  };
  const span = (p,cls,txt) => make(p,'span',cls,txt);
  $('#catalog-total').textContent = films.length+' FILMS';
  $('#filmcount').textContent = films.length+' Films';
  const pickedList = make($('.editbar'),'div','pickedlist');
  const inBrowser = /^https?:$/.test(location.protocol);
  const supportsPreview = window.matchMedia?.('(hover:hover) and (prefers-reduced-motion:no-preference)');

  // The opening spread reuses three existing posters. Archive images load near the viewport.
  function poster(img) {
    const f = find(img.dataset.key);
    const hero = img.dataset.hero==='1';
    const source = f.key==='typo' ? 'cover' : covers.has(f.key) ? f.key : null;
    const nativeShort = source && f.short;
    const first = source && (hero || nativeShort) ? gallery+source+'.webp' : '';
    const thumbnails = 'https://i.ytimg.com/vi/'+f.yt+'/';
    const urls = [first,hero?'hqdefault.jpg':'mqdefault.jpg',hero?'mqdefault.jpg':'hqdefault.jpg'].filter(Boolean);
    function next() {
      const path=urls.shift();
      if (!path) { img.remove(); return; }
      const local=path.startsWith(gallery);
      if (nativeShort && local && !hero) img.classList.add('short-still');
      else img.classList.remove('short-still');
      img.src=local?path:thumbnails+path;
    }
    img.onerror=next;
    next();
  }
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries=>{
    for(const e of entries) if(e.isIntersecting && e.target.isConnected) {
      observer.unobserve(e.target); poster(e.target);
    }
  },{rootMargin:'180px 0px'}) : null;

  function tile(f,i,hero,portrait) {
    const button=document.createElement('button');
    button.type='button'; button.className='tile'+(portrait?' portrait':'');
    button.dataset.film=f.key;
    button.setAttribute('aria-label',f.title+'　'+f.time+(editing?' を選択':' をこのページで再生'));
    const frame=span(button,'frame');
    frame.dataset.label=f.title;
    const image=make(frame,'img','still');
    image.alt=''; image.decoding='async';
    image.dataset.key=f.key; image.dataset.hero=hero?'1':'0';
    if(hero) {image.fetchPriority='high';poster(image);}
    else if(observer) observer.observe(image);
    else { image.loading='lazy'; poster(image); }
    if(hero && f.key==='typo' && supportsPreview?.matches) {
      const turn=()=>{
        if(frame.querySelector('.motion'))return;
        const movie=new Image();
        movie.className='motion';movie.alt='';
        movie.onload=()=>movie.classList.add('ready');
        movie.onerror=()=>movie.remove();
        frame.prepend(movie); movie.src=gallery+'cover-start.webp';
      };
      button.addEventListener('pointerenter',turn);
      button.addEventListener('focus',turn);
    }
    if(editing) span(frame,'check','＋');
    else {
      if(hero)span(frame,'number',fmt(i+1));
      span(frame,'play');
      button.setAttribute('aria-haspopup','dialog');
    }
    span(frame,'time',f.time);
    const caption=span(button,'caption');
    span(caption,'title',f.title).lang='en';
    const tag=span(button,'tag',f.genre);
    if(f.key==='typo') make(tag,'em','','大阪・関西万博 上映');
    if(f.key==='tint')tag.textContent='Beauty / Concept CM';
    button.addEventListener('click',()=>{
      if(editing) pick(f.key);
      else openScreen(button,hero?lead.map(find):matches,i);
    });
    return button;
  }

  // A new, isolated player is created only for the chosen film and destroyed on close.
  function playAt(index) {
    if(index<0 || index>=sequence.length) return;
    position=index;
    const f=sequence[index];
    $('#title').textContent=f.title;
    $('.current').textContent=fmt(index+1)+' / '+fmt(sequence.length);
    $('#before').disabled=index===0;
    $('#after').disabled=index===sequence.length-1;
    dialog.classList.toggle('vertical',f.short);
    stage.replaceChildren();
    if(!inBrowser) {
      const note=make(stage,'p','','このファイルの直接表示ではYouTubeの埋め込みを再生できません。');
      const launch=make(note,'a','','公開版でこの作品を見る');
      launch.href='https://notfukuda.com/films/#watch='+f.key;
      return;
    }
    const iframe=document.createElement('iframe');
    iframe.title=f.title+' — YouTube';
    iframe.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';
    iframe.allowFullscreen=true;
    iframe.referrerPolicy='strict-origin-when-cross-origin';
    const player=new URL('https://www.youtube-nocookie.com/embed/'+f.yt);
    player.search=new URLSearchParams({autoplay:'1',playsinline:'1',rel:'0',origin:location.origin}).toString();
    iframe.src=player.href;
    stage.append(iframe);
  }
  function openScreen(button,items,i,viaLink=false) {
    returnTarget=button;
    sequence=items;
    if(!viaLink)history.pushState({player:true},'',location.href);
    if(!dialog.open)dialog.showModal();
    playAt(i);
  }
  function hideScreen() {
    stage.replaceChildren();
    if(dialog.open)dialog.close();
    sequence=[];
    if(returnTarget?.isConnected) returnTarget.focus({preventScroll:true});
    returnTarget=null;
  }
  function closeScreen() {
    const goBack=history.state?.player===true;
    hideScreen();
    if(goBack) history.back();
    else if(location.hash.startsWith('#watch=')) history.replaceState(null,'',location.pathname+location.search);
  }
  dialog.addEventListener('cancel',e=>{e.preventDefault();closeScreen()});
  dialog.addEventListener('click',e=>{if(e.target===dialog)closeScreen()});
  $('.close').addEventListener('click',closeScreen);
  $('#before').addEventListener('click',()=>playAt(position-1));
  $('#after').addEventListener('click',()=>playAt(position+1));
  window.addEventListener('popstate',()=>{
    if(dialog.open)hideScreen();
    if(history.state?.player)history.replaceState(null,'',location.href);
  });
  document.addEventListener('keydown',e=>{
    if(dialog.open) {
      if(e.key==='ArrowLeft')playAt(position-1);
      if(e.key==='ArrowRight')playAt(position+1);
    } else if(editing&&e.key==='Escape'&&e.target!==input) mode(false);
  });

  function syncPicks() {
    for(const button of library.querySelectorAll('button')) {
      const n=picks.indexOf(button.dataset.film);
      button.setAttribute('aria-pressed',String(n!==-1));
      button.querySelector('.check').textContent=n===-1?'＋':fmt(n+1);
    }
    pickedList.replaceChildren();
    for (const k of picks) {
      const remove=make(pickedList,'button','');
      remove.type='button';
      span(remove,'',find(k).title);
      span(remove,'',' ×');
      remove.setAttribute('aria-label',find(k).title+' を外す');
      remove.addEventListener('click',()=>pick(k));
    }
    $('.finish').disabled=picks.length!==3;
    $('#picked').textContent=picks.length+' / 3　'+sum(picks);
    $('#prompt').textContent=picks.length===3?'選んだ順で並びます。':'見せたい順に3本選んでください。';
  }
  function pick(key) {
    if(picks.includes(key))picks=picks.filter(k=>k!==key);
    else if(picks.length<3)picks.push(key);
    else {$('#prompt').textContent='入れ替えるには、選んだ作品を1本外してください。';return}
    syncPicks();
  }

  function renderPage(scroll=false) {
    const start=page*pageSize, end=Math.min(matches.length,start+pageSize);
    observer?.disconnect();
    library.replaceChildren(...matches.slice(start,end).map((f,i)=>tile(f,start+i,false,false)));
    $('.pages').hidden=matches.length<=pageSize;
    $('#prev').disabled=!page;
    $('#next').disabled=end>=matches.length;
    $('.range').textContent=(start+1)+'–'+end+' / '+matches.length;
    $('.empty').hidden=matches.length!==0;
    if(editing)syncPicks();
    if(scroll) {
      const focus=library.querySelector('.tile');
      if(focus)focus.focus({preventScroll:true});
      const y=$('.tools').getBoundingClientRect().top+window.scrollY;
      window.scrollTo(0,Math.max(0,y-(editing?$('.editbar').offsetHeight:0)-10));
    }
  }
  function filter() {
    const search=normalize(input.value),kind=genre.value,limit=Number(lengthSelect.value);
    const filtering=!!(search||kind||limit);
    matches=films.filter(f=>(editing||filtering||!lead.includes(f.key))&&
      (!search||f.search.includes(search))&&(!kind||kind===f.genre)&&(!limit||f.seconds<=limit));
    $('#indexname').textContent=filtering?'Results':editing?'Select three':'More films';
    $('.count').textContent='('+fmt(matches.length)+')';
    page=0;
    renderPage();
  }
  function reset() {input.value='';genre.value='';lengthSelect.value='0'}
  function mode(changeTo) {
    editing=changeTo;picks=[];
    document.body.classList.toggle('editing',editing);
    $('.editbar').hidden=!editing;
    reset();filter();window.scrollTo(0,0);
  }

  function display() {
    if(dialog.open)hideScreen();
    const hash=location.hash.slice(1);
    const custom=hash.startsWith('cut=')?hash.slice(4).split(','):[];
    const valid=custom.length===3&&new Set(custom).size===3&&custom.every(find);
    const name=valid?'cut':Object.keys(presets).includes(hash)?hash:'selected';
    const first=valid?custom:presets[name];
    lead=first.every(find)?first:films.slice(0,3).map(f=>f.key);
    const saved=$('[data-set="cut"]');
    saved.hidden=$('.saved').hidden=!valid;
    if(valid)saved.href='#'+hash;
    $('.copy').textContent='URLをコピー';
    document.querySelectorAll('.editions a').forEach(a=>{
      if(a.dataset.set===name)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    });
    $('#total').textContent=sum(lead);
    $('.mobile-time').textContent='3 FILMS / '+sum(lead);
    editing=false;
    const shortCount=lead.filter(k=>find(k).short).length;
    opening.replaceChildren(...lead.map((key,i)=>tile(find(key),i,true,shortCount===1&&find(key).short)));
    opening.setAttribute('aria-label','最初の3本　合計 '+sum(lead));
    mode(false);
    const watch=hash.startsWith('watch=')&&find(hash.slice(6));
    if(watch)openScreen(null,films,films.indexOf(watch),true);
  }
  $('#prev').addEventListener('click',()=>{if(page>0){page--;renderPage(true)}});
  $('#next').addEventListener('click',()=>{if((page+1)*pageSize<matches.length){page++;renderPage(true)}});
  chooser.addEventListener('click',()=>mode(true));
  $('.cancel').addEventListener('click',()=>mode(false));
  $('.finish').addEventListener('click',()=>{
    if(picks.length!==3)return;
    const hash='#cut='+picks.join(',');
    if(location.hash===hash)display();else location.hash=hash;
  });
  $('.copy').addEventListener('click',async()=>{
    const link='https://notfukuda.com/films/'+location.hash;
    try {
      await navigator.clipboard.writeText(link);
      $('.copy').textContent='コピーしました';
    } catch {
      window.prompt('このURLをコピーしてください',link);
    }
  });
  $('.empty button').addEventListener('click',()=>{reset();filter()});
  input.addEventListener('input',filter);
  genre.addEventListener('change',filter);
  lengthSelect.addEventListener('change',filter);
  window.addEventListener('hashchange',display);
  if(history.state?.player)history.replaceState(null,'',location.href);
  display();
})();
