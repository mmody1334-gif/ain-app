// إشارة اليوم واختبار اليوم — بطاقتان يوميتان داخل قسم «تحديات».
// إشارة اليوم تُختار حسب التاريخ من الإشارات التي لها أداء أفاتار (الجاهزة
// والمسجّلة)، والاختبار خمسة أسئلة: الأفاتار يؤدي إشارة والمستخدم يختار معناها.
// نتيجة الاختبار تُحفظ محلياً في meta «dailyQuiz» — لا تغادر الجهاز.
import { h, btn } from '../ui.js';
import { HandView, animOf } from '../hand3d.js';
import { sfx } from '../sfx.js';

// كل معروضات الأفاتار الحية، لإيقاف حلقات الرسم قبل أي إعادة رسم للقسم
let live = [];
export function stopDailyViews() {
  for (const v of live) { try { v.stop(); } catch (e) { /* تجاهل */ } }
  live = [];
}

// الإشارات الصالحة للعرض والاختبار: لها كلمة ولها أداء أفاتار
function pool(app) {
  return app.signs.filter((s) => s.word && animOf(s));
}

// رقم اليوم منذ 1970 — أساس الاختيار الحتمي اليومي
function dayNumber(today) {
  const d = new Date(today + 'T00:00:00');
  return Math.floor(d.getTime() / 86400000);
}

// خلط حتمي بذرة ثابتة: نفس الترتيب طوال اليوم، يتغير غداً
function seededShuffle(arr, seed) {
  const a = arr.slice();
  let x = (seed % 2147483646) + 1;
  for (let i = a.length - 1; i > 0; i--) {
    x = (x * 1103515245 + 12345) % 2147483648;
    const j = x % (i + 1);
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

function avatar(sign, ariaLabel) {
  const canvas = h('canvas', {
    role: 'img', 'aria-label': ariaLabel,
    style: { width: '100%', aspectRatio: '4 / 3', background: 'var(--surface2)', borderRadius: '14px' },
  });
  queueMicrotask(() => {
    if (!canvas.isConnected) return;
    const v = new HandView(canvas, { mirror: true });
    v.play(animOf(sign));
    live.push(v);
  });
  return canvas;
}

/** بطاقة «إشارة اليوم»: كلمة اليوم مع الأفاتار يؤديها، وزر تدريب. */
export function dailySignCard(app, today) {
  const p = pool(app);
  if (!p.length) return null;
  const sign = p[dayNumber(today) % p.length];
  return h('div.card',
    h('div.row', { style: { justifyContent: 'space-between', alignItems: 'baseline' } },
      h('h2', '✋ إشارة اليوم'),
      h('span.chip-status', 'تتبدل كل يوم')),
    h('div', { style: { textAlign: 'center' } },
      h('div', { style: { fontSize: '2rem', fontWeight: '700', fontFamily: 'var(--font-title)', color: 'var(--accent)', margin: '4px 0 8px' } }, sign.word),
      avatar(sign, 'الأفاتار يؤدي إشارة: ' + sign.word)),
    h('div.row', { style: { justifyContent: 'center', marginTop: '10px' } },
      btn('تدرّب عليها في «تعلّم»', { cls: 'primary', ic: 'learn', onclick: () => { sfx.tap(); app.pendingLesson = 'sign:' + sign.id; app.go('learn'); } })));
}

/** بطاقة «اختبار اليوم»: خمسة أسئلة اختيار من متعدد على إشارات قاموسك. */
export function quizCard(app, today) {
  const p = pool(app);
  if (p.length < 4) {
    return h('div.card',
      h('h2', '🧠 اختبار اليوم'),
      h('p.small.muted', 'يحتاج الاختبار أربع إشارات على الأقل لها أداء في قاموسك. استعمل الإشارات الجاهزة أو سجّل إشاراتك من «قاموسي» ثم عُد هنا.'));
  }

  const seed = dayNumber(today);
  const questions = seededShuffle(p, seed).slice(0, Math.min(5, p.length));
  const box = h('div');
  const card = h('div.card',
    h('div.row', { style: { justifyContent: 'space-between', alignItems: 'baseline' } },
      h('h2', '🧠 اختبار اليوم'),
      h('span.chip-status', questions.length + ' أسئلة')),
    box);

  let qi = 0, score = 0;
  let rec = { date: today, best: -1, plays: 0 };
  app.store.getMeta('dailyQuiz', null).then((r) => {
    if (r && r.date === today) { rec = r; renderStart(); }
  });
  const save = () => app.store.setMeta('dailyQuiz', rec);

  function optionsFor(i) {
    const q = questions[i];
    const others = seededShuffle(p.filter((s) => s.id !== q.id && s.word !== q.word), seed + i * 7 + 3).slice(0, 3);
    return seededShuffle([q].concat(others), seed + i * 13 + 5);
  }

  function renderStart() {
    box.innerHTML = '';
    box.append(
      h('p.small.muted', 'الأفاتار يؤدي إشارة من قاموسك، وأنت تختار معناها الصحيح من أربعة خيارات. أسئلة اليوم ثابتة وتتجدد غداً.'),
      rec.best >= 0 ? h('p.small', 'أفضل نتيجة لك اليوم: ' + rec.best + ' من ' + questions.length + (rec.plays > 0 ? ' · عدد المحاولات: ' + rec.plays : '')) : null,
      h('div.row', { style: { justifyContent: 'center', marginTop: '6px' } },
        btn(rec.plays > 0 ? 'أعد الاختبار' : 'ابدأ الاختبار', { cls: 'primary', onclick: () => { sfx.tap(); qi = 0; score = 0; renderQ(); } })));
  }

  function renderQ() {
    box.innerHTML = '';
    const q = questions[qi];
    const opts = optionsFor(qi);
    const optsBox = h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '10px' } });
    box.append(
      h('p.small.muted', 'السؤال ' + (qi + 1) + ' من ' + questions.length),
      h('p', { style: { fontWeight: '700', margin: '2px 0 8px' } }, 'ما معنى هذه الإشارة؟'),
      avatar(q, 'الأفاتار يؤدي إشارة مجهولة — اختر معناها'),
      optsBox);
    let answered = false;
    for (const o of opts) {
      const b = btn(o.word, {
        cls: 'ghost',
        onclick: () => {
          if (answered) return;
          answered = true;
          const ok = o.id === q.id;
          if (ok) { score++; sfx.task(); } else sfx.locked();
          navigator.vibrate?.(ok ? 25 : [50, 40, 50]);
          for (const x of optsBox.querySelectorAll('button')) {
            x.disabled = true;
            const isRight = x.textContent === q.word;
            x.style.border = isRight ? '2px solid var(--ok)' : x === b ? '2px solid var(--bad)' : '';
            x.style.background = isRight ? 'var(--ok-soft)' : x === b && !ok ? 'var(--bad-soft)' : '';
          }
          const note = h('p', { style: { fontWeight: '700', marginTop: '8px', color: ok ? 'var(--ok)' : 'var(--bad)' } },
            ok ? '✓ إجابة صحيحة' : '✗ الصحيح: ' + q.word);
          box.append(note,
            h('div.row', { style: { justifyContent: 'center' } },
              btn(qi + 1 < questions.length ? 'التالي' : 'النتيجة', { cls: 'primary sm', onclick: () => { sfx.tap(); qi + 1 < questions.length ? (qi++, renderQ()) : renderEnd(); } })));
        },
      });
      optsBox.append(b);
    }
  }

  function renderEnd() {
    box.innerHTML = '';
    rec.plays = (rec.plays || 0) + 1;
    if (score > (rec.best ?? -1)) rec.best = score;
    save();
    const full = score === questions.length, half = score >= Math.ceil(questions.length / 2);
    if (full) sfx.badge(); else if (half) sfx.day();
    box.append(
      h('div', { style: { textAlign: 'center', padding: '10px 4px' } },
        h('div', { style: { fontSize: '2.6rem' } }, full ? '🏆' : half ? '💪' : '🌱'),
        h('div', { style: { fontSize: '1.6rem', fontWeight: '700', color: 'var(--accent)' } }, score + ' من ' + questions.length),
        h('p.small.muted', full ? 'علامة كاملة! قاموسك راسخ.' : half ? 'جيد — راجع الإشارات التي أخطأت فيها من «تعلّم».' : 'بداية طيبة. افتح «تعلّم» وراجع الإشارات ثم أعد المحاولة.')),
      h('div.row', { style: { justifyContent: 'center', gap: '8px' } },
        btn('أعد الاختبار', { onclick: () => { sfx.tap(); qi = 0; score = 0; renderQ(); } }),
        btn('راجع في «تعلّم»', { cls: 'primary', ic: 'learn', onclick: () => { sfx.tap(); app.go('learn'); } })));
  }

  renderStart();
  return card;
}
