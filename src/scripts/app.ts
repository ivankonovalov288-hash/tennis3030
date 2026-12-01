const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let busy = false; // человек уже проходит квиз или заполняет форму

// цели Метрики: отправляются, только если счётчик загружен (после согласия на cookie)
const goal = (name: string, params?: Record<string, unknown>) => {
  const ym = (window as any).ym, id = document.body.dataset.metrika;
  if (ym && id) ym(+id, 'reachGoal', name, params);
};
document.addEventListener('click', e => {
  const a = (e.target as Element).closest<HTMLAnchorElement>('a[href]');
  if (!a) return;
  const h = a.href;
  if (h.startsWith('tel:')) goal('click_phone');
  else if (/t\.me|wa\.me|whatsapp|max\.ru/.test(h)) goal('click_messenger', { to: a.getAttribute('aria-label') || h });
});

// меню
const burger = $('.burger')!, nav = $('#nav')!;
const menu = (o: boolean) => { nav.classList.toggle('open', o); burger.setAttribute('aria-expanded', String(o)); };
burger.onclick = () => menu(!nav.classList.contains('open'));
nav.addEventListener('click', e => { if ((e.target as Element).closest('a')) menu(false); });
const drop = $<HTMLDetailsElement>('.drop'); // выпадающего меню может не быть
document.addEventListener('click', e => { if (drop && !drop.contains(e.target as Node)) drop.open = false; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { menu(false); if (drop) drop.open = false; } });

// появление
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .08 });
$$('.reveal').forEach(e => io.observe(e));

// квиз
const answers: Record<string, string> = {};
$$('[data-quiz]').forEach(root => {
  const steps = $$('.step', root), bar = $('.progress span', root)!, label = $('.progress p', root)!, n = steps.length - 1;
  let cur = 0;
  const go = (i: number) => {
    cur = i; steps.forEach((s, j) => { s.hidden = j !== i; });
    bar.style.transform = `scaleX(${i / n})`;
    label.textContent = i < n ? `Вопрос ${i + 1} из ${n}` : 'Последний шаг';
    $('h3', steps[i])!.focus({ preventScroll: true });
    root.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
  };
  steps.forEach((s, i) => {
    let locked = false;
    $$('.option', s).forEach(b => { b.onclick = () => {
      if (locked) return;
      locked = busy = true;
      if (i === 0) goal('quiz_start');
      if (i === n - 1) goal('quiz_contact');
      $$('.option', s).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      answers[s.dataset.key!] = b.dataset.value!;
      setTimeout(() => { locked = false; go(i + 1); }, still ? 0 : 220);
    }; });
    const back = $('[data-back]', s);
    if (back) back.onclick = () => go(cur - 1);
  });
});

// откуда пришёл человек: UTM-метки и внешний сайт, запоминаются на весь визит
const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
let visit: { utm: Record<string, string>; referrer: string } = { utm: {}, referrer: '' };
try { visit = JSON.parse(sessionStorage.getItem('visit') || 'null') || visit; } catch {}
{
  const q = new URLSearchParams(location.search), utm: Record<string, string> = {};
  UTM.forEach(k => { const v = q.get(k); if (v) utm[k] = v; });
  if (Object.keys(utm).length) visit.utm = utm; // новая рекламная ссылка заменяет старые метки
  const ref = document.referrer;
  if (ref && new URL(ref).host !== location.host && !visit.referrer) visit.referrer = ref;
  try { sessionStorage.setItem('visit', JSON.stringify(visit)); } catch {}
}

// формы
const digits = (v: string) => { let d = v.replace(/\D/g, ''); if (d.length === 10) d = '7' + d; else if (d[0] === '8') d = '7' + d.slice(1); return d; };
$$<HTMLFormElement>('form[data-lead]').forEach(form => {
  const phone = $<HTMLInputElement>('[name=phone]', form)!, err = $('.err', form)!, done = $('.done', form)!, btn = $<HTMLButtonElement>('button[type=submit]', form)!;
  const valid = (d: string) => /^7\d{10}$/.test(d);
  form.addEventListener('focusin', () => { busy = true; });
  phone.onblur = () => { const d = digits(phone.value); if (valid(d)) phone.value = `+7 (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7, 9)}-${d.slice(9)}`; };
  phone.oninput = () => { err.textContent = ''; phone.removeAttribute('aria-invalid'); };
  form.onsubmit = async e => {
    e.preventDefault(); err.textContent = done.textContent = '';
    const fd = new FormData(form), d = digits(phone.value);
    if (!valid(d)) { err.textContent = 'Введите телефон в формате +7 (999) 000-00-00'; phone.setAttribute('aria-invalid', 'true'); phone.focus(); return; }
    if (!fd.get('consent')) { err.textContent = 'Отметьте согласие на обработку данных'; $<HTMLInputElement>('[name=consent]', form)!.focus(); return; }
    const url = document.body.dataset.endpoint;
    if (!url) { err.textContent = 'Заявка не отправлена: приём заявок на сайте ещё не подключён.'; return; }
    btn.disabled = true;
    // text/plain, а не application/json: так браузер не делает предварительный запрос, на который хостинг REG.RU отвечает сам
    try {
      const body = { source: form.dataset.lead, phone: '+' + d, name: fd.get('name'), channel: fd.get('channel'), type: fd.get('type'), website: fd.get('website'), consent: true, answers: form.dataset.lead === 'quiz' ? answers : {}, page: location.pathname, utm: visit.utm, referrer: visit.referrer };
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error(String(r.status));
      done.textContent = 'Заявка принята. Скоро свяжемся с вами.'; form.reset();
      goal('lead', { source: form.dataset.lead });
      goal('lead_' + form.dataset.lead);
    } catch {
      const t = document.body.dataset.phone || '';
      err.textContent = 'Не получилось отправить. Попробуйте ещё раз или позвоните: ';
      const a = document.createElement('a');
      a.href = 'tel:' + t.replace(/[^\d+]/g, ''); a.textContent = t;
      err.append(a);
    }
    btn.disabled = false;
  };
});

// вкладки цен и форматов
$$('[data-tabs]').forEach(root => {
  const tabs = $$('[role=tab]', root);
  const pick = (i: number, focus = false) => {
    tabs.forEach((t, j) => { t.setAttribute('aria-selected', String(i === j)); t.tabIndex = i === j ? 0 : -1; $('#' + t.getAttribute('aria-controls'), root)!.hidden = i !== j; });
    root.dataset.active = String(i);
    if (focus) tabs[i].focus();
  };
  tabs.forEach((t, i) => {
    t.onclick = () => pick(i);
    t.onkeydown = e => { const k = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 0; if (k) { e.preventDefault(); pick((i + k + tabs.length) % tabs.length, true); } };
  });
  $$<SVGElement>('[data-pick]', root).forEach(p => p.addEventListener('click', () => pick(+p.dataset.pick!)));
});

// карусель
$$('[data-carousel]').forEach(root => {
  const sl = $$('.slide', root), dots = $$('.dots button', root), n = sl.length, st = $('.stage', root)!;
  let c = 0, x0 = 0;
  const go = (i: number) => {
    c = (i + n) % n;
    sl.forEach((s, j) => { const o = ((j - c + n + 2) % n) - 2; s.dataset.o = String(o); s.setAttribute('aria-hidden', String(o !== 0)); });
    dots.forEach((x, j) => x.setAttribute('aria-current', String(j === c)));
  };
  $('[data-prev]', root)!.onclick = () => go(c - 1);
  $('[data-next]', root)!.onclick = () => go(c + 1);
  dots.forEach((x, j) => { x.onclick = () => go(j); });
  st.addEventListener('pointerdown', e => { x0 = e.clientX; });
  st.addEventListener('pointerup', e => { const dx = e.clientX - x0; if (Math.abs(dx) > 40) go(c + (dx < 0 ? 1 : -1)); });
  go(0);
});

// сегодняшняя акция
const today = new Date().getDay();
$$('[data-day]').forEach(e => { if (+e.dataset.day! === today) e.classList.add('today'); });

// всплывающее окно: один раз за визит, не мешает заполнять квиз
const pop = $<HTMLDialogElement>('#popup');
if (pop) {
  let seen = false;
  try { seen = !!sessionStorage.getItem('pop'); } catch {}
  const open = () => {
    if (seen || busy || nav.classList.contains('open')) return;
    seen = true;
    try { sessionStorage.setItem('pop', '1'); } catch {}
    pop.showModal();
  };
  setTimeout(open, 45000);
  document.addEventListener('mouseout', e => { if (!e.relatedTarget && e.clientY <= 0) open(); });
  $('.x', pop)!.onclick = () => pop.close();
  $('a', pop)!.onclick = () => pop.close();
  pop.onclick = e => { if (e.target === pop) pop.close(); };
}

// cookie и метрика: счётчик грузится только после согласия
const ck = $('.cookie');
if (ck) {
  const load = () => {
    const w = window as any;
    w.ym = w.ym || function () { (w.ym.a = w.ym.a || []).push(arguments); };
    w.ym.l = Date.now();
    const s = document.createElement('script');
    s.async = true; s.src = 'https://mc.yandex.ru/metrika/tag.js';
    document.head.append(s);
    w.ym(+document.body.dataset.metrika!, 'init', { clickmap: true, trackLinks: true });
  };
  let v: string | null = null;
  try { v = localStorage.getItem('cookie'); } catch {}
  if (v === '1') load(); else if (v === null) ck.hidden = false;
  $$('[data-cookie]', ck).forEach(b => { b.onclick = () => { try { localStorage.setItem('cookie', b.dataset.cookie!); } catch {} ck.hidden = true; if (b.dataset.cookie === '1') load(); }; });
}
