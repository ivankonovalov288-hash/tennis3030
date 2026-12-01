<?php
// Тесты посредника: php server/test.php (на GitHub запускаются при каждой публикации)
declare(strict_types=1);
require __DIR__ . '/lead.php';

$fails = 0;
function check(string $name, bool $ok): void { global $fails; echo ($ok ? '✔ ' : '✖ ') . $name . "\n"; if (!$ok) $fails++; }

$rate = sys_get_temp_dir() . '/lead-rate-test-' . getmypid() . '.json';
$cfg = ['allowed_origins' => ['https://tennis3030.ru'], 'bot_token' => 'b', 'chat_id' => '-1', 'rate_file' => $rate];
$good = ['phone' => '+79990000000', 'consent' => true, 'source' => 'quiz', 'answers' => ['level' => 'A']];
$last = null;
$ok = function ($t, $c, $text) use (&$last) { $last = compact('t', 'c', 'text'); return true; };
$fail = fn() => false;
$call = fn($body, $send, $origin = 'https://tennis3030.ru', $ip = null, $method = 'POST') =>
    lead_handle($method, $origin, $ip ?? (string)mt_rand(), is_string($body) ? $body : json_encode($body), $cfg, $send, 1000);

check('проверка данных', lead_parse($good) !== null && lead_parse(['consent' => false] + $good) === null
    && lead_parse(['phone' => '1'] + $good) === null && lead_parse([1, 2]) === null);

$m = lead_message(lead_parse($good + ['utm' => ['utm_source' => 'yandex', 'utm_term' => 'теннис <b>', 'evil' => 'x'], 'referrer' => 'https://yandex.ru/']));
check('сообщение как в образце', str_starts_with($m, '<b>Новая заявка с сайта</b>') && str_contains($m, '<b>Телефон:</b> +7 (999) 000-00-00')
    && str_contains($m, '<b>Форма:</b> Квиз') && str_contains($m, '<b>utm_source:</b> yandex') && str_contains($m, 'теннис &lt;b&gt;')
    && !str_contains($m, 'evil') && str_contains($m, '<b>Источник перехода:</b> https://yandex.ru/'));
$m2 = lead_message(lead_parse($good + ['referrer' => 'javascript:alert(1)']));
check('без меток — прямой заход', str_contains($m2, 'прямой заход') && !str_contains($m2, 'utm_') && !str_contains($m2, 'javascript'));

check('чужой сайт', $call($good, $ok, 'https://evil.ru')[0] === 403);
check('предварительный запрос браузера', $call('', $ok, 'https://tennis3030.ru', null, 'OPTIONS')[0] === 204);
$r = $call($good, $ok);
check('доставлено в чат', $r[0] === 200 && $last['c'] === '-1' && str_contains($last['text'], 'Квиз') && $r[1]['Access-Control-Allow-Origin'] === 'https://tennis3030.ru');
check('бот недоступен — ошибка', $call($good, $fail)[0] === 502);
check('битый JSON', $call('{', $ok)[0] === 400);
check('ловушка для ботов', ($last = null) === null && $call($good + ['website' => 'x'], $ok)[0] === 200 && $last === null);
for ($i = 0; $i < 5; $i++) $call($good, $ok, 'https://tennis3030.ru', 'same');
check('лимит заявок', $call($good, $ok, 'https://tennis3030.ru', 'same')[0] === 429);
check('нет настроек — ошибка, а не «принята»', lead_handle('POST', 'https://tennis3030.ru', 'x', json_encode($good), ['bot_token' => ''] + $cfg, $ok, 1000)[0] === 500);

@unlink($rate);
echo $fails ? "Провалено: $fails\n" : "Все проверки прошли\n";
exit($fails ? 1 : 0);
