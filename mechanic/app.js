/*
 * Venturi mechanic portal.
 *
 * Everything goes through the functions in the app repo's
 * supabase/migrations/20261220_mechanic_portal.sql. They check who is asking
 * and never return flights or costs, so this page holds no access rules.
 * The iOS app uses the same functions (MechanicPortal feature).
 *
 * Invite links look like /mechanic/#invite=<token>. The token stays after the
 * # so it never reaches a server log, and is removed from the address bar.
 */
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://crkeiitgmglbcbbyncme.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_Vh1Afm2RFFeK8vM0itPF-A_tyYaR81E';
const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (id) => document.getElementById(id);
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const pad = (n) => String(n).padStart(2, '0');
const isoDay = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => isoDay(new Date());
const inAYear = () => { const d = new Date(); d.setFullYear(d.getFullYear() + 1); return isoDay(d); };
const when = (t) => { const d = new Date(t); return isoDay(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const localDay = (t) => isoDay(new Date(t));
const hrs = (v) => Number(v).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const safeUrl = (u) => (/^https:\/\/www\.federalregister\.gov\//.test(u || '') ? u : null);

const LABEL = { review: 'Needs review', applies: 'Applies', complied: 'Complied with', not_applicable: 'Not applicable',
    discuss: 'Needs discussion', restored: 'Restored to the list', comment: 'Comment' };
const CLASS = { review: 'review', applies: 'applies', complied: 'complied', not_applicable: 'na', discuss: 'discuss' };
const SECTIONS = ['airframe', 'engine', 'propeller'];
const FILTERS = {
    todo: ['To do', (a) => ['review', 'discuss', 'applies'].includes(a.status)],
    complied: ['Complied', (a) => a.status === 'complied'],
    na: ['Not applicable', (a) => a.status === 'not_applicable'],
    all: ['All', () => true],
};

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

const TOKEN_KEY = 'venturi_mechanic_invite';
let session = null;
let home = null;      // mech_my_aircraft()
let invite = null;    // { token, info }
let plane = null;     // { id, review, maintenance, timeline }
let ui = { tab: 'ads', filter: 'todo', ad: null };

async function rpc(fn, args) {
    const { data, error } = await sb.rpc(fn, args);
    if (error) {
        // Our own errors (P00xx) are written for people. Anything else is not.
        const friendly = /^P00\d\d$/.test(error.code || '') ? error.message : 'That did not go through. Check your connection and try again.';
        throw new Error(friendly);
    }
    return data;
}

function readToken() {
    const m = window.location.hash.match(/invite=([0-9a-f]{48})/);
    try {
        if (m) localStorage.setItem(TOKEN_KEY, m[1]);
        if (m) history.replaceState(null, '', window.location.pathname);
        return m ? m[1] : localStorage.getItem(TOKEN_KEY);
    } catch (e) { return m ? m[1] : null; }
}
function dropToken() { try { localStorage.removeItem(TOKEN_KEY); } catch (e) { /* ignore */ } invite = null; }

async function openPlane(id) {
    plane = { id, review: await rpc('ad_review', { p_aircraft: id }) };
    ui = { tab: 'ads', filter: 'todo', ad: null };
}
async function reloadPlane() {
    const id = plane.id;
    const [review, maintenance, timeline] = await Promise.all([
        rpc('ad_review', { p_aircraft: id }),
        plane.maintenance ? rpc('mech_maintenance', { p_aircraft: id }) : null,
        plane.timeline ? rpc('mech_timeline', { p_aircraft: id }) : null,
    ]);
    plane = { id, review, maintenance, timeline };
}
async function loadTab(tab) {
    ui.tab = tab;
    if (tab === 'maintenance' && !plane.maintenance) plane.maintenance = await rpc('mech_maintenance', { p_aircraft: plane.id });
    if (tab === 'history') plane.timeline = await rpc('mech_timeline', { p_aircraft: plane.id });
}

// ---------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------

const planeName = (a) => [a.year, a.make, a.model].filter(Boolean).join(' ');

function hoursLeft(ad) {
    const now = { tach: plane.review.aircraft.tach, hobbs: plane.review.aircraft.hobbs }[ad.hours_type];
    return ad.next_due_hours != null && now != null ? ad.next_due_hours - now : null;
}
const daysLeft = (d) => Math.round((new Date(d + 'T00:00') - new Date(today() + 'T00:00')) / 864e5);

/** Right side of a row: what is left until it is due, or the status. */
function badge(ad) {
    if (ad.status === 'complied') {
        const h = hoursLeft(ad), d = ad.next_due_on ? daysLeft(ad.next_due_on) : null;
        // Whichever comes first. A day counts like an hour only to pick the one to show.
        const useDays = d != null && (h == null || d < h);
        const v = useDays ? d : h;
        if (v != null) {
            const unit = useDays ? (Math.abs(d) === 1 ? ' day' : ' days') : ' hrs';
            const n = useDays ? Math.abs(d) : hrs(Math.abs(h));
            return `<span class="st num ${v < 0 ? 'discuss' : v < 30 ? 'applies' : 'complied'}">${v < 0 ? 'Overdue ' + n + unit : n + unit + ' left'}</span>`;
        }
    }
    return `<span class="st ${CLASS[ad.status]}">${LABEL[ad.status]}</span>`;
}

function adsTab() {
    const { ads, can_write: canWrite } = plane.review;
    const list = ads.filter(FILTERS[ui.filter][1]);
    const ad = ads.find((a) => a.ad_number === ui.ad);
    const rows = SECTIONS.map((s) => {
        const r = list.filter((a) => a.section === s);
        return r.length ? `<h3 style="margin:16px 14px 6px">${cap(s)}</h3>` + r.map((a) =>
            `<button class="row" data-a="ad" data-v="${E(a.ad_number)}" aria-current="${a.ad_number === ui.ad}"><span><b>${E(a.title)}</b><small class="num">AD ${E(a.ad_number)}${a.names_model === false ? `. ${E(plane.review.aircraft.model)} not named` : ''}</small></span>${badge(a)}</button>`).join('') : '';
    }).join('');
    const prop = plane.review.components.find((c) => c.kind === 'propeller');
    return `<p class="note">Possible matches based on this aircraft's make, model and engine. This list may be incomplete or include ADs that don't apply. Most ADs from before mid-1997 are not in the catalog.${prop.make ? '' : ' Propeller ADs show once the owner enters the propeller.'}</p>
    <div class="two ${ad ? 'open' : ''}"><section class="left"><div class="chips">${Object.entries(FILTERS).map(([k, [l, f]]) =>
        `<button data-a="filter" data-v="${k}" aria-pressed="${ui.filter === k}">${l} <span class="num">${ads.filter(f).length}</span></button>`).join('')}</div>
    <div class="card list">${rows || `<p style="padding:18px">${ui.filter === 'na' ? 'Nothing is marked not applicable.' : 'Nothing here right now.'}</p>`}</div>
    ${canWrite ? '<div class="btns"><button class="b" data-a="addad">Add an AD we missed</button></div>' : ''}</section>
    <section class="right">${ad ? adDetail(ad) : '<div class="card"><h2>Pick an AD</h2><p class="note" style="margin:8px 0 0">See what it requires, who it covers and everything recorded about it.</p></div>'}</section></div>`;
}

function adDetail(a) {
    const comp = plane.review.components.find((c) => c.kind === a.section);
    const mine = a.entries.find((e) => e.role === 'mechanic' && e.kind !== 'comment');
    const signed = mine && mine.kind !== 'restored';
    const theirs = a.entries.find((e) => e.role === 'owner' && e.kind !== 'comment');
    const url = safeUrl(a.reference_url);
    const due = [a.next_due_hours != null ? hrs(a.next_due_hours) + ' ' + (a.hours_type || '') : '', a.next_due_on || ''].filter(Boolean);
    const actions = !plane.review.can_write ? '' : (signed
        ? `<button class="b p" data-a="sign" data-v="complied">${mine.kind === 'complied' ? 'Record again' : 'Complied with'}</button><button class="b" data-a="correct">Add a correction</button><button class="b" data-a="restore">Restore to the list</button>`
        : '<button class="b p" data-a="sign" data-v="complied">Complied with</button><button class="b" data-a="sign" data-v="applies">Applies</button><button class="b" data-a="sign" data-v="not_applicable">Not applicable</button>')
        + '<button class="b" data-a="comment">Add a comment</button>';
    return `<div class="card detail"><button class="b t back" data-a="back">Back to list</button>
    <div class="top"><span class="num">AD ${E(a.ad_number)}</span><span class="st ${CLASS[a.status]}">${LABEL[a.status]}</span></div><h2>${E(a.title)}</h2>
    ${a.superseded_by ? `<div class="warn"><b>The FAA replaced this AD.</b><p>See AD ${E(a.superseded_by)}. This one stays here because it has records.</p></div>` : ''}
    ${a.status === 'discuss' ? `<div class="warn"><b>The owner and mechanic disagree.</b><p>Owner: ${LABEL[theirs.kind].toLowerCase()}. Mechanic: ${LABEL[mine.kind].toLowerCase()}. Both entries stay on record until one of you updates yours.</p></div>` : ''}
    <dl><dt>This aircraft</dt><dd class="num">${E([comp.make, comp.model].filter(Boolean).join(' ') || cap(a.section))}, serial ${E(comp.serial_number) || 'not entered'}</dd>
    ${a.names_model === false ? `<dt>Check first</dt><dd>The text we have doesn't name the ${E(plane.review.aircraft.model)}. This AD may be for other models.</dd>` : ''}
    <dt>Type</dt><dd>${a.recurring ? 'Repeats' + (a.interval_hours ? ', every ' + hrs(a.interval_hours) + ' hours. Confirm in the rule.' : '. See the rule for the interval.') : 'See the rule for timing.'}</dd>
    ${due.length ? `<dt>Next due</dt><dd class="num">${E(due.join(' or '))}${due.length > 1 ? ', whichever comes first' : ''}</dd>` : ''}
    ${a.effective_date ? `<dt>Effective</dt><dd class="num">${E(a.effective_date)}</dd>` : ''}</dl>
    ${a.summary ? `<details><summary>What the FAA says</summary><p>${E(a.summary)}</p></details>` : ''}
    ${a.applicability ? `<details><summary>Who it covers, including serial numbers</summary><p>${E(a.applicability)}</p></details>` : ''}
    ${url ? `<a href="${E(url)}" target="_blank" rel="noopener noreferrer">Read the full FAA rule</a>` : a.is_custom ? '<p class="note" style="margin:0">Added by a mechanic. Not in the Venturi catalog.</p>' : ''}
    <div class="btns">${actions}</div>
    <h3 class="sec" style="margin-bottom:10px">Record</h3>${a.entries.map(entry).join('') || '<p class="note" style="margin:0">Nothing recorded yet.</p>'}</div>`;
}

const entry = (e) => `<div class="entry"><p><b>${LABEL[e.kind]}</b>${e.is_correction ? ' (correction)' : ''}${e.reason ? ', ' + E(e.reason).toLowerCase() : ''}</p>
    ${e.done_on ? `<p class="num">${E(e.done_on)}${e.done_hours != null ? ' at ' + hrs(e.done_hours) + ' ' + E(e.hours_type || 'hours') : ''}</p>` : ''}
    ${e.method ? `<p>${E(e.method)}</p>` : ''}${e.note ? `<p>${E(e.note)}</p>` : ''}
    ${e.photo_path ? `<button class="b t" style="padding:0" data-a="photo" data-v="${E(e.photo_path)}">Show logbook photo</button>` : ''}
    <small class="num">${E(e.name)}, ${e.role}${e.certificate ? ', ' + E(e.certificate) + ' (self-reported)' : ''}. ${when(e.created_at)}</small></div>`;

function maintenanceTab() {
    const { items, squawks } = plane.maintenance, w = plane.review.can_write;
    const due = (i) => [i.due_date ? 'Due ' + localDay(i.due_date) : '', i.due_hours != null ? 'Due at ' + hrs(i.due_hours) + ' ' + i.due_hours_time_type : ''].filter(Boolean).join(', ');
    const row = (kind, id, title, sub, done, isAd) => `<div class="person"><span><b>${E(title)}</b><small class="num">${E(sub)}</small></span>${done ? '<span class="st complied">Done</span>' : isAd ? '<span class="st review">Sign on the ADs tab</span>' : w ? `<button class="b" data-a="done" data-v="${kind}" data-id="${E(id)}" data-t="${E(title)}">Mark work done</button>` : '<span class="st applies">Open</span>'}</div>`;
    const sev = { grounded: 'Grounded', defer: 'Can wait', note: 'Note' };
    return `<div class="two open" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr))">
    <div class="card"><h2>Squawks</h2>${squawks.map((s) => row('squawk', s.id, s.title, [sev[s.severity], s.details, s.reporter ? 'Reported by ' + s.reporter + ' ' + localDay(s.created_at) : '', s.fix_note ? 'Fix: ' + s.fix_note : ''].filter(Boolean).join('. '), s.status === 'resolved')).join('') || '<p class="note" style="margin:8px 0 0">No squawks.</p>'}</div>
    <div class="card"><h2>Maintenance</h2>${items.map((i) => row('item', i.id, i.title, due(i) || (i.last_completed_date ? 'Last done ' + localDay(i.last_completed_date) : 'No due date'), i.status === 'completed', i.is_ad)).join('') || '<p class="note" style="margin:8px 0 0">Nothing tracked yet.</p>'}
    ${w ? '<div class="btns"><button class="b" data-a="additem">Add maintenance</button></div>' : ''}</div></div>`;
}

const aircraftTab = () => `<div class="card" style="max-width:760px"><h2>Serial numbers</h2><p class="note" style="margin:6px 0 0">Suggest a correction and the owner can accept it in the Venturi app.</p>
    ${plane.review.components.map((c) => `<div class="person"><span><b>${E([c.make, c.model].filter(Boolean).join(' ') || cap(c.kind))}</b><small class="num">${cap(c.kind)}. Serial ${E(c.serial_number) || 'not entered'}</small>${c.suggested_serial ? `<small class="num applies">${E(c.suggested_by)} suggested ${E(c.suggested_serial)}</small>` : ''}</span>${plane.review.can_write ? `<button class="b" data-a="serial" data-v="${c.kind}">Suggest</button>` : ''}</div>`).join('')}
    <div class="btns"><button class="b" data-a="leave">Leave this aircraft</button></div></div>`;

const historyTab = () => `<div class="card"><h2>History</h2><p class="note" style="margin:6px 0 10px">What the owners and mechanics did, and when. Nobody can edit or delete it.</p>
    ${plane.timeline.map((h) => `<div class="hist"><time class="num">${when(h.at)}</time><div><b>${E(h.action)}</b>${h.detail ? `<p>${E(h.detail)}</p>` : ''}<p>${E(h.name)}, ${h.role}${h.was && h.was !== h.now_is ? `. ${E(h.was)} to ${E(h.now_is)}` : ''}</p></div></div>`).join('') || '<p>Nothing yet.</p>'}
    ${plane.timeline.length && plane.timeline.length % 100 === 0 && !plane.timelineEnd ? '<div class="btns"><button class="b" data-a="older">Show older</button></div>' : ''}</div>`;

function reportTab() {
    const { aircraft: ac, ads, components } = plane.review;
    const open = ads.filter((a) => ['review', 'discuss'].includes(a.status)).length;
    const now = [ac.tach != null ? 'Tach ' + hrs(ac.tach) : '', ac.hobbs != null ? 'Hobbs ' + hrs(ac.hobbs) : ''].filter(Boolean).join(', ');
    return `<div class="card"><h2>AD review report</h2><p class="note num" style="margin:6px 0 4px">${E(ac.tail_number)}, ${E(planeName(ac))}. ${now ? now + '. ' : ''}${today()}.</p>
    <p class="note">Venturi is an aid to your mechanic's work. It does not replace official maintenance records or FAA requirements. ${open} ${open === 1 ? 'item is' : 'items are'} still open, and the catalog may be missing ADs, including most from before mid-1997.</p>
    <div class="btns" style="margin:0"><button class="b p" data-a="print">Print or save as PDF</button></div>
    ${SECTIONS.map((s) => { const c = components.find((x) => x.kind === s); const rows = ads.filter((a) => a.section === s);
        return `<h3 class="sec">${cap(s)}, ${E([c.make, c.model].filter(Boolean).join(' ') || 'not entered')}, serial ${E(c.serial_number) || 'not entered'}</h3>${rows.length ? `<table><thead><tr><th style="width:32%">AD</th><th style="width:17%">Status</th><th>Method or reason</th><th style="width:18%">Next due</th></tr></thead><tbody>${rows.map((a) => {
            const e = a.entries.find((x) => x.role === 'mechanic' && !['comment', 'restored'].includes(x.kind)) && a.entries.find((x) => x.role === 'mechanic' && x.kind !== 'comment').kind !== 'restored'
                ? a.entries.find((x) => x.role === 'mechanic' && x.kind !== 'comment') : a.status === 'review' ? null : a.entries.find((x) => x.role === 'owner' && x.kind !== 'comment');
            return `<tr><td class="num"><b>${E(a.ad_number)}</b><br>${E(a.title)}</td><td class="${CLASS[a.status]}"><b>${LABEL[a.status]}</b></td><td class="num">${e ? [e.reason, e.method, e.note].filter(Boolean).map(E).join('. ') + (e.done_on ? `<br>${E(e.done_on)}${e.done_hours != null ? ', ' + hrs(e.done_hours) + ' ' + E(e.hours_type || '') : ''}` : '') + `<br>${E(e.name)}, ${e.role}` : ''}</td><td class="num">${a.next_due_hours != null ? hrs(a.next_due_hours) + ' ' + E(a.hours_type || '') : ''}${a.next_due_on ? '<br>' + E(a.next_due_on) : ''}</td></tr>`; }).join('')}</tbody></table>` : '<p class="note" style="margin:6px 0 0">No matches in the catalog. Check the FAA.</p>'}`; }).join('')}</div>`;
}

const TABS = { ads: ['ADs', adsTab], maintenance: ['Maintenance', maintenanceTab], aircraft: ['Aircraft', aircraftTab], history: ['History', historyTab], report: ['Report', reportTab] };

function inviteScreen() {
    const i = invite.info;
    if (!i.valid) return `<div class="card door"><h1>This invite link no longer works</h1><p>It may have expired or already been used. Ask the aircraft's owner to send a new one.</p><div class="btns"><button class="b p" data-a="skipinvite">${session ? 'See my aircraft' : 'Sign in'}</button></div></div>`;
    const about = `<h1>${E(i.invited_by)} wants you to review the ADs on ${E(i.tail_number)}</h1><p>${E(planeName(i))}</p><ul><li>Review ADs, add maintenance and see squawks</li><li>You won't see flights, costs or billing</li><li>It's free for mechanics</li></ul>`;
    if (!session) return `<div class="card door">${about}<div class="btns"><a class="b p" style="display:inline-flex;align-items:center;text-decoration:none" href="/login.html?next=mechanic">Sign in or create an account</a></div><p class="note" style="margin:14px 0 0">Already use Venturi? Sign in with the same account.</p></div>`;
    const p = home.profile || {};
    return `<div class="card door">${about}<form data-f="accept" style="margin-top:18px"><label>Your name, as it should appear on entries<input name="name" required maxlength="80" autocomplete="name" value="${E(p.name || i.name)}"></label><label>Certificate type and number, optional<input name="certificate" maxlength="60" placeholder="A&amp;P, IA 1234567" value="${E(p.certificate || '')}"></label><p class="note" style="margin:0">Owners see this marked as self-reported.</p><div class="btns" style="margin:0"><button class="b p">Accept</button></div><p class="err" hidden></p></form><p class="note" style="margin:14px 0 0">Signed in as ${E(session.user.email)}.</p></div>`;
}

function homeScreen() {
    const card = (a, tag, attrs, foot) => `<${tag} class="card" ${attrs}><h2>${E(a.tail_number)}</h2><p>${E(planeName(a))}${a.owner ? ', ' + E(a.owner) : ''}</p>${foot}</${tag}>`;
    return `<h1 style="margin-bottom:24px">Your aircraft</h1><h2>Aircraft I maintain</h2>
    ${home.maintain.length ? `<div class="planes">${home.maintain.map((a) => card(a, 'button', `data-a="open" data-v="${E(a.aircraft_id)}"`, `<p class="st ${a.open_ads ? 'review' : 'complied'}">${a.open_ads ? a.open_ads + (a.open_ads === 1 ? ' AD needs' : ' ADs need') + ' a look' : 'All listed ADs reviewed'}</p>`)).join('')}</div>`
        : '<p class="note" style="margin:10px 0 30px">None yet. An aircraft owner with Venturi Premium can invite you from the Co-owners screen in the app.</p>'}
    ${home.own.length ? `<h2>My aircraft</h2><div class="planes">${home.own.map((a) => card(a, 'div', '', '<p class="st na">Open it in the Venturi app</p>')).join('')}</div>` : ''}`;
}

const signedOut = () => `<div class="card door"><h1>Mechanic portal</h1><p>Review ADs and record work on the aircraft you maintain.</p><div class="btns"><a class="b p" style="display:inline-flex;align-items:center;text-decoration:none" href="/login.html?next=mechanic">Sign in</a></div><p class="note" style="margin:14px 0 0">New here? Open the invite link the owner sent you.</p></div>`;

function draw() {
    $('head').innerHTML = `<a class="logo" href="/mechanic/" style="color:inherit;text-decoration:none"><img src="/assets/venturi-mark.svg" alt="" width="27" height="23">Venturi</a>${plane ? '<button class="b t" data-a="home">All aircraft</button>' : ''}<span class="who">${session ? `${E(home?.profile?.name || session.user.email)} <button class="b t" data-a="signout">Sign out</button>` : ''}</span>`;
    let h;
    if (invite) h = inviteScreen();
    else if (!session) h = signedOut();
    else if (!plane) h = homeScreen();
    else {
        const { aircraft: a, ads, can_write: w } = plane.review;
        h = `<div class="plane"><div><h1>${E(a.tail_number)}</h1><p>${E(planeName(a))}</p></div><div class="facts num">${a.tach != null ? `<div><b>${hrs(a.tach)}</b><span>Tach hours</span></div>` : ''}${a.hobbs != null ? `<div><b>${hrs(a.hobbs)}</b><span>Hobbs hours</span></div>` : ''}<div><b>${ads.filter((x) => ['review', 'discuss'].includes(x.status)).length}</b><span>ADs to look at</span></div></div></div>
        ${w ? '' : '<p class="banner">View only. The owner\'s Venturi Premium has ended. Your records are safe and you can still print the report.</p>'}
        <nav aria-label="Aircraft">${Object.entries(TABS).map(([k, [l]]) => `<button data-a="tab" data-v="${k}" ${ui.tab === k ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav>${TABS[ui.tab][1]()}`;
    }
    $('app').innerHTML = h;
    const n = document.querySelector('nav'), c = n?.querySelector('[aria-current]');
    if (c) n.scrollLeft = c.offsetLeft - n.offsetLeft - 40;
}

// ---------------------------------------------------------------------------
// Forms
// ---------------------------------------------------------------------------

let toastTimer;
function toast(text) {
    clearTimeout(toastTimer);
    $('toast').textContent = text;
    toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 6000);
}
function modal(title, body) {
    $('dlg').innerHTML = `<h2 id="dt">${title}</h2>${body}`;
    $('dlg').showModal();
}
const bar = (l) => `<p class="err" hidden></p><div class="btns" style="margin:0"><button class="b p">${l}</button><button class="b" type="button" data-a="close">Cancel</button></div>`;
const signBox = () => `<div class="sign"><b>Signing as ${E(home.profile.name)}${home.profile.certificate ? ', ' + E(home.profile.certificate) : ''}</b><p>You're recording your AD review in Venturi. This is not a maintenance record entry or an approval for return to service. Make any required entry in the aircraft's maintenance records.</p><p style="margin-top:6px">A signed entry can't be edited or deleted. You can add a correction.</p></div>`;

function signForm(kind, correcting) {
    const a = plane.review.ads.find((x) => x.ad_number === ui.ad);
    const ac = plane.review.aircraft, iv = a.recurring && a.interval_hours ? Number(a.interval_hours) : null;
    const type = ac.tach != null ? 'tach' : ac.hobbs != null ? 'hobbs' : 'total';
    const cur = ac[type];
    modal(correcting ? 'Add a correction' : { complied: 'Complied with', applies: 'This AD applies', not_applicable: 'Not applicable' }[kind],
        `<p class="note num">AD ${E(a.ad_number)}, ${E(a.title)}${correcting ? '. Your earlier entry stays on record.' : ''}</p><form data-f="sign" data-kind="${kind}" data-fix="${correcting ? 1 : ''}">
        ${correcting ? `<label>Correct status<select name="swap">${['complied', 'applies', 'not_applicable'].map((x) => `<option value="${x}" ${x === kind ? 'selected' : ''}>${LABEL[x]}</option>`).join('')}</select></label>` : ''}
        ${kind === 'complied' ? `<div class="pair"><label>Date done<input type="date" name="done_on" value="${today()}" max="${today()}" required></label><label>Time at compliance<input name="done_hours" type="number" step="0.1" min="0" inputmode="decimal" value="${cur ?? ''}"></label><label>Measured by<select name="hours_type">${[['tach', 'Tach'], ['hobbs', 'Hobbs'], ['total', 'Total time']].map(([v, l]) => `<option value="${v}" ${v === type ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
        <label>Method of compliance<textarea name="method" required maxlength="2000" placeholder="What you did, and the paragraph of the AD"></textarea></label>
        <div class="pair"><label>Next due, hours<input name="next_due_hours" type="number" step="0.1" min="0" inputmode="decimal" value="${iv && cur != null ? (cur + iv).toFixed(1) : ''}"></label><label>Next due, date<input name="next_due_on" type="date"></label></div><p class="note" style="margin:0">Fill these in for a repeating AD and the owner gets a reminder. Leave both empty if it is finished for good.</p>`
        : `${kind === 'not_applicable' ? '<label>Reason<select name="reason"><option>Serial number outside the range</option><option>Model not covered</option><option>Part not installed</option><option>Other, see note</option></select></label>' : ''}<label>Note, optional<textarea name="note" maxlength="2000"></textarea></label>`}
        <label>Logbook photo, optional<input name="photo" type="file" accept="image/*"></label>${signBox()}${bar('Sign entry')}</form>`);
}

/** Phone photos are huge: shrink to a readable JPEG under the 5 MB limit. */
async function uploadPhoto(file) {
    let img;
    try { img = await createImageBitmap(file); } catch (e) { throw new Error('That photo could not be read. Try a JPEG or PNG.'); }
    const scale = Math.min(1, 2200 / Math.max(img.width, img.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.82));
    const path = plane.id + '/' + crypto.randomUUID() + '.jpg';
    const { error } = await sb.storage.from('ad-photos').upload(path, blob, { contentType: 'image/jpeg' });
    if (error) throw new Error('The photo did not upload, so nothing was signed. Try again.');
    return path;
}

const CLICKS = {
    home: async () => { home = await rpc('mech_my_aircraft'); plane = null; },
    open: (v) => openPlane(v),
    tab: (v) => loadTab(v),
    filter: (v) => { ui.filter = v; ui.ad = null; },
    ad: (v) => { ui.ad = v; if (innerWidth < 900) scrollTo(0, 0); },
    back: () => { ui.ad = null; },
    signout: async () => { await sb.auth.signOut(); session = home = plane = null; },
    skipinvite: () => { const signedIn = !!session; dropToken(); if (!signedIn) window.location.href = '/login.html?next=mechanic'; },
    print: () => { window.print(); return false; },
    older: async () => {
        const more = await rpc('mech_timeline', { p_aircraft: plane.id, p_before: plane.timeline.at(-1).id });
        plane.timeline.push(...more); plane.timelineEnd = !more.length;
    },
    photo: async (v, b) => {
        const { data, error } = await sb.storage.from('ad-photos').createSignedUrl(v, 300);
        if (error) throw new Error('The photo could not be opened. Try again.');
        const img = new Image(); img.className = 'shot'; img.alt = 'Logbook photo'; img.src = data.signedUrl;
        b.replaceWith(img); return false;
    },
    close: () => { $('dlg').close(); return false; },
    sign: (v) => { signForm(v); return false; },
    correct: () => { signForm(plane.review.ads.find((a) => a.ad_number === ui.ad).entries.find((e) => e.role === 'mechanic' && e.kind !== 'comment').kind, true); return false; },
    restore: () => { modal('Restore to the list', `<p class="note">Your earlier entry stays on record.</p><form data-f="restore">${signBox()}${bar('Sign and restore')}</form>`); return false; },
    comment: () => { modal('Add a comment', `<form data-f="comment"><label>Comment<textarea name="note" required maxlength="2000"></textarea></label>${bar('Add comment')}</form>`); return false; },
    addad: () => { modal('Add an AD we missed', `<p class="note">It's added to this aircraft's list.</p><form data-f="addad"><div class="pair"><label>AD number<input name="p_number" required placeholder="87-20-03"></label><label>Applies to<select name="p_section"><option value="airframe">Airframe</option><option value="engine">Engine</option><option value="propeller">Propeller</option></select></label></div><label>Short title<input name="p_title" required maxlength="160"></label><label>What it requires<textarea name="p_details" maxlength="2000"></textarea></label>${bar('Add AD')}</form>`); return false; },
    additem: () => { modal('Add maintenance', `<form data-f="additem"><label>Title<input name="title" required maxlength="160"></label><label>Details<textarea name="description" maxlength="2000"></textarea></label><div class="pair"><label>Due date<input name="due_date" type="date"></label><label>Due at hours<input name="due_hours" type="number" step="0.1" min="0" inputmode="decimal"></label><label>Measured by<select name="due_hours_time_type"><option value="tach">Tach</option><option value="hobbs">Hobbs</option></select></label></div>${bar('Add')}</form>`); return false; },
    done: (v, b) => { modal('Mark work done', `<p class="note">${E(b.dataset.t)}</p><form data-f="done" data-kind="${E(v)}" data-id="${E(b.dataset.id)}"><label>What you did<textarea name="note" required maxlength="2000"></textarea></label>${signBox()}${bar('Sign entry')}</form>`); return false; },
    serial: (v) => { modal('Suggest ' + v + ' serial number', `<form data-f="serial" data-kind="${E(v)}"><label>Serial number<input name="serial" required maxlength="60"></label>${bar('Send to owner')}</form>`); return false; },
    leave: () => { modal('Leave this aircraft', `<p class="note">You lose access to ${E(plane.review.aircraft.tail_number)}. Everything you signed stays on its record.</p><form data-f="leave">${bar('Leave')}</form>`); return false; },
};

const record = (e) => rpc('ad_record', { p_aircraft: plane.id, p_entry: { ad_number: ui.ad, ...e } });
const FORMS = {
    accept: async (d) => {
        const id = await rpc('mech_accept_invite', { p_token: invite.token, p_name: d.name, p_certificate: d.certificate });
        dropToken();
        home = await rpc('mech_my_aircraft');
        await openPlane(id);
        return 'You can now review this aircraft.';
    },
    sign: async (d, f) => {
        const photo = d.photo && d.photo.size ? await uploadPhoto(d.photo) : '';
        delete d.photo; delete d.swap;
        await record({ ...d, kind: f.dataset.kind, is_correction: !!f.dataset.fix, photo_path: photo });
        return 'Signed. The owner can see it now.';
    },
    restore: async () => { await record({ kind: 'restored' }); return 'Back on the list.'; },
    comment: async (d) => { await record({ kind: 'comment', note: d.note }); return 'Comment added.'; },
    addad: async (d) => { await rpc('ad_add_missing', { p_aircraft: plane.id, ...d }); ui.ad = d.p_number.trim().toUpperCase(); ui.filter = 'todo'; return 'Added to the list.'; },
    additem: async (d) => { await rpc('mech_add_item', { p_aircraft: plane.id, p_item: d }); return 'Added.'; },
    done: async (d, f) => { await rpc('mech_mark_done', { p_aircraft: plane.id, p_kind: f.dataset.kind, p_id: f.dataset.id, p_note: d.note }); return 'Signed. The owner can see it now.'; },
    serial: async (d, f) => { await rpc('ad_set_component', { p_aircraft: plane.id, p_kind: f.dataset.kind, p_serial: d.serial }); return 'Sent to the owner.'; },
    leave: async () => { await rpc('mech_remove', { p_aircraft: plane.id, p_user: session.user.id }); plane = null; home = await rpc('mech_my_aircraft'); return 'You no longer have access.'; },
};

document.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-a]');
    if (!b || b.disabled) return;
    b.disabled = true;
    try { if (await CLICKS[b.dataset.a](b.dataset.v, b) !== false) draw(); } catch (e) { toast(e.message); }
    b.disabled = false;
});
document.addEventListener('change', (ev) => { if (ev.target.name === 'swap') { $('dlg').close(); signForm(ev.target.value, true); } });
document.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.target, btn = f.querySelector('button:not([type])'), err = f.querySelector('.err');
    if (btn.disabled) return;           // never sign twice on a double tap
    btn.disabled = true; err.hidden = true;
    const fromPlane = plane;
    try {
        const message = await FORMS[f.dataset.f](Object.fromEntries(new FormData(f)), f);
        $('dlg').close();
        toast(message);
        if (plane && plane === fromPlane) await reloadPlane();
        draw();
    } catch (e) { err.textContent = e.message; err.hidden = false; }
    btn.disabled = false;
});

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

async function start() {
    const token = readToken();
    session = (await sb.auth.getSession()).data.session;
    if (session) home = await rpc('mech_my_aircraft');
    if (token) invite = { token, info: await rpc('mech_invite_preview', { p_token: token }) };
    draw();
}
// A second invite link opened in the same tab only changes the part after #.
window.addEventListener('hashchange', () => { if (window.location.hash.includes('invite=')) { plane = null; boot(); } });
const boot = () => start().catch((e) => {
    $('app').innerHTML = `<div class="card door"><h1>Venturi could not load</h1><p>${E(e.message)}</p><div class="btns"><button class="b p" onclick="location.reload()">Try again</button></div></div>`;
});
boot();
