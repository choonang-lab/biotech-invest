/* App core: hash router, localStorage state, progress, and views. */

var KEY = 'btgym.v1';
var state = load();

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; }
  catch (e) { return {}; }
}
function save() { localStorage.setItem(KEY, JSON.stringify(state)); }

/* ---- spaced-repetition review deck (simple Leitner) ---- */
function reviewKey(mid, qi) { return mid + ':' + qi; }
function addMiss(mid, qi) {
  state.review = state.review || {};
  state.review[reviewKey(mid, qi)] = { mid: mid, qi: qi, box: 1 };
  save();
}
function reviewDeck() {
  var r = state.review || {};
  return Object.keys(r).map(function (k) { return r[k]; }).filter(function (it) {
    var m = COURSE.find(function (x) { return x.id === it.mid; });
    return m && m.quiz && m.quiz[it.qi];
  });
}
function gradeReview(mid, qi, correct) {
  state.review = state.review || {};
  var k = reviewKey(mid, qi);
  var it = state.review[k];
  if (!it) return;
  if (correct) { it.box = (it.box || 1) + 1; if (it.box >= 3) delete state.review[k]; }
  else { it.box = 1; }
  save();
}

/* ---- progress helpers ---- */
function doneLessons(mod) {
  return mod.lessons.filter(function (l) { return state['lesson.' + l.id]; }).length;
}
function modComplete(mod) {
  if (!mod.lessons.length) return false;
  return doneLessons(mod) === mod.lessons.length && (!mod.quiz.length || state['quiz.' + mod.id]);
}
function overallPct() {
  var mods = COURSE.filter(function (m) { return m.lessons.length; });
  if (!mods.length) return 0;
  var done = mods.filter(modComplete).length;
  return Math.round(done / mods.length * 100);
}
function refreshPill() {
  document.getElementById('progressPill').textContent = overallPct() + '%';
}

/* ---- block renderer for lessons ---- */
function block(b) {
  if (b.p) return '<p>' + b.p + '</p>';
  if (b.h) return '<h3>' + b.h + '</h3>';
  if (b.ul) return '<ul>' + b.ul.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>';
  if (b.callout != null) return '<div class="callout ' + (b.kind || '') + '">' + b.callout + '</div>';
  if (b.q) return '<div class="exercise"><div class="ex-q"><span class="tag">Exercise</span> ' + b.q + '</div><details><summary>Show answer</summary><div class="ex-a">' + b.a + '</div></details></div>';
  return '';
}

/* ---- views ---- */
var app = document.getElementById('app');

/* build number comes from this script's own ?v= marker, so it can never drift */
var BUILD = ((document.currentScript && /[?&]v=(\d+)/.exec(document.currentScript.src)) || [])[1] || '?';
function buildMarker() {
  return '<p class="build">Educational only — a gym for judgment, not investment advice.<br>Biotech Gym · build v' + BUILD + '</p>';
}

/* Tab 1 · Plan — the "today" screen: this week first, everything else underneath */
function viewHome() {
  var p = planState(), st = planStatus(), html;
  if (!st) {
    html = '<div class="hero"><h1>This week</h1><p class="muted">Start the 12-week plan: 3 items a week, about an hour, through both deep-dive tracks. Tick things off here as you go.</p>'
      + '<div class="spacer"></div><button class="btn" data-nav="#/plan">Set up my plan</button></div>';
  } else {
    var weeks = planWeeks(), cur = weeks[st.week - 1], notStarted = daysBetween(p.start, todayIso()) < 0;
    var curDone = cur.items.filter(function (k) { return p.done[k]; }).length;
    html = '<div class="hero"><h1>This week</h1><p class="muted">' + (notStarted ? 'Starts ' + fmtDay(p.start) : 'Week ' + st.week + ' of ' + weeks.length + ' · ' + cur.title) + '</p>'
      + '<div class="spacer"></div><span class="status-pill ' + st.cls + '">' + st.label + '</span></div>'
      + '<div class="card"><div class="row spread"><strong>This week\'s items</strong><span class="muted small">' + curDone + ' of ' + cur.items.length + ' done</span></div>'
      + cur.items.map(planItemRow).join('') + '</div>';
    if (st.gap <= -2) html += '<div class="callout"><p class="small">' + (-st.gap) + ' items behind the pace. No need to catch up in one go: the plan page can restart the clock from where you are.</p><button class="btn ghost small" data-nav="#/plan">Open the plan</button></div>';
    html += '<div class="card"><div class="row spread"><strong>Plan progress</strong><span class="muted small">' + st.done + ' of ' + st.total + ' items</span></div>'
      + '<div class="meter"><div class="meter-fill" style="width:' + st.pct + '%"></div></div>'
      + '<div class="spacer"></div><button class="btn ghost small" data-nav="#/plan">Full plan and chart</button></div>';
  }
  var predSub = st
    ? planPredictions() + ' of ' + Math.max(1, Math.ceil(st.off / TRACKS.schedule.predictionEvery)) + ' predictions so far · aim for one a fortnight'
    : 'Log a dated call before a readout; score it afterwards.';
  html += tile('Decision journal', predSub, '#/journal');
  if (reviewDeck().length) html += tile('Review deck — ' + reviewDeck().length + ' due', 'Spaced repetition of the quiz questions you missed.', '#/review');
  html += buildMarker();
  app.innerHTML = html;
  app.querySelectorAll('[data-plan]').forEach(function (cb) {
    cb.onchange = function () { toggleDone(this.getAttribute('data-plan'), this.checked); var y = window.scrollY; viewHome(); window.scrollTo(0, y); };
  });
  app.querySelectorAll('.plan-item a').forEach(function (a) { a.onclick = function (e) { e.stopPropagation(); }; });
}

/* Tab 2 · Learn */
function viewLearn() {
  var pct = overallPct();
  app.innerHTML = '<div class="hero"><h1>Learn</h1><p class="muted">The deep-dive tracks carry the 12-week plan. The course underneath is the foundation: science, regulation, financials and the scams.</p></div>'
    + tile('Deep-dive tracks', 'Immunology and cardiopulmonary: endpoints, placebo rates and benchmarks.', '#/tracks')
    + '<div class="card"><div class="row spread"><strong>Course progress</strong><span class="muted">' + pct + '% complete</span></div>'
    + '<div class="mod bar" style="margin-top:10px"><i style="width:' + pct + '%"></i></div></div>'
    + '<div class="grid2">'
    + tile('Course modules', 'Eight modules from first principles to a full mock thesis.', '#/modules')
    + tile('Case studies', 'Real companies, studied for the judgment they teach.', '#/cases')
    + tile('Capstone walkthrough', 'Analyse a fictional company end to end.', '#/capstone')
    + tile('Review deck' + (reviewDeck().length ? ' — ' + reviewDeck().length + ' due' : ''), 'Spaced repetition of the quiz questions you missed.', '#/review')
    + tile('Final exam' + (state.exam ? ' — best ' + state.exam.bestPct + '%' : ''), 'A cumulative test drawn from every module.', '#/exam')
    + '</div>';
}

/* Tab 4 · More — tools, records, backup, about */
function viewMore() {
  app.innerHTML = '<div class="hero"><h1>More</h1><p class="muted">Calculators, your records, and a backup of everything this browser holds.</p></div>'
    + '<h3 class="section-h">Calculators</h3><div class="grid2">'
    + tile('Cash runway calculator', 'How many quarters until they must raise?', '#/tools/runway')
    + tile('rNPV valuation model', 'Per-phase odds and costs; see where value leaks.', '#/tools/rnpv')
    + tile('Dilution simulator', 'What a share raise does to your slice.', '#/tools/dilution')
    + tile('Phase-success lookup', 'Base-rate odds of approval, by area.', '#/tools/phases')
    + tile('Red-flag checklist', 'Score any company against the scam playbook.', '#/tools/redflags')
    + '</div>'
    + '<h3 class="section-h">Your records</h3><div class="grid2">'
    + tile('Decision journal', 'Log a thesis before a catalyst; review after.', '#/journal')
    + tile('Certificate', overallPct() === 100 ? 'Course complete — view your certificate.' : 'Unlocks when the course is complete.', '#/certificate')
    + '</div>'
    + '<div class="card"><strong>Backup</strong><p class="small muted">Course progress, plan ticks and your journal live only in this browser. On iPhone, deleting the home-screen icon deletes them. Save a backup file now and then, and keep it somewhere safe.</p>'
    + '<div class="row"><button class="btn ghost small" id="bk_save">Save backup file</button><label class="btn ghost small">Restore from file<input type="file" id="bk_file" accept="application/json,.json" hidden></label></div>'
    + '<p class="small muted" id="bk_status"></p></div>'
    + '<div class="card"><strong>About</strong><p class="small muted">A gym for judgment. Learn how the science, the regulatory path, the financials and the scams actually work, then practise on real tools. No tips, no live prices: you bring the numbers, it teaches you to reason.</p></div>'
    + buildMarker();
  document.getElementById('bk_save').onclick = function () {
    var data = JSON.stringify({ type: 'btgym.backup', version: 1, saved: todayIso(), state: state }, null, 2);
    downloadFile('biotech-gym-backup-' + todayIso() + '.json', 'application/json', data);
    document.getElementById('bk_status').textContent = 'Backup file saved.';
  };
  document.getElementById('bk_file').onchange = function (e) {
    var f = e.target.files[0], status = document.getElementById('bk_status');
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var b = JSON.parse(reader.result);
        if (!b || b.type !== 'btgym.backup' || !b.state) throw new Error('not a backup');
        if (!confirm('Replace everything in this browser with the backup saved on ' + (b.saved || 'an unknown date') + '?')) return;
        state = b.state; save(); route();
      } catch (err) { status.textContent = 'Could not read that file: expected a Biotech Gym backup file.'; }
    };
    reader.readAsText(f);
  };
}

function planTile() {
  var st = planStatus();
  if (!st) return tile('Learning plan', 'A 12-week plan through both tracks, 3 items a week, with a progress tracker.', '#/plan');
  return tile('Learning plan — week ' + st.week + ' · ' + st.pct + '%', st.label + ' · ' + st.done + ' of ' + st.total + ' items done.', '#/plan');
}
function tile(t, d, nav) {
  return '<div class="card mod" data-nav="' + nav + '"><div class="meta"><div class="t">' + t + '</div><div class="muted small">' + d + '</div></div></div>';
}

function viewModules() {
  app.innerHTML = '<div class="hero"><h1>Course modules</h1><p class="muted">Work top to bottom — each builds on the last. Modules without lessons yet are on the roadmap.</p></div>'
    + COURSE.map(function (m, i) {
      var total = m.lessons.length;
      var done = doneLessons(m);
      var pct = total ? Math.round(done / total * 100) : 0;
      var complete = modComplete(m);
      var soon = total === 0 ? '<span class="pill">Roadmap</span>' : '';
      return '<div class="card mod" data-nav="' + (total ? '#/module/' + m.id : '#/modules') + '">'
        + '<div class="num ' + (complete ? 'done' : '') + '">' + (complete ? '&#10003;' : (i + 1)) + '</div>'
        + '<div class="meta"><div class="t">' + m.title + ' ' + soon + '</div>'
        + '<div class="muted small">' + m.blurb + '</div>'
        + (total ? '<div class="bar"><i style="width:' + pct + '%"></i></div><div class="muted small" style="margin-top:4px">' + done + '/' + total + ' lessons' + (m.quiz.length ? (state['quiz.' + m.id] ? ' &middot; quiz passed' : ' &middot; quiz pending') : '') + '</div>' : '')
        + '</div></div>';
    }).join('');
}

function viewModule(id) {
  var m = COURSE.find(function (x) { return x.id === id; });
  if (!m) return viewModules();
  app.innerHTML = '<div class="hero"><h1>' + m.title + '</h1><p class="muted">' + m.blurb + '</p></div>'
    + m.lessons.map(function (l) {
      var done = state['lesson.' + l.id];
      return '<div class="card mod" data-nav="#/lesson/' + m.id + '/' + l.id + '">'
        + '<div class="num ' + (done ? 'done' : '') + '">' + (done ? '&#10003;' : '&#8250;') + '</div>'
        + '<div class="meta"><div class="t">' + l.title + '</div></div></div>';
    }).join('')
    + (m.quiz.length
      ? '<div class="card mod" data-nav="#/quiz/' + m.id + '"><div class="num ' + (state['quiz.' + m.id] ? 'done' : '') + '">' + (state['quiz.' + m.id] ? '&#10003;' : '?') + '</div><div class="meta"><div class="t">Module quiz</div><div class="muted small">' + m.quiz.length + ' questions</div></div></div>'
      : '');
}

function viewLesson(mid, lid) {
  var m = COURSE.find(function (x) { return x.id === mid; });
  var l = m && m.lessons.find(function (x) { return x.id === lid; });
  if (!l) return viewModules();
  var done = state['lesson.' + l.id];
  app.innerHTML = '<div class="card lesson"><h2>' + l.title + '</h2>'
    + l.body.map(block).join('')
    + '<div class="spacer"></div><div class="row spread">'
    + '<button class="btn ghost small" data-nav="#/module/' + m.id + '">Back</button>'
    + '<button class="btn small" id="mark">' + (done ? '&#10003; Completed' : 'Mark complete') + '</button>'
    + '</div></div>';
  document.getElementById('mark').onclick = function () {
    state['lesson.' + l.id] = true; save(); refreshPill();
    var next = m.lessons[m.lessons.indexOf(l) + 1];
    location.hash = next ? '#/lesson/' + m.id + '/' + next.id : '#/module/' + m.id;
  };
}

function viewQuiz(mid) {
  var m = COURSE.find(function (x) { return x.id === mid; });
  if (!m || !m.quiz.length) return viewModules();
  var answers = {};
  render();
  function render() {
    app.innerHTML = '<div class="hero"><h1>' + m.title + ' — quiz</h1><p class="muted">Answer to see the reasoning. Missed ones are worth revisiting.</p></div>'
      + m.quiz.map(function (q, qi) {
        var chosen = answers[qi];
        return '<div class="card"><strong>' + (qi + 1) + '. ' + q.q + '</strong>'
          + q.options.map(function (opt, oi) {
            var cls = '';
            if (chosen != null) {
              if (oi === q.answer) cls = 'correct';
              else if (oi === chosen) cls = 'wrong';
            }
            return '<button class="qopt ' + cls + '" data-q="' + qi + '" data-o="' + oi + '"' + (chosen != null ? ' disabled' : '') + '>' + opt + '</button>';
          }).join('')
          + (chosen != null ? '<div class="callout ' + (chosen === q.answer ? '' : 'warn') + '">' + (chosen === q.answer ? 'Correct. ' : 'Not quite. ') + q.why + '</div>' : '')
          + '</div>';
      }).join('')
      + (Object.keys(answers).length === m.quiz.length ? finish() : '');
    app.querySelectorAll('.qopt').forEach(function (b) {
      b.onclick = function () {
        var qi = +b.dataset.q, oi = +b.dataset.o;
        if (answers[qi] == null && oi !== m.quiz[qi].answer) addMiss(m.id, qi);
        answers[qi] = oi; render();
      };
    });
    var done = app.querySelector('#done');
    if (done) done.onclick = function () { state['quiz.' + m.id] = true; save(); refreshPill(); location.hash = '#/module/' + m.id; };
  }
  function finish() {
    var right = m.quiz.filter(function (q, qi) { return answers[qi] === q.answer; }).length;
    return '<div class="card"><div class="row spread"><div><div class="muted small">Score</div><div class="metric">' + right + '/' + m.quiz.length + '</div></div>'
      + '<button class="btn" id="done">Save &amp; finish</button></div></div>';
  }
}

function viewReview() {
  var session = reviewDeck();
  if (!session.length) {
    app.innerHTML = '<div class="hero"><h1>Review</h1><p class="muted">Questions you miss in module quizzes collect here for spaced repetition.</p></div>'
      + '<div class="card"><p>Nothing to review right now. Miss a quiz question and it will show up here — answer it correctly a couple of times and it graduates out.</p>'
      + '<button class="btn ghost" data-nav="#/modules">Back to modules</button></div>';
    return;
  }
  var answered = {};
  render();
  function render() {
    app.innerHTML = '<div class="hero"><h1>Review — ' + session.length + ' due</h1><p class="muted">Missed questions, re-served. Get one right to advance it; a couple of passes and it graduates out of the deck.</p></div>'
      + session.map(function (it) {
        var m = COURSE.find(function (x) { return x.id === it.mid; });
        var q = m.quiz[it.qi];
        var k = reviewKey(it.mid, it.qi);
        var chosen = answered[k];
        return '<div class="card"><div class="muted small">' + m.title + ' &middot; box ' + (it.box || 1) + '</div><strong>' + q.q + '</strong>'
          + q.options.map(function (opt, oi) {
            var cls = '';
            if (chosen != null) {
              if (oi === q.answer) cls = 'correct';
              else if (oi === chosen) cls = 'wrong';
            }
            return '<button class="qopt ' + cls + '" data-k="' + k + '" data-o="' + oi + '"' + (chosen != null ? ' disabled' : '') + '>' + opt + '</button>';
          }).join('')
          + (chosen != null ? '<div class="callout ' + (chosen === q.answer ? '' : 'warn') + '">' + (chosen === q.answer ? 'Correct — advancing. ' : 'Not quite — back to box 1. ') + q.why + '</div>' : '')
          + '</div>';
      }).join('')
      + '<div class="card"><div class="row spread"><span class="muted small">Answered items update their box automatically.</span><button class="btn ghost small" data-nav="#/">Done</button></div></div>';
    app.querySelectorAll('.qopt').forEach(function (b) {
      b.onclick = function () {
        var k = b.dataset.k, oi = +b.dataset.o;
        var it = (state.review || {})[k];
        if (answered[k] == null) {
          var m = COURSE.find(function (x) { return x.id === (it ? it.mid : null); });
          var correct = it && oi === m.quiz[it.qi].answer;
          answered[k] = oi;
          if (it) gradeReview(it.mid, it.qi, correct);
        }
        render();
      };
    });
  }
}

function viewExam() {
  // Interleave questions across modules (deterministic "shuffle-lite" — no Math.random).
  var pool = [];
  var maxQ = COURSE.reduce(function (a, m) { return Math.max(a, m.quiz.length); }, 0);
  for (var qi = 0; qi < maxQ; qi++) {
    COURSE.forEach(function (m) { if (m.quiz[qi]) pool.push({ mid: m.id, qi: qi, q: m.quiz[qi] }); });
  }
  var idx = 0, answers = {}, finished = false;
  render();

  function score() { return pool.filter(function (it, k) { return answers[k] === it.q.answer; }).length; }

  function render() {
    if (finished) return renderSummary();
    var item = pool[idx], q = item.q, chosen = answers[idx];
    app.innerHTML = '<div class="hero"><h1>Final exam</h1><p class="muted">Questions from every module, mixed together. Miss one and it goes to your review deck.</p></div>'
      + '<div class="card"><div class="muted small">Question ' + (idx + 1) + ' of ' + pool.length + '</div><div class="mod bar" style="margin:8px 0 4px"><i style="width:' + ((idx + 1) / pool.length * 100) + '%"></i></div></div>'
      + '<div class="card"><strong>' + q.q + '</strong>'
      + q.options.map(function (opt, oi) {
        var cls = '';
        if (chosen != null) { if (oi === q.answer) cls = 'correct'; else if (oi === chosen) cls = 'wrong'; }
        return '<button class="qopt ' + cls + '" data-o="' + oi + '"' + (chosen != null ? ' disabled' : '') + '>' + opt + '</button>';
      }).join('')
      + (chosen != null ? '<div class="callout ' + (chosen === q.answer ? '' : 'warn') + '">' + (chosen === q.answer ? 'Correct. ' : 'Not quite. ') + q.why + '</div>' : '')
      + '</div>'
      + (chosen != null ? '<div class="row spread"><span class="muted small">' + (idx + 1) + '/' + pool.length + '</span><button class="btn" id="ex_next">' + (idx < pool.length - 1 ? 'Next' : 'See score') + '</button></div>' : '');
    app.querySelectorAll('.qopt').forEach(function (b) {
      b.onclick = function () {
        var oi = +b.dataset.o;
        if (answers[idx] == null && oi !== q.answer) addMiss(item.mid, item.qi);
        answers[idx] = oi; render();
      };
    });
    var n = document.getElementById('ex_next');
    if (n) n.onclick = function () {
      if (idx < pool.length - 1) { idx++; render(); window.scrollTo(0, 0); }
      else { finished = true; recordExam(); render(); window.scrollTo(0, 0); }
    };
  }
  function recordExam() {
    var right = score(), pct = Math.round(right / pool.length * 100);
    var best = (state.exam && state.exam.bestPct) || 0;
    state.exam = { lastPct: pct, lastRight: right, total: pool.length, bestPct: Math.max(best, pct) };
    save();
  }
  function renderSummary() {
    var right = score(), pct = Math.round(right / pool.length * 100), pass = pct >= 70, missed = pool.length - right;
    app.innerHTML = '<div class="hero"><h1>Exam complete</h1></div>'
      + '<div class="card"><div class="muted small">Score</div><div class="metric ' + (pass ? 'good' : 'bad') + '">' + right + ' / ' + pool.length + '</div>'
      + '<div>' + pct + '% — ' + (pass ? 'pass (70% threshold).' : 'below the 70% pass threshold.') + '</div></div>'
      + (missed > 0
        ? '<div class="callout">' + missed + ' missed question' + (missed === 1 ? '' : 's') + ' added to your review deck for spaced repetition.</div>'
        : '<div class="callout">Perfect run — nothing to review.</div>')
      + '<div class="row"><button class="btn" data-nav="#/review">Go to review</button><button class="btn ghost" id="ex_retake">Retake</button><button class="btn ghost" data-nav="#/">Home</button></div>';
    var r = document.getElementById('ex_retake');
    if (r) r.onclick = function () { idx = 0; answers = {}; finished = false; render(); window.scrollTo(0, 0); };
  }
}

function viewJournal() {
  var entries = state.journal || [];
  app.innerHTML = '<div class="hero"><h1>Decision journal</h1><p class="muted">Write your thesis and what would make you wrong BEFORE the catalyst. Revisit after it resolves. This is where judgment compounds.</p></div>'
    + '<div class="card">'
    + '<label class="field"><span>Company / ticker</span><input id="j_co" placeholder="e.g. ACME Bio"></label>'
    + '<label class="field"><span>Thesis — why this beats the base rate</span><textarea id="j_th"></textarea></label>'
    + '<label class="field"><span>Catalyst &amp; date</span><input id="j_cat" placeholder="e.g. Phase 2 readout, Q4"></label>'
    + '<label class="field"><span>What would make me wrong (pre-mortem)</span><textarea id="j_pm"></textarea></label>'
    + '<button class="btn" id="j_save">Save entry</button></div>'
    + '<div class="card"><div class="row spread"><strong>Backup</strong><span class="muted small">' + entries.length + ' entr' + (entries.length === 1 ? 'y' : 'ies') + '</span></div>'
    + '<p class="small muted">Your journal lives only in this browser. Export it to keep a copy; import to restore or move devices. All local — nothing leaves your machine.</p>'
    + '<div class="row"><button class="btn ghost small" id="j_json">Export JSON</button>'
    + '<button class="btn ghost small" id="j_md">Export Markdown</button>'
    + '<label class="btn ghost small" for="j_file" style="cursor:pointer">Import JSON</label>'
    + '<input id="j_file" type="file" accept="application/json,.json" style="display:none"></div>'
    + '<div id="j_import_status" class="small muted" style="margin-top:8px"></div></div>'
    + '<div id="j_list">' + renderEntries(entries) + '</div>';
  document.getElementById('j_save').onclick = function () {
    var co = document.getElementById('j_co').value.trim();
    if (!co) return;
    entries = state.journal || [];
    entries.unshift({
      co: co, th: val('j_th'), cat: val('j_cat'), pm: val('j_pm'),
      when: new Date().toISOString().slice(0, 10)
    });
    state.journal = entries; save();
    location.hash = '#/journal'; route();
  };
  function val(id) { return document.getElementById(id).value.trim(); }

  // ---- backup: export / import (all local, no network) ----
  document.getElementById('j_json').onclick = function () {
    var data = JSON.stringify({ type: 'btgym.journal', version: 1, entries: state.journal || [] }, null, 2);
    downloadFile('decision-journal.json', 'application/json', data);
  };
  document.getElementById('j_md').onclick = function () {
    downloadFile('decision-journal.md', 'text/markdown', journalToMarkdown(state.journal || []));
  };
  document.getElementById('j_file').onchange = function (e) {
    var f = e.target.files[0];
    var status = document.getElementById('j_import_status');
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(reader.result);
        var list = Array.isArray(parsed) ? parsed : parsed.entries;
        var added = mergeJournal(list);
        status.textContent = added + ' new entr' + (added === 1 ? 'y' : 'ies') + ' imported.';
        route();
      } catch (err) {
        status.textContent = 'Could not read that file — expected a journal JSON export.';
      }
    };
    reader.readAsText(f);
  };
}

function downloadFile(name, mime, text) {
  var blob = new Blob([text], { type: mime });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(url); }, 0);
}
function journalToMarkdown(entries) {
  if (!entries.length) return '# Decision journal\n\n_No entries yet._\n';
  return '# Decision journal\n\n' + entries.map(function (e) {
    return '## ' + (e.co || 'Untitled') + ' (' + (e.when || '') + ')\n\n'
      + (e.cat ? '**Catalyst:** ' + e.cat + '\n\n' : '')
      + (e.th ? '**Thesis:** ' + e.th + '\n\n' : '')
      + (e.pm ? '**Pre-mortem:** ' + e.pm + '\n\n' : '');
  }).join('---\n\n');
}
function mergeJournal(list) {
  if (!Array.isArray(list)) throw new Error('not a list');
  var cur = state.journal || [];
  var keyOf = function (e) { return (e.co || '') + '|' + (e.when || '') + '|' + (e.th || ''); };
  var seen = {};
  cur.forEach(function (e) { seen[keyOf(e)] = true; });
  var added = 0;
  list.forEach(function (e) {
    if (e && typeof e.co === 'string') {
      var norm = { co: e.co, th: e.th || '', cat: e.cat || '', pm: e.pm || '', when: e.when || '' };
      var k = keyOf(norm);
      if (!seen[k]) { cur.push(norm); seen[k] = true; added++; }
    }
  });
  state.journal = cur; save();
  return added;
}

function renderEntries(entries) {
  if (!entries.length) return '<p class="muted small">No entries yet.</p>';
  return entries.map(function (e, i) {
    return '<div class="card"><div class="row spread"><strong>' + esc(e.co) + '</strong><span class="muted small">' + e.when + '</span></div>'
      + (e.cat ? '<div class="small"><span class="tag">Catalyst</span> ' + esc(e.cat) + '</div>' : '')
      + (e.th ? '<p class="small"><em>Thesis:</em> ' + esc(e.th) + '</p>' : '')
      + (e.pm ? '<p class="small"><em>Pre-mortem:</em> ' + esc(e.pm) + '</p>' : '')
      + '<button class="btn ghost small" data-del="' + i + '">Delete</button></div>';
  }).join('');
}

function viewGlossary() {
  app.innerHTML = '<div class="hero"><h1>Glossary</h1><input id="gsearch" placeholder="Search terms..."></div><div id="glist"></div>';
  function draw(q) {
    q = (q || '').toLowerCase();
    document.getElementById('glist').innerHTML = GLOSSARY
      .filter(function (g) { return !q || g.t.toLowerCase().indexOf(q) >= 0 || g.d.toLowerCase().indexOf(q) >= 0; })
      .map(function (g) { return '<div class="card"><strong>' + g.t + '</strong><div class="muted small">' + g.d + '</div></div>'; })
      .join('') || '<p class="muted small">No match.</p>';
  }
  document.getElementById('gsearch').oninput = function () { draw(this.value); };
  draw('');
}

function viewCapstone() {
  var M = function (n) { return '$' + Math.round(n).toLocaleString('en-US') + 'M'; };
  function calc(CO) {
    var runwayMo = CO.cash / CO.burn * 3;
    var compound = 1, reach = 1, riskCost = 0;
    CO.stages.forEach(function (s) { riskCost += s.cost * reach; reach *= s.pos; compound *= s.pos; });
    var unrisked = CO.peak * CO.mult;
    var pv = unrisked * compound / Math.pow(1 + CO.disc, CO.yrsToLaunch);
    var eff = CO.price * (1 - CO.discountPct / 100);
    var newSh = CO.raise / eff, total = CO.sharesOut + newSh;
    return {
      runwayMo: runwayMo, reaches: runwayMo >= CO.catalystMo, compound: compound,
      pv: pv, riskCost: riskCost, rnpv: pv - riskCost, dil: newSh / total * 100, after: CO.sharesOut / total
    };
  }
  function standardSteps(CO, c, narr) {
    return [
      { t: 'Meet the company', h: '<p><span class="pill">Fictional — for practice only</span></p>' + narr.intro },
      { t: 'Q1 — Does the science work?', h: narr.science },
      { t: 'Q2 — Can they fund it to the finish?', h:
        '<p>Cash ' + M(CO.cash) + ', burning ' + M(CO.burn) + ' per quarter. Runway = cash / burn:</p>'
        + '<div class="grid2"><div class="card"><div class="muted small">Runway</div><div class="metric ' + (c.runwayMo >= 18 ? 'good' : c.runwayMo >= 9 ? 'warn' : 'bad') + '">' + c.runwayMo.toFixed(0) + ' mo</div></div>'
        + '<div class="card"><div class="muted small">Next catalyst</div><div class="metric">' + CO.catalystMo + ' mo</div></div></div>'
        + '<div class="callout ' + (c.reaches ? 'warn' : 'bad') + '">' + (c.reaches
          ? 'Runway (' + c.runwayMo.toFixed(0) + ' mo) reaches the ' + CO.catalystMo + '-month readout, but not by much — a financing overhang. Expect a raise near the edge.'
          : 'Runway (' + c.runwayMo.toFixed(0) + ' mo) does NOT reach the ' + CO.catalystMo + '-month readout. They must raise from weakness BEFORE the value-creating event — the classic weak-hand setup.') + '</div>' },
      { t: 'Q3 — Is the market real? (rNPV)', h:
        '<p>Peak sales ' + M(CO.peak) + ', a ' + CO.mult + '&times; multiple, ' + CO.yrsToLaunch + ' years to launch at ' + (CO.disc * 100) + '%. The remaining phases compound:</p>'
        + '<div class="grid2"><div class="card"><div class="muted small">Compounded POS</div><div class="metric warn">' + (c.compound * 100).toFixed(1) + '%</div></div>'
        + '<div class="card"><div class="muted small">rNPV (PV &minus; cost)</div><div class="metric ' + (c.rnpv > 0 ? 'good' : 'bad') + '">' + M(c.rnpv) + '</div></div></div>'
        + '<div class="muted small">PV of risk-adjusted sales ' + M(c.pv) + ' minus ' + M(c.riskCost) + ' of risk-adjusted cost.</div>' + narr.market },
      { t: 'The dilution you should expect', h:
        '<p>A raise of ' + M(CO.raise) + ' at a ' + CO.discountPct + '% discount to the $' + CO.price + ' price:</p>'
        + '<div class="grid2"><div class="card"><div class="muted small">Ownership dilution</div><div class="metric ' + (c.dil >= 25 ? 'bad' : 'warn') + '">' + c.dil.toFixed(1) + '%</div></div>'
        + '<div class="card"><div class="muted small">A 1.00% stake becomes</div><div class="metric">' + c.after.toFixed(2) + '%</div></div></div>'
        + '<div class="callout ' + (c.dil >= 25 ? 'bad' : 'warn') + '">Factor this in before the readout, not after. A discounted raise into weakness hits existing holders with both dilution and value transfer.</div>' },
      { t: 'Pre-mortem & how the thesis comes together', h:
        '<p>Imagine it is a year out and this failed. The likely reasons:</p><ul>' + narr.premortem.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>'
        + narr.conclusion
        + '<div class="callout">The tools give you the numbers; your judgment — written down before the catalyst — turns them into skill. Log a thesis in the Decision Journal and revisit it after the readout.</div>'
        + '<p class="small muted">Reminder: ' + CO.name + ' is fictional and this is educational only — not investment advice.</p>' }
    ];
  }
  function scamSteps(name) {
    return [
      { t: 'Meet the company', h: '<p><span class="pill">Fictional — for practice only</span></p>'
        + '<p><strong>' + name + '</strong> is a preclinical company whose promotional deck claims a single platform that treats <em>multiple cancers and Alzheimer\'s</em>. It went public via a <strong>reverse merger</strong> and is heavily featured in paid stock newsletters.</p>' },
      { t: 'Q1 — Does the science work?', h: '<p>Before any math, run the red-flag checklist. ' + name + ' stacks several flags at once:</p>'
        + '<ul><li>No peer-reviewed data — results live only in press releases</li><li>Claims to treat many unrelated diseases (platform cures all)</li><li>Reached the market via a reverse-merger shell</li><li>Heavy paid promotion; insiders selling into the hype</li></ul>'
        + '<div class="callout bad">Verdict: the science question fails at the first gate. Secrecy where you would expect peer review is the loudest single red flag.</div>' },
      { t: 'Why you stop here', h: '<p>Notice what just happened — you never reached Questions 2 and 3. The reported cash, burn, and "peak sales" all come from promotional materials. Numbers you cannot trust are not worth modelling.</p>'
        + '<div class="callout bad">One red flag is noise. This many stacked together is the shape of a pump-and-dump. The rNPV of a fabricated story is meaningless.</div>' },
      { t: 'The checklist verdict', h: '<p>Score ' + name + ' on the Red-flag checklist tool and it lights up with several HIGH-weight flags. The defense is boring and reliable: demand independent, peer-reviewed evidence for the central claim, and treat secrecy where scrutiny belongs as disqualifying.</p>' },
      { t: 'The lesson', h: '<p>You do not need to detect fraud from the inside. You only need to notice that the one thing that would prove the claim is exactly the thing you are not allowed to see.</p>'
        + '<div class="callout">Most of investing is saying no. The checklist exists so a polished story cannot rush you past the questions that matter.</div>'
        + '<p class="small muted">Reminder: ' + name + ' is fictional and this is educational only — not investment advice.</p>' }
    ];
  }

  var CASES = [
    { tag: 'Plausible oncology — a coherent thesis', kind: 'standard',
      data: { name: 'Meridian Therapeutics', cash: 140, burn: 35, catalystMo: 10, sharesOut: 120, price: 7, raise: 100, discountPct: 15, peak: 900, mult: 3, yrsToLaunch: 7, disc: 0.12,
        stages: [{ n: 'Phase 2', pos: 0.29, cost: 50 }, { n: 'Phase 3', pos: 0.58, cost: 250 }, { n: 'Filing', pos: 0.91, cost: 5 }] },
      narr: {
        intro: '<p><strong>Meridian Therapeutics</strong> is a clinical-stage oncology company: a small molecule against a <em>validated</em> target, with a biomarker, entering <strong>Phase 2</strong>. You will run it through the three questions using the same tools as the rest of the app.</p>',
        science: '<p>Oncology sits <em>below</em> the ~10% average — cancer is hard. But the target is <strong>validated</strong> and there is a <strong>biomarker</strong>, so Phase 2 can read out objectively.</p><div class="callout">Verdict: plausible, not a lottery ticket — the legible profile the science module said to look for.</div>',
        market: '<div class="callout">The thesis is really a bet on the <strong>Phase 2 readout</strong> — clearing it would re-rate that POS sharply upward. That is where the value is.</div>',
        premortem: ['The Phase 2 misses its primary endpoint (the base-rate outcome)', 'They raise at a steep discount right before the readout', 'A competitor reads out first with better data'],
        conclusion: '<p>Legible science, a tight-but-workable balance sheet, and a positive rNPV that hinges almost entirely on one readout — with dilution coming either way. That is a <em>coherent thesis</em>, not a verdict. Whether it is a good <em>investment</em> depends on what is already priced in and how you size a binary bet.</p>' } },
    { tag: 'Micro-cap — great science, wrong balance sheet', kind: 'standard',
      data: { name: 'Cirrus Bio', cash: 30, burn: 15, catalystMo: 11, sharesOut: 40, price: 3, raise: 40, discountPct: 25, peak: 600, mult: 3.5, yrsToLaunch: 6, disc: 0.13,
        stages: [{ n: 'Phase 2', pos: 0.40, cost: 45 }, { n: 'Phase 3', pos: 0.65, cost: 200 }, { n: 'Filing', pos: 0.91, cost: 5 }] },
      narr: {
        intro: '<p><strong>Cirrus Bio</strong> is a micro-cap in a <em>rare genetic disease</em> — a validated target and a small but high-priced market, entering <strong>Phase 2</strong>. The science looks good. The balance sheet does not.</p>',
        science: '<p>Rare disease with a clear genetic cause runs <em>above</em> the average base rate, and the target is validated. On the science alone, this is the strong end of the spectrum.</p><div class="callout">Verdict: the most attractive of the three questions here — which is exactly why the trap is so easy to fall into.</div>',
        market: '<div class="callout warn">Note the rNPV can be positive and the science sound — and it still may not matter. The next question is the binding one.</div>',
        premortem: ['They run out of cash and raise at a punishing discount before the readout', 'A down-round wipes out most of your ownership', 'Dilution stacks across several raises to the finish line'],
        conclusion: '<p>Great science, a real market — and a balance sheet that forces a raise from weakness before the value-creating event. The binding constraint is <strong>Question 2</strong>. This is how a promising drug still becomes a poor shareholder outcome: you were right about the biology and still lost.</p>' } },
    { tag: 'A promotional red-flag stack', kind: 'scam', data: { name: 'Apex NovaCure' } }
  ];

  var caseIdx = null, i = 0;
  render();
  function stepsFor(cs) { return cs.kind === 'scam' ? scamSteps(cs.data.name) : standardSteps(cs.data, calc(cs.data), cs.narr); }
  function renderPicker() {
    app.innerHTML = '<div class="hero"><h1>Capstone: analyse a company</h1><p class="muted">Pick a fictional case and walk it end to end through the three questions. Each teaches a different pattern.</p></div>'
      + CASES.map(function (cs, idx) {
        return '<div class="card mod" data-pick="' + idx + '"><div class="num">' + (idx + 1) + '</div><div class="meta"><div class="t">' + cs.data.name + '</div><div class="muted small">' + cs.tag + '</div></div></div>';
      }).join('');
    app.querySelectorAll('[data-pick]').forEach(function (el) {
      el.onclick = function () { caseIdx = +el.getAttribute('data-pick'); i = 0; render(); window.scrollTo(0, 0); };
    });
  }
  function render() {
    if (caseIdx === null) return renderPicker();
    var cs = CASES[caseIdx], steps = stepsFor(cs), s = steps[i];
    app.innerHTML = '<div class="hero"><h1>' + cs.data.name + '</h1><p class="muted">Fictional case &middot; ' + cs.tag + '</p></div>'
      + '<div class="card"><div class="muted small">Step ' + (i + 1) + ' of ' + steps.length + ' &middot; ' + s.t + '</div>'
      + '<div class="mod bar" style="margin:8px 0 4px"><i style="width:' + ((i + 1) / steps.length * 100) + '%"></i></div></div>'
      + '<div class="card lesson"><h2>' + s.t + '</h2>' + s.h + '</div>'
      + '<div class="row spread">'
      + '<button class="btn ghost small" id="cap_back">' + (i === 0 ? 'All cases' : 'Back') + '</button>'
      + (i < steps.length - 1
        ? '<button class="btn" id="cap_next">Next</button>'
        : '<button class="btn" data-nav="#/journal">Finish &rarr; open journal</button>')
      + '</div>';
    document.getElementById('cap_back').onclick = function () { if (i === 0) { caseIdx = null; } else { i--; } render(); window.scrollTo(0, 0); };
    var n = document.getElementById('cap_next'); if (n) n.onclick = function () { if (i < steps.length - 1) { i++; render(); window.scrollTo(0, 0); } };
  }
}

function viewCertificate() {
  var mods = COURSE.filter(function (m) { return m.lessons.length; });
  var pct = overallPct();
  if (pct < 100) {
    var remaining = mods.filter(function (m) { return !modComplete(m); });
    app.innerHTML = '<div class="hero"><h1>Certificate</h1><p class="muted">Complete every module and its quiz to unlock your certificate.</p></div>'
      + '<div class="card"><div class="row spread"><strong>Progress</strong><span class="muted">' + pct + '% complete</span></div><div class="mod bar" style="margin-top:10px"><i style="width:' + pct + '%"></i></div></div>'
      + '<div class="card"><h3 style="margin-top:0">Still to do</h3>'
      + remaining.map(function (m) {
        var ll = m.lessons.length - doneLessons(m), qz = m.quiz.length && !state['quiz.' + m.id];
        var bits = [];
        if (ll) bits.push(ll + ' lesson' + (ll > 1 ? 's' : ''));
        if (qz) bits.push('quiz');
        return '<div class="check"><span>' + m.title + '</span><span class="muted small" style="margin-left:auto">' + bits.join(' + ') + '</span></div>';
      }).join('')
      + '</div><div class="row"><button class="btn" data-nav="#/modules">Back to modules</button></div>';
    return;
  }
  var quizzesPassed = mods.filter(function (m) { return m.quiz.length && state['quiz.' + m.id]; }).length;
  var quizzesTotal = mods.filter(function (m) { return m.quiz.length; }).length;
  var exam = state.exam;
  var name = state.certName || '';
  var attr = function (s) { return esc(s).replace(/"/g, '&quot;'); };
  var date = new Date().toISOString().slice(0, 10);
  app.innerHTML = '<div class="hero"><h1>Certificate of completion</h1><p class="muted">You have finished every module and quiz. Nicely done.</p></div>'
    + '<div class="card" id="cert" style="text-align:center;border:2px solid var(--accent);padding:28px">'
    + '<div style="font-size:34px">&#129514;</div>'
    + '<div class="muted small" style="letter-spacing:2px;text-transform:uppercase;margin-top:6px">Biotech Thinking Gym</div>'
    + '<h2 style="margin:8px 0 2px">Certificate of Completion</h2>'
    + '<p class="muted small">This certifies that</p>'
    + '<div id="cert_who" class="metric" style="font-size:24px">' + (name ? esc(name) : '—') + '</div>'
    + '<p class="small">has completed the Biotech &amp; Pharma Investing course:</p>'
    + '<div class="grid2" style="margin:12px 0"><div class="card"><div class="muted small">Modules</div><div class="metric good">' + mods.length + '/' + mods.length + '</div></div>'
    + '<div class="card"><div class="muted small">Quizzes passed</div><div class="metric good">' + quizzesPassed + '/' + quizzesTotal + '</div></div></div>'
    + (exam
      ? '<div class="callout">Final exam best score: <strong>' + exam.bestPct + '%</strong>' + (exam.bestPct >= 70 ? ' — passed.' : ' — keep practising to pass (70%).') + '</div>'
      : '<div class="callout warn">Take the Final exam to add your score here.</div>')
    + '<p class="small muted">' + date + ' &middot; educational course — not investment advice</p>'
    + '</div>'
    + '<label class="field"><span>Your name (appears on the certificate)</span><input id="cert_name" value="' + attr(name) + '" placeholder="Type your name"></label>'
    + '<div class="row"><button class="btn" id="cert_print">Print / save as PDF</button>' + (exam ? '' : '<button class="btn ghost" data-nav="#/exam">Take the exam</button>') + '</div>';
  var inp = document.getElementById('cert_name');
  inp.oninput = function () { state.certName = this.value; save(); document.getElementById('cert_who').textContent = this.value || '—'; };
  document.getElementById('cert_print').onclick = function () { window.print(); };
}

function lessonText(l) {
  return l.body.map(function (b) {
    if (b.p) return b.p;
    if (b.h) return b.h;
    if (b.ul) return b.ul.join(' ');
    if (b.callout != null) return b.callout;
    if (b.q) return b.q + ' ' + b.a;
    return '';
  }).join(' ');
}

function viewSearch() {
  app.innerHTML = '<div class="hero"><h1>Search</h1><input id="q" placeholder="Search lessons, glossary, rules..." autocomplete="off"></div><div id="sres"></div>';
  var el = document.getElementById('q');
  el.oninput = function () { draw(this.value); };
  el.focus();
  draw('');
  function draw(q) {
    q = (q || '').trim().toLowerCase();
    var res = document.getElementById('sres');
    if (q.length < 2) { res.innerHTML = '<p class="muted small">Type at least two characters to search across every lesson, term, and rule.</p>'; return; }
    var out = [];
    COURSE.forEach(function (m) {
      m.lessons.forEach(function (l) {
        if ((m.title + ' ' + l.title + ' ' + lessonText(l)).toLowerCase().indexOf(q) >= 0) {
          out.push({ type: 'Lesson', nav: '#/lesson/' + m.id + '/' + l.id, title: l.title, sub: m.title });
        }
      });
    });
    TRACKS.tracks.forEach(function (t) {
      t.lessons.forEach(function (l) {
        if ((t.name + ' ' + l.title + ' ' + lessonText(l)).toLowerCase().indexOf(q) >= 0) {
          out.push({ type: 'Track', nav: '#/tracks/' + t.id + '/' + l.id, title: l.title, sub: t.name + ' track' });
        }
      });
    });
    GLOSSARY.forEach(function (g) {
      if ((g.t + ' ' + g.d).toLowerCase().indexOf(q) >= 0) out.push({ type: 'Term', nav: '#/glossary', title: g.t, sub: g.d });
    });
    RULES.forEach(function (r) {
      if ((r.r + ' ' + r.why).toLowerCase().indexOf(q) >= 0) out.push({ type: 'Rule', nav: '#/cheatsheet', title: r.r, sub: r.g });
    });
    if (!out.length) { res.innerHTML = '<p class="muted small">No matches for &ldquo;' + esc(q) + '&rdquo;.</p>'; return; }
    res.innerHTML = '<p class="muted small">' + out.length + ' result' + (out.length === 1 ? '' : 's') + '</p>'
      + out.map(function (o) {
        return '<div class="card mod" data-nav="' + o.nav + '"><div class="meta"><div class="t">' + esc(o.title) + ' <span class="tag">' + o.type + '</span></div><div class="muted small">' + esc(o.sub) + '</div></div></div>';
      }).join('');
  }
}

function viewCheatsheet() {
  var groups = [];
  RULES.forEach(function (r) {
    var g = groups.find(function (x) { return x.g === r.g; });
    if (!g) { g = { g: r.g, items: [] }; groups.push(g); }
    g.items.push(r);
  });
  app.innerHTML = '<div class="hero"><h1>Rules of thumb</h1><p class="muted">The whole course distilled to the lines worth keeping. Skim before you analyse a company; each rule traces back to a module.</p></div>'
    + groups.map(function (grp) {
      return '<div class="card"><h3 style="margin-top:0">' + grp.g + '</h3>'
        + grp.items.map(function (r) {
          return '<div class="callout" style="margin:10px 0"><strong>' + r.r + '</strong><div class="muted small" style="margin-top:4px">' + r.why + '</div></div>';
        }).join('')
        + '</div>';
    }).join('');
}

function viewTool(name) {
  if (TOOLS[name]) TOOLS[name](app);
  else viewHome();
}

function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }

/* ---- Industry Atlas ---- */
function findAreaDef(aid) { return ATLAS.areas.find(function (a) { return a.id === aid; }); }

function atlasPanel(data) {
  var badge = function (f) { return (f && f.asOf) ? ' <span class="tag' + (f.pending ? ' med' : '') + '">as of ' + f.asOf + (f.pending ? ' &middot; to verify' : '') + '</span>' : ''; };
  var toVerify = data.pending ? ' <span class="tag med">to verify</span>' : '';
  var moa = (data.moaClasses || []).map(function (m) { return '<li>' + m + '</li>'; }).join('');
  var drugs = (data.landmarkDrugs || []).map(function (x) { return '<div class="check"><span><strong>' + x.name + '</strong> — <span class="muted">' + x.moa + '</span></span></div>'; }).join('');
  var players = (data.keyPlayers || []).map(function (p) { return '<div class="check"><span>' + p.name + (p.franchise ? ' — <span class="muted">' + p.franchise + '</span>' : '') + '</span></div>'; }).join('');
  return '<div class="card"><div class="row spread"><strong>At a glance</strong><span class="muted small">snapshot ' + data.asOf + '</span></div>'
    + '<div class="grid2 spacer">'
    + '<div class="card"><div class="muted small">Market size' + badge(data.marketSize) + '</div><div class="metric">' + (data.marketSize ? data.marketSize.value : '—') + '</div><div class="muted small">' + (data.marketSize && data.marketSize.note ? data.marketSize.note : '') + '</div></div>'
    + '<div class="card"><div class="muted small">Dominant MOAs / modalities</div><ul class="small">' + moa + '</ul></div>'
    + '</div>'
    + '<h3>Landmark drugs' + toVerify + '</h3>' + drugs
    + '<h3>Key players' + toVerify + '</h3>' + players
    + '<p class="small muted">Figures are a dated, illustrative snapshot — not live data; refreshed periodically (quarterly).</p></div>';
}

function viewAtlas() {
  var d = ATLAS_DATA;
  app.innerHTML = '<div class="hero"><h1>Industry Atlas</h1><p class="muted">' + ATLAS.framework.intro + '</p><div class="spacer"></div><span class="pill">Snapshot ' + d.updated + '</span><span class="pill">Figures dated &amp; refreshed</span></div>'
    + '<div class="card"><div class="muted small">' + d.disclaimer + '</div></div>'
    + '<h3 style="margin:18px 4px 6px">Part A — How to read the landscape</h3>'
    + ATLAS.framework.lessons.map(function (l) { return '<div class="card mod" data-nav="#/atlas/L/' + l.id + '"><div class="meta"><div class="t">' + l.title + '</div></div></div>'; }).join('')
    + '<h3 style="margin:18px 4px 6px">The Atlas — by therapeutic area</h3>'
    + ATLAS.areas.map(function (a) { return '<div class="card mod" data-nav="#/atlas/A/' + a.id + '"><div class="num">T' + a.tier + '</div><div class="meta"><div class="t">' + a.title + '</div><div class="muted small">' + a.blurb + '</div></div></div>'; }).join('')
    + '<h3 style="margin:18px 4px 6px">Cross-cutting reference</h3>'
    + '<div class="card mod" data-nav="#/atlas/modalities"><div class="meta"><div class="t">Modality reference</div><div class="muted small">Small molecule &rarr; mAb &rarr; ADC &rarr; cell/gene &rarr; RNA — what each is good at and its moat.</div></div></div>'
    + '<div class="card mod" data-nav="#/atlas/players"><div class="meta"><div class="t">Big-pharma players</div><div class="muted small">The majors — flagship franchises, cliff exposure, M&amp;A appetite.</div></div></div>';
}

function viewAtlasLesson(lid) {
  var l = ATLAS.framework.lessons.find(function (x) { return x.id === lid; });
  if (!l) return viewAtlas();
  app.innerHTML = '<div class="card lesson"><h2>' + l.title + '</h2>' + l.body.map(block).join('')
    + '<div class="spacer"></div><button class="btn ghost small" data-nav="#/atlas">Back to Atlas</button></div>';
}

function viewAtlasArea(aid) {
  var a = findAreaDef(aid);
  if (!a) return viewAtlas();
  var data = ATLAS_DATA.areas[a.dataKey || a.id];
  app.innerHTML = '<div class="hero"><h1>' + a.title + '</h1><p class="muted">' + a.blurb + '</p></div>'
    + (data ? atlasPanel(data) : '')
    + '<h3 style="margin:18px 4px 6px">Deep dive</h3>'
    + a.lessons.map(function (l) { return '<div class="card mod" data-nav="#/atlas/A/' + a.id + '/' + l.id + '"><div class="meta"><div class="t">' + l.title + '</div></div></div>'; }).join('')
    + '<div class="spacer"></div><button class="btn ghost small" data-nav="#/atlas">Back to Atlas</button>';
}

function viewAtlasAreaLesson(aid, lid) {
  var a = findAreaDef(aid);
  var l = a && a.lessons.find(function (x) { return x.id === lid; });
  if (!l) return viewAtlasArea(aid);
  app.innerHTML = '<div class="card lesson"><h2>' + l.title + '</h2>' + l.body.map(block).join('')
    + '<div class="spacer"></div><button class="btn ghost small" data-nav="#/atlas/A/' + aid + '">Back to ' + a.title + '</button></div>';
}

function viewModalities() {
  app.innerHTML = '<div class="hero"><h1>Modality reference</h1><p class="muted">The kinds of drug — what each is good at, what it costs, and how defensible it is. The modality is often the moat, or the liability.</p></div>'
    + MODALITIES.map(function (m) {
      return '<div class="card"><h3 style="margin-top:0">' + m.name + '</h3><p class="small">' + m.what + '</p>'
        + '<p class="small"><strong>Good at:</strong> ' + m.good + '</p>'
        + '<p class="small"><strong>Limits:</strong> ' + m.limits + '</p>'
        + '<p class="small"><strong>Moat:</strong> ' + m.moat + '</p>'
        + '<p class="small muted">e.g. ' + m.examples + '</p></div>';
    }).join('')
    + '<button class="btn ghost small" data-nav="#/atlas">Back to Atlas</button>';
}

function viewPlayers() {
  var d = ATLAS_PLAYERS;
  app.innerHTML = '<div class="hero"><h1>Big-pharma players</h1><p class="muted">Who the majors are — their flagship franchises, cliff exposure and appetite for M&amp;A. Figures are a dated snapshot, not live data.</p><div class="spacer"></div><span class="pill">Snapshot ' + d.updated + '</span></div>'
    + d.entries.map(function (p) {
      var badge = ' <span class="tag' + (p.pending ? ' med' : '') + '">as of ' + p.asOf + (p.pending ? ' &middot; to verify' : '') + '</span>';
      return '<div class="card"><div class="row spread"><strong>' + p.name + '</strong><span class="muted small">' + p.focus + badge + '</span></div>'
        + '<p class="small"><strong>Flagship:</strong> ' + p.flagship + '</p>'
        + '<p class="small"><strong>Cliff:</strong> ' + p.cliff + '</p>'
        + '<p class="small"><strong>M&amp;A:</strong> ' + p.mna + '</p></div>';
    }).join('')
    + '<p class="small muted">Franchises, revenues and cliffs shift with every earnings report and deal — treat this as a dated, illustrative snapshot, refreshed periodically.</p>'
    + '<button class="btn ghost small" data-nav="#/atlas">Back to Atlas</button>';
}

/* ---- Case studies ---- */
function findCaseDef(cid) { return CASES.companies.find(function (c) { return c.id === cid; }); }

function casePanel(facts) {
  var rows = (facts.rows || []).map(function (r) {
    var badge = (r.asOf) ? ' <span class="tag' + (r.pending ? ' med' : '') + '">as of ' + r.asOf + (r.pending ? ' &middot; to verify' : '') + '</span>' : '';
    return '<div class="check"><span><strong>' + r.label + '</strong>' + badge + '<div class="muted small" style="margin-top:4px">' + r.value + '</div></span></div>';
  }).join('');
  return '<div class="card"><div class="row spread"><strong>At a glance</strong><span class="muted small">snapshot ' + facts.asOf + '</span></div>'
    + '<div class="spacer"></div>' + rows
    + '<p class="small muted">Dated, illustrative snapshot — not live data; the narrative below is the durable part.</p></div>';
}

function viewCases() {
  var d = CASES;
  app.innerHTML = '<div class="hero"><h1>Case studies</h1><p class="muted">' + d.intro + '</p><div class="spacer"></div><span class="pill">Educational</span><span class="pill">Real companies</span></div>'
    + '<div class="card"><div class="muted small">' + d.disclaimer + '</div></div>'
    + d.companies.map(function (c) {
      return '<div class="card mod" data-nav="#/cases/' + c.id + '"><div class="meta"><div class="t">' + c.name + ' <span class="tag high">' + c.theme + '</span></div><div class="muted small">' + c.tagline + '</div></div></div>';
    }).join('');
}

function viewCase(cid) {
  var c = findCaseDef(cid);
  if (!c) return viewCases();
  app.innerHTML = '<div class="hero"><h1>' + c.name + '</h1><p class="muted">' + c.ticker + ' &middot; ' + c.tagline + '</p></div>'
    + (c.facts ? casePanel(c.facts) : '')
    + '<h3 style="margin:18px 4px 6px">The story</h3>'
    + c.lessons.map(function (l) { return '<div class="card mod" data-nav="#/cases/' + c.id + '/' + l.id + '"><div class="meta"><div class="t">' + l.title + '</div></div></div>'; }).join('')
    + '<div class="spacer"></div><button class="btn ghost small" data-nav="#/cases">Back to case studies</button>';
}

function viewCaseLesson(cid, lid) {
  var c = findCaseDef(cid);
  var l = c && c.lessons.find(function (x) { return x.id === lid; });
  if (!l) return viewCase(cid);
  app.innerHTML = '<div class="card lesson"><h2>' + l.title + '</h2>' + l.body.map(block).join('')
    + '<div class="spacer"></div><button class="btn ghost small" data-nav="#/cases/' + cid + '">Back to ' + c.name + '</button></div>';
}

/* ---- Deep-dive tracks ---- */
function findTrackDef(tid) { return TRACKS.tracks.find(function (t) { return t.id === tid; }); }

function benchPanel(b) {
  var rows = (b.rows || []).map(function (r) {
    var num = (typeof r.d === 'number' && typeof r.pb === 'number');
    var res = num ? r.d + '% vs ' + r.pb + '%' : '&mdash;';
    var delta = num ? '+' + (r.d - r.pb) + ' pts' : (r.delta || '&mdash;');
    var badge = '<span class="tag' + (r.pending ? ' med' : '') + '">' + r.asOf + (r.pending ? ' &middot; to verify' : '') + '</span>';
    return '<tr><td><strong>' + r.drug + '</strong><div class="muted small">' + r.area + ' &middot; ' + r.endpoint + '</div></td>'
      + '<td>' + r.trial + '<div style="margin-top:4px">' + badge + '</div></td>'
      + '<td class="num" data-label="Drug vs placebo">' + res + '</td><td class="num" data-label="Difference"><strong>' + delta + '</strong></td></tr>';
  }).join('');
  return '<div class="card"><div class="row spread"><strong>Benchmark results</strong><span class="muted small">snapshot ' + b.asOf + '</span></div>'
    + '<p class="small muted">' + b.note + '</p>'
    + '<div class="bench-wrap"><table class="bench"><thead><tr><th>Drug &middot; disease &middot; endpoint</th><th>Trial</th><th class="num">Drug vs placebo</th><th class="num">Difference</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
    + '<p class="small muted">Rounded, dated snapshot of published results — not live data. Cross-trial comparisons are a weak form of evidence; use these to calibrate, not to rank.</p></div>';
}

function viewTracks() {
  var d = TRACKS;
  app.innerHTML = '<div class="hero"><h1>Deep-dive tracks</h1><p class="muted">' + d.intro + '</p><div class="spacer"></div><span class="pill">Educational</span><span class="pill">Specialist level</span></div>'
    + '<div class="card"><div class="muted small">' + d.disclaimer + '</div></div>'
    + d.tracks.map(function (t) {
      return '<div class="card mod" data-nav="#/tracks/' + t.id + '"><div class="meta"><div class="t">' + t.name + ' <span class="tag">' + t.lessons.length + ' lessons</span></div><div class="muted small">' + t.tagline + '</div></div></div>';
    }).join('');
}

function viewTrack(tid) {
  var t = findTrackDef(tid);
  if (!t) return viewTracks();
  var inPlan = {}; TRACKS.schedule.plan.forEach(function (wk) { wk.items.forEach(function (k) { inPlan[k] = 1; }); });
  app.innerHTML = '<div class="hero"><h1>' + t.name + '</h1><p class="muted">' + t.tagline + '</p></div>'
    + '<div class="card"><strong>Study plan</strong><div class="spacer"></div><ul class="small">' + t.plan.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>'
    + '<div class="row"><button class="btn small" data-nav="#/plan">Open the learning-plan tracker</button>'
    + (t.atlas ? '<button class="btn ghost small" data-nav="#/atlas/A/' + t.atlas + '">Area overview in the Atlas</button>' : '') + '</div></div>'
    + benchPanel(t.bench)
    + '<h3 style="margin:18px 4px 6px">Lessons</h3>'
    + t.lessons.map(function (l, i) { return '<div class="card mod" data-nav="#/tracks/' + t.id + '/' + l.id + '"><div class="meta"><div class="t">' + (planState().done['L:' + t.id + '/' + l.id] ? '<span class="tick">&#10003;</span> ' : '') + (i + 1) + '. ' + l.title + (l.kind ? ' <span class="tag">' + l.kind + '</span>' : '') + '</div></div></div>'; }).join('')
    + (t.reading ? '<h3 style="margin:18px 4px 6px">Reading list</h3><div class="card"><p class="small muted">' + t.reading.intro + ' Papers tagged <span class="tag good-tag">In the plan</span> are part of the 12-week plan; the rest are optional.</p>' + t.reading.weeks.map(function (w, wi) {
      return '<div class="check"><span><strong>' + w.week + '</strong><div class="muted small" style="margin-top:4px">' + w.task + '</div><ul class="small">' + w.papers.map(function (x, pi) { return '<li>' + x + (inPlan['P:' + t.id + '/' + wi + '.' + pi] ? ' <span class="tag good-tag">In the plan</span>' : '') + '</li>'; }).join('') + '</ul></span></div>';
    }).join('') + '</div>' : '')
    + '<div class="spacer"></div><button class="btn ghost small" data-nav="#/tracks">Back to tracks</button>';
}

function viewTrackLesson(tid, lid) {
  var t = findTrackDef(tid);
  var idx = t ? t.lessons.findIndex(function (x) { return x.id === lid; }) : -1;
  if (idx < 0) return viewTrack(tid);
  var l = t.lessons[idx], next = t.lessons[idx + 1];
  var journal = /prediction drill/.test(l.title) ? '<button class="btn" data-nav="#/journal">Open the Decision journal</button>' : '';
  var pkey = 'L:' + tid + '/' + lid, isDone = !!planState().done[pkey];
  var mark = '<button class="btn' + (isDone ? ' ghost' : '') + '" id="mark_done">' + (isDone ? '&#10003; Done — undo' : 'Mark as done') + '</button>';
  app.innerHTML = '<div class="card lesson"><h2>' + l.title + '</h2>' + l.body.map(block).join('')
    + '<div class="spacer"></div><div class="row">' + mark + journal
    + (next ? '<button class="btn" data-nav="#/tracks/' + tid + '/' + next.id + '">Next: ' + next.title + '</button>' : '')
    + '<button class="btn ghost small" data-nav="#/tracks/' + tid + '">Back to ' + t.name + '</button>'
    + (planState().start ? '<button class="btn ghost small" data-nav="#/plan">Learning plan</button>' : '') + '</div></div>';
  document.getElementById('mark_done').onclick = function () { toggleDone(pkey, !isDone); viewTrackLesson(tid, lid); };
}

/* ---- Learning plan tracker (#/plan) ----
   State (additive): state.plan = { start: 'YYYY-MM-DD', done: { itemKey: 'YYYY-MM-DD' } }.
   Item keys come from TRACKS.schedule; predictions are counted from the journal. */
var DAY = 86400000;
function isoDay(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function parseDay(s) { var a = s.split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); }
function todayIso() { return isoDay(new Date()); }
function daysBetween(a, b) { return Math.round((parseDay(b) - parseDay(a)) / DAY); }
function fmtDay(s) { return parseDay(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); }

function planState() {
  state.plan = state.plan || {};
  state.plan.done = state.plan.done || {};
  var p = state.plan;
  // a plan started on an older schedule is re-based once onto the current one, keeping every tick
  if (p.start && p.ver !== TRACKS.schedule.version) { p.ver = TRACKS.schedule.version; planRebase(); p.rebased = todayIso(); save(); }
  return p;
}
/* Restart the clock from where you are: move the start date so the plan expects
   exactly what is already done today. Nothing ticked is lost; there is no backlog. */
function planRebase() {
  var p = state.plan, done = planDoneCount(), maxDay = planWeeks().length * 7, d = 1;
  if (done >= planTotal()) return;
  while (d < maxDay && planExpectedAt(d) < done) d++;
  p.start = isoDay(new Date(parseDay(todayIso()).getTime() - (d - 1) * DAY));
}
function planItem(key) {
  var kind = key[0], rest = key.slice(2);
  if (kind === 'L') {
    var a = rest.split('/'), t = findTrackDef(a[0]);
    var idx = t ? t.lessons.findIndex(function (l) { return l.id === a[1]; }) : -1;
    if (idx < 0) return null;
    return { key: key, kind: 'Lesson', label: (t.id === 'immunology' ? 'Immunology' : 'Cardiopulmonary') + ' ' + (idx + 1) + ' · ' + t.lessons[idx].title, nav: '#/tracks/' + t.id + '/' + a[1] };
  }
  if (kind === 'P') {
    var b = rest.split('/'), tr = findTrackDef(b[0]), wp = b[1].split('.');
    var w = tr && tr.reading && tr.reading.weeks[+wp[0]];
    if (!w || !w.papers[+wp[1]]) return null;
    return { key: key, kind: 'Paper', label: w.papers[+wp[1]], nav: '#/tracks/' + tr.id };
  }
  var bar = rest.indexOf('|');
  return { key: key, kind: 'Task', label: rest.slice(bar + 1), nav: key === 'T:first-prediction' ? '#/journal' : null };
}
function planWeeks() { return TRACKS.schedule.plan; }
function planTotal() { return planWeeks().reduce(function (n, w) { return n + w.items.length; }, 0); }
function planDoneCount() {
  var d = planState().done, all = {};
  planWeeks().forEach(function (w) { w.items.forEach(function (k) { all[k] = 1; }); });
  return Object.keys(d).filter(function (k) { return all[k]; }).length;
}
/* expected items by a given day offset from start: whole earlier weeks + pro-rata of the current week */
function planExpectedAt(dayOff) {
  var weeks = planWeeks(), n = 0;
  for (var i = 0; i < weeks.length; i++) {
    var wStart = i * 7, wEnd = wStart + 7;
    if (dayOff >= wEnd) n += weeks[i].items.length;
    else if (dayOff > wStart) n += weeks[i].items.length * (dayOff - wStart) / 7;
  }
  return n;
}
function planStatus() {
  var p = planState();
  if (!p.start) return null;
  var off = Math.max(0, daysBetween(p.start, todayIso()) + 1); // count today as in progress
  var total = planTotal(), done = planDoneCount(), expected = Math.min(total, planExpectedAt(off));
  var gap = Math.round(done - expected);
  var week = Math.min(planWeeks().length, Math.floor(Math.max(0, off - 1) / 7) + 1);
  var label, cls;
  if (done >= total) { label = 'Plan complete'; cls = 'good'; }
  else if (gap >= 1) { label = 'Ahead by ' + gap + ' item' + (gap === 1 ? '' : 's'); cls = 'good'; }
  else if (gap >= -1) { label = 'On track'; cls = 'good'; }
  else { label = (-gap) + ' items behind the pace'; cls = 'warn'; }
  return { off: off, week: week, total: total, done: done, expected: expected, gap: gap, label: label, cls: cls, pct: Math.round(done / total * 100) };
}
/* items ticked this calendar month (plan + optional): a calm count, nothing to lose */
function planThisMonth() {
  var d = planState().done, m = todayIso().slice(0, 7);
  return Object.keys(d).filter(function (k) { return d[k].slice(0, 7) === m; }).length;
}
function planPredictions() {
  var p = planState();
  return (state.journal || []).filter(function (e) { return p.start && e.when && e.when >= p.start; }).length;
}
function toggleDone(key, on) {
  var p = planState();
  if (on) p.done[key] = todayIso(); else delete p.done[key];
  save();
}

function burnupSvg(st) {
  var p = planState(), weeks = planWeeks(), W = Math.round(Math.min(640, Math.max(300, (app.clientWidth || 640) - 40))), H = W < 480 ? 220 : 230, L = 30, R = W < 480 ? 50 : 64, T = 14, B = 30;
  var total = st.total, nW = weeks.length;
  function x(day) { return L + (W - L - R) * day / (nW * 7); }
  function y(v) { return T + (H - T - B) * (1 - v / total); }
  var grid = '', ticks = '';
  [0, 0.25, 0.5, 0.75, 1].forEach(function (f) {
    var v = Math.round(total * f);
    grid += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="bu-grid"/>';
    ticks += '<text x="' + (L - 6) + '" y="' + (y(v) + 4) + '" class="bu-tick" text-anchor="end">' + v + '</text>';
  });
  for (var w = 0; w <= nW; w += 4) ticks += '<text x="' + x(w * 7) + '" y="' + (H - 10) + '" class="bu-tick" text-anchor="middle">' + (w === 0 ? 'Start' : 'Wk ' + w) + '</text>';
  // plan: cumulative at each week boundary (straight segments = steady pro-rata pace)
  var planPts = [], cum = 0;
  planPts.push(x(0) + ',' + y(0));
  weeks.forEach(function (wk, i) { cum += wk.items.length; planPts.push(x((i + 1) * 7) + ',' + y(cum)); });
  // actual: cumulative done by day, up to today
  var byDay = {};
  var inPlan = {}; weeks.forEach(function (wk) { wk.items.forEach(function (k) { inPlan[k] = 1; }); });
  Object.keys(p.done).filter(function (k) { return inPlan[k]; }).forEach(function (k) { var o = daysBetween(p.start, p.done[k]); o = Math.max(0, o) + 1; byDay[o] = (byDay[o] || 0) + 1; });
  var lastDay = Math.min(st.off, nW * 7), a = 0, actPts = [x(0) + ',' + y(0)];
  for (var dd = 1; dd <= lastDay; dd++) { if (byDay[dd]) { actPts.push(x(dd - 1) + ',' + y(a)); a += byDay[dd]; } actPts.push(x(dd) + ',' + y(a)); }
  var ax = x(lastDay), ay = y(a);
  // hover targets per week (native tooltip)
  var hits = '';
  weeks.forEach(function (wk, i) {
    var planned = planExpectedAt((i + 1) * 7), doneBy = 0;
    Object.keys(byDay).forEach(function (k) { if (+k <= (i + 1) * 7) doneBy += byDay[k]; });
    var future = (i * 7) >= st.off;
    hits += '<rect x="' + x(i * 7) + '" y="' + T + '" width="' + (x(7) - x(0)) + '" height="' + (H - T - B) + '" class="bu-hit"><title>Week ' + (i + 1) + ' — ' + wk.title + '\nPlan: ' + Math.round(planned) + ' items by end of week' + (future ? '' : '\nYou: ' + doneBy + ' done by end of week') + '</title></rect>';
  });
  var todayX = x(Math.min(st.off, nW * 7));
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="burnup" role="img" aria-label="Items completed versus plan: ' + st.done + ' done, ' + Math.round(st.expected) + ' expected by today, ' + total + ' in total">'
    + grid
    + '<line x1="' + todayX + '" x2="' + todayX + '" y1="' + T + '" y2="' + (H - B) + '" class="bu-today"/>'
    + '<text x="' + todayX + '" y="' + (T - 3) + '" class="bu-tick" text-anchor="middle">Today</text>'
    + '<polyline points="' + planPts.join(' ') + '" class="bu-plan"/>'
    + '<polyline points="' + actPts.join(' ') + '" class="bu-act"/>'
    + '<circle cx="' + ax + '" cy="' + ay + '" r="5" class="bu-dot"/>'
    + '<text x="' + (W - R + 6) + '" y="' + (y(total) + 4) + '" class="bu-lab">Plan</text>'
    + '<text x="' + (ax + 9) + '" y="' + (ay + 4) + '" class="bu-lab bu-lab-act">You ' + a + '</text>'
    + ticks + hits + '</svg>'
    + '<div class="bu-legend small muted"><span class="sw sw-act"></span>Completed &nbsp; <span class="sw sw-plan"></span>Planned pace &nbsp; <span class="sw sw-today"></span>Today</div>';
}

function viewPlan() {
  var p = planState();
  if (!p.start) {
    app.innerHTML = '<div class="hero"><h1>Learning plan</h1><p class="muted">A 12-week plan through both deep-dive tracks at 3 items a week, about an hour: all 28 lessons, the 5 papers the worked examples are built on, and 3 short tasks. The other 28 papers are optional reading. Tick things off as you go and the tracker shows you against the plan.</p></div>'
      + '<div class="card"><label class="field"><span>Start date</span><input id="pl_start" type="date" value="' + todayIso() + '"></label>'
      + '<button class="btn" id="pl_go">Start my plan</button>'
      + '<p class="small muted">Progress lives only in this browser, like your journal. You can change the start date later.</p></div>';
    document.getElementById('pl_go').onclick = function () {
      var v = document.getElementById('pl_start').value || todayIso();
      var ps = planState(); ps.start = v; ps.ver = TRACKS.schedule.version; save(); route();
    };
    return;
  }
  var st = planStatus(), weeks = planWeeks(), preds = planPredictions();
  var predTarget = Math.max(1, Math.ceil(st.off / TRACKS.schedule.predictionEvery));
  var cur = weeks[st.week - 1], curDone = cur.items.filter(function (k) { return p.done[k]; }).length;
  var notStarted = daysBetween(p.start, todayIso()) < 0;
  var behindMsg = st.gap <= -2 ? '<div class="callout"><p class="small">No need to catch up in one go. Restart the clock from where you are: everything you have ticked stays done and the plan picks up at 3 items a week.</p><button class="btn ghost small" id="pl_rebase_top">Restart from where I am</button></div>' : '';
  var rebasedMsg = (p.rebased && daysBetween(p.rebased, todayIso()) < 14) ? '<div class="callout"><p class="small"><strong>Plan lightened on ' + fmtDay(p.rebased) + '.</strong> It is now 12 weeks at 3 items a week: every lesson, the 5 papers the worked examples use, and 3 tasks. The other papers are optional at the bottom. The clock restarted from where you were; nothing you ticked was lost.</p></div>' : '';
  var html = '<div class="hero"><h1>Learning plan</h1><p class="muted">' + (notStarted ? 'Starts ' + fmtDay(p.start) : 'Week ' + st.week + ' of ' + weeks.length + ' · ' + cur.title) + '</p>'
    + '<div class="spacer"></div><span class="status-pill ' + st.cls + '">' + st.label + '</span></div>' + rebasedMsg
    + '<div class="card"><div class="row spread"><strong>You vs the plan</strong><span class="muted small">' + st.done + ' of ' + st.total + ' items</span></div>'
    + '<div class="meter"><div class="meter-fill" style="width:' + st.pct + '%"></div><div class="meter-mark" style="left:' + Math.min(100, st.expected / st.total * 100) + '%" title="Where the plan expects you today"></div></div>'
    + '<div class="row spread small muted"><span>Done ' + st.pct + '%</span><span>Plan expects ' + Math.round(st.expected / st.total * 100) + '% by today</span></div>'
    + behindMsg
    + '<div class="spacer"></div>' + burnupSvg(st) + '</div>'
    + '<div class="stat-grid">'
    + statTile('This week', curDone + ' / ' + cur.items.length, 'items in week ' + st.week)
    + statTile('This month', planThisMonth() + ' item' + (planThisMonth() === 1 ? '' : 's'), 'ticked so far, optional reading included')
    + statTile('Predictions', preds + ' / ' + predTarget, 'journal entries · aim one a fortnight')
    + statTile('Overall', st.pct + '%', st.total - st.done + ' items to go')
    + '</div>'
    + '<h3 style="margin:18px 4px 6px">Week by week</h3>';
  html += weeks.map(function (wk, i) {
    var n = i + 1, ws = new Date(parseDay(p.start).getTime() + i * 7 * DAY), we = new Date(ws.getTime() + 6 * DAY);
    var d = wk.items.filter(function (k) { return p.done[k]; }).length, all = wk.items.length;
    var isCur = n === st.week && !notStarted, past = !notStarted && n < st.week, late = past && d < all;
    var badge = d === all ? '<span class="tag good-tag">Done</span>' : (late ? '<span class="tag med">' + (all - d) + ' overdue</span>' : (isCur ? '<span class="tag">This week</span>' : ''));
    var items = wk.items.map(planItemRow).join('');
    return '<details class="card week' + (isCur ? ' current' : '') + '"' + (isCur || late ? ' open' : '') + '><summary><div class="row spread"><strong>Week ' + n + ' · ' + wk.title + '</strong>' + badge + '</div>'
      + '<div class="muted small">' + fmtDay(isoDay(ws)) + ' – ' + fmtDay(isoDay(we)) + ' · ' + d + ' of ' + all + ' done</div>'
      + '<div class="meter thin"><div class="meter-fill" style="width:' + Math.round(d / all * 100) + '%"></div></div></summary>' + items + '</details>';
  }).join('');
  html += '<h3 style="margin:18px 4px 6px">Optional reading</h3><p class="small muted" style="margin:0 4px 10px">The original papers behind the lessons. Read the ones that catch your interest; they never count against the pace.</p>'
    + (TRACKS.schedule.optional || []).map(function (grp) {
      var d = grp.items.filter(function (k) { return p.done[k]; }).length;
      return '<details class="card week"><summary><div class="row spread"><strong>' + grp.title + '</strong><span class="muted small">' + d + ' of ' + grp.items.length + ' done</span></div></summary>' + grp.items.map(planItemRow).join('') + '</details>';
    }).join('');
  html += '<div class="card"><div class="row spread"><strong>Settings</strong></div><label class="field"><span>Plan start date</span><input id="pl_start" type="date" value="' + p.start + '"></label>'
    + '<div class="row"><button class="btn ghost small" id="pl_rebase">Restart from where I am</button><button class="btn ghost small" id="pl_save">Change start date</button><button class="btn ghost small" id="pl_reset">Reset progress</button></div>'
    + '<p class="small muted">Lessons can also be ticked with the "Mark as done" button at the end of each lesson. Progress is stored only in this browser.</p></div>';
  app.innerHTML = html;
  app.querySelectorAll('[data-plan]').forEach(function (cb) {
    cb.onchange = function () { toggleDone(this.getAttribute('data-plan'), this.checked); var y = window.scrollY; viewPlan(); window.scrollTo(0, y); };
  });
  app.querySelectorAll('.plan-item a').forEach(function (a) { a.onclick = function (e) { e.stopPropagation(); }; });
  document.getElementById('pl_save').onclick = function () { var v = document.getElementById('pl_start').value; if (v) { planState().start = v; save(); viewPlan(); } };
  var rebase = function () { planRebase(); save(); window.scrollTo(0, 0); viewPlan(); };
  document.getElementById('pl_rebase').onclick = rebase;
  var rbTop = document.getElementById('pl_rebase_top'); if (rbTop) rbTop.onclick = rebase;
  document.getElementById('pl_reset').onclick = function () { if (confirm('Clear all ticked items? Your start date and journal are kept.')) { planState().done = {}; save(); viewPlan(); } };
}
function planItemRow(k) {
  var p = planState(), it = planItem(k); if (!it) return '';
  var on = !!p.done[k];
  return '<label class="check plan-item' + (on ? ' is-done' : '') + '"><input type="checkbox" data-plan="' + k + '"' + (on ? ' checked' : '') + '>'
    + '<span><span class="tag">' + it.kind + '</span> ' + (it.nav ? '<a class="inline" href="' + it.nav + '">' + it.label + '</a>' : it.label)
    + (on ? '<div class="muted small">done ' + fmtDay(p.done[k]) + '</div>' : '') + '</span></label>';
}
function statTile(t, v, sub) { return '<div class="card stat"><div class="muted small">' + t + '</div><div class="stat-v">' + v + '</div><div class="muted small">' + sub + '</div></div>'; }

/* ---- router ---- */
function route() {
  var h = location.hash || '#/';
  var p = h.replace(/^#\//, '').split('/');
  refreshPill();
  if (p[0] === '' ) viewHome();
  else if (p[0] === 'modules') viewModules();
  else if (p[0] === 'module') viewModule(p[1]);
  else if (p[0] === 'lesson') viewLesson(p[1], p[2]);
  else if (p[0] === 'quiz') viewQuiz(p[1]);
  else if (p[0] === 'review') viewReview();
  else if (p[0] === 'exam') viewExam();
  else if (p[0] === 'certificate') viewCertificate();
  else if (p[0] === 'tools') viewTool(p[1]);
  else if (p[0] === 'atlas') {
    if (p[1] === 'modalities') viewModalities();
    else if (p[1] === 'players') viewPlayers();
    else if (p[1] === 'L') viewAtlasLesson(p[2]);
    else if (p[1] === 'A' && p[3]) viewAtlasAreaLesson(p[2], p[3]);
    else if (p[1] === 'A') viewAtlasArea(p[2]);
    else { viewAtlas(); atlasRefRow(); }
  }
  else if (p[0] === 'cases') {
    if (p[1] && p[2]) viewCaseLesson(p[1], p[2]);
    else if (p[1]) viewCase(p[1]);
    else viewCases();
  }
  else if (p[0] === 'tracks') {
    if (p[1] && p[2]) viewTrackLesson(p[1], p[2]);
    else if (p[1]) viewTrack(p[1]);
    else viewTracks();
  }
  else if (p[0] === 'plan') viewPlan();
  else if (p[0] === 'learn') viewLearn();
  else if (p[0] === 'more') viewMore();
  else if (p[0] === 'journal') viewJournal();
  else if (p[0] === 'search') viewSearch();
  else if (p[0] === 'capstone') viewCapstone();
  else if (p[0] === 'cheatsheet') viewCheatsheet();
  else if (p[0] === 'glossary') viewGlossary();
  else viewHome();
  markTab(p[0]);
  window.scrollTo(0, 0);
}

/* Atlas tab also holds the reference shelf */
function atlasRefRow() {
  var hero = app.querySelector('.hero');
  if (hero) hero.insertAdjacentHTML('afterend', '<div class="row" style="margin:0 0 4px"><button class="btn ghost small" data-nav="#/search">Search</button><button class="btn ghost small" data-nav="#/glossary">Glossary</button><button class="btn ghost small" data-nav="#/cheatsheet">Rules of thumb</button></div>');
}

/* which bottom tab each route belongs to */
var TAB_OF = { '': 'plan', plan: 'plan',
  learn: 'learn', modules: 'learn', module: 'learn', lesson: 'learn', quiz: 'learn', review: 'learn', exam: 'learn', capstone: 'learn', cases: 'learn', tracks: 'learn',
  atlas: 'atlas', search: 'atlas', glossary: 'atlas', cheatsheet: 'atlas',
  more: 'more', tools: 'more', journal: 'more', certificate: 'more' };
function markTab(p0) {
  var t = TAB_OF[p0] || 'plan';
  document.querySelectorAll('#tabbar .tab').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === t); });
}

/* ---- global click handling: data-nav + journal delete ---- */
document.addEventListener('click', function (e) {
  var nav = e.target.closest('[data-nav]');
  if (nav) { location.hash = nav.getAttribute('data-nav'); return; }
  var del = e.target.closest('[data-del]');
  if (del) {
    var i = +del.getAttribute('data-del');
    state.journal.splice(i, 1); save(); route();
  }
});

/* ---- boot ---- */
window.addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  });
}
