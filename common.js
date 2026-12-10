// বেতন, subject ইত্যাদি সেটিং সার্ভার থেকে আসে (Code.gs-এর CONFIG)
let CFG = null;

const BN = '০১২৩৪৫৬৭৮৯';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহস্পতি', 'শুক্র', 'শনি'];

const bn = n => String(n).replace(/\d/g, d => BN[d]);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const dur = c => toMin(c.end) - toMin(c.start);
const fmtDur = m => bn(Math.floor(m / 60)) + ' ঘণ্টা' + (m % 60 ? ' ' + bn(m % 60) + ' মিনিট' : '');
const dParts = s => { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; };
const fmtDate = s => { const p = dParts(s); return bn(p.d) + ' ' + MONTHS[p.m - 1]; };
const weekday = s => { const p = dParts(s); return WD[new Date(p.y, p.m - 1, p.d).getDay()]; };
const fmt12 = t => { let [h, m] = t.split(':').map(Number); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + pad(m) + ' ' + ap; };
const money = n => '৳' + bn(n.toLocaleString('en-IN'));
const todayStr = () => { const t = new Date(); return t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate()); };

// ক্লাসগুলোকে তারিখ অনুযায়ী সাজিয়ে প্রতি ১২টায় ১ মাস বানায়
function buildCycles(classes) {
  const sorted = classes.slice().sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const out = [];
  sorted.forEach((c, i) => { const k = Math.floor(i / CFG.perMonth); (out[k] = out[k] || []).push(c); });
  return out;
}
function summary(D) {
  const cycles = buildCycles(D.classes);
  const ci = cycles.length ? cycles.length - 1 : 0;
  const cur = cycles[ci] || [];
  const dueCount = cycles.filter((c, i) => c.length >= CFG.perMonth && !D.paid[i + 1]).length;
  return { cycles, ci, cur, n: ci + 1, done: cur.length, dueCount };
}

const pill = (paid, complete) => paid ? '<span class="pill ok">পরিশোধিত</span>'
  : complete ? '<span class="pill warn">বাকি</span>' : '<span class="pill">চলছে</span>';
const dotsHtml = done => '<div class="dots">' + Array.from({ length: CFG.perMonth }, (_, i) =>
  `<span class="dot${i < done ? ' on' : ''}">${i < done ? '✓' : ''}</span>`).join('') + '</div>';
const rangeOf = c => c.length ? fmtDate(c[0].date) + ' – ' + fmtDate(c[c.length - 1].date) : '';

function classItem(c, opts) {
  opts = opts || {};
  const p = dParts(c.date);
  return `<div class="cls">
    <div class="date"><b>${bn(p.d)}</b><span>${MONTHS[p.m - 1]}</span></div>
    <div class="grow">
      <div class="between"><span>${weekday(c.date)} · ${fmt12(c.start)} – ${fmt12(c.end)}</span>
        ${opts.showDur ? `<span class="sub">${fmtDur(dur(c))}</span>` : ''}</div>
      <div>${c.subjects.map(s => `<span class="tag">${esc(s)}</span>`).join('')}</div>
      ${c.note ? `<div class="note">${esc(c.note)}</div>` : ''}
      ${opts.actions || ''}
    </div></div>`;
}

/* ---------- সার্ভারের সাথে কথা (Google Apps Script) ---------- */

async function api(action, payload) {
  let res;
  try {
    res = payload
      ? await fetch(API_URL, { method: 'POST', body: JSON.stringify(Object.assign({ action }, payload)) })
      : await fetch(API_URL + '?action=' + encodeURIComponent(action) + '&t=' + Date.now());
  } catch (e) {
    throw new Error('সার্ভারে পৌঁছানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।');
  }
  let out;
  try { out = await res.json(); } catch (e) { throw new Error('সার্ভার থেকে ভুল উত্তর এসেছে। একটু পরে আবার চেষ্টা করুন।'); }
  if (!out.ok) throw new Error(String(out.error || 'অজানা সমস্যা').replace(/^(Exception|Error):\s*/, ''));
  if (out.data && out.data.config) CFG = out.data.config;
  return out.data;
}
const getData = () => api('data');
const checkPin = pin => api('checkPin', { pin });
const saveClass = (pin, cls) => api('saveClass', { pin, cls });
const deleteClass = (pin, id) => api('deleteClass', { pin, id });
const setPaid = (pin, month, paid) => api('setPaid', { pin, month, paid });

let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}
