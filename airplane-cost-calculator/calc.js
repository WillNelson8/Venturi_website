/* Cost split calculator: a small copy of the app's Costs and split screen.
 * Every cost is shared evenly. Math is in whole cents, so it always adds up.
 * Nothing typed here is saved or sent anywhere. */
(function () {
  'use strict';

  /* costs: [{cents, by}] where by is an index into the people. */
  function split(count, costs) {
    var paid = [], i, j = 0;
    for (i = 0; i < count; i++) paid.push(0);
    costs.forEach(function (c) { paid[c.by] += c.cents; });
    var total = paid.reduce(function (a, b) { return a + b; }, 0);
    var base = Math.floor(total / count), extra = total % count;
    var net = paid.map(function (p, k) { return p - base - (k < extra ? 1 : 0); });
    var big = function (a, b) { return b.v - a.v; };
    var owe = net.map(function (v, k) { return { i: k, v: -v }; }).filter(function (n) { return n.v > 0; }).sort(big);
    var due = net.map(function (v, k) { return { i: k, v: v }; }).filter(function (n) { return n.v > 0; }).sort(big);
    var moves = [];
    i = 0;
    while (i < owe.length && j < due.length) {
      var m = Math.min(owe[i].v, due[j].v);
      moves.push({ from: owe[i].i, to: due[j].i, cents: m });
      owe[i].v -= m; due[j].v -= m;
      if (!owe[i].v) i++;
      if (!due[j].v) j++;
    }
    return { total: total, paid: paid, net: net, moves: moves };
  }

  if (typeof module !== 'undefined') { module.exports = { split: split }; return; }

  function money(c) { return (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' }); }
  var $ = function (id) { return document.getElementById(id); };

  /* The small version in the homepage's cost section. */
  var mini = $('miniSplit');
  if (mini) {
    var fields = Array.prototype.slice.call(mini.querySelectorAll('input'));
    var tell = function (rows) {
      $('miniOut').textContent = '';
      rows.forEach(function (r) {
        var li = document.createElement('li'), t = document.createElement('span');
        t.textContent = r[0]; li.appendChild(t);
        if (r[1]) { var b = document.createElement('b'); b.textContent = r[1]; li.appendChild(b); } else li.className = 'hint';
        $('miniOut').appendChild(li);
      });
    };
    mini.addEventListener('input', function () { tell([['See who owes whom.']]); });
    mini.addEventListener('submit', function (e) {
      e.preventDefault();
      var r = split(fields.length, fields.map(function (f, i) {
        return { cents: Math.max(0, Math.round(parseFloat(f.value) * 100) || 0), by: i };
      }));
      tell(!r.total ? [['Enter what someone paid first.']] : !r.moves.length ? [['Everyone is even.']] :
        r.moves.map(function (m) { return [fields[m.from].dataset.name + ' owes ' + fields[m.to].dataset.name, money(m.cents)]; }));
    });
  }

  if (!$('split')) return;
  var MIN = 2, MAX = 6, SPARE = ['Alex', 'Sam', 'Chris', 'Dana', 'Jamie', 'Taylor'], uid = 0;
  var person = function (name) { return { id: ++uid, name: name }; };
  var people = SPARE.slice(0, 4).map(person);
  var costs = [
    { what: 'Fuel', cents: 18640, by: people[0].id },
    { what: 'Oil change', cents: 24000, by: people[1].id },
    { what: 'Hangar', cents: 40000, by: people[0].id }
  ];

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function at(id) { return people.map(function (p) { return p.id; }).indexOf(id); }
  function nameOf(i) { return people[i].name.trim() || 'Person ' + (i + 1); }
  function avatar(i) { return el('i', 'av av' + i, nameOf(i).charAt(0).toUpperCase()); }
  function say(t) { $('msg').textContent = t || ''; }

  /* Any edit clears the old answer, so the balances never disagree with the list. */
  function stale() { $('result').hidden = true; $('waiting').hidden = false; }

  function drawPayers() {
    var sel = $('by'), keep = +sel.value; sel.textContent = '';
    people.forEach(function (p, i) { var o = el('option', '', nameOf(i)); o.value = p.id; sel.appendChild(o); });
    if (at(keep) >= 0) sel.value = keep;
  }
  function drawPeople() {
    var box = $('people'); box.textContent = '';
    people.forEach(function (p, i) {
      var li = el('li'), inp = el('input'), av = avatar(i);
      inp.type = 'text'; inp.maxLength = 20; inp.value = p.name; inp.autocomplete = 'off';
      inp.setAttribute('aria-label', 'Name of person ' + (i + 1));
      inp.addEventListener('input', function () {
        p.name = inp.value; av.textContent = nameOf(i).charAt(0).toUpperCase(); drawPayers(); drawCosts(); stale();
      });
      li.appendChild(av); li.appendChild(inp);
      if (people.length > MIN) {
        var x = el('button', 'rm', 'Remove'); x.type = 'button';
        x.setAttribute('aria-label', 'Remove ' + nameOf(i));
        x.addEventListener('click', function () {
          if (costs.some(function (c) { return c.by === p.id; })) return say('Remove the costs ' + nameOf(at(p.id)) + ' paid first.');
          people.splice(at(p.id), 1); say(); draw(); stale(); $('addPerson').focus();
        });
        li.appendChild(x);
      }
      box.appendChild(li);
    });
    $('addPerson').hidden = people.length >= MAX;
  }
  function drawCosts() {
    var box = $('costs'); box.textContent = '';
    costs.forEach(function (c) {
      var li = el('li'), t = el('div');
      t.appendChild(el('strong', '', c.what)); t.appendChild(el('span', '', 'Paid by ' + nameOf(at(c.by))));
      li.appendChild(t); li.appendChild(el('b', '', money(c.cents)));
      var x = el('button', 'rm', 'Remove'); x.type = 'button';
      x.setAttribute('aria-label', 'Remove ' + c.what);
      x.addEventListener('click', function () { costs.splice(costs.indexOf(c), 1); say(); drawCosts(); stale(); $('what').focus(); });
      li.appendChild(x); box.appendChild(li);
    });
    if (!costs.length) box.appendChild(el('li', 'none', 'No costs yet. Add one above.'));
    $('split').disabled = !costs.length;
  }
  function draw() { drawPayers(); drawPeople(); drawCosts(); }

  function show() {
    var r = split(people.length, costs.map(function (c) { return { cents: c.cents, by: at(c.by) }; }));
    $('total').textContent = money(r.total);
    $('each').textContent = money(Math.round(r.total / people.length));
    var box = $('balances'); box.textContent = '';
    r.net.forEach(function (v, i) {
      var li = el('li', 'bal bal' + i), h = el('div', 'nm'), a = el('div'), b = el('div');
      h.appendChild(avatar(i)); h.appendChild(el('strong', '', nameOf(i)));
      a.appendChild(el('span', '', 'Paid')); a.appendChild(el('b', '', money(r.paid[i])));
      b.appendChild(el('span', '', v < 0 ? 'Owes' : v > 0 ? 'Owed back' : 'Settled'));
      b.appendChild(el('b', v < 0 ? 'owes' : v > 0 ? 'due' : '', money(Math.abs(v))));
      li.appendChild(h); li.appendChild(a); li.appendChild(b); box.appendChild(li);
    });
    var st = $('settle'); st.textContent = '';
    r.moves.forEach(function (m) {
      var li = el('li'); li.appendChild(el('span', '', nameOf(m.from) + ' owes ' + nameOf(m.to)));
      li.appendChild(el('b', '', money(m.cents))); st.appendChild(li);
    });
    if (!r.moves.length) st.appendChild(el('li', '', 'Everyone is even.'));
    $('waiting').hidden = true; $('result').hidden = false;
    var top = $('result').getBoundingClientRect().top;
    if (top < 70 || top > innerHeight - 200)
      scrollTo({ top: top + scrollY - 84, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    $('result').focus({ preventScroll: true });
  }

  $('add').addEventListener('submit', function (e) {
    e.preventDefault();
    var cents = Math.round(parseFloat($('amount').value) * 100);
    if (!(cents > 0)) { say('Enter an amount above zero.'); $('amount').focus(); return; }
    costs.push({ what: $('what').value.trim() || 'Shared cost', cents: cents, by: +$('by').value });
    $('what').value = ''; $('amount').value = ''; say(); drawCosts(); stale(); $('what').focus();
  });
  $('addPerson').addEventListener('click', function () {
    var used = people.map(function (p) { return p.name; });
    people.push(person(SPARE.filter(function (n) { return used.indexOf(n) < 0; })[0] || ''));
    say(); draw(); stale();
    var f = $('people').querySelector('li:last-child input'); f.focus(); f.select();
  });
  $('split').addEventListener('click', show);
  draw();
})();
