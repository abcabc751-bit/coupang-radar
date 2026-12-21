/* Progressive motion enhancements. The catalogue and sale links work without them. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const hero = $('.feature'), art = $('.feature-art'), picture = $('#feature-img');
  if (!hero.animate || !window.IntersectionObserver) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mouse = matchMedia('(hover:hover) and (pointer:fine)');
  const toggle = $('#autoplay'), bar = $('.progress span');
  const ease = 'cubic-bezier(.17,.79,.23,1)';
  const spring = 'cubic-bezier(.22,.93,.32,1.17)';
  const time = 6500;
  let entered = false, paused = false, onscreen = true, tick, advance, total;
  let hovering = false, keyboard = false, touching = false;
  const effects = new Set();
  function play(el, frames, duration=550, delay=0, easing=ease) {
    if (!el || reduced.matches) return;
    const a = el.animate(frames,{duration,delay,easing,fill:'backwards'});
    effects.add(a);
    a.onfinish = a.oncancel = () => effects.delete(a);
    return a;
  }
  function from(el, props, duration, delay, easing) {
    return play(el,[props, {opacity:1,transform:'none'}], duration, delay, easing);
  }
  function syncTimer() {
    const disabled = reduced.matches || !onscreen || document.hidden || !!$('dialog[open]');
    hero.classList.toggle('rest', disabled || paused);
    const stop = disabled || paused || hovering || keyboard || touching;
    $('.stage').setAttribute('aria-live', stop ? 'polite' : 'off');
    if (stop) tick?.pause();
    else if (tick?.playState === 'paused') tick.play();
  }
  function resetTimer() {
    if (tick) { tick.onfinish = null; tick.cancel(); tick = null; }
    toggle.hidden = reduced.matches || total < 2;
    if (!toggle.hidden && advance) {
      tick = bar.animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],{duration:time,fill:'forwards'});
      tick.onfinish = advance;
    }
    syncTimer();
  }
  toggle.onclick = () => {
    paused = !paused;
    toggle.setAttribute('aria-pressed', String(paused));
    toggle.setAttribute('aria-label',paused ? '자동 재생 시작' : '자동 재생 일시정지');
    syncTimer();
  };
  new IntersectionObserver(([entry]) => {
    onscreen = entry.isIntersecting && entry.intersectionRatio > .15;
    syncTimer();
  },{threshold:[0,.15]}).observe(hero);
  const dialogs = new MutationObserver(syncTimer);
  document.querySelectorAll('dialog').forEach(d => dialogs.observe(d,{attributeFilter:['open']}));
  document.addEventListener('visibilitychange',syncTimer);
  hero.addEventListener('pointerenter',e => {
    hovering = mouse.matches && e.pointerType === 'mouse';
    syncTimer();
  });
  hero.addEventListener('pointerleave',() => {
    hovering = false;
    picture.style.removeProperty('translate');
    $('.floating').style.removeProperty('translate');
    syncTimer();
  });
  hero.addEventListener('focusin',e => { keyboard = e.target.matches(':focus-visible'); syncTimer(); });
  hero.addEventListener('focusout',() => { keyboard = false; syncTimer(); });
  hero.addEventListener('touchstart',() => { touching = true; syncTimer(); }, {passive:true});
  for (const event of ['touchend','touchcancel']) {
    hero.addEventListener(event,() => { touching = false; syncTimer(); }, {passive:true});
  }
  function depart(dir) {
    if (reduced.matches) return;
    hero.querySelector('.outgoing')?.remove();
    if (!picture.complete || !picture.naturalWidth) return;
    const layer = document.createElement('div');
    layer.setAttribute('aria-hidden','true');
    layer.className = 'outgoing';
    layer.dataset.old = hero.dataset.slide;
    const photo = new Image();
    const style = getComputedStyle(picture);
    for (const key of ['width','height','transform','rotate','filter','translate']) photo.style[key] = style[key];
    photo.src = picture.src;
    photo.alt = '';
    layer.append(photo);
    art.before(layer);
    const fade = play(layer,[{opacity:1, translate:'0px 0',scale:1},
      {opacity:0,translate:(dir * -34)+'% 0',scale:.76}],370,0,'cubic-bezier(.3,0,.2,1)');
    fade.finished.catch(()=>{}).then(()=>layer.remove());
  }
  function arrive(direction, count, next) {
    const countChanged = total !== count;
    total = count;
    advance = next;
    bar.style.setProperty('--position',String(Number($('#current').textContent) / total));
    if (entered && !direction) {
      if (countChanged) resetTimer();
      return;
    }
    const first = !entered;
    entered = true;
    resetTimer();
    if (reduced.matches) return;
    const d = direction || 1;
    for (const el of [art,$('#feature-title'),$('#feature-sub'),$('#feature-btn'),$('.token')]) {
      el.getAnimations().filter(a=>effects.has(a)).forEach(a=>a.cancel());
    }
    play(art,[
      {opacity:0, translate:(d * (first ? 25 : 44))+'% 6%',rotate:(d * 13)+'deg',scale:.72},
      {opacity:1,offset:.45},
      {translate:(-d * 1.25)+'% -1%', rotate:(-d * 1.5)+'deg',scale:1.02,offset:.76},
      {opacity:1,translate:'0 0',rotate:'0deg',scale:1}
    ],first ? 1100 : 810,first ? 0 : 65,'cubic-bezier(.2,.68,.27,1)');
    from($('.token'),{opacity:0,transform:'translate(-25px, 40px) rotate(-68deg) scale(.2)'},760,225,spring);
    from($('.deal-label .icon'),{opacity:0,transform:'scale(.3) rotate(-35deg)'},520,30,spring);
    for (const [i,el] of [$('#feature-title'),$('#feature-sub')].entries()) {
      from(el,{opacity:0,transform:'translateY('+d*26+'px) rotateX('+d*-48+'deg)'},600,65+i*65);
    }
    const price = $('#feature-price .cost');
    [...price.children].forEach((el,i) => from(el,{opacity:0,transform:'translateY(20px) scale(.88)'},560,160+i*67,spring));
    const cta = $('#feature-btn');
    from(cta,{opacity:0,transform:'translateY(16px)'},510,260);
    cta.classList.remove('feature-btn-sweep');
    requestAnimationFrame(()=>cta.classList.add('feature-btn-sweep'));
    from($('#current'),{opacity:0,transform:'translateY(6px)'},380);
  }

  // Do not delay display until intersection. Animate only newly visible cards.
  const seen = new WeakSet();
  const entrance = new IntersectionObserver(entries => {
    let step = 0;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el = entry.target;
      entrance.unobserve(el);
      if (seen.has(el) || reduced.matches) continue;
      seen.add(el);
      const delay = Math.min(4, step++) * 62;
      from(el, {opacity:.08,transform:'translateY(31px) scale(.97)'},540,delay);
      if (el.matches('.card')) {
        from(el.querySelector('.rank'),{opacity:0,transform:'translateY(-12px) scale(.75)'},470,delay+170,spring);
      }
    }
  },{rootMargin:'0px 0px 28px 0px'});
  function observeCards(container,start=0) {
    if (reduced.matches) return;
    Array.from(container.children).slice(start).forEach(el => entrance.observe(el));
  }
  document.querySelectorAll('.section-head,.rules a,.faq h2,.faq details').forEach(el => entrance.observe(el));
  function favorite(button, add) {
    if (reduced.matches) return;
    const icon = button.querySelector('svg');
    const bounds = button.getBoundingClientRect();
    play(icon, [{scale:1},{scale:.64,offset:.2},{scale:1.5,offset:.54},{scale:1}],420);
    if (!add) return;
    for (let i=0;i<8;i++) {
      const angle = i * Math.PI / 4;
      const dot = document.createElement('i');
      dot.className = 'burst-dot';
      button.append(dot);
      const x = 28*Math.cos(angle),y=28*Math.sin(angle);
      const burst = play(dot,[{opacity:1,transform:'scale(0)'},{opacity:1,transform:`translate(${x*.7}px,${y*.7}px) scale(1)`,offset:.65},
        {opacity:0,transform:`translate(${x}px,${y}px) scale(.5)`}],510,20);
      burst.finished.catch(()=>{}).then(()=>dot.remove());
    }
    if (button.closest('dialog')) return;
    const target = $('#wishlist').getBoundingClientRect();
    const fly = document.createElement('div');
    fly.className = 'favorite-flight';
    fly.setAttribute('aria-hidden','true');
    fly.append(icon.cloneNode(true));
    document.body.append(fly);
    const x = bounds.left + bounds.width/2 - 14, y = bounds.top + bounds.height/2 - 14;
    fly.style.left = x + 'px';
    fly.style.top = y + 'px';
    const dx = target.left + target.width/2 - 14 - x, dy = target.top + target.height/2 - 14 - y;
    const flight = play(fly,[{opacity:.7,transform:'scale(.8)'},
      {transform:`translate(${dx*.32}px,${dy*.58}px) rotate(-18deg) scale(1.15)`,offset:.5,opacity:1},
      {transform:`translate(${dx}px,${dy}px) scale(.5)`,opacity:.6}],640,35,'cubic-bezier(.3,.02,.26,1)');
    flight.finished.then(()=>play($('#wishlist'),[{scale:1},{scale:1.25},{scale:1}],310)).catch(()=>{}).finally(()=>fly.remove());
  }
  function details(dialog) {
    if (reduced.matches) return;
    from(dialog.querySelector('.detail-art img'),{opacity:.2,transform:'scale(.82)'},630,35,spring);
    for (const [i, el] of [...dialog.querySelectorAll('.detail-info > :is(h2,.cost,.description,dl)')].entries()) {
      from(el,{opacity:0,transform:'translateY(16px)'},380,55+i*44);
    }
  }

  // One animation-frame callback per pointer update, shared by hero and cards.
  let frame = 0;
  document.addEventListener('pointermove',e => {
    if (reduced.matches || paused || e.pointerType !== 'mouse' || !mouse.matches) return;
    const target = e.target.closest('.feature,.card .product');
    if (!target) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!target.matches(':hover')) return;
      const rect = target.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - .5;
      const y = (e.clientY - rect.top) / rect.height - .5;
      if (target === hero) {
        picture.style.translate = `${x*32}px ${y*18}px`;
        $('.floating').style.translate = `${-x*35}px ${-y*22}px`;
      } else {
        target.style.setProperty('--tilt-x',x*14+'deg');
        target.style.setProperty('--tilt-y',-y*12+'deg');
      }
    });
  }, {passive:true});

  const nav = $('.navbar nav');
  const slider = document.createElement('span');
  slider.className = 'nav-slider';
  nav.append(slider);
  function moveIndicator(active) {
    if (!active) return;
    nav.classList.add('has-slider');
    slider.style.width = active.offsetWidth+'px';
    slider.style.transform = 'translateX('+active.offsetLeft+'px)';
  }
  new ResizeObserver(() => moveIndicator(nav.querySelector('[aria-current]'))).observe(nav);
  const topLink = $('#to-top'), meter = $('.meter'), header = $('#header');
  function updateScroll() {
    header.classList.toggle('scrolled', scrollY > 20);
    topLink.classList.toggle('visible',scrollY > 520);
    const max = document.documentElement.scrollHeight - innerHeight;
    meter.style.strokeDashoffset = String(max > 0 ? 1 - scrollY/max : 1);
  }
  window.addEventListener('scroll',updateScroll,{passive:true});
  updateScroll();
  reduced.addEventListener('change', () => {
    if (reduced.matches) effects.forEach(a=>a.cancel());
    picture.style.removeProperty('translate');
    $('.floating').style.removeProperty('translate');
    resetTimer();
  });
  window.ShopMotion = {arrive,depart,favorite,details,observeCards,moveIndicator};
})();
