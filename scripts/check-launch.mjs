// Не даёт опубликовать сайт с заглушками, когда draft выключен.
import { site, show, prices, promos, coaches } from '../src/data/site.ts';
if (site.draft) { console.log('Черновик: проверка заглушек пропущена.'); process.exit(0); }
const p = [];
const zero = s => /^[−-]?0[0 ]*(%| ₽)$/.test(s.trim());
if (!site.name || site.name === 'Название школы') p.push('название школы');
if (/000\) 000/.test(site.phone)) p.push('телефон');
if (/уточня/i.test(site.address + site.legalName + site.quizGift)) p.push('адрес, реквизиты или подарок за квиз');
if (!site.legalInn) p.push('ИНН');
prices.flatMap(g => g.plans).forEach(x => zero(x.price) && p.push('цена «' + x.name + '»'));
if (show.promo) promos.forEach(x => zero(x.value) && p.push('акция ' + x.day));
coaches.forEach(c => /Имя тренера|уточня/i.test(c.name + c.role + c.facts) && p.push('тренер «' + c.name + '»'));
if (p.length) { console.error('Остались заглушки:\n- ' + p.join('\n- ')); process.exit(1); }
console.log('Заглушек не найдено.');
