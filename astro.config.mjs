import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
// Домен сайта. BASE_PATH нужен, только пока сайт открывается по адресу вида имя.github.io/репозиторий
const site = process.env.SITE_URL || 'https://tennis3030.ru';
export default defineConfig({ site, base: process.env.BASE_PATH || '/', integrations: [sitemap()] });
