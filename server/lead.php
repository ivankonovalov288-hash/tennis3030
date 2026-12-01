<?php
// Посредник между сайтом и Telegram-ботом. Лежит на хостинге REG.RU, адрес: https://tennis3030.online/lead.php
// Токен бота и ID чата — в файле lead-config.php ВНЕ папки сайта (см. README). Здесь секретов нет.
declare(strict_types=1);

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
const FORMS = ['quiz' => 'Квиз', 'gift' => 'Сертификат', 'events' => 'Корпоратив', 'holidays' => 'Праздник или турнир', 'sparring' => 'Спарринг'];
const RATE_LIMIT = 5;        // заявок
const RATE_WINDOW = 600;     // за 10 минут с одного адреса

function lead_clean($v, int $max = 80): string {
    if (!is_string($v)) return '';
    $v = trim(preg_replace('/[\x00-\x1F\x7F]/u', ' ', $v) ?? '');
    return mb_substr($v, 0, $max);
}

/** Проверяет заявку. Возвращает массив или null, если данные не годятся. */
function lead_parse($b): ?array {
    if (!is_array($b) || array_is_list_compat($b)) return null;
    $phone = lead_clean($b['phone'] ?? null, 20);
    if (!preg_match('/^\+7\d{10}$/', $phone) || ($b['consent'] ?? null) !== true) return null;
    $a = is_array($b['answers'] ?? null) ? $b['answers'] : [];
    $u = is_array($b['utm'] ?? null) ? $b['utm'] : [];
    $utm = [];
    foreach (UTM_KEYS as $k) { $v = lead_clean($u[$k] ?? null, 200); if ($v !== '') $utm[$k] = $v; }
    $ref = lead_clean($b['referrer'] ?? null, 300);
    return [
        'phone' => $phone, 'name' => lead_clean($b['name'] ?? null), 'source' => lead_clean($b['source'] ?? null, 20),
        'channel' => lead_clean($b['channel'] ?? null, 20), 'type' => lead_clean($b['type'] ?? null, 40),
        'answers' => ['level' => lead_clean($a['level'] ?? null), 'format' => lead_clean($a['format'] ?? null), 'time' => lead_clean($a['time'] ?? null)],
        'utm' => $utm, 'referrer' => preg_match('#^https?://#', $ref) ? $ref : '',
    ];
}

function array_is_list_compat(array $a): bool { return $a === [] ? false : array_keys($a) === range(0, count($a) - 1); }

/** Текст сообщения в чат (HTML-разметка Telegram), по образцу «Новая заявка с сайта». */
function lead_message(array $l): string {
    $row = function (string $k, string $v): ?string {
        return $v === '' ? null : '<b>' . $k . ':</b> ' . htmlspecialchars($v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    };
    $p = $l['phone'];
    $pretty = sprintf('+7 (%s) %s-%s-%s', substr($p, 2, 3), substr($p, 5, 3), substr($p, 8, 2), substr($p, 10, 2));
    $main = [$row('Телефон', $pretty), $row('Имя', $l['name']), $row('Форма', FORMS[$l['source']] ?? $l['source']), $row('Вариант', $l['type']),
        $row('Уровень', $l['answers']['level']), $row('Формат', $l['answers']['format']), $row('Время', $l['answers']['time']), $row('Связь', $l['channel'])];
    $from = [];
    foreach (UTM_KEYS as $k) $from[] = $row($k, $l['utm'][$k] ?? '');
    $from[] = $row('Источник перехода', $l['referrer'] !== '' ? $l['referrer'] : 'прямой заход');
    return implode("\n", array_merge(['<b>Новая заявка с сайта</b>', ''], array_values(array_filter($main)), [''], array_values(array_filter($from))));
}

/** Не более RATE_LIMIT заявок за RATE_WINDOW секунд с одного адреса. Хранит только хэш адреса. */
function lead_rate_ok(string $file, string $ip, int $now): bool {
    $fh = @fopen($file, 'c+');
    if (!$fh) return true; // не удалось открыть файл — не блокируем людей
    flock($fh, LOCK_EX);
    $data = json_decode(stream_get_contents($fh) ?: '{}', true) ?: [];
    foreach ($data as $k => $ts) { $data[$k] = array_values(array_filter($ts, fn($t) => $now - $t < RATE_WINDOW)); if (!$data[$k]) unset($data[$k]); }
    $key = hash('sha256', $ip);
    $ok = count($data[$key] ?? []) < RATE_LIMIT;
    if ($ok) $data[$key][] = $now;
    ftruncate($fh, 0); rewind($fh); fwrite($fh, json_encode($data));
    flock($fh, LOCK_UN); fclose($fh);
    return $ok;
}

// Адрес Telegram API. С хостинга REG.RU api.telegram.org недоступен, поэтому в lead-config.php можно указать пересыльщик на VPS (telegram_api).
$GLOBALS['TG_API'] = 'https://api.telegram.org';

function lead_send_telegram(string $token, string $chat, string $text): bool {
    $body = json_encode(['chat_id' => $chat, 'text' => $text, 'parse_mode' => 'HTML', 'link_preview_options' => ['is_disabled' => true]]);
    $ctx = stream_context_create(['http' => ['method' => 'POST', 'header' => "Content-Type: application/json\r\n", 'content' => $body, 'timeout' => 8, 'ignore_errors' => true]]);
    $res = @file_get_contents($GLOBALS['TG_API'] . '/bot' . $token . '/sendMessage', false, $ctx);
    $json = $res ? json_decode($res, true) : null;
    return is_array($json) && ($json['ok'] ?? false) === true;
}

/**
 * Обработка запроса. Возвращает [код ответа, заголовки, тело]. Всё внешнее передаётся параметрами — так это можно проверить тестами.
 * $cfg: allowed_origins, bot_token, chat_id, rate_file; $send: функция отправки в Telegram.
 */
function lead_handle(string $method, string $origin, string $ip, string $raw, array $cfg, callable $send, int $now): array {
    $allowed = in_array($origin, $cfg['allowed_origins'], true);
    $h = ['Content-Type' => 'application/json', 'Vary' => 'Origin', 'X-Content-Type-Options' => 'nosniff'];
    if ($allowed) $h += ['Access-Control-Allow-Origin' => $origin, 'Access-Control-Allow-Headers' => 'Content-Type', 'Access-Control-Allow-Methods' => 'POST, OPTIONS'];
    $out = fn(int $code, bool $ok) => [$code, $h, json_encode(['ok' => $ok])];
    if (!$allowed) return $out(403, false);
    if ($method === 'OPTIONS') return [204, $h, ''];
    if ($method !== 'POST') return $out(405, false);
    if ($raw === '' || strlen($raw) > 5000) return $out(400, false);
    $body = json_decode($raw, true);
    if (!is_array($body)) return $out(400, false);
    if (!empty($body['website'])) return $out(200, true); // ловушка для ботов: делаем вид, что всё хорошо
    $lead = lead_parse($body);
    if (!$lead) return $out(400, false);
    if (!lead_rate_ok($cfg['rate_file'], $ip, $now)) return $out(429, false);
    if (($cfg['bot_token'] ?? '') === '' || ($cfg['chat_id'] ?? '') === '') return $out(500, false);
    $sent = $send($cfg['bot_token'], (string)$cfg['chat_id'], lead_message($lead));
    if (!$sent) error_log('lead: не доставлена в Telegram');
    // посетитель видит «принята» только если бот действительно получил заявку
    return $out($sent ? 200 : 502, $sent);
}

/** Запрос к Telegram API без отправки сообщений. Возвращает [дошёл ли запрос, ответ Telegram или текст ошибки]. */
function lead_tg_call(string $token, string $method, array $params = []): array {
    $url = $GLOBALS['TG_API'] . '/bot' . $token . '/' . $method . ($params ? '?' . http_build_query($params) : '');
    $ctx = stream_context_create(['http' => ['timeout' => 8, 'ignore_errors' => true]]);
    $res = @file_get_contents($url, false, $ctx);
    if ($res === false) { $e = error_get_last(); return [false, preg_replace(['/bot[0-9]+:[\w-]+/', '#https?://[^\s)]+#'], ['bot***', '***'], $e['message'] ?? 'нет ответа')]; }
    return [true, json_decode($res, true)];
}

/** Самопроверка ?diag=<diag_key>: токен, связь с Telegram и доступ бота к чату. Ничего не отправляет в чат и не показывает секреты. */
function lead_diag(array $cfg): array {
    $r = ['config' => !empty($cfg['allowed_origins']), 'token_set' => ($cfg['bot_token'] ?? '') !== '' && strpos((string)$cfg['bot_token'], 'ВСТАВЬТЕ') === false,
        'chat_set' => ($cfg['chat_id'] ?? '') !== '', 'via_vps' => $GLOBALS['TG_API'] !== 'https://api.telegram.org', 'php' => PHP_VERSION, 'url_fopen' => (bool)ini_get('allow_url_fopen'), 'openssl' => extension_loaded('openssl')];
    if (!$r['token_set']) return $r;
    [$reach, $me] = lead_tg_call((string)$cfg['bot_token'], 'getMe');
    $r['telegram_reachable'] = $reach;
    if (!$reach) { $r['network_error'] = $me; return $r; }
    $r['token_ok'] = ($me['ok'] ?? false) === true;
    $r['bot'] = $me['result']['username'] ?? ($me['description'] ?? null);
    if (!$r['token_ok'] || !$r['chat_set']) return $r;
    [, $chat] = lead_tg_call((string)$cfg['bot_token'], 'getChat', ['chat_id' => $cfg['chat_id']]);
    $r['chat_ok'] = ($chat['ok'] ?? false) === true;
    $r['chat'] = $r['chat_ok'] ? ($chat['result']['type'] ?? '') . ': ' . ($chat['result']['title'] ?? '') : ($chat['description'] ?? null);
    if (!$r['chat_ok'] && isset($chat['parameters']['migrate_to_chat_id'])) $r['chat_moved_to'] = $chat['parameters']['migrate_to_chat_id'];
    return $r;
}

// Запуск на хостинге (в тестах этот блок пропускается)
if (PHP_SAPI !== 'cli') {
    // настройки ищутся выше папки сайта; запасной вариант — рядом с lead.php (его закрывает .htaccess)
    $cfg = [];
    foreach ([dirname(__DIR__, 2), dirname(__DIR__), __DIR__] as $dir) {
        if (is_file($dir . '/lead-config.php')) { $cfg = require $dir . '/lead-config.php'; break; }
    }
    // подсказка для проверки: нашёл ли посредник настройки (без самих настроек)
    header('X-Lead-Config: ' . (is_array($cfg) && !empty($cfg['allowed_origins']) ? 'ok' : 'missing'));
    $cfg = is_array($cfg) ? $cfg : [];
    $cfg += ['allowed_origins' => [], 'bot_token' => '', 'chat_id' => '', 'rate_file' => sys_get_temp_dir() . '/lead-rate-' . md5(__DIR__) . '.json'];
    if (!empty($cfg['telegram_api'])) $GLOBALS['TG_API'] = rtrim((string)$cfg['telegram_api'], '/');
    // самопроверка только по ключу из lead-config.php ('diag_key'); без ключа выключена
    $diagKey = (string)($cfg['diag_key'] ?? '');
    if ($diagKey !== '' && is_string($_GET['diag'] ?? null) && hash_equals($diagKey, $_GET['diag'])) {
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(lead_diag($cfg), JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
        exit;
    }
    [$code, $headers, $body] = lead_handle(
        $_SERVER['REQUEST_METHOD'] ?? 'GET', $_SERVER['HTTP_ORIGIN'] ?? '', $_SERVER['REMOTE_ADDR'] ?? '',
        (string)file_get_contents('php://input'), $cfg, 'lead_send_telegram', time()
    );
    http_response_code($code);
    foreach ($headers as $k => $v) header("$k: $v");
    echo $body;
}
