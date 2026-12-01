const base = import.meta.env.BASE_URL.replace(/\/$/, '');
export const u = (p: string) => base + (p.startsWith('/') ? p : '/' + p);
export const tel = (p: string) => 'tel:' + p.replace(/[^\d+]/g, '');
