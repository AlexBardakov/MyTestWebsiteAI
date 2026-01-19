// scripts/syncSigma.js
/**
 * Авто-выгрузка остатков из Sigma Cloud и импорт на сайт
 * URL/архитектуру не менял.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const fetch = require('node-fetch'); // v2
const FormData = require('form-data');

const SIGMA_LOGIN = process.env.SIGMA_LOGIN || '';
const SIGMA_PASSWORD = process.env.SIGMA_PASSWORD || '';
const SIGMA_URL = 'https://cloud.sigma.ru/products/remainders'; // неизменно
const SIGMA_WAREHOUSE = process.env.SIGMA_WAREHOUSE || '';
const REQUIRE_WAREHOUSE = process.env.SIGMA_WAREHOUSE_REQUIRED === '1';
const SITE_BASE = (process.env.SITE_BASE || 'http://localhost:3000').replace(/\/+$/, '');
const SYNC_LOGS_TOKEN = process.env.SYNC_LOGS_TOKEN || '';
const LOCK_FILE = process.env.LOCK_FILE || '';
const HEADLESS = process.env.HEADLESS !== 'false';
const DEBUG = !!process.env.DEBUG_SIGMA;
const NO_DISMISS = !!process.env.NO_DISMISS;

const TMP_DIR = path.resolve(process.cwd(), 'tmp');
const DOWNLOAD_DIR = path.join(TMP_DIR, 'downloads');
const DEBUG_DIR = path.join(TMP_DIR, 'debug');
const EXPORT_FILE = path.join(DOWNLOAD_DIR, 'remainders.xlsx');

function log(...a){ console.log('[SigmaSync]', ...a); }
function errlog(...a){ console.error('[SigmaSync]', ...a); }
function ensureDirs(){
  if (!fs.existsSync(DOWNLOAD_DIR)) fs.mkdirSync(DOWNLOAD_DIR,{recursive:true});
  if (!fs.existsSync(DEBUG_DIR)) fs.mkdirSync(DEBUG_DIR,{recursive:true});
}
async function shot(page, name){
  if (!DEBUG) return;
  try { await page.screenshot({ path: path.join(DEBUG_DIR, `${Date.now()}-${name}.png`), fullPage: true }); } catch {}
}
async function postSyncLog(status, message) {
  if (!SYNC_TOKEN) return;
  try {
    await fetch(`${SITE_BASE}/api/sync-logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-SYNC-TOKEN': SYNC_TOKEN },
      body: JSON.stringify({ status, message, source: 'script' }),
    });
  } catch (_) {}
}
async function waitAny(page, sels, t=30000){
  const s=Date.now();
  while(Date.now()-s<t){
    for(const sel of sels){
      try{ if(await page.$(sel)) return sel; }catch{}
    }
    await page.waitForTimeout(200);
  }
  return null;
}
async function clickFirst(page, sels, opts={}){
  for(const sel of sels){
    try{
      const loc=page.locator(sel).first();
      if(await loc.count()){
        await loc.scrollIntoViewIfNeeded().catch(()=>{});
        await loc.click({force:true,timeout:8000, ...opts}).catch(()=>{});
        return true;
      }
    }catch{}
  }
  return false;
}
async function fillFirst(page, sels, value){
  for(const sel of sels){
    try{
      const loc=page.locator(sel).first();
      if(await loc.count()){
        await loc.scrollIntoViewIfNeeded().catch(()=>{});
        await loc.click({force:true}).catch(()=>{});
        await loc.fill(String(value),{timeout:10000}).catch(()=>{});
        return true;
      }
    }catch{}
  }
  return false;
}
function cssEscape(s){ return String(s).replace(/["\\]/g,'\\$&'); }
function escapeRegExp(s){ return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

// программный клик
async function programmaticClick(page, selector){
  await page.evaluate((sel)=>{
    const el=document.querySelector(sel);
    if(!el) return;
    const evt=(type)=>el.dispatchEvent(new MouseEvent(type,{bubbles:true,cancelable:true,view:window}));
    evt('pointerdown'); evt('mousedown'); evt('pointerup'); evt('mouseup'); evt('click');
  }, selector).catch(()=>{});
}

/** закрытие помех + спец. глушилка #notificationMessage */
async function dismissOverlays(page){
  if (!NO_DISMISS) {
    await clickFirst(page, ['button:has-text("Хорошо")','text=/^Хорошо$/']);
    await clickFirst(page, ['[aria-label="Close"]','[aria-label="Закрыть"]','button:has-text("×")','.close','.ui-close,.icon-close','button:has-text("Закрыть")']);
  }
  try {
    const notif = page.locator('#notificationMessage').first();
    if (await notif.count()) {
      const closed =
        await clickFirst(page, ['#notificationMessage button[aria-label="Close"]','#notificationMessage button:has-text("Закрыть")','#notificationMessage .close','#notificationMessage [role="button"]']);
      if (!closed) {
        await page.addStyleTag({content:'#notificationMessage{opacity:0!important;pointer-events:none!important;display:none!important;}'}).catch(()=>{});
        await page.evaluate(()=>{ const n=document.querySelector('#notificationMessage'); if(n){ n.style.opacity='0'; n.style.pointerEvents='none'; n.style.display='none'; } });
      }
    }
  } catch {}
  try { await page.keyboard.press('Escape'); } catch {}
}

/** Экспорт-кнопка */
async function findExportButton(page){
  for (const sel of ['button:has-text("Экспорт")','[role="button"]:has-text("Экспорт")']){
    const loc = page.locator(sel).first();
    if (await loc.count()) return loc;
  }
  const icon = page.locator('span.dQaVw._39LHo').first();
  if (await icon.count()){
    const btn = icon.locator('xpath=ancestor-or-self::button[not(@disabled)]').first();
    if (await btn.count()) return btn;
    const roleBtn = icon.locator('xpath=ancestor::*[@role="button" and not(@aria-disabled="true")]').first();
    if (await roleBtn.count()) return roleBtn;
  }
  return null;
}
async function waitForExportActive(page, timeoutMs=15000){
  const start = Date.now();
  while (Date.now() - start < timeoutMs){
    const btn = await findExportButton(page);
    if (btn){
      try{
        if (await btn.isVisible()){
          const enabled = await btn.isEnabled().catch(()=>true);
          let ariaDisabled = false;
          try { ariaDisabled = (await btn.getAttribute('aria-disabled')) === 'true'; } catch {}
          if (enabled && !ariaDisabled) return btn;
        }
      }catch{}
    }
    await page.waitForTimeout(150);
  }
  return null;
}

/** выбор склада (как договаривались: ты можешь держать стрелку закомментированной) */
async function selectWarehouse(page, name) {
  if (!name) {
    if (REQUIRE_WAREHOUSE) throw new Error('Склад обязателен для экспорта');
    return true;
  }
  log('Выбор склада:', `"${name}"`);

  const triggerSel = 'div._2sBOZ._1NkKu';
  const valueSel   = 'div._2sBOZ._1NkKu > span._7d8OI';
  // const arrowSel   = 'div._2sBOZ._1NkKu > span._3cTsm'; // ← можно оставлять закомментированной
  const popupSel   = '.cYpaT._1Fduc';
  const optionByTestId = (v) => `.cYpaT._1Fduc ._b2ou[data-testid="${cssEscape(v)}"]`;

  const openHints = [
    '[role="option"]','[role="listbox"]','.listbox','.dropdown-menu','.SelectMenu','.menu',
    `${popupSel} ._b2ou`, `${popupSel}`, '#portal-root [role="option"]', '[data-state="open"] [role="option"]',
  ];
  const comboFallbacks = ['[role="combobox"]','button[aria-haspopup="listbox"]'];
  const exactNameRe = new RegExp(`^${escapeRegExp(name)}$`, 'i');

  const getCurrent = async () => {
    try { const t = await page.textContent(valueSel); if (t) return t.trim(); } catch {}
    for (const sel of [valueSel, ...comboFallbacks]) {
      try { const loc = page.locator(sel).first(); if (await loc.count()) return (await loc.innerText()).trim(); } catch {}
    }
    return '';
  };

  if ((await getCurrent()).match(exactNameRe)) { log('Склад уже выбран'); return true; }

  async function isMenuOpen(timeoutMs = 400) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      for (const sel of openHints) {
        try {
          const loc = page.locator(sel).first();
          if (await loc.count() && await loc.isVisible()) return true;
        } catch {}
      }
      await page.waitForTimeout(50);
    }
    return false;
  }

  async function tryPick(forceAttempt = false) {
    try {
      const ariaOpt = page.getByRole('option', { name, exact: true }).first();
      if (forceAttempt || (await ariaOpt.count() && await ariaOpt.isVisible()))
        await ariaOpt.click({ timeout: 1000 }).catch(()=>{});
    } catch {}
    try {
      const opt = page.locator(optionByTestId(name)).first();
      if (forceAttempt || (await opt.count() && await opt.isVisible())) {
        await opt.scrollIntoViewIfNeeded().catch(()=>{});
        await opt.click({ force: true, timeout: 1000 }).catch(()=>{});
      }
    } catch {}
    try {
      const candidate = page.locator('[role="option"], ._b2ou, .listbox li, .menu li, [data-testid]').filter({ hasText: name }).first();
      if (forceAttempt || (await candidate.count() && await candidate.isVisible()))
        await candidate.click({ timeout: 1000 }).catch(()=>{});
    } catch {}
    try {
      await page.locator(triggerSel).click({ force: true }).catch(()=>{});
      await page.keyboard.type(name, { delay: 30 }).catch(()=>{});
      await page.waitForTimeout(150);
      await page.keyboard.press('Enter').catch(()=>{});
    } catch {}

    await page.waitForTimeout(300);
    const chosen = await getCurrent();
    if (chosen.match(new RegExp(`^${escapeRegExp(name)}$`, 'i'))) {
      log('Склад выбран:', chosen);
      await shot(page, 'wh-selected');
      return true;
    }
    const exportBtn = await waitForExportActive(page, 300);
    if (exportBtn) {
      log('Склад косвенно подтверждён (Экспорт активен)');
      await shot(page, 'wh-export-active');
      return true;
    }
    return false;
  }

  async function tryOpenAndPick() {
    await dismissOverlays(page);
    try { await page.locator(triggerSel).focus(); } catch {}
    // если у тебя клик по стрелке закомментирован — просто оставляем следующие варианты:
    try { await page.locator(valueSel).click({ force: true, timeout: 800 }); } catch {}
    if (await isMenuOpen(500)) { if (await tryPick()) return true; }
    try { await page.locator(triggerSel).click({ force: true, timeout: 800 }); } catch {}
    if (await isMenuOpen(500)) { if (await tryPick()) return true; }
    await programmaticClick(page, triggerSel);
    if (await isMenuOpen(500)) { if (await tryPick()) return true; }
    for (const sel of comboFallbacks) {
      try {
        const loc = page.locator(sel).first();
        if (await loc.count()) {
          await loc.click({ force: true, timeout: 800 }).catch(()=>{});
          if (await isMenuOpen(500)) { if (await tryPick()) return true; }
          await loc.press('Enter').catch(()=>{});
          if (await isMenuOpen(500)) { if (await tryPick()) return true; }
          await loc.press(' ').catch(()=>{});
          if (await isMenuOpen(500)) { if (await tryPick()) return true; }
        }
      } catch {}
    }
    return await tryPick(true);
  }

  for (let attempt = 1; attempt <= 4; attempt++) {
    log(`Попытка раскрыть список и выбрать склад (#${attempt})`);
    if (await tryOpenAndPick()) return true;
    await page.keyboard.press('Escape').catch(()=>{});
    await page.waitForTimeout(200);
  }

  await shot(page, 'wh-select-failed');
  throw new Error(`Не удалось выбрать склад "${name}"`);
}

/** ——— upload + логирование ——— */
async function emitLog(status, message, source='script') {
  try {
    await fetch(`${SITE_BASE}/api/sync-logs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(SYNC_LOGS_TOKEN ? { 'Authorization': `Bearer ${SYNC_LOGS_TOKEN}` } : {}),
      },
      body: JSON.stringify({ status, message, source }),
    });
  } catch (e) { /* no-op */ }
}



async function uploadXlsxToSite(filePath){
  const form = new FormData();
  form.append('file', fs.createReadStream(filePath), { filename: 'sigma-remainders.xlsx' });

  const resp = await fetch(`${SITE_BASE}/api/products/import-remainders`, {
    method:'POST',
    headers: {
      ...form.getHeaders(),
      ...(SYNC_LOGS_TOKEN ? { 'Authorization': `Bearer ${SYNC_LOGS_TOKEN}` } : {}),
    },
    body: form
  });

  const text = await resp.text();
  let data=null; try{ data=JSON.parse(text); }catch{}
  if (!resp.ok) throw new Error((data?.error || data?.message || `Импорт не удался (${resp.status})`));

  if (data && typeof data === 'object' && data.updated === 0 && data.failed === 0) {
    await emitLog('ERROR', 'Импорт вернул 0 обновлений и 0 ошибок — проверьте соответствие файла и заголовков колонок', 'script');
  }

  await emitLog('OK', `Импорт завершён: обновлено ${data?.updated ?? '?'}, не найдены ${data?.failed ?? '?'}`, 'script');
  return data || text;
}

/** ——— основной процесс ——— */
async function exportRemainders(){
  ensureDirs();
  const browser = await chromium.launch({ headless: HEADLESS, args: ['--disable-dev-shm-usage'] });
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();

  try {
    log('Открываем cloud.sigma.ru…');
    await page.goto('https://cloud.sigma.ru/', { waitUntil:'domcontentloaded', timeout:60000 });
    await page.waitForLoadState('networkidle', { timeout:30000 }).catch(()=>{});
    await page.goto(SIGMA_URL, { waitUntil:'domcontentloaded', timeout:60000 }).catch(()=>{});
    await page.waitForLoadState('networkidle', { timeout:15000 }).catch(()=>{});

    // логин
    const emailSelectors=['[data-testid="email"]','input[placeholder*="Email"]','input[placeholder*="email"]','input[placeholder*="телефон"]','input[name="email"]','input[name="login"]','input[autocomplete="username"]','input[type="text"]','input[type="tel"]'];
    const passSelectors=['[data-testid="password"]','input[name="password"]','input[autocomplete="current-password"]','input[type="password"]','input[placeholder*="Пароль"]'];
    const openPwd=['text=Войти по паролю','text=По паролю','button:has-text("Войти по паролю")'];
    const submit=['[data-testid="login-submit"]','button:has-text("Войти")','button[type="submit"]','button:has-text("Продолжить")'];

    const emailSel = await waitAny(page, emailSelectors, 10000);
    if (emailSel) {
      log('Нашли поле логина:', emailSel);
      await clickFirst(page, openPwd).catch(()=>{});
      await shot(page, 'before-fill-email');
      if (!await fillFirst(page, emailSelectors, SIGMA_LOGIN)) { await shot(page,'email-not-filled'); throw new Error('Не удалось заполнить логин'); }
      const ps = await waitAny(page, passSelectors, 15000);
      if (!ps) { await shot(page,'no-password-field'); throw new Error('Поле пароля не появилось'); }
      if (!await fillFirst(page, passSelectors, SIGMA_PASSWORD)) { await shot(page,'password-not-filled'); throw new Error('Не удалось заполнить пароль'); }
      if (!await clickFirst(page, submit)) { await shot(page,'login-button-not-found'); throw new Error('Кнопка входа не найдена'); }
      await page.waitForNavigation({ waitUntil:'load', timeout:60000 }).catch(()=>{});
      await page.waitForLoadState('networkidle', { timeout:20000 }).catch(()=>{});
      await page.goto(SIGMA_URL, { waitUntil:'domcontentloaded', timeout:60000 }).catch(()=>{});
      await page.waitForLoadState('networkidle', { timeout:15000 }).catch(()=>{});
    } else {
      log('Поля логина не видно — возможно, уже авторизованы.');
    }

    if (SIGMA_WAREHOUSE) {
      await selectWarehouse(page, SIGMA_WAREHOUSE);
    } else if (REQUIRE_WAREHOUSE) {
      throw new Error('SIGMA_WAREHOUSE_REQUIRED=1, но SIGMA_WAREHOUSE не задан');
    }

    log('Ожидаем активной кнопки «Экспорт»…');
    let exportBtn = await waitForExportActive(page, 15000);
    if (!exportBtn) { await shot(page, 'export-btn-inactive'); throw new Error('Кнопка «Экспорт» не активна после выбора склада'); }
    await exportBtn.scrollIntoViewIfNeeded().catch(()=>{});
    await dismissOverlays(page);

    log('Экспорт в XLSX…');
    let download;
    for (let i=1; i<=3; i++){
      try {
        [download] = await Promise.all([
          page.waitForEvent('download', { timeout: 12000 }),
          exportBtn.click({ timeout: 5000 })
        ]);
        if (download) break;
      } catch {
        await dismissOverlays(page);
        [download] = await Promise.all([
          page.waitForEvent('download', { timeout: 12000 }),
          exportBtn.click({ timeout: 5000, force: true })
        ]).catch(()=>[null]);
        if (download) break;
        const handle = await exportBtn.elementHandle();
        if (handle) {
          await page.addStyleTag({content:'#notificationMessage{opacity:0!important;pointer-events:none!important;display:none!important;}'}).catch(()=>{});
          await page.evaluate((btn)=>{
            const evt=(type)=>btn.dispatchEvent(new MouseEvent(type,{bubbles:true,cancelable:true,view:window}));
            evt('pointerdown'); evt('mousedown'); evt('mouseup'); evt('pointerup'); evt('click');
          }, handle).catch(()=>{});
          download = await page.waitForEvent('download', { timeout: 12000 }).catch(()=>null);
          if (download) break;
        }
        exportBtn = await waitForExportActive(page, 5000) || exportBtn;
      }
    }
    if (!download) { await shot(page, 'export-final-fail'); throw new Error('Не удалось инициировать скачивание Excel'); }

    const tempPath = await download.path();
    if (!tempPath) { await shot(page,'no-download-path'); throw new Error('Не удалось получить путь к файлу'); }
    try { fs.unlinkSync(EXPORT_FILE); } catch {}
    fs.copyFileSync(tempPath, EXPORT_FILE);
    log('Файл скачан:', EXPORT_FILE);

    await browser.close();
    return EXPORT_FILE;
  } catch (e){
    await shot(page,'error');
    try { await browser.close(); } catch {}
    throw e;
  }
}

(async () => {
  if (!SIGMA_LOGIN || !SIGMA_PASSWORD) { errlog('SIGMA_LOGIN / SIGMA_PASSWORD не заданы.'); process.exit(1); }
  ensureDirs();
  try { fs.unlinkSync(EXPORT_FILE); } catch {}

  try {
    const file = await exportRemainders();
    const result = await uploadXlsxToSite(file);

    // Сформируем человекочитаемую сводку
    let msg = 'Импорт завершён';
    try {
      if (result && typeof result === 'object') {
        const parts = [];
        if (result.updated != null) parts.push(`обновлено: ${result.updated}`);
        if (result.failed  != null) parts.push(`ошибок: ${result.failed}`);
        msg = result.message ? `${result.message}${parts.length ? ` (${parts.join(', ')})` : ''}` :
              (parts.length ? `Импорт завершён (${parts.join(', ')})` : 'Импорт завершён');
      } else if (typeof result === 'string') {
        msg = result.length > 200 ? result.slice(0,200) + '…' : result;
      }
    } catch {}
    await emitLog('OK', msg, 'script');

    log('Готово.');
  } catch (e) {
    const reason = e?.message || String(e);
    await emitLog('ERROR', reason, 'script');
    errlog('Ошибка синхронизации Sigma:', reason);
    process.exitCode = 1;
  } finally {
    if (LOCK_FILE) { try { fs.unlinkSync(LOCK_FILE); } catch {} }
  }
})();
