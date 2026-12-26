function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getUpdatedText(entry) {
  const raw = (entry.updated || entry.update || entry.updated_at || entry.date || '').trim();
  return raw ? `更新 ${escapeHtml(raw)}` : '';
}

function setNavLink(el, targetEntry) {
  if (!el) return;
  const titleSpan = el.querySelector('.nav-title');
  if (!targetEntry) {
    el.classList.add('disabled');
    el.setAttribute('href', 'javascript:void(0)');
    if (titleSpan) titleSpan.textContent = '没有更多了';
    return;
  }
  el.classList.remove('disabled');
  el.setAttribute('href', `detail.html?id=${encodeURIComponent(targetEntry.id)}`);
  if (titleSpan) titleSpan.textContent = (targetEntry.title || '无标题').slice(0, 30);
}

function getLastBatchIds() {
  try {
    return JSON.parse(localStorage.getItem('ylq_last_batch_v1') || '[]');
  } catch (e) {
    return [];
  }
}

function getDetailCache() {
  try {
    return JSON.parse(localStorage.getItem('ylq_detail_cache') || '{}');
  } catch (e) {
    return {};
  }
}

function saveDetailCache(cache) {
  try {
    // 限制缓存大小，防止 localStorage 爆掉
    const keys = Object.keys(cache);
    if (keys.length > 80) {
      const keep = keys.slice(-60);
      const newCache = {};
      keep.forEach(k => (newCache[k] = cache[k]));
      cache = newCache;
    }
    localStorage.setItem('ylq_detail_cache', JSON.stringify(cache));
  } catch (e) {
    // 空间不足就清空再试一次
    try {
      localStorage.removeItem('ylq_detail_cache');
      localStorage.setItem('ylq_detail_cache', JSON.stringify(cache));
    } catch (e2) {}
  }
}

// ========== 翻译相关 ==========
const translationCache = new Map();

function getUserTargetLang() {
  const lang = (navigator.language || navigator.userLanguage || 'en').toLowerCase();
  if (lang.startsWith('zh')) return 'zh';
  if (lang.startsWith('ja')) return 'ja';
  if (lang.startsWith('ko')) return 'ko';
  return 'en';
}

async function translateText(text, targetLang = 'en') {
  if (!text || text.trim().length === 0) return '';
  const cacheKey = `${targetLang}::${text.slice(0, 300)}`;
  if (translationCache.has(cacheKey)) return translationCache.get(cacheKey);

  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=zh-CN&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url);
    const data = await res.json();
    if (Array.isArray(data) && Array.isArray(data[0])) {
      const translated = data[0].map(item => item[0]).join('');
      if (translated) {
        translationCache.set(cacheKey, translated);
        return translated;
      }
    }
  } catch (e) {}

  try {
    const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 500))}&langpair=zh-CN|${targetLang}`;
    const mmRes = await fetch(mmUrl);
    const mmData = await mmRes.json();
    if (mmData?.responseData?.translatedText) {
      const result = mmData.responseData.translatedText;
      translationCache.set(cacheKey, result);
      return result;
    }
  } catch (e) {}

  return null;
}

async function handleTranslateClick(e) {
  const btn = e.currentTarget;
  const text = btn.dataset.text || '';
  const box = btn.nextElementSibling;
  if (!box) return;

  if (box.dataset.translated === '1') {
    box.style.display = box.style.display === 'none' ? 'block' : 'none';
    btn.textContent = box.style.display === 'none' ? '🌐 翻译' : '🌐 收起翻译';
    return;
  }

  btn.classList.add('loading');
  btn.textContent = '翻译中...';
  const translated = await translateText(text, getUserTargetLang());
  btn.classList.remove('loading');

  if (translated) {
    box.innerHTML = `
      <div class="trans-label">
        <span>Translated</span>
        <span class="show-original">显示原文</span>
      </div>
      <div>${escapeHtml(translated)}</div>
    `;
    box.style.display = 'block';
    box.dataset.translated = '1';
    btn.textContent = '🌐 收起翻译';

    box.querySelector('.show-original')?.addEventListener('click', () => {
      box.style.display = 'none';
      btn.textContent = '🌐 翻译';
    });
  } else {
    btn.textContent = '翻译失败';
    setTimeout(() => (btn.textContent = '🌐 翻译'), 2000);
  }
}

function renderDetail(entry) {
  const container = document.getElementById('detailContent');
  const titleEl = document.getElementById('pageTitle');
  const prevEl = document.getElementById('prevPost');
  const nextEl = document.getElementById('nextPost');

  // 去掉顶部标题
  if (titleEl) {
    titleEl.textContent = '';
    titleEl.style.display = 'none';
  }
  document.title = (entry.person || '详情') + ' · 娱乐圈吃🍉🍉';

  const updatedText = getUpdatedText(entry);
  const updatedHtml = updatedText ? `<span>·</span><span>${updatedText}</span>` : '';
  const categoryHtml = entry.category ? `<span>·</span><span>${escapeHtml(entry.category)}</span>` : '';

  const publishTime = entry.date || entry.updated || entry.update || '';
  const publishHtml = publishTime
    ? `<div class="detail-publish">发布时间：${escapeHtml(publishTime)}</div>`
    : '';

  container.innerHTML = `
    <div class="detail-meta">
      <span>${escapeHtml(entry.person || '')}</span>
      ${categoryHtml}
      ${updatedHtml}
    </div>
    <div class="detail-summary">${escapeHtml(entry.summary || '')}</div>
    <button class="translate-btn" data-text="${escapeHtml(entry.summary || '')}">🌐 翻译</button>
    <div class="translation-box" style="display:none;"></div>
    <div class="detail-content">${escapeHtml(entry.content || '').replace(/\n/g, '<br>')}</div>
    <div class="detail-tags">
      ${(entry.tags || []).map(t => `<span class="tag">${escapeHtml(t)}</span>`).join('')}
    </div>
    ${publishHtml}
  `;

  // 绑定翻译
  const translateBtn = container.querySelector('.translate-btn');
  if (translateBtn) {
    translateBtn.addEventListener('click', handleTranslateClick);
  }

  // 上下篇
  const batchIds = getLastBatchIds();
  const cache = getDetailCache();
  const currentId = String(entry.id);
  const idx = batchIds.indexOf(currentId);

  let prevEntry = null;
  let nextEntry = null;
  if (idx !== -1) {
    if (idx > 0) prevEntry = cache[batchIds[idx - 1]] || { id: batchIds[idx - 1], title: '上一条' };
    if (idx < batchIds.length - 1) nextEntry = cache[batchIds[idx + 1]] || { id: batchIds[idx + 1], title: '下一条' };
  }
  setNavLink(prevEl, prevEntry);
  setNavLink(nextEl, nextEntry);

  // 分享按钮
  const shareBtn = document.getElementById('shareBtn');
  if (shareBtn && !shareBtn.dataset.bound) {
    shareBtn.dataset.bound = '1';
    shareBtn.addEventListener('click', async () => {
      const url = window.location.href;
      const title = entry.person || '吃瓜';
      if (navigator.share) {
        try {
          await navigator.share({ title, url });
        } catch (e) {}
      } else {
        try {
          await navigator.clipboard.writeText(url);
          shareBtn.textContent = '已复制';
          setTimeout(() => (shareBtn.textContent = '↗'), 1500);
        } catch (e) {
          prompt('复制链接', url);
        }
      }
    });
  }
}

function parseCSV(text) {
  const cleanText = text.replace(/^\uFEFF/, '');
  const records = [];
  let row = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const c = cleanText[i];
    if (c === '"') {
      if (inQuotes && cleanText[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === ',' && !inQuotes) {
      row.push(current);
      current = '';
    } else if ((c === '\n' || c === '\r') && !inQuotes) {
      if (c === '\r' && cleanText[i + 1] === '\n') i++;
      row.push(current);
      if (row.some(cell => cell.trim() !== '')) records.push(row);
      row = [];
      current = '';
    } else {
      current += c;
    }
  }

  if (current || row.length) {
    row.push(current);
    if (row.some(c => c.trim())) records.push(row);
  }

  if (records.length < 2) return [];

  const headers = records[0].map(h => h.trim());
  return records
    .slice(1)
    .map(r => {
      if (r.length < headers.length) return null;
      const obj = {};
      headers.forEach((h, idx) => (obj[h] = (r[idx] || '').trim()));
      obj.sources = obj.sources ? obj.sources.split('|').map(s => s.trim()).filter(Boolean) : [];
      obj.tags = obj.tags ? obj.tags.split('|').map(s => s.trim()).filter(Boolean) : [];
      return obj;
    })
    .filter(Boolean);
}

async function loadDetail() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  const container = document.getElementById('detailContent');
  const titleEl = document.getElementById('pageTitle');

  if (!id) {
    container.innerHTML = '<div class="no-results">未指定内容 ID</div>';
    return;
  }

  // 1. 优先读缓存（秒开）
  const cache = getDetailCache();
  if (cache[id]) {
    renderDetail(cache[id]);
    return;
  }

  if (titleEl) titleEl.textContent = '加载中...';
  container.innerHTML = '<div class="no-results">正在加载...</div>';

  // 2. 设置超时提示
  let timeoutId = setTimeout(() => {
    if (container.innerHTML.includes('正在加载')) {
      container.innerHTML = `
        <div class="no-results">
          加载时间较长，请稍候...<br>
          <small style="color:#888;margin-top:8px;display:block;">数据文件较大，网络较慢时会需要一些时间</small>
        </div>
      `;
    }
  }, 3500);

  try {
    const controller = new AbortController();
    const fetchTimeout = setTimeout(() => controller.abort(), 15000); // 最多等15秒

    const res = await fetch('data.csv', { signal: controller.signal });
    clearTimeout(fetchTimeout);

    if (!res.ok) throw new Error('网络请求失败');

    const text = await res.text();
    const entries = parseCSV(text);
    const entry = entries.find(e => String(e.id) === String(id));

    clearTimeout(timeoutId);

    if (!entry) {
      container.innerHTML = '<div class="no-results">未找到该条目</div>';
      if (titleEl) titleEl.textContent = '未找到';
      return;
    }

    // 写入缓存
    cache[String(entry.id)] = entry;
    saveDetailCache(cache);

    renderDetail(entry);
  } catch (e) {
    clearTimeout(timeoutId);
    console.error(e);

    if (e.name === 'AbortError') {
      container.innerHTML = `
        <div class="no-results">
          加载超时<br>
          <small style="color:#888;margin-top:8px;display:block;">请检查网络后刷新重试</small>
        </div>
      `;
    } else {
      container.innerHTML = `
        <div class="no-results">
          加载失败，请检查网络<br>
          <small style="color:#888;margin-top:8px;display:block;">${escapeHtml(e.message || '')}</small>
        </div>
      `;
    }
  }
}

// 启动
loadDetail();

// 侧边栏吸顶逻辑
function updateStickyRails() {
  const rails = document.querySelectorAll('.left-rail, .right-rail');
  const vh = window.innerHeight;

  rails.forEach(rail => {
    const h = rail.offsetHeight;
    rail.style.top = h > vh ? `${vh - h}px` : '0px';
  });
}

updateStickyRails();
window.addEventListener('resize', updateStickyRails);
window.addEventListener('load', updateStickyRails);