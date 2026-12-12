import { escapeHtml } from './escapeHtml.js'

export interface PageShellOptions {
  title: string
  description: string
  canonicalPath: string
  body: string
  now?: Date
  phone?: string
  email?: string
}

const SITE_ORIGIN = 'https://planetaup.ru'
const DEFAULT_PHONE = '+7 (962) 908-05-54'
const DEFAULT_EMAIL = 'aleksandra.danichek@mail.ru'

/** `+7 (962) 908-05-54` → `tel:+79629080554` */
function telHref(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '')
  return `tel:${digits.startsWith('+') ? digits : `+${digits}`}`
}

/**
 * Общий каркас серверных страниц (`/payment`, `/oferta`).
 *
 * Визуальные токены скопированы из `src/index.css` — тёмная «космическая»
 * тема сайта: near-black фон, фиолетовый акцент, Playfair Display в
 * заголовках, Inter в тексте. Страница должна выглядеть как продолжение
 * сайта, а не как платёжная форма банка.
 *
 * Никакого JavaScript: всё, что видит пользователь и модератор банка,
 * находится в этом HTML.
 */
export function renderPageShell(options: PageShellOptions): string {
  const year = (options.now ?? new Date()).getUTCFullYear()
  const phone = options.phone?.trim() || DEFAULT_PHONE
  const email = options.email?.trim() || DEFAULT_EMAIL
  const title = escapeHtml(options.title)
  const description = escapeHtml(options.description)
  const canonical = `${SITE_ORIGIN}${options.canonicalPath}`

  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Планета UP">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${canonical}">
<meta name="theme-color" content="#0a0a0a">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Playfair+Display:wght@400;700;900&display=swap" rel="stylesheet">
<style>
:root{
  --bg:#0a0a0a;--surface:#141414;--text:#f2f2f2;--muted:#888888;
  --accent:#a855f7;--accent-soft:rgba(168,85,247,.12);--border:#262626;
  --radius:1rem;
}
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{
  margin:0;background:var(--bg);color:var(--text);
  font-family:'Inter',system-ui,-apple-system,sans-serif;
  font-size:16px;line-height:1.65;
  display:flex;min-height:100vh;flex-direction:column;
}
a{color:var(--accent);text-decoration:none}
a:hover,a:focus-visible{text-decoration:underline}
/* Внутри текста ссылка должна отличаться не только цветом (a11y). */
.note a,.legal a,.list a,.requisites a{text-decoration:underline;text-underline-offset:2px}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:4px}
.glow{
  position:fixed;inset:0;z-index:0;pointer-events:none;
  background:
    radial-gradient(60% 40% at 50% -5%,rgba(168,85,247,.22),transparent 70%),
    radial-gradient(45% 30% at 88% 6%,rgba(88,28,135,.28),transparent 72%);
}
.container{width:100%;max-width:72rem;margin:0 auto;padding:0 1rem}
.site-header,.site-footer,main{position:relative;z-index:1}
.site-header{position:sticky;top:0;z-index:50;padding:.75rem 1rem 0}
/* Та же «карточная» шапка, что на главной: glass-surface + rounded-2xl. */
.nav-shell{
  max-width:72rem;margin:0 auto;border-radius:1rem;
  background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.15);
  backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
}
.nav-row{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.75rem 1.5rem}
.brand{
  display:flex;align-items:center;gap:.625rem;text-decoration:none;
  font-size:1.125rem;font-weight:700;letter-spacing:.02em;color:var(--text);
}
.brand:hover{text-decoration:none;color:var(--text)}
.brand img{height:2rem;width:auto;display:block}
.header-nav{display:flex;align-items:center;gap:.25rem}
.header-nav a{
  display:flex;align-items:center;gap:.25rem;
  padding:.5rem 1rem;border-radius:.75rem;
  font-size:.875rem;font-weight:500;color:var(--muted);
  transition:background-color .2s ease,color .2s ease;text-decoration:none;
}
.header-nav a:hover{background:rgba(255,255,255,.06);color:var(--text);text-decoration:none}
.header-nav .caret{font-size:.75rem;line-height:1}
main{flex:1;padding:2.5rem 0 3.5rem}
.hero{text-align:center;padding:1rem 0 2rem}
.page-title{
  font-family:'Playfair Display',Georgia,serif;font-weight:900;
  font-size:clamp(2rem,5vw,3.5rem);line-height:1.05;letter-spacing:-.03em;
  margin:0 0 1rem;
}
.accent-line{width:40px;height:4px;border-radius:2px;background:var(--accent);margin:0 auto 1.25rem}
.lead{max-width:46rem;margin:0 auto;color:var(--muted);font-size:1.0625rem}
.block{margin-top:2.5rem}
.section-title{
  font-family:'Playfair Display',Georgia,serif;font-weight:700;
  font-size:clamp(1.35rem,3vw,1.75rem);letter-spacing:-.02em;
  margin:0 0 1.5rem;text-align:center;
}
.section-title::after{
  content:"";display:block;width:40px;height:4px;border-radius:2px;
  background:var(--accent);margin:.75rem auto 0;
}
.table-wrap{overflow-x:auto;border:1px solid var(--border);border-radius:var(--radius);background:var(--surface)}
table{width:100%;border-collapse:collapse;min-width:34rem;font-size:.95rem}
caption{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
thead th{
  text-align:left;font-weight:600;font-size:.8rem;letter-spacing:.08em;text-transform:uppercase;
  color:var(--muted);padding:.875rem 1rem;border-bottom:1px solid var(--border);
}
tbody td{padding:1rem;vertical-align:top;border-bottom:1px solid var(--border)}
tbody tr:last-child td{border-bottom:0}
.tariff-name{font-weight:600;color:var(--text);white-space:nowrap}
.tariff-price{font-weight:700;color:var(--accent);white-space:nowrap;font-variant-numeric:tabular-nums}
.tariff-conditions{color:var(--muted);font-size:.85rem}
.note{
  margin:1.25rem 0 0;padding:.875rem 1rem;border-radius:var(--radius);
  border:1px solid var(--border);background:var(--surface);color:var(--muted);font-size:.925rem;
}
.note-accent{background:var(--accent-soft);border-color:rgba(168,85,247,.35);color:var(--text)}
.list{list-style:none;margin:0;padding:0;display:grid;gap:.75rem}
.list li{position:relative;padding-left:1.5rem;color:var(--muted)}
.list li::before{
  content:"";position:absolute;left:0;top:.55em;width:.5rem;height:.5rem;
  border-radius:50%;background:var(--accent);
}
.docs{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(16rem,1fr))}
.doc-card{
  display:flex;flex-direction:column;gap:.25rem;padding:1.5rem;
  border:1px solid rgba(255,255,255,.15);border-radius:var(--radius);
  background:rgba(255,255,255,.08);color:var(--text);font-weight:600;
  backdrop-filter:blur(12px);
  transition:border-color .2s ease,background .2s ease;
}
.doc-card span{color:var(--muted);font-weight:400;font-size:.875rem}
.doc-card:hover{border-color:rgba(168,85,247,.5);background:rgba(168,85,247,.08);text-decoration:none}
.requisites{margin:0;padding:1.25rem;border:1px solid var(--border);border-radius:var(--radius);background:var(--surface)}
.requisites div{display:grid;grid-template-columns:11rem 1fr;gap:.5rem 1rem;padding:.5rem 0;border-bottom:1px solid var(--border)}
.requisites div:last-child{border-bottom:0}
.requisites dt{color:var(--muted);font-size:.875rem}
.requisites dd{margin:0;font-size:.95rem;overflow-wrap:anywhere}
.site-footer{border-top:1px solid var(--border);padding:1.5rem 0;color:var(--muted);font-size:.85rem}
.footer-row{display:flex;flex-wrap:wrap;gap:.75rem 1.5rem;align-items:center;justify-content:space-between}
.footer-nav{display:flex;flex-wrap:wrap;gap:1rem}
.footer-nav a{color:var(--muted)}
.footer-nav a:hover{color:var(--accent)}
.legal{max-width:52rem}
.legal h1{font-family:'Playfair Display',Georgia,serif;font-weight:900;font-size:clamp(1.75rem,4vw,2.75rem);line-height:1.1;letter-spacing:-.03em;margin:0 0 1.5rem}
.legal h2{font-family:'Playfair Display',Georgia,serif;font-size:clamp(1.2rem,2.5vw,1.5rem);margin:2rem 0 .75rem;letter-spacing:-.01em}
.legal h3{font-size:1.05rem;margin:1.5rem 0 .5rem}
.legal p,.legal li{color:var(--muted)}
.legal strong{color:var(--text)}
.legal hr{border:0;border-top:1px solid var(--border);margin:2rem 0}
.legal ul{padding-left:1.25rem}
.legal li{margin:.35rem 0}
@media (min-width:768px){
  main{padding:3.5rem 0 5rem}
  .block{margin-top:3.5rem}
  .hero{padding:1.5rem 0 2.5rem}
}
@media (max-width:767px){
  /* На сайте ниже md навигация живёт в бургере (JS); здесь ссылки — в подвале. */
  .header-nav{display:none}
  .nav-row{padding:.625rem 1rem}
}
@media (max-width:640px){
  .table-wrap{border:0;background:transparent;overflow:visible}
  table{min-width:0;display:block}
  thead{display:none}
  tbody,tr,td{display:block}
  tr{
    border:1px solid var(--border);border-radius:var(--radius);
    background:var(--surface);padding:.875rem 1rem;margin-bottom:.75rem;
  }
  tbody td{border:0;padding:.35rem 0}
  tbody td::before{
    content:attr(data-label);display:block;font-size:.7rem;letter-spacing:.08em;
    text-transform:uppercase;color:var(--muted);margin-bottom:.15rem;
  }
  .tariff-name{font-size:1.05rem;white-space:normal;overflow-wrap:anywhere;word-break:break-word}
  .tariff-price{font-size:1.15rem}
}
@media (max-width:480px){
  .requisites div{grid-template-columns:1fr;gap:.15rem}
  .header-nav{gap:.75rem;font-size:.85rem}
}
</style>
</head>
<body>
<div class="glow" aria-hidden="true"></div>
<header class="site-header">
  <div class="nav-shell">
    <div class="nav-row">
      <a class="brand" href="/">
        <img src="/media/logo/logo-white.png" alt="Планета UP" width="32" height="32">
        <span>Планета UP</span>
      </a>
      <nav class="header-nav" aria-label="Основная навигация">
        <a href="/">Главная</a>
        <a href="/#adults">Услуги <span class="caret" aria-hidden="true">▾</span></a>
        <a href="/#team">Студия <span class="caret" aria-hidden="true">▾</span></a>
        <a href="/#reviews">Инфо <span class="caret" aria-hidden="true">▾</span></a>
      </nav>
    </div>
  </div>
</header>
<main id="main">
  <div class="container">
${options.body}
  </div>
</main>
<footer class="site-footer">
  <div class="container footer-row">
    <p style="margin:0">© ${year} Планета UP · ИП Даничек А. А. · <a href="${telHref(phone)}">${escapeHtml(phone)}</a> · <a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></p>
    <nav class="footer-nav" aria-label="Ссылки в подвале">
      <a href="/">На главную</a>
      <a href="/payment">Оплата</a>
      <a href="/oferta">Оферта</a>
      <a href="/soglasie">Согласие</a>
      <a href="/privacy">Политика</a>
    </nav>
  </div>
</footer>
</body>
</html>`
}
