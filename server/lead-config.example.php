<?php
// ОБРАЗЕЦ. Настоящий файл называется lead-config.php и лежит на хостинге ВНЕ папки сайта:
// на два уровня выше lead.php (рядом с папкой www). В репозиторий настоящий файл не попадает.
return [
    // сайты, с которых принимаются заявки
    'allowed_origins' => [
        'https://tennis3030.ru',
        'https://www.tennis3030.ru',
        'https://ivankonovalov288-hash.github.io',
    ],
    'bot_token' => 'ВСТАВЬТЕ_ТОКЕН_ОТ_BOTFATHER',
    'chat_id' => 'ВСТАВЬТЕ_ID_ЧАТА', // у группы начинается с минуса, например -1001234567890
    // необязательно: пересыльщик на VPS, если с хостинга api.telegram.org недоступен
    // 'telegram_api' => 'https://tg.tennis3030.online/СЕКРЕТНЫЙ_ПУТЬ',
];
