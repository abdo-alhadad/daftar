// دفتر — API + واجهة على Cloudflare Worker، والوصفات في D1

const CUISINES = ['مصري', 'شامي', 'خليجي', 'إيطالي', 'هندي'];

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type',
      'access-control-allow-methods': 'GET,POST,DELETE,OPTIONS'
    }
  });

const clean = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const toInt = (v, min, max) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
};

const row = (r) => ({
  id: r.id,
  title: r.title,
  cuisine: r.cuisine,
  minutes: r.minutes,
  servings: r.servings,
  ingredients: r.ingredients,
  steps: r.steps,
  cooked: r.cooked,
  created_at: r.created_at
});

async function api(request, env, url) {
  const path = url.pathname.replace(/\/+$/, '');
  const db = env.DB;

  if (request.method === 'OPTIONS') return json({ ok: true });

  if (path === '/api/recipes' && request.method === 'GET') {
    const cuisine = clean(url.searchParams.get('cuisine'), 20);
    const stmt = cuisine && CUISINES.includes(cuisine)
      ? db.prepare('SELECT * FROM recipes WHERE cuisine = ? ORDER BY id DESC').bind(cuisine)
      : db.prepare('SELECT * FROM recipes ORDER BY id DESC');
    const { results } = await stmt.all();
    const stats = await db
      .prepare(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM(cooked), 0) AS cooked_total,
                COALESCE(ROUND(AVG(minutes)), 0) AS avg_minutes,
                COALESCE(MAX(cooked), 0) AS top_cooked
         FROM recipes`
      )
      .first();
    const top = await db
      .prepare('SELECT title, cooked FROM recipes ORDER BY cooked DESC, id ASC LIMIT 1')
      .first();
    return json({
      recipes: results.map(row),
      stats: {
        total: stats.total,
        cooked_total: stats.cooked_total,
        avg_minutes: stats.avg_minutes,
        top_title: top && top.cooked > 0 ? top.title : null,
        top_cooked: stats.top_cooked
      }
    });
  }

  if (path === '/api/recipes' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const title = clean(body.title, 60);
    const cuisine = clean(body.cuisine, 20);
    const minutes = toInt(body.minutes, 1, 600);
    const servings = toInt(body.servings, 1, 50);
    const ingredients = clean(body.ingredients, 600);
    const steps = clean(body.steps, 900);

    if (title.length < 2) return json({ error: 'title_required' }, 400);
    if (!CUISINES.includes(cuisine)) return json({ error: 'bad_cuisine' }, 400);
    if (minutes === null) return json({ error: 'bad_minutes' }, 400);
    if (servings === null) return json({ error: 'bad_servings' }, 400);
    if (ingredients.length < 3) return json({ error: 'ingredients_required' }, 400);

    const info = await db
      .prepare('INSERT INTO recipes (title, cuisine, minutes, servings, ingredients, steps) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(title, cuisine, minutes, servings, ingredients, steps)
      .run();
    const created = await db.prepare('SELECT * FROM recipes WHERE id = ?').bind(info.meta.last_row_id).first();
    return json(row(created), 201);
  }

  if (path.startsWith('/api/recipes/') && path.endsWith('/cook') && request.method === 'POST') {
    const id = toInt(path.split('/')[3], 1, Number.MAX_SAFE_INTEGER);
    if (!id) return json({ error: 'bad_id' }, 400);
    const found = await db.prepare('SELECT id FROM recipes WHERE id = ?').bind(id).first();
    if (!found) return json({ error: 'not_found' }, 404);
    await db.prepare('UPDATE recipes SET cooked = cooked + 1 WHERE id = ?').bind(id).run();
    const updated = await db.prepare('SELECT * FROM recipes WHERE id = ?').bind(id).first();
    return json(row(updated));
  }

  if (path.startsWith('/api/recipes/') && request.method === 'DELETE') {
    const id = toInt(path.split('/').pop(), 1, Number.MAX_SAFE_INTEGER);
    if (!id) return json({ error: 'bad_id' }, 400);
    await db.prepare('DELETE FROM recipes WHERE id = ?').bind(id).run();
    return json({ ok: true, id });
  }

  return json({ error: 'not_found' }, 404);
}

const PAGE = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta name="description" content="ديمو لدفتر وصفات: أضف وصفة وسجل إنك طبختها، والبيانات بتتحفظ على السيرفر.">
<title>دفتر — ديمو وصفات (بيانات وهمية)</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@300;400;600;700&display=swap" rel="stylesheet">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' fill='%23fff'/%3E%3Crect x='6' y='6' width='52' height='52' fill='none' stroke='%230F0F10' stroke-width='5'/%3E%3Crect x='18' y='18' width='28' height='28' fill='%23FF2E63'/%3E%3C/svg%3E">
<style>
  :root{
    --paper:#FFFFFF; --ink:#0F0F10; --pink:#FF2E63; --muted:#6B6B70;
    --soft:#F4F4F2; --line:#0F0F10;
  }
  *{box-sizing:border-box}
  html,body{margin:0;background:var(--paper);color:var(--ink);
    font-family:"Readex Pro",system-ui,Tahoma,sans-serif;font-size:15px}
  ::selection{background:var(--pink);color:#fff}

  .demo-tag{position:fixed;inset-inline-start:0;top:0;z-index:60;background:var(--pink);color:#fff;
    font-size:11.5px;font-weight:600;letter-spacing:.4px;padding:7px 12px;border:2px solid var(--ink);border-inline-start:0;border-top:0}

  .wrap{max-width:1140px;margin:0 auto;padding:34px 20px 56px}

  header{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;
    border-bottom:3px solid var(--ink);padding-bottom:18px;margin-bottom:22px;flex-wrap:wrap}
  .brand h1{margin:0;font-size:44px;font-weight:700;letter-spacing:-2px;line-height:.95}
  .brand p{margin:8px 0 0;font-size:13px;color:var(--muted)}
  .brand p b{color:var(--ink)}
  .add-btn{background:var(--pink);color:#fff;border:2px solid var(--ink);border-radius:0;
    padding:12px 20px;font-family:inherit;font-size:14px;font-weight:600;cursor:pointer;
    box-shadow:4px 4px 0 var(--ink);transition:transform .08s,box-shadow .08s}
  .add-btn:hover{transform:translate(2px,2px);box-shadow:2px 2px 0 var(--ink)}

  .stats{display:grid;grid-template-columns:repeat(4,1fr);border:2px solid var(--ink);margin-bottom:20px}
  .stat{padding:14px 16px;border-inline-start:2px solid var(--ink)}
  .stat:first-child{border-inline-start:0}
  .stat span{display:block;font-size:11.5px;color:var(--muted);letter-spacing:.3px}
  .stat b{display:block;font-size:26px;font-weight:700;letter-spacing:-1px;margin-top:6px}
  .stat b.small{font-size:16px;letter-spacing:0;line-height:1.3}

  .chips{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px}
  .chip{background:#fff;border:2px solid var(--ink);border-radius:0;padding:7px 14px;
    font-family:inherit;font-size:12.5px;font-weight:600;cursor:pointer}
  .chip.on{background:var(--ink);color:#fff}
  .chip .n{color:var(--pink)}
  .chip.on .n{color:#FFC2D2}

  .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
  .card{border:2px solid var(--ink);padding:16px;background:#fff;display:flex;flex-direction:column;gap:10px}
  .card h3{margin:0;font-size:19px;font-weight:700;letter-spacing:-.5px;line-height:1.25}
  .meta{display:flex;gap:6px;flex-wrap:wrap;font-size:11.5px;color:var(--muted)}
  .meta span{border:1px solid #D8D8D4;padding:3px 8px}
  .ing{font-size:12.5px;color:#3A3A3E;line-height:1.75;margin:0;
    display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
  .foot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:auto;padding-top:10px;border-top:1px solid #E6E6E2}
  .count{font-size:12px;color:var(--muted)}
  .count b{color:var(--ink);font-size:15px}
  .cook{background:#fff;border:2px solid var(--ink);padding:8px 12px;font-family:inherit;
    font-size:12.5px;font-weight:600;cursor:pointer;box-shadow:3px 3px 0 var(--ink);transition:transform .08s,box-shadow .08s}
  .cook:hover{transform:translate(2px,2px);box-shadow:1px 1px 0 var(--ink)}
  .cook.hit{background:var(--pink);color:#fff}
  .del{background:none;border:0;color:#B5B5B2;font-size:18px;cursor:pointer;line-height:1;padding:2px 4px}
  .del:hover{color:var(--pink)}

  .empty{border:2px dashed #C9C9C5;padding:34px;text-align:center;color:var(--muted);font-size:13.5px;grid-column:1/-1}

  .sheet{position:fixed;inset:0;background:rgba(15,15,16,.55);z-index:80;display:flex;justify-content:flex-start}
  .panel{background:#fff;width:460px;max-width:100%;height:100%;overflow:auto;border-inline-end:3px solid var(--ink);padding:22px}
  .panel h2{margin:0 0 4px;font-size:24px;letter-spacing:-.8px}
  .panel p.sub{margin:0 0 18px;font-size:12.5px;color:var(--muted)}
  .field{display:flex;flex-direction:column;gap:6px;margin-bottom:12px}
  .field span{font-size:11.5px;color:var(--muted);letter-spacing:.2px}
  .field input,.field select,.field textarea{font-family:inherit;font-size:14px;padding:10px 12px;
    border:2px solid var(--ink);border-radius:0;background:#fff;color:var(--ink);outline:none;width:100%}
  .field textarea{min-height:74px;resize:vertical}
  .two{display:flex;gap:12px}
  .two > *{flex:1}
  .err{color:var(--pink);font-size:12.5px;min-height:16px;margin-bottom:8px}
  .panel .actions{display:flex;gap:10px;margin-top:6px}
  .save{background:var(--pink);color:#fff;border:2px solid var(--ink);padding:12px 20px;font-family:inherit;
    font-size:14px;font-weight:600;cursor:pointer;box-shadow:4px 4px 0 var(--ink)}
  .save:disabled{opacity:.6;cursor:default}
  .cancel{background:#fff;border:2px solid var(--ink);padding:12px 18px;font-family:inherit;font-size:14px;cursor:pointer}

  footer{margin-top:26px;color:#9B9B98;font-size:11.5px;text-align:center;line-height:1.9}
  @media (max-width:900px){
    .grid{grid-template-columns:1fr 1fr}
    .stats{grid-template-columns:1fr 1fr}
    .stat:nth-child(3){border-inline-start:0}
    .brand h1{font-size:34px}
  }
  @media (max-width:620px){.grid{grid-template-columns:1fr}}
</style>
</head>
<body>
<div class="demo-tag">ديمو · وصفات وهمية</div>
<div class="wrap">
  <header>
    <div class="brand">
      <h1>دفتر</h1>
      <p>دفتر وصفات صغير · كل وصفة وكل «طبختها» بتتحفظ على <b>السيرفر</b></p>
    </div>
    <button class="add-btn" id="open">+ وصفة جديدة</button>
  </header>

  <div class="stats">
    <div class="stat"><span>عدد الوصفات</span><b id="s-total">0</b></div>
    <div class="stat"><span>مرات الطبخ</span><b id="s-cooked">0</b></div>
    <div class="stat"><span>متوسط الوقت</span><b id="s-avg">0 د</b></div>
    <div class="stat"><span>أكتر وصفة اتطبخت</span><b class="small" id="s-top">—</b></div>
  </div>

  <div class="chips" id="chips"></div>
  <div class="grid" id="grid"></div>

  <footer>
    ديمو للعرض بس · الوصفات وهمية ومفيش أي بيانات شخصية<br>
    HTML + CSS + JavaScript عادي · Cloudflare Worker + D1
  </footer>
</div>

<div class="sheet" id="sheet" style="display:none">
  <div class="panel">
    <h2>وصفة جديدة</h2>
    <p class="sub">بتتحفظ في قاعدة البيانات على السيرفر، وبتفضل موجودة بعد الريفريش.</p>
    <label class="field"><span>اسم الوصفة</span><input id="f-title" placeholder="مثال: شكشوكة بالجبنة"></label>
    <div class="two">
      <label class="field"><span>المطبخ</span><select id="f-cuisine"></select></label>
      <label class="field"><span>الوقت (دقيقة)</span><input id="f-minutes" type="number" min="1" max="600" value="25"></label>
    </div>
    <label class="field"><span>عدد الأفراد</span><input id="f-servings" type="number" min="1" max="50" value="2"></label>
    <label class="field"><span>المكوّنات (كل مكوّن في سطر)</span><textarea id="f-ingredients" placeholder="طماطم&#10;بيض&#10;بصل"></textarea></label>
    <label class="field"><span>الخطوات (اختياري)</span><textarea id="f-steps" placeholder="شوّح البصل، بعدين ضيف الطماطم..."></textarea></label>
    <div class="err" id="f-err"></div>
    <div class="actions">
      <button class="save" id="save">أضف الوصفة</button>
      <button class="cancel" id="close">إلغاء</button>
    </div>
  </div>
</div>

<script>
const CUISINES = ['مصري', 'شامي', 'خليجي', 'إيطالي', 'هندي'];
const $ = (id) => document.getElementById(id);
let activeCuisine = '';

async function getJSON(url, options) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'failed');
  return data;
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function renderChips(recipes) {
  const box = $('chips');
  box.innerHTML = '';
  const counts = {};
  recipes.forEach((r) => { counts[r.cuisine] = (counts[r.cuisine] || 0) + 1; });
  const all = el('button', 'chip' + (activeCuisine === '' ? ' on' : ''), 'الكل ');
  const allN = el('span', 'n', String(recipes.length));
  all.appendChild(allN);
  all.addEventListener('click', () => { activeCuisine = ''; load(); });
  box.appendChild(all);
  CUISINES.forEach((c) => {
    const b = el('button', 'chip' + (activeCuisine === c ? ' on' : ''), c + ' ');
    b.appendChild(el('span', 'n', String(counts[c] || 0)));
    b.addEventListener('click', () => { activeCuisine = c; load(); });
    box.appendChild(b);
  });
}

function renderCard(r) {
  const card = el('article', 'card');
  card.appendChild(el('h3', null, r.title));

  const meta = el('div', 'meta');
  meta.appendChild(el('span', null, r.cuisine));
  meta.appendChild(el('span', null, r.minutes + ' دقيقة'));
  meta.appendChild(el('span', null, r.servings + ' أفراد'));
  card.appendChild(meta);

  const ing = el('p', 'ing', (r.ingredients || '').split('\\n').join(' · '));
  card.appendChild(ing);

  const foot = el('div', 'foot');
  const count = el('div', 'count');
  count.innerHTML = 'اتطبخت <b>' + r.cooked + '</b> مرة';
  const cook = el('button', 'cook', 'طبختها ✓');
  cook.addEventListener('click', async () => {
    cook.disabled = true;
    await getJSON('/api/recipes/' + r.id + '/cook', { method: 'POST' });
    cook.classList.add('hit');
    await load();
  });
  const del = el('button', 'del', '×');
  del.title = 'امسح الوصفة';
  del.addEventListener('click', async () => {
    await fetch('/api/recipes/' + r.id, { method: 'DELETE' });
    await load();
  });
  foot.appendChild(count);
  foot.appendChild(cook);
  foot.appendChild(del);
  card.appendChild(foot);
  return card;
}

async function load() {
  const q = activeCuisine ? '?cuisine=' + encodeURIComponent(activeCuisine) : '';
  const data = await getJSON('/api/recipes' + q);
  const grid = $('grid');
  grid.innerHTML = '';
  if (!data.recipes.length) {
    grid.appendChild(el('div', 'empty', 'مفيش وصفات هنا لسه — اضغط «وصفة جديدة»'));
  } else {
    data.recipes.forEach((r) => grid.appendChild(renderCard(r)));
  }
  $('s-total').textContent = data.stats.total;
  $('s-cooked').textContent = data.stats.cooked_total;
  $('s-avg').textContent = data.stats.avg_minutes + ' د';
  $('s-top').textContent = data.stats.top_title
    ? data.stats.top_title + ' (' + data.stats.top_cooked + ')'
    : '—';

  const all = await getJSON('/api/recipes');
  renderChips(all.recipes);
}

function openSheet() {
  $('sheet').style.display = 'flex';
  $('f-err').textContent = '';
  $('f-title').value = '';
  $('f-minutes').value = 25;
  $('f-servings').value = 2;
  $('f-ingredients').value = '';
  $('f-steps').value = '';
  $('f-title').focus();
}

async function save() {
  const btn = $('save');
  btn.disabled = true;
  $('f-err').textContent = '';
  try {
    await getJSON('/api/recipes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title: $('f-title').value,
        cuisine: $('f-cuisine').value,
        minutes: Number($('f-minutes').value),
        servings: Number($('f-servings').value),
        ingredients: $('f-ingredients').value,
        steps: $('f-steps').value
      })
    });
    $('sheet').style.display = 'none';
    activeCuisine = '';
    await load();
  } catch (e) {
    const map = {
      title_required: 'اكتب اسم الوصفة',
      ingredients_required: 'اكتب المكوّنات',
      bad_minutes: 'الوقت لازم يكون رقم من 1 لـ 600',
      bad_servings: 'عدد الأفراد لازم يكون من 1 لـ 50',
      bad_cuisine: 'اختار مطبخ من القائمة'
    };
    $('f-err').textContent = map[e.message] || 'حصلت مشكلة، جرب تاني';
  } finally {
    btn.disabled = false;
  }
}

$('open').addEventListener('click', openSheet);
$('close').addEventListener('click', () => { $('sheet').style.display = 'none'; });
$('save').addEventListener('click', save);
$('sheet').addEventListener('click', (e) => {
  if (e.target === $('sheet')) $('sheet').style.display = 'none';
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') $('sheet').style.display = 'none';
});

const sel = $('f-cuisine');
CUISINES.forEach((c) => {
  const o = document.createElement('option');
  o.value = c;
  o.textContent = c;
  sel.appendChild(o);
});

load().catch(() => {
  $('grid').innerHTML = '<div class="empty">مشكلة في تحميل البيانات</div>';
});
</script>
</body>
</html>`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/api/')) return await api(request, env, url);
      if (url.pathname === '/' || url.pathname === '/index.html') {
        return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
      return new Response('Not found', { status: 404 });
    } catch (err) {
      return json({ error: String(err) }, 500);
    }
  }
};
