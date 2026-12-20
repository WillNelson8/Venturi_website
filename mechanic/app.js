/*
 * Venturi mechanic portal.
 *
 * Everything goes through the functions in the app repo's
 * supabase/migrations/20261220_mechanic_portal.sql. They check who is asking
 * and apply the owner's switches, so this page holds no access rules: it only
 * leaves out what would come back empty. Laid out like the iOS app, which uses
 * the same functions (Features/Mechanic).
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
const nice = (d) => (d ? new Date(String(d).length === 10 ? d + 'T12:00' : d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
const money = (v) => Number(v).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const hm = (sec) => { const m = Math.round((sec || 0) / 60); return Math.floor(m / 60).toLocaleString('en-US') + ':' + pad(m % 60); };
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const when = (t) => nice(t) + ', ' + new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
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
let plane = null;     // the aircraft on screen, see openPlane
let ui = { filter: 'todo', ad: null, sub: 'ads', month: null, find: '', cover: 'all' };

const AID_DETAIL = "Signing here records work and AD reviews for the people on the aircraft. It is not a maintenance record entry or an approval for return to service. Make any required entry in the aircraft's maintenance records. AD lists are possible matches and may be incomplete. Check the FAA for the official rules.";
const AID = "Venturi is an aid to your mechanic's work. It does not replace official maintenance records or FAA requirements.";
const MEANS = 'The required work was done';

async function rpc(fn, args) {
    let error, data;
    try { ({ data, error } = await sb.rpc(fn, args)); } catch (e) { error = e; }
    if (!error) return data;
    // Our own errors (P00xx) are written for people. The rest is put in plain words here.
    const code = error.code || '';
    const text = /^P00\d\d$/.test(code) ? error.message
        : ['PGRST202', '42883', '42P01'].includes(code) ? "This part of Venturi isn't switched on yet. Nothing is wrong with your connection."
        : ['42501', 'PGRST301', 'PGRST303'].includes(code) ? 'Your sign-in has expired. Sign out, sign in again, then try once more.'
        : !code ? 'Venturi could not be reached. Check your connection and try again.'
        : "Something went wrong on Venturi's side, so nothing was saved. Try again in a minute.";
    throw Object.assign(new Error(text), { code });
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

const remember = (id) => { try { sessionStorage.setItem('venturi_plane', id); } catch (e) { /* ignore */ } };
const recall = () => { try { return sessionStorage.getItem('venturi_plane'); } catch (e) { return null; } };

/** Opens an aircraft, with what Home and Maintenance need. The rest loads with its screen. */
async function buildPlane(id) {
    const own = home.own.find((a) => a.aircraft_id === id);
    const [review, maint] = await Promise.all([rpc('ad_review', { p_aircraft: id }), rpc('mech_maintenance', { p_aircraft: id })]);
    if (own) {
        // The owner sees what their mechanic sees: every part switched on, view only here.
        let extra = {};
        try { const r = await sb.from('aircraft').select('last_annual,last_100_hour,serial_number').eq('id', id).maybeSingle(); extra = r.data || {}; } catch (e) { /* the page still works without it */ }
        const a = review.aircraft || {};
        const meta = { ...own, ...extra, owner: '', tach_time: a.tach || 0, hobbs_time: a.hobbs || 0,
            access: { logbook: true, fuel: true, calendar: true, costs: true, pilots: true },
            open_ads: (review.ads || []).filter((x) => x.status === 'review' || x.status === 'discuss').length };
        plane = { id, meta, own: true, review: { ...review, can_write: false }, maint };
    } else {
        const meta = home.maintain.find((a) => a.aircraft_id === id);
        plane = { id, meta, review, maint };
    }
}
async function openPlane(id) {
    await buildPlane(id);
    Object.assign(ui, { filter: 'todo', ad: null, sub: 'ads', month: null, find: '' });
    remember(id);
}
async function reloadHome() {
    home = await rpc('mech_my_aircraft');
    const all = [...home.maintain, ...home.own];
    if (plane && !all.some((a) => a.aircraft_id === plane.id)) plane = null;
    if (!plane && all.length) await openPlane((all.find((a) => a.aircraft_id === recall()) || all[0]).aircraft_id);
}
/** After a change: everything already on screen again, nothing else. */
async function reloadPlane() {
    const id = plane.id;
    await reloadHome();
    if (plane && plane.id === id) {
        await buildPlane(id);
    }
    await loadSection();
}
const usage = async (kind) => { plane[kind] ??= await rpc('mech_usage', { p_aircraft: plane.id, p_kind: kind }); };
async function loadSection() {
    if (!plane) return;
    const s = section(), see = plane.meta.access;
    if (s === 'logbook') await usage('flights');
    if (s === 'fuel') await usage('fuel');
    if (s === 'calendar') await usage('trips');
    if (s === 'history') plane.timeline ??= await rpc('mech_timeline', { p_aircraft: plane.id });
    if (s === 'report') await Promise.all([see.logbook && usage('flights'), see.fuel && usage('fuel')]);
}

// The screen is in the address (#/maintenance), so the browser's back button works.
const SUBS = { ads: 'maintenance', history: 'maintenance', report: 'maintenance' };
function shows(s) {
    if (s === 'settings') return true;
    if (!plane) return s === 'home';
    return ['logbook', 'fuel', 'calendar'].includes(s) ? !!plane.meta.access[s] : s in SCREENS;
}
function section() {
    const s = window.location.hash.replace(/^#\//, '') || 'home';
    return s in SCREENS && shows(s) ? s : 'home';
}

// ---------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------

const planeName = (a) => [a.year, a.make, a.model].filter(Boolean).join(' ');
// Solid shapes that follow the app's menu. Drawn for the site: Apple's own symbols may only be used in apps.
const LINE = 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
const ICONS = {
    home: `<path ${LINE} stroke-width="2.2" d="M2.5 11.8 12 3.7l9.5 8.1"/><path d="M5 12.7 12 6.8l7 5.9v6.8a1.5 1.5 0 0 1-1.5 1.5h-3.3v-5.5H9.8V21H6.5A1.5 1.5 0 0 1 5 19.5zM16.2 4h2.4v3.4l-2.4-2z"/>`,
    logbook: '<path fill-rule="evenodd" d="M7 2.5h12.2c.5 0 .8.3.8.8v13H7.2a1.4 1.4 0 0 0 0 2.8H20v1.6c0 .5-.3.8-.8.8H7a3 3 0 0 1-3-3v-13a3 3 0 0 1 3-3zm.3 1.8v10.4h1.2V4.3z"/>',
    fuel: `<path fill-rule="evenodd" d="M6.3 2.5h6.4A1.8 1.8 0 0 1 14.5 4.3v15.2h.5a1 1 0 0 1 0 2H4a1 1 0 0 1 0-2h.5V4.3A1.8 1.8 0 0 1 6.3 2.5zm.5 2.7v5h5.4v-5z"/><path ${LINE} stroke-width="1.7" d="M14.5 12.5h1.2a1.3 1.3 0 0 1 1.3 1.3v3.4a1.7 1.7 0 0 0 3.4 0V9.3L17 6"/>`,
    maintenance: '<mask id="mw" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><path fill="#fff" d="M0 0h24v24H0z"/><path stroke="#000" stroke-width="6.4" d="M3 3l8 8"/><path stroke="#000" stroke-width="4.6" d="m10 10 8 8"/><path stroke="#000" stroke-width="7" stroke-linecap="round" d="m17 17 2.5 2.5"/></mask><path mask="url(#mw)" d="M20.9 5.3a5 5 0 0 1-6.3 6.2l-7.7 8.6a2.2 2.2 0 1 1-3.1-3.1l8.6-7.7a5 5 0 0 1 6.2-6.3l-3 3 .5 1.8 1.8.5z"/><path d="m2.3 4 1.7-1.7a1 1 0 0 1 1.4 0l4.5 4.5a1 1 0 0 1 0 1.4L8.2 9.9a1 1 0 0 1-1.4 0L2.3 5.4a1 1 0 0 1 0-1.4z"/><path stroke="currentColor" stroke-width="2" d="m9 9 7.5 7.5"/><path stroke="currentColor" stroke-width="3.8" stroke-linecap="round" d="m17.2 17.2 2.3 2.3"/>',
    calendar: '<path fill-rule="evenodd" d="M7 2.3a1 1 0 0 1 1 1V4h8v-.7a1 1 0 0 1 2 0V4h.5A2.5 2.5 0 0 1 21 6.5v12a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5v-12A2.5 2.5 0 0 1 5.5 4H6v-.7a1 1 0 0 1 1-1zM4.9 9.7v8.7c0 .4.3.7.7.7h12.8c.4 0 .7-.3.7-.7V9.7zM7 11.5h2.2v2.2H7zm3.9 0h2.2v2.2h-2.2zm3.9 0H17v2.2h-2.2zM7 15.2h2.2v2.2H7zm3.9 0h2.2v2.2h-2.2z"/>',
    settings: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" d="M10.0 5.2L10.4 2.7L13.6 2.7L14.0 5.2L15.4 5.8L17.4 4.3L19.7 6.6L18.2 8.6L18.8 10.0L21.3 10.4L21.3 13.6L18.8 14.0L18.2 15.4L19.7 17.4L17.4 19.7L15.4 18.2L14.0 18.8L13.6 21.3L10.4 21.3L10.0 18.8L8.6 18.2L6.6 19.7L4.3 17.4L5.8 15.4L5.2 14.0L2.7 13.6L2.7 10.4L5.2 10.0L5.8 8.6L4.3 6.6L6.6 4.3L8.6 5.8zM12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z"/>',
    ads: `<path ${LINE} d="M19 10V4.7A1.7 1.7 0 0 0 17.3 3H6.7A1.7 1.7 0 0 0 5 4.7v14.6A1.7 1.7 0 0 0 6.7 21H11M8.5 7.5h7M8.5 11h4"/><circle ${LINE} cx="15.8" cy="16" r="3"/><path ${LINE} d="m18.2 18.4 2.3 2.3"/>`,
    history: `<circle ${LINE} cx="12" cy="12" r="8.8"/><path ${LINE} d="M12 7v5.2l3.3 2"/>`,
    squawk: `<path ${LINE} d="M6 4h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-6l-4.3 3.7V17H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM12 7.5v3.4M12 13.6v.1"/>`,
    plane: '<path transform="rotate(90 12 12)" d="M21 16v-2l-8-5V3.5C13 2.7 12.3 2 11.5 2S10 2.7 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/>',
    moon: '<path d="M20.5 14.7A9 9 0 0 1 9.3 3.5a.7.7 0 0 0-.9-.9 10 10 0 1 0 13 13 .7.7 0 0 0-.9-.9z"/>',
    info: `<circle ${LINE} cx="12" cy="12" r="9"/><path ${LINE} d="M12 11v5.5M12 7.6v.1"/>`,
    privacy: `<path ${LINE} d="M12 3l7.5 2.8v5.7c0 4.5-3 7.8-7.5 9.5-4.5-1.7-7.5-5-7.5-9.5V5.8zM9 12l2.2 2.2L15.3 10"/>`,
    terms: `<path ${LINE} d="M6.7 3h7L19 8.3v11a1.7 1.7 0 0 1-1.7 1.7H6.7A1.7 1.7 0 0 1 5 19.3V4.7A1.7 1.7 0 0 1 6.7 3zM8.5 12h7M8.5 16h7"/>`,
    sign: `<path ${LINE} d="M3 17.5c3-1.5 6.5-7 6-11-.3-2-2.7-1.3-2.7 2 0 4 1.2 8.5 3 8.5 1.5 0 2-3 3.2-3s.8 2.5 2 2.5 1.5-1.5 2.5-1.5.8 1.5 4 1.5M3 21h18"/>`,
    ask: '<path d="M4.5 3h8.8A2.7 2.7 0 0 1 16 5.7v.8h-4.5A4 4 0 0 0 7.5 10.5V13L4.7 15.2a.6.6 0 0 1-1-.5V12.7A2.7 2.7 0 0 1 2 10.2V5.7A2.6 2.6 0 0 1 4.5 3z"/><path d="M11.7 8h7.6A2.7 2.7 0 0 1 22 10.7v4.6a2.7 2.7 0 0 1-1.8 2.5v2.1a.6.6 0 0 1-1 .5L16.3 18h-4.6A2.7 2.7 0 0 1 9 15.3v-4.6A2.7 2.7 0 0 1 11.7 8z"/>',
    help: `<circle ${LINE} cx="12" cy="12" r="9"/><path ${LINE} d="M9.5 9.7a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 16.5v.1"/>`,
    lock: `<path ${LINE} d="M7.5 10V7.5a4.5 4.5 0 0 1 9 0V10"/><path d="M6.5 10h11a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-8A1.5 1.5 0 0 1 6.5 10z"/>`,
    out: `<path ${LINE} d="M14 8V5.5A2.5 2.5 0 0 0 11.5 3h-5A2.5 2.5 0 0 0 4 5.5v13A2.5 2.5 0 0 0 6.5 21h5a2.5 2.5 0 0 0 2.5-2.5V16M9 12h12M18 9l3 3-3 3"/>`,
    trash: `<path ${LINE} d="M4 6.5h16M9 6.5V4.2A1.2 1.2 0 0 1 10.2 3h3.6A1.2 1.2 0 0 1 15 4.2v2.3M6 6.5l.9 12.7A2 2 0 0 0 8.9 21h6.2a2 2 0 0 0 2-1.8L18 6.5M10 10.5v6.5M14 10.5v6.5"/>`,
    link: `<path ${LINE} d="M9.5 14.5l5-5M11 6.5l1.7-1.7a4.6 4.6 0 0 1 6.5 6.5L17.5 13M13 17.5l-1.7 1.7a4.6 4.6 0 0 1-6.5-6.5L6.5 11"/>`,
    check: '<path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm5 7.8-5.7 6.6a1 1 0 0 1-1.5 0l-2.7-2.9 1.5-1.4 1.9 2.1 5-5.7z"/>',
    ring: `<circle ${LINE} cx="12" cy="12" r="9"/>`, down: `<path ${LINE} stroke-width="2.6" d="m5 9 7 7 7-7"/>`,
    plus: `<path ${LINE} stroke-width="2.6" d="M12 4.5v15M4.5 12h15"/>`, share: `<path ${LINE} d="M12 15V3M8 6.5 12 3l4 3.5M7 10H5.5v11h13V10H17"/>`,
};
const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONS[n]}</svg>`;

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

function adsScreen() {
    const { ads, can_write: canWrite } = plane.review;
    const list = ads.filter(FILTERS[ui.filter][1]);
    const ad = ads.find((a) => a.ad_number === ui.ad);
    const rows = SECTIONS.map((s) => {
        const r = list.filter((a) => a.section === s);
        return r.length ? `<h3 class="group">${cap(s)}</h3>` + r.map((a) =>
            `<button class="row" data-a="ad" data-v="${E(a.ad_number)}" aria-current="${a.ad_number === ui.ad}"><span><b>${E(a.title)}</b><small class="num">AD ${E(a.ad_number)}${a.names_model === false ? `. ${E(plane.review.aircraft.model)} not named` : ''}</small></span>${badge(a)}</button>`).join('') : '';
    }).join('');
    const prop = plane.review.components.find((c) => c.kind === 'propeller');
    const body = ui.sub === 'serials' ? serials() : `<p class="note">Possible matches based on this aircraft's make, model and engine. This list may be incomplete or include ADs that don't apply. Most ADs from before mid-1997 are not in the catalog.${prop.make ? '' : ' Propeller ADs show once the owner enters the propeller.'}</p>
    <div class="two ${ad ? 'open' : ''}"><section class="left"><div class="chips">${Object.entries(FILTERS).map(([k, [l, f]]) =>
        `<button data-a="filter" data-v="${k}" aria-pressed="${ui.filter === k}">${l} <span class="num">${ads.filter(f).length}</span></button>`).join('')}</div>
    <div class="card list">${rows || `<p style="padding:18px">${ui.filter === 'na' ? 'Nothing is marked not applicable.' : 'Nothing here right now.'}</p>`}</div>
    ${canWrite ? '<div class="btns"><button class="b" data-a="addad">Add an AD we missed</button></div>' : ''}</section>
    <section class="right">${ad ? adDetail(ad) : '<div class="card"><h2>Pick an AD</h2><p class="note" style="margin:8px 0 0">See what it requires, who it covers and everything recorded about it.</p></div>'}</section></div>`;
    return head('Airworthiness directives', plural(ads.filter((a) => ['review', 'discuss'].includes(a.status)).length, 'AD') + ' to look at', '', true)
        + `<div class="chips tabs"><button data-a="sub" data-v="ads" aria-pressed="${ui.sub === 'ads'}">ADs</button><button data-a="sub" data-v="serials" aria-pressed="${ui.sub === 'serials'}">Serial numbers</button></div>` + body;
}

function adDetail(a) {
    const comp = plane.review.components.find((c) => c.kind === a.section);
    const mine = a.entries.find((e) => e.role === 'mechanic' && e.kind !== 'comment');
    const signed = mine && mine.kind !== 'restored';
    const theirs = a.entries.find((e) => e.role === 'owner' && e.kind !== 'comment');
    const url = safeUrl(a.reference_url);
    const due = [a.next_due_hours != null ? hrs(a.next_due_hours) + ' ' + (a.hours_type || '') : '', nice(a.next_due_on)].filter(Boolean);
    const actions = !plane.review.can_write ? '' : (signed
        ? `<button class="b p" data-a="sign" data-v="complied">${mine.kind === 'complied' ? 'Record again' : 'Complied with'}</button><button class="b" data-a="correct">Add a correction</button><button class="b" data-a="restore">Restore to the list</button>`
        : '<button class="b p" data-a="sign" data-v="complied">Complied with</button><button class="b" data-a="sign" data-v="applies">Applies</button><button class="b" data-a="sign" data-v="not_applicable">Not applicable</button>')
        + '<button class="b" data-a="comment">Add a comment</button>';
    return `<div class="card detail"><button class="b t back" data-a="back">Back to list</button>
    <div class="top"><span class="num">AD ${E(a.ad_number)}</span><span class="st ${CLASS[a.status]}">${LABEL[a.status]}</span></div>${a.status === 'complied' ? `<p class="means">${MEANS}</p>` : ''}<h2>${E(a.title)}</h2>
    ${a.superseded_by ? `<div class="warn"><b>The FAA replaced this AD.</b><p>See AD ${E(a.superseded_by)}. This one stays here because it has records.</p></div>` : ''}
    ${a.status === 'discuss' ? `<div class="warn"><b>The owner and mechanic disagree.</b><p>Owner: ${LABEL[theirs.kind].toLowerCase()}. Mechanic: ${LABEL[mine.kind].toLowerCase()}. Both entries stay on record until one of you updates yours.</p></div>` : ''}
    <dl><dt>This aircraft</dt><dd class="num">${E([comp.make, comp.model].filter(Boolean).join(' ') || cap(a.section))}, serial ${E(comp.serial_number) || 'not entered'}</dd>
    ${a.names_model === false ? `<dt>Check first</dt><dd>The text we have doesn't name the ${E(plane.review.aircraft.model)}. This AD may be for other models.</dd>` : ''}
    <dt>Type</dt><dd>${a.recurring ? 'Repeats' + (a.interval_hours ? ', every ' + hrs(a.interval_hours) + ' hours. Confirm in the rule.' : '. See the rule for the interval.') : 'See the rule for timing.'}</dd>
    ${due.length ? `<dt>Next due</dt><dd class="num">${E(due.join(' or '))}${due.length > 1 ? ', whichever comes first' : ''}</dd>` : ''}
    ${a.effective_date ? `<dt>Effective</dt><dd class="num">${nice(a.effective_date)}</dd>` : ''}</dl>
    ${a.summary ? `<details><summary>What the FAA says</summary><p>${E(a.summary)}</p></details>` : ''}
    ${a.applicability ? `<details><summary>Who it covers, including serial numbers</summary><p>${E(a.applicability)}</p></details>` : ''}
    ${url ? `<a href="${E(url)}" target="_blank" rel="noopener noreferrer">Read the full FAA rule</a>` : a.is_custom ? '<p class="note" style="margin:0">Added by a mechanic. Not in the Venturi catalog.</p>' : ''}
    <div class="btns">${actions}</div>
    <h3 class="sec" style="margin-bottom:10px">Record</h3>${a.entries.map(entry).join('') || '<p class="note" style="margin:0">Nothing recorded yet.</p>'}</div>`;
}

const entry = (e) => `<div class="entry"><p><b>${LABEL[e.kind]}</b>${e.is_correction ? ' (correction)' : ''}${e.reason ? ', ' + E(e.reason).toLowerCase() : ''}</p>
    ${e.done_on ? `<p class="num">${nice(e.done_on)}${e.done_hours != null ? ' at ' + hrs(e.done_hours) + ' ' + E(e.hours_type || 'hours') : ''}</p>` : ''}
    ${e.method ? `<p>${E(e.method)}</p>` : ''}${e.note ? `<p>${E(e.note)}</p>` : ''}
    ${e.photo_path ? `<button class="b t" style="padding:0" data-a="photo" data-v="${E(e.photo_path)}">Show logbook photo</button>` : ''}
    <small class="num">${E(e.name)}, ${e.role}${e.certificate ? ', ' + E(e.certificate) + ' (self-reported)' : ''}. ${when(e.created_at)}</small></div>`;

const photoButton = (bucket, path, label) => (path ? `<button class="b t" style="padding:0" data-a="photo" data-v="${E(path)}" data-bucket="${bucket}">${label}</button>` : '');

/** Title line at the top of a screen. `back` is for screens inside Maintenance. */
const head = (title, sub_, actions = '', back = false) => `<div class="head"><div>${back ? '<a class="up" href="#/maintenance">Maintenance</a>' : ''}<h1>${E(title)}</h1><p>${E(sub_)}</p></div>${actions ? `<div class="btns" style="margin:0">${actions}</div>` : ''}</div>${plane && plane.own ? '<p class="banner">This is your aircraft, shown the way your mechanic sees it. View only here. Make changes in the Venturi app.</p>' : ''}${plane && !plane.own && !plane.review.can_write ? '<p class="banner">View only. The owner\'s Venturi Premium has ended. Your records are safe and you can still make the report.</p>' : ''}`;
const stat = (label, value, unit, detail, tone) => `<div class="stat ${tone}"><span>${label}</span><b class="num${String(value).length > 14 ? ' long' : ''}">${E(value)}${unit ? ` <i>${unit}</i>` : ''}</b><small>${E(detail)}</small></div>`;
const tag = (text, tone) => `<span class="tag ${tone}">${E(text)}</span>`;
const line = (ic, title, text, right, attrs = '') => `<${attrs ? 'button' : 'div'} class="item" ${attrs}>${ic ? `<span class="ic">${icon(ic)}</span>` : ''}<span><b>${E(title)}</b><small class="num">${E(text)}</small></span>${right}</${attrs ? 'button' : 'div'}>`;

const SEV = { grounded: ['Grounded', 'bad'], defer: ['Defer (INOP)', 'due'], note: ['Note', 'info'] };
const RANK = { grounded: 0, defer: 1, note: 2 };
const openSquawks = () => plane.maint.squawks.filter((s) => s.status === 'open').sort((a, b) => RANK[a.severity] - RANK[b.severity] || (a.created_at < b.created_at ? 1 : -1));

/** What is left until an item is due: { left, unit, text, tone }, or null with no due date. */
function dueIn(i) {
    const now = { tach: plane.meta.tach_time, hobbs: plane.meta.hobbs_time }[i.due_hours_time_type];
    const d = i.due_date ? daysLeft(isoDay(new Date(i.due_date))) : null, h = i.due_hours != null && now != null ? i.due_hours - now : null;
    if (d == null && h == null) return null;
    const useDays = d != null && (h == null || d < h), left = useDays ? d : h;
    const soon = (d != null && d <= i.reminder_days_before) || (h != null && h <= i.reminder_hours_before);
    const n = useDays ? plural(Math.abs(d), 'day') : hrs(Math.abs(h)) + ' hours';
    return { left, text: left < 0 ? n + ' overdue' : n + ' left', tone: left < 0 ? 'bad' : soon ? 'due' : 'ok', label: left < 0 ? 'Overdue' : soon ? 'Due soon' : 'On track' };
}
const upcoming = () => plane.maint.items.filter((i) => i.status !== 'completed').map((i) => ({ i, due: dueIn(i) })).sort((a, b) => (a.due?.left ?? 1e9) - (b.due?.left ?? 1e9));
const dueText = (i) => [nice(i.due_date), i.due_hours != null ? hrs(i.due_hours) + ' ' + i.due_hours_time_type : ''].filter(Boolean).join(', ');

function homeScreen() {
    if (!plane) return head('No aircraft yet', "An aircraft owner with Venturi Premium can invite you from their Settings. Open the link they send you.");
    const m = plane.meta, next = upcoming(), first = next[0], hour = new Date().getHours(), sq = openSquawks();
    const name = (home.profile?.name || '').split(' ')[0];
    return head(`Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}${name ? ', ' + name : ''}`, new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }))
    + `<div class="stats">${stat('Hobbs time', hrs(m.hobbs_time), 'hr', 'Airframe total', 'blue')}${stat('Tach time', hrs(m.tach_time), 'hr', 'Used for maintenance due', 'sky')}${stat('Last annual', m.last_annual ? nice(m.last_annual) : 'Not entered', '', 'Inspection on file', 'ok')}${stat('Next maintenance', first?.due ? first.due.text.replace(/ (left|overdue)$/, '') : first ? first.i.title : 'None', '', first?.due ? first.i.title + (first.due.left < 0 ? ', overdue' : '') : first ? (first.i.due_hours != null ? 'Due at ' + dueText(first.i) : 'No due date') : 'Nothing scheduled', first?.due?.tone || (first ? 'blue' : 'ok'))}</div>
    <div class="cols"><section class="card"><div class="ch"><h2>Upcoming maintenance</h2><a href="#/maintenance">All items</a></div>
    ${next.slice(0, 3).map(({ i, due }) => line(i.due_date && i.due_hours == null ? 'calendar' : 'maintenance', i.title, due?.text || 'No due date', due ? tag(due.label, toneOf(due)) : '', `data-a="item" data-v="${E(i.id)}"`)).join('') || '<p class="note" style="margin:0">Nothing coming up.</p>'}</section>
    <section class="card"><div class="ch"><h2>Needs attention</h2><a href="#/maintenance">Maintenance</a></div>
    ${sq.slice(0, 3).map((s) => line('squawk', s.title, s.details || 'Open squawk', tag(...SEV[s.severity]), `data-a="squawk" data-v="${E(s.id)}"`)).join('')}
    ${line('ads', 'Airworthiness directives', m.open_ads ? 'Possible matches to check' : 'Every listed AD has been looked at', tag(m.open_ads ? m.open_ads + ' to look at' : 'Done', m.open_ads ? 'info' : 'ok'), 'data-a="go" data-v="ads"')}</section></div>`;
}

const monthKey = (t) => isoDay(new Date(t)).slice(0, 7);
const monthName = (k) => new Date(k + '-15T12:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
function logbookScreen() {
    const all = plane.flights.slice().sort((a, b) => (a.date < b.date ? 1 : -1)), sum = (l) => l.reduce((n, f) => n + (f.duration || 0), 0);
    const year = today().slice(0, 4), month = today().slice(0, 7), q = ui.find.trim().toLowerCase();
    const list = all.filter((f) => !q || [f.departure, f.arrival, f.pilot_name].some((x) => (x || '').toLowerCase().includes(q)));
    const groups = [...new Set(list.map((f) => monthKey(f.date)))];
    return head('Logbook', plural(all.length, 'flight') + ' on record')
    + `<div class="stats cards">${stat('Total time', hm(sum(all)), '', 'Every flight logged', 'blue')}${stat('Year to date', hm(sum(all.filter((f) => monthKey(f.date).startsWith(year)))), '', year, 'sky')}${stat('Month to date', hm(sum(all.filter((f) => monthKey(f.date) === month))), '', monthName(month), 'ok')}${stat('Flights logged', all.length, '', 'By everyone on the aircraft', 'due')}</div>
    <label class="find"><span class="vh">Search flights</span><input id="find" type="search" placeholder="${plane.meta.access.pilots ? 'Search by airport or pilot' : 'Search by airport'}" value="${E(ui.find)}"></label>
    ${groups.map((g) => `<h3 class="group">${monthName(g)}</h3><div class="card rows">${list.filter((f) => monthKey(f.date) === g).map((f) =>
        `<div class="item"><span class="ic">${icon('plane')}</span><span><b>${E((f.departure || '?').toUpperCase())} to ${E((f.arrival || '?').toUpperCase())}</b><small class="num">${[nice(f.date), f.pilot_name, f.tach_end ? `Tach ${hrs(f.tach_start)} to ${hrs(f.tach_end)}` : f.hobbs_end ? `Hobbs ${hrs(f.hobbs_start)} to ${hrs(f.hobbs_end)}` : ''].filter(Boolean).map(E).join(', ')}</small></span><b class="num amount">${hm(f.duration)}</b></div>`).join('')}</div>`).join('') || `<div class="card"><p class="note" style="margin:0">${q ? 'No flights match.' : 'No flights logged yet.'}</p></div>`}`;
}

function fuelScreen() {
    const l = plane.fuel.slice().sort((a, b) => (a.date < b.date ? 1 : -1)), gal = l.reduce((n, f) => n + Number(f.gallons), 0), paid = l.reduce((n, f) => n + f.gallons * f.price_per_gallon, 0);
    return head('Fuel', plural(l.length, 'fill-up') + ' on record')
    + `<div class="stats cards">${stat('Total gallons', hrs(gal), 'gal', 'Every fill-up logged', 'blue')}${stat('Average price', gal ? money(paid / gal) : 'None', gal ? 'per gal' : '', 'Across every fill-up', 'sky')}${stat('Total paid', money(paid), '', 'Every fill-up logged', 'ok')}</div>
    <div class="card rows">${l.map((f) => `<div class="item"><span class="ic">${icon('fuel')}</span><span><b class="num">${hrs(f.gallons)} gallons</b><small class="num">${[nice(f.date), f.pilot_name, money(f.price_per_gallon) + ' per gallon'].filter(Boolean).map(E).join(', ')}</small></span><b class="num amount">${money(f.gallons * f.price_per_gallon)}</b></div>`).join('') || '<p class="none">Fuel the owners log shows up here.</p>'}</div>`;
}

function calendarScreen() {
    const trips = plane.trips.map((t) => ({ ...t, from: isoDay(new Date(t.date)), to: isoDay(new Date(t.end_date || t.date)) })).sort((a, b) => (a.from < b.from ? -1 : 1));
    const k = ui.month || today().slice(0, 7), start = new Date(k + '-01T12:00'), days = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
    const on = (d) => trips.find((t) => t.from <= d && d <= t.to);
    const cells = Array(start.getDay()).fill('<span></span>').concat(Array.from({ length: days }, (_, i) => {
        const d = k + '-' + pad(i + 1), t = on(d);
        return `<span class="day ${t ? 'on' : ''} ${d === today() ? 'now' : ''}" ${t ? `title="${E(t.owner_name)}"` : ''}><b class="num">${i + 1}</b>${t ? `<small>${E(t.owner_name)}</small>` : ''}</span>`;
    }));
    const ahead = trips.filter((t) => t.to >= today());
    return head('Calendar', 'When the aircraft is spoken for')
    + `<div class="cols"><section class="card"><div class="ch"><button class="b t" data-a="month" data-v="-1" aria-label="Month before">Earlier</button><h2>${monthName(k)}</h2><button class="b t" data-a="month" data-v="1" aria-label="Month after">Later</button></div>
    <div class="cal">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => `<i>${d}</i>`).join('')}${cells.join('')}</div></section>
    <section class="card"><h2>Coming up</h2>${ahead.map((t) => line('calendar', t.owner_name, (t.from === t.to ? nice(t.from) : nice(t.from) + ' to ' + nice(t.to)) + (t.notes ? '. ' + t.notes : ''), '')).join('') || '<p class="note" style="margin:8px 0 0">No trips planned.</p>'}</section></div>`;
}

function maintenanceScreen() {
    const { items, squawks } = plane.maint, w = plane.review.can_write, sq = openSquawks(), fixed = squawks.filter((s) => s.status === 'resolved');
    const done = items.filter((i) => i.status === 'completed').sort((a, b) => ((a.last_completed_date || '') < (b.last_completed_date || '') ? 1 : -1));
        const item = (i) => line('', i.title, i.status === 'completed' ? (i.last_completed_date ? 'Done ' + nice(i.last_completed_date) : '') : dueText(i) || 'No due date', i.status === 'completed' ? tag('Completed', 'ok') : ((d) => tag(d?.label || 'Open', toneOf(d)))(dueIn(i)), `data-a="item" data-v="${E(i.id)}"`);
    const squawk = (s) => line('', s.title, [s.reporter_name, nice(s.created_at), s.photo_path ? 'Photo' : ''].filter(Boolean).join(', '), s.status === 'resolved' ? tag('Fixed', 'ok') : tag(...SEV[s.severity]), `data-a="squawk" data-v="${E(s.id)}"`);
    const ad = (f, title, text) => `<button class="item" data-a="ads" data-v="${f}"><span><b>${title}</b><small>${text}</small></span><b class="num">${plane.review.ads.filter(FILTERS[f][1]).length}</b>${icon('down', 'chev')}</button>`;
    const open = upcoming();
    const part = (title, count, action, body) => `<section class="part"><div class="ch"><h2>${title} <small class="num">${count}</small></h2>${action}</div><div class="card rows">${body}</div></section>`;
    const add = (a, label) => (w ? `<button class="b t" data-a="${a}">${icon('plus')}${label}</button>` : '');
    return head('Maintenance', plural(items.length, 'item') + ' tracked', `<button class="b" data-a="go" data-v="history">${icon('history')}History</button><button class="b" data-a="go" data-v="report">${icon('share')}Report</button>`)
    + part('Maintenance items', open.length + ' open', add('additem', 'Add item'), (open.map(({ i }) => item(i)).join('') || '<p class="none">Nothing open.</p>') + fold('completed', 'Completed', done.map(item)))
    + part('Squawks', sq.length + ' open', add('report', 'Report squawk'), (sq.map(squawk).join('') || '<p class="none">No open squawks.</p>') + fold('fixed', 'Fixed', fixed.map(squawk)))
    + part('Airworthiness directives', plural(plane.review.ads.length, 'possible match').replace('matchs', 'matches'), '<button class="b t" data-a="ads" data-v="all">See all</button>',
        ad('todo', 'To do', 'Not looked at yet, or work still to be done') + ad('complied', 'Complied with', MEANS) + ad('na', 'Not applicable', 'Checked, and not for this aircraft'));
}
/** A finished list, closed until it is opened. Stays as it was left while the page is open. */
const fold = (key, title, rows) => (rows.length ? `<details class="more" data-fold="${key}" ${ui.open?.[key] ? 'open' : ''}><summary>${icon('down')}${title} <small class="num">${rows.length}</small></summary>${rows.join('')}</details>` : '');
/** Late work in soft red. Solid red is only for a grounded aircraft. */
const toneOf = (d) => (d?.tone === 'bad' ? 'over' : d?.tone || 'info');

const signedWork = (id) => plane.maint.signed.filter((w) => w.subject_id === id).map((w) => `<div class="entry"><p>${E(w.note)}</p><small class="num">${E(w.name)}${w.certificate ? ', ' + E(w.certificate) + ' (self-reported)' : ''}. ${when(w.at)}</small><br>${photoButton('ad-photos', w.photo_path, 'Show photo')}</div>`).join('');
const facts = (rows) => `<dl>${rows.filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd class="num">${E(v)}</dd>`).join('')}</dl>`;
const closeBar = (extra = '') => `<div class="btns">${extra}<button class="b" type="button" data-a="close">Close</button></div>`;

function itemDetail(id) {
    const i = plane.maint.items.find((x) => x.id === id), work = signedWork(id), open = i.status !== 'completed' && plane.review.can_write;
    modal(E(i.title), facts([['Status', { open: 'Open', in_progress: 'In progress', completed: 'Completed' }[i.status] || cap(i.status)], ['Due', dueText(i)], ['Last done', nice(i.last_completed_date)], ['Details', i.description], ['Notes', (i.notes || []).filter((n) => !plane.maint.signed.some((w) => w.subject_id === id && n.endsWith(w.note))).join('\n')],
        ['Cost', i.cost != null ? money(i.cost) : ''], ['Paid by', i.paid_by], ['Split with', (i.split_with || []).join(', ')]])
        + (work ? `<h3>Signed work</h3>${work}` : '')
        + closeBar(!open ? '' : i.is_airworthiness_directive ? '<button class="b p" type="button" data-a="go" data-v="ads">Sign it on the AD list</button>' : `<button class="b p" type="button" data-a="done" data-v="item" data-id="${E(i.id)}" data-t="${E(i.title)}">Sign work done</button>`));
}
function squawkDetail(id) {
    const s = plane.maint.squawks.find((x) => x.id === id), work = signedWork(id), linked = plane.maint.items.find((i) => i.id === s.linked_item_id);
    modal(E(s.title), facts([['Status', s.status === 'resolved' ? 'Fixed ' + nice(s.resolved_at) : SEV[s.severity][0]], ['Reported', [s.reporter_name, nice(s.created_at)].filter(Boolean).join(', ')], ['Details', s.details], ['Fix at', linked?.title], ['Fix', work ? '' : s.fix_note]])
        + photoButton('squawk-photos', s.photo_path, 'Show photo') + (work ? `<h3>Signed work</h3>${work}` : '')
        + closeBar(s.status === 'open' && plane.review.can_write ? `<button class="b p" type="button" data-a="done" data-v="squawk" data-id="${E(s.id)}" data-t="${E(s.title)}">Sign as fixed</button>` : ''));
}

const serials = () => `<div class="card" style="max-width:760px"><h2>Serial numbers</h2><p class="note" style="margin:6px 0 0">Suggest a correction and the owner can accept it in the Venturi app.</p>
    ${plane.review.components.map((c) => `<div class="person"><span><b>${E([c.make, c.model].filter(Boolean).join(' ') || cap(c.kind))}</b><small class="num">${cap(c.kind)}. Serial ${E(c.serial_number) || 'not entered'}</small>${c.suggested_serial ? `<small class="num applies">${E(c.suggested_by)} suggested ${E(c.suggested_serial)}</small>` : ''}</span>${plane.review.can_write ? `<button class="b" data-a="serial" data-v="${c.kind}">Suggest</button>` : ''}</div>`).join('')}</div>`;

const historyScreen = () => head('History', 'Who did what, and when. Nobody can edit or delete it.', '', true) + `<div class="card">
    ${plane.timeline.map((h) => `<div class="hist"><time class="num">${when(h.at)}</time><div><b>${E(h.action)}</b>${h.detail ? `<p>${E(h.detail)}</p>` : ''}<p>${E(h.name)}, ${h.role}${h.was && h.now_is && h.was !== h.now_is ? `. ${E(h.was)} to ${E(h.now_is)}` : ''}</p></div></div>`).join('') || '<p>Nothing yet.</p>'}
    ${plane.timeline.length && plane.timeline.length % 100 === 0 && !plane.timelineEnd ? '<div class="btns"><button class="b" data-a="older">Show older</button></div>' : ''}</div>`;

// The same sections, in the same order, as the app's PDF (AircraftReport.swift).
const COVER = { all: 'Everything', year: 'Last 12 months', now: 'This year', pick: 'Choose dates' };
function coverRange() {
    const d = new Date();
    if (ui.cover === 'year') { d.setFullYear(d.getFullYear() - 1); return [isoDay(d), today()]; }
    if (ui.cover === 'now') return [today().slice(0, 4) + '-01-01', today()];
    if (ui.cover === 'pick' && ui.from && ui.to) return [ui.from, ui.to].sort();
    return null;
}
function reportScreen() {
    const { aircraft: ac, ads, components } = plane.review, m = plane.meta, see = m.access, r = coverRange();
    const within = (t) => { if (!t) return false; const d = isoDay(new Date(t)); return !r || (r[0] <= d && d <= r[1]); };
    const signed = plane.maint.signed.filter((w) => within(w.at)), by = (id) => signed.filter((w) => w.subject_id === id);
    const flights = see.logbook ? plane.flights.filter((f) => within(f.date)).sort((a, b) => (a.date < b.date ? 1 : -1)) : null;
    const fuel = see.fuel ? plane.fuel.filter((f) => within(f.date)).sort((a, b) => (a.date < b.date ? 1 : -1)) : null;
    const items = plane.maint.items.filter((i) => i.status !== 'completed' || within(i.last_completed_date || i.created_at) || by(i.id).length);
    const squawks = plane.maint.squawks.filter((s) => s.status === 'open' || within(s.created_at) || within(s.resolved_at));
    const open = ads.filter((a) => ['review', 'discuss'].includes(a.status)).length, openSq = squawks.filter((s) => s.status === 'open').length;
    const work = (id) => by(id).map((w) => E(w.note) + `<br>Signed by ${E(w.name)}${w.certificate ? ', ' + E(w.certificate) + ' (self-reported)' : ''}, ${nice(w.at)}`);
    const table = (title, heads, rows, empty = 'Nothing in these dates.') => `<h3 class="sec">${title}</h3>${rows.length ? `<table><thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((c) => `<tr>${c.map((x, n) => `<td class="num">${n ? x : `<b>${x}</b>`}</td>`).join('')}</tr>`).join('')}</tbody></table>` : `<p class="note" style="margin:6px 0 0">${empty}</p>`}`;
    const itemRow = (i) => [E(i.title), i.status === 'completed' ? 'Done ' + nice(i.last_completed_date) : 'Open',
        [...work(i.id), ...(i.notes || []).filter((n) => !by(i.id).some((w) => n.endsWith(w.note))).map(E), i.cost != null ? 'Cost ' + money(i.cost) : ''].filter(Boolean).join('<br>'), i.status === 'completed' && i.due_hours == null ? '' : E(dueText(i))];
    const adRow = (a) => {
        // The entry that decides the status: the mechanic's, else the owner's.
        const last = (role) => { const e = a.entries.find((x) => x.role === role && x.kind !== 'comment'); return e && e.kind !== 'restored' ? e : null; };
        const e = last('mechanic') || last('owner');
        return [`${E(a.ad_number)}<br>${E(a.title)}`, LABEL[a.status], e ? [[e.reason, e.method, e.note].filter(Boolean).map(E).join('. '), e.done_on ? nice(e.done_on) + (e.done_hours != null ? ', ' + hrs(e.done_hours) + ' ' + E(e.hours_type || 'hours') : '') : '', `Signed by ${E(e.name)}, ${e.role}${e.certificate ? ', ' + E(e.certificate) + ' (self-reported)' : ''}`].filter(Boolean).join('<br>') : '',
            [a.next_due_hours != null ? hrs(a.next_due_hours) + ' ' + E(a.hours_type || 'hours') : '', nice(a.next_due_on)].filter(Boolean).join('<br>')];
    };
    const recorded = (a) => a.entries.length > 0, unseen = ads.filter((a) => !recorded(a)).length;
    return head('Report', 'Everything recorded about this aircraft', '<button class="b p" data-a="print">Print or save as PDF</button>', true)
    + `<div class="card cover"><div class="pair"><label>Cover<select id="cover">${Object.entries(COVER).map(([k, l]) => `<option value="${k}" ${k === ui.cover ? 'selected' : ''}>${l}</option>`).join('')}</select></label>${ui.cover === 'pick' ? `<label>From<input id="from" type="date" max="${today()}" value="${E(ui.from || '')}"></label><label>To<input id="to" type="date" max="${today()}" value="${E(ui.to || today())}"></label>` : ''}</div></div>
    <div class="card page"><h2>${E(ac.tail_number)} aircraft report</h2><p>${E(planeName(ac))}</p><p class="num">${r ? nice(r[0]) + ' to ' + nice(r[1]) : 'All records'}. Made ${nice(today())} by ${E(home.profile?.name || session.user.email)}.</p>
    <p class="num" style="margin-top:10px"><b>Tach ${hrs(m.tach_time)}. Hobbs ${hrs(m.hobbs_time)}.${m.last_annual ? ' Last annual ' + nice(m.last_annual) + '.' : ''}</b></p>
    <p class="num">${[flights ? `${plural(flights.length, 'flight')}, ${hrs(flights.reduce((n, f) => n + (f.duration || 0), 0) / 3600)} hours flown` : '', fuel ? hrs(fuel.reduce((n, f) => n + Number(f.gallons), 0)) + ' gallons of fuel added' : '', plural(openSq, 'open squawk'), plural(open, 'AD') + ' to look at'].filter(Boolean).join('. ')}.</p><p class="note" style="margin:8px 0 0">${AID}</p>
    ${table('Maintenance', ['Item', 'Status', 'Work and notes', 'Next due'], items.map(itemRow))}
    ${table('Squawks', ['Squawk', 'Status', 'Fix', 'Reported'], squawks.map((s) => [E(s.title) + (s.details ? '<br>' + E(s.details) : ''), s.status === 'resolved' ? 'Fixed ' + nice(s.resolved_at) : s.status === 'moved' ? 'Now a maintenance item' : SEV[s.severity][0], work(s.id).join('<br>') || E(s.fix_note), [E(s.reporter_name), nice(s.created_at)].filter(Boolean).join('<br>')]))}
    ${flights ? table('Flights', ['Date', 'Route', 'Meter', 'Time'], flights.map((f) => [nice(f.date), `${E((f.departure || '').toUpperCase())} to ${E((f.arrival || '').toUpperCase())}${f.pilot_name ? '<br>' + E(f.pilot_name) : ''}`, f.tach_end ? `${hrs(f.tach_start)} to ${hrs(f.tach_end)} tach` : f.hobbs_end ? `${hrs(f.hobbs_start)} to ${hrs(f.hobbs_end)} hobbs` : '', hrs((f.duration || 0) / 3600) + ' hrs'])) : '<p class="note sec">Flights are not shared with the mechanic.</p>'}
    ${fuel ? table('Fuel', ['Date', see.pilots ? 'Added by' : '', 'Gallons', 'Paid'], fuel.map((f) => [nice(f.date), E(f.pilot_name), hrs(f.gallons) + ' gal', money(f.gallons * f.price_per_gallon)])) : '<p class="note sec">Fuel is not shared with the mechanic.</p>'}
    ${SECTIONS.map((s) => { const c = components.find((x) => x.kind === s); return table(`${cap(s)} ADs, as of ${nice(today())}: ${E([c.make, c.model].filter(Boolean).join(' ') || 'not entered')}, serial ${E(c.serial_number) || 'not entered'}`, ['AD', 'Status', 'Method or reason', 'Next due'], ads.filter((a) => a.section === s && recorded(a)).map(adRow), 'Nothing recorded yet.'); }).join('')}
    ${unseen ? `<p class="num" style="margin:14px 0 0"><b>${unseen} other possible ${unseen === 1 ? 'match has' : 'matches have'} nothing recorded and ${unseen === 1 ? 'is' : 'are'} not listed here.</b></p>` : ''}<p class="note" style="margin:12px 0 0">Only ADs with something recorded are listed. Most ADs from before mid-1997 are not in the catalog, and some listed may not apply.</p></div>`;
}

const PARTS = { logbook: 'logbook', fuel: 'fuel', calendar: 'calendar', costs: 'maintenance costs', pilots: 'pilot names' };
const alsoSees = (access) => { const l = Object.keys(PARTS).filter((k) => access[k]).map((k) => PARTS[k]); return l.length ? new Intl.ListFormat('en-US').format(l) : 'nothing more'; };
const initial = () => E((home.profile?.name || session.user.email).split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase());
const isDark = () => document.documentElement.classList.contains('dark');
// Same sections and order as the app's Settings. Owner-only parts stay in the app.
function settingsScreen() {
    const p = home.profile, part = (title, body, foot = '') => `<section><h2>${title}</h2><div class="card rows">${body}</div>${foot ? `<p class="foot">${foot}</p>` : ''}</section>`;
    const row = (ic, title, text, attrs, cls = '', end = icon('down', 'chev')) => { const t = attrs.startsWith('href') ? 'a' : 'button'; return `<${t} class="item ${cls}" ${attrs}>${icon(ic)}<span><b>${title}</b>${text ? `<small>${text}</small>` : ''}</span>${end}</${t}>`; };
    const pick = (a, text, leave) => { const on = a.aircraft_id === plane?.id; return `<div class="item tall"><button class="pickme" data-a="open" data-v="${E(a.aircraft_id)}" aria-pressed="${on}">${icon(on ? 'check' : 'ring')}<span><b>${E(a.tail_number)}</b><small>${E(planeName(a))}${a.owner ? ', ' + E(a.owner) : ''}</small><small>${text}</small></span></button>${leave ? `<button class="sq" data-a="leave" data-v="${E(a.aircraft_id)}" aria-label="Stop maintaining ${E(a.tail_number)}">${icon('out')}</button>` : ''}</div>`; };
    return head('Settings', 'Your profile, aircraft and account')
    + `<div class="set">${part('Profile', `<div class="item tall"><span class="av big">${initial()}</span><span style="flex:1"><b>${E(p?.name || 'Signed in')}</b><small>${E(session.user.email)}</small>${p?.certificate ? `<small>Cert: ${E(p.certificate)}</small>` : ''}</span></div>`)}
    ${home.own.length ? part('My aircraft', home.own.map((a) => pick(a, 'Yours. See what your mechanic sees')).join('')) : ''}
    ${part('Aircraft I maintain', home.maintain.map((a) => pick(a, `You see maintenance, squawks, ADs, hours, ${alsoSees(a.access)}`, true)).join('') + row('link', 'Accept a mechanic invite', 'Paste the link an owner sent you', 'data-a="paste"'), 'The owner chooses what you see, and can change it.')}
    ${part('Preferences', `<div class="item">${icon('moon')}<span><b>Dark mode</b></span><button class="sw" role="switch" aria-checked="${isDark()}" aria-label="Dark mode" data-a="dark"></button></div>`)}
    ${part('Membership', `<div class="item">${icon('check')}<span><b>Free for mechanics</b><small>On every aircraft you maintain</small></span></div>`)}
    ${part('About', row('privacy', 'Privacy Policy', '', 'href="/privacy.html"') + row('terms', 'Terms of Service', '', 'href="/terms.html"') + row('sign', 'Signatures and ADs', '', 'data-a="aid"') + row('ask', 'Ask Venturi', '', 'data-a="ask"') + row('help', 'Help &amp; Support', '', 'href="/support.html"'))}
    ${part('Account', row('lock', 'Change Password', '', 'data-a="password"') + row('out', 'Sign Out', '', 'data-a="signout"', '', '') + row('trash', 'Delete Account', '', 'data-a="erase"', 'out', ''), 'Deleting your account permanently removes your data from Venturi.')}</div>`;
}

const SCREENS = { home: homeScreen, logbook: logbookScreen, fuel: fuelScreen, maintenance: maintenanceScreen, calendar: calendarScreen, settings: settingsScreen, ads: adsScreen, history: historyScreen, report: reportScreen };
const NAMES = { home: 'Home', logbook: 'Logbook', fuel: 'Fuel', maintenance: 'Maintenance', calendar: 'Calendar', settings: 'Settings' };

function inviteScreen() {
    const i = invite.info;
    if (!i.valid) return `<div class="card door"><h1>This invite link no longer works</h1><p>It may have expired or already been used. Ask the aircraft's owner to send a new one.</p><div class="btns"><button class="b p" data-a="skipinvite">${session ? 'See my aircraft' : 'Sign in'}</button></div></div>`;
    const about = `<h1>${E(i.invited_by)} invited you to maintain ${E(i.tail_number)}</h1><p>${E(planeName(i))}</p><ul><li>See maintenance, squawks, ADs and hours, plus ${alsoSees(i.access || {})}</li><li>Add and sign work, with photos</li><li>It's free for mechanics</li></ul>`;
    if (!session) return `<div class="card door">${about}<div class="btns"><a class="b p" style="display:inline-flex;align-items:center;text-decoration:none" href="/login.html?next=mechanic">Sign in or create an account</a></div><p class="note" style="margin:14px 0 0">Already use Venturi? Sign in with the same account.</p></div>`;
    const p = home.profile || {};
    return `<div class="card door">${about}<form data-f="accept" style="margin-top:18px"><label>Your name, as it should appear on entries<input name="name" required maxlength="80" autocomplete="name" value="${E(p.name || i.name)}"></label><label>Certificate type and number, optional<input name="certificate" maxlength="60" placeholder="A&amp;P, IA 1234567" value="${E(p.certificate || '')}"></label><p class="note" style="margin:0">Owners see this marked as self-reported.</p><div class="btns" style="margin:0"><button class="b p">Accept</button></div><p class="err" hidden></p></form><p class="note" style="margin:14px 0 0">Signed in as ${E(session.user.email)}.</p></div>`;
}

const signedOut = () => `<div class="card door"><h1>Mechanic portal</h1><p>Keep up with the aircraft you maintain, and sign the work you do.</p><div class="btns"><a class="b p" style="display:inline-flex;align-items:center;text-decoration:none" href="/login.html?next=mechanic">Sign in</a></div><p class="note" style="margin:14px 0 0">New here? Open the invite link the owner sent you.</p></div>`;

function rail() {
    const now = section(), m = plane?.meta;
    const pick = (a) => `<button class="pk" data-a="open" data-v="${E(a.aircraft_id)}" ${a.aircraft_id === plane?.id ? 'aria-current="true"' : ''}><b>${E(a.tail_number)}</b><small>${E(planeName(a))}</small></button>`;
    const item = (k) => `<a href="#/${k}" ${(SUBS[now] || now) === k ? 'aria-current="page"' : ''}>${icon(k)}<span>${NAMES[k]}</span></a>`;
    return `<a class="logo" href="#/home"><img src="/assets/venturi-mark.svg" alt="" width="27" height="23">Venturi</a>
    <details class="craft"><summary>${m ? `<span class="ic">${icon('plane')}</span><span><b>${E(m.tail_number)}</b><small>${E([m.make, m.model].filter(Boolean).join(' '))}</small>${plane.own ? '' : `<small class="for">You maintain this${m.owner ? ' for ' + E(m.owner) : ''}</small>`}</span>` : '<span><b>No aircraft</b></span>'}${icon('down')}</summary>
    <div class="picker">${home.own.length ? `<h3>My aircraft</h3>${home.own.map(pick).join('')}` : ''}${home.maintain.length ? `<h3>Aircraft I maintain</h3>${home.maintain.map(pick).join('')}` : ''}${home.own.length + home.maintain.length ? '' : '<p>An owner has to invite you first.</p>'}</div></details>
    <nav aria-label="Sections">${item('home')}<h3>OPERATIONS</h3>${['logbook', 'fuel', 'maintenance', 'calendar'].filter(shows).map(item).join('')}${item('settings')}</nav>
    <a class="me" href="#/settings"><span class="av">${initial()}</span><span><b>${E(home.profile?.name || 'Signed in')}</b><small>${E(session.user.email)}</small></span></a>`;
}

function draw() {
    const inside = session && home && !invite;
    document.body.className = inside ? 'in' : '';
    $('rail').innerHTML = inside ? rail() : '<a class="logo" href="/mechanic/"><img src="/assets/venturi-mark.svg" alt="" width="27" height="23">Venturi</a>';
    $('app').innerHTML = invite ? inviteScreen() : !session ? signedOut() : SCREENS[section()]();
    const n = document.querySelector('nav'), c = n?.querySelector('[aria-current]');
    if (c) n.scrollLeft = c.offsetLeft - n.offsetLeft - 40;
}
/** Loads what the screen needs, then shows it. Back and forward land here too. */
async function show(top) {
    try { await loadSection(); } catch (e) {
        // The owner switched this off, or removed access, since the page opened.
        if (!/^P00/.test(e.code || '')) throw e;
        toast(e.message);
        plane = null;
        await reloadHome();
        await loadSection();
    }
    draw();
    if (top) window.scrollTo(0, 0);
}
function go(s) {
    $('dlg').close();
    if (window.location.hash === '#/' + s) return show(true);
    window.location.hash = '#/' + s;      // hashchange shows it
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
    if ($('dlg').open) $('dlg').close();
    $('dlg').innerHTML = `<h2 id="dt">${title}</h2>${body}`;
    $('dlg').showModal();
}
const bar = (l) => `<p class="err" hidden></p><div class="btns" style="margin:0"><button class="b p">${l}</button><button class="b" type="button" data-a="close">Cancel</button></div>`;
const signBox = () => `<div class="sign"><b>Signing as ${E(home.profile.name)}${home.profile.certificate ? ', ' + E(home.profile.certificate) : ''}</b><p>This does not replace the entry in the aircraft's maintenance records. Signed entries can't be edited or deleted.</p></div>`;

function signForm(kind, correcting) {
    const a = plane.review.ads.find((x) => x.ad_number === ui.ad);
    const ac = plane.review.aircraft, iv = a.recurring && a.interval_hours ? Number(a.interval_hours) : null;
    const type = ac.tach != null ? 'tach' : ac.hobbs != null ? 'hobbs' : 'total';
    const cur = ac[type];
    modal(correcting ? 'Add a correction' : { complied: 'Complied with', applies: 'This AD applies', not_applicable: 'Not applicable' }[kind],
        `<p class="note num">AD ${E(a.ad_number)}, ${E(a.title)}${correcting ? '. Your earlier entry stays on record.' : kind === 'complied' ? '. ' + MEANS + '.' : ''}</p><form data-f="sign" data-kind="${kind}" data-fix="${correcting ? 1 : ''}">
        ${correcting ? `<label>Correct status<select name="swap">${['complied', 'applies', 'not_applicable'].map((x) => `<option value="${x}" ${x === kind ? 'selected' : ''}>${LABEL[x]}</option>`).join('')}</select></label>` : ''}
        ${kind === 'complied' ? `<div class="pair"><label>Date done<input type="date" name="done_on" value="${today()}" max="${today()}" required></label><label>Time at compliance<input name="done_hours" type="number" step="0.1" min="0" inputmode="decimal" value="${cur ?? ''}"></label><label>Measured by<select name="hours_type">${[['tach', 'Tach'], ['hobbs', 'Hobbs'], ['total', 'Total time']].map(([v, l]) => `<option value="${v}" ${v === type ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
        <label>Method of compliance<textarea name="method" required maxlength="2000" placeholder="What you did, and the paragraph of the AD"></textarea></label>
        <div class="pair"><label>Next due, hours<input name="next_due_hours" type="number" step="0.1" min="0" inputmode="decimal" value="${iv && cur != null ? (cur + iv).toFixed(1) : ''}"></label><label>Next due, date<input name="next_due_on" type="date"></label></div><p class="note" style="margin:0">Fill these in for a repeating AD and the owner gets a reminder. Leave both empty if it is finished for good.</p>`
        : `${kind === 'not_applicable' ? '<label>Reason<select name="reason"><option>Serial number outside the range</option><option>Model not covered</option><option>Part not installed</option><option>Other, see note</option></select></label>' : ''}<label>Note, optional<textarea name="note" maxlength="2000"></textarea></label>`}
        <label>Logbook photo, optional<input name="photo" type="file" accept="image/*"></label>${signBox()}${bar('Sign entry')}</form>`);
}

/** Phone photos are huge: shrink to a readable JPEG under the 5 MB limit. */
async function uploadPhoto(file, bucket = 'ad-photos', name = crypto.randomUUID()) {
    let img;
    try { img = await createImageBitmap(file); } catch (e) { throw new Error('That photo could not be read. Try a JPEG or PNG.'); }
    const scale = Math.min(1, 2200 / Math.max(img.width, img.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.82));
    const path = plane.id + '/' + name + '.jpg';
    const { error } = await sb.storage.from(bucket).upload(path, blob, { contentType: 'image/jpeg' });
    if (error) throw new Error('The photo did not upload, so nothing was saved. Try again.');
    return path;
}

const CLICKS = {
    open: async (v) => { await openPlane(v); if (!shows(section())) window.location.hash = '#/home'; await loadSection(); },
    go: (v) => { go(v); return false; },
    sub: (v) => { ui.sub = v; },
    ads: (v) => { ui.filter = v; ui.sub = 'ads'; go('ads'); return false; },
    dark: () => { const on = document.documentElement.classList.toggle('dark'); try { localStorage.setItem('venturi_dark', on ? '1' : '0'); } catch (e) { /* this visit only */ } },
    aid: () => { modal('Signatures and ADs', `<p class="note">${AID} ${AID_DETAIL}</p><div class="btns"><button class="b p" type="button" data-a="close">OK</button></div>`); return false; },
    paste: () => { modal('Accept a mechanic invite', `<p class="note">The aircraft's owner sends it to you.</p><form data-f="paste"><label>Invite link<input name="link" required autocomplete="off" spellcheck="false"></label>${bar('Continue')}</form>`); return false; },
    password: () => { modal('Change Password', `<form data-f="password"><label>Current password<input name="current" type="password" required autocomplete="current-password"></label><label>New password<input name="next" type="password" required minlength="6" autocomplete="new-password"></label><label>Confirm new password<input name="again" type="password" required minlength="6" autocomplete="new-password"></label><p class="note" style="margin:0">Use at least 6 characters.</p>${bar('Save')}</form>`); return false; },
    erase: async () => {
        const { data: p } = await sb.from('profiles').select('subscription_tier, subscription_provider').eq('id', session.user.id).maybeSingle();
        const bill = p?.subscription_tier !== 'premium' ? '' : p.subscription_provider === 'apple' ? '<p class="warn">Apple bills your Premium and will keep charging you until you cancel it. On your iPhone or iPad, open Settings, tap your name, then Subscriptions, and cancel it first.</p>'
            : p.subscription_provider === 'stripe' ? '<p class="note">Your Premium subscription ends right away, with no refund for unused time.</p>' : '';
        modal('Delete Account', `<p class="note">This permanently deletes your Venturi account, including any aircraft only you own. It can't be undone. Work you signed stays on the owner's aircraft.</p>${bill}<form data-f="erase"><label>Type DELETE to confirm<input name="sure" required autocomplete="off" pattern="DELETE"></label><p class="err" hidden></p><div class="btns" style="margin:0"><button class="b red">Delete Account</button><button class="b" type="button" data-a="close">Cancel</button></div></form>`); return false; },
    ask: () => { askOpen(); return false; },
    month: (v) => { const d = new Date((ui.month || today().slice(0, 7)) + '-15T12:00'); d.setMonth(d.getMonth() + Number(v)); ui.month = isoDay(d).slice(0, 7); },
    item: (v) => { itemDetail(v); return false; },
    squawk: (v) => { squawkDetail(v); return false; },
    report: () => { modal('Report a squawk', `<form data-f="report"><label>What's wrong<input name="title" required maxlength="160"></label><label>Details<textarea name="details" maxlength="2000"></textarea></label><label>How serious<select name="severity"><option value="note">Note, fly normally</option><option value="defer">Defer (INOP), placard it</option><option value="grounded">Grounded, do not fly</option></select></label><label>Photo, optional<input name="photo" type="file" accept="image/*"></label>${bar('Report squawk')}</form>`); return false; },
    filter: (v) => { ui.filter = v; ui.ad = null; },
    ad: (v) => { ui.ad = v; if (innerWidth < 900) scrollTo(0, 0); },
    back: () => { ui.ad = null; },
    signout: async () => { await sb.auth.signOut(); session = home = plane = null; chat = []; history.replaceState(null, '', window.location.pathname); },
    skipinvite: () => { const signedIn = !!session; dropToken(); if (!signedIn) window.location.href = '/login.html?next=mechanic'; },
    print: () => { window.print(); return false; },
    older: async () => {
        const more = await rpc('mech_timeline', { p_aircraft: plane.id, p_before: plane.timeline.at(-1).id });
        plane.timeline.push(...more); plane.timelineEnd = !more.length;
    },
    photo: async (v, b) => {
        const { data, error } = await sb.storage.from(b.dataset.bucket || 'ad-photos').createSignedUrl(v, 300);
        if (error) throw new Error('The photo could not be opened. Try again.');
        const img = new Image(); img.className = 'shot'; img.alt = 'Photo'; img.src = data.signedUrl;
        b.replaceWith(img); return false;
    },
    close: () => { $('dlg').close(); return false; },
    sign: (v) => { signForm(v); return false; },
    correct: () => { signForm(plane.review.ads.find((a) => a.ad_number === ui.ad).entries.find((e) => e.role === 'mechanic' && e.kind !== 'comment').kind, true); return false; },
    restore: () => { modal('Restore to the list', `<p class="note">Your earlier entry stays on record.</p><form data-f="restore">${signBox()}${bar('Sign and restore')}</form>`); return false; },
    comment: () => { modal('Add a comment', `<form data-f="comment"><label>Comment<textarea name="note" required maxlength="2000"></textarea></label>${bar('Add comment')}</form>`); return false; },
    addad: () => { modal('Add an AD we missed', `<p class="note">It's added to this aircraft's list.</p><form data-f="addad"><div class="pair"><label>AD number<input name="p_number" required placeholder="87-20-03"></label><label>Applies to<select name="p_section"><option value="airframe">Airframe</option><option value="engine">Engine</option><option value="propeller">Propeller</option></select></label></div><label>Short title<input name="p_title" required maxlength="160"></label><label>What it requires<textarea name="p_details" maxlength="2000"></textarea></label>${bar('Add AD')}</form>`); return false; },
    additem: () => { modal('Add maintenance', `<form data-f="additem"><label>Title<input name="title" required maxlength="160"></label><label>Details<textarea name="description" maxlength="2000"></textarea></label><div class="pair"><label>Due date<input name="due_date" type="date"></label><label>Due at hours<input name="due_hours" type="number" step="0.1" min="0" inputmode="decimal"></label><label>Measured by<select name="due_hours_time_type"><option value="tach">Tach</option><option value="hobbs">Hobbs</option></select></label></div>${bar('Add')}</form>`); return false; },
    done: (v, b) => { modal(v === 'squawk' ? 'Sign as fixed' : 'Sign work done', `<p class="note">${E(b.dataset.t)}</p><form data-f="done" data-kind="${E(v)}" data-id="${E(b.dataset.id)}"><label>What you did<textarea name="note" required maxlength="2000"></textarea></label><label>Photo, optional<input name="photo" type="file" accept="image/*"></label>${signBox()}${bar('Sign')}</form>`); return false; },
    serial: (v) => { modal('Suggest ' + v + ' serial number', `<form data-f="serial" data-kind="${E(v)}"><label>Serial number<input name="serial" required maxlength="60"></label>${bar('Send to owner')}</form>`); return false; },
    leave: (v) => { const a = home.maintain.find((x) => x.aircraft_id === v); modal(`Stop maintaining ${E(a.tail_number)}?`, `<p class="note">You lose access right away. What you signed stays on the aircraft's record. The owner would have to invite you again.</p><form data-f="leave" data-id="${E(v)}">${bar('Leave')}</form>`); return false; },
};

// Ask Venturi: the app's help chat. The server answers only from what the owner shares.
let chat = [];
function askOpen() {
    const tail = plane?.meta.tail_number;
    modal('Ask Venturi', `<p class="note" style="margin:0">${tail ? `About ${E(tail)}, its ADs, or how Venturi works.` : 'How Venturi works.'}</p><div id="chat" role="log" aria-live="polite"></div><form data-f="ask"><div class="askbar"><input name="q" required maxlength="500" autocomplete="off" aria-label="Your question" placeholder="${tail ? 'What is due next?' : 'How do I sign work?'}"><button class="b p">Send</button></div><p class="err" hidden></p></form><p class="foot">Answers can be wrong. Check the records before you act on one.</p><div class="btns"><button class="b" type="button" data-a="close">Done</button></div>`);
    chatDraw();
    $('dlg').querySelector('input').focus();
}
function chatDraw(wait) {
    const c = $('chat');
    if (!c) return;
    c.innerHTML = chat.map((m) => `<p class="say ${m.mine ? 'mine' : ''}">${E(m.text)}</p>`).join('') + (wait ? '<p class="say">Thinking</p>' : '');
    c.scrollTop = c.scrollHeight;
}
async function askSend(q) {
    if (!q) return;
    const id = plane?.id ?? null;
    // The last three answered questions about this aircraft, so a follow-up makes sense. Kept in this tab only.
    const history = chat.flatMap((m) => (m.answered && m.plane === id ? [{ question: m.asked, answer: m.text }] : [])).slice(-3);
    chat.push({ mine: true, text: q });
    chatDraw(true);
    const { data, error } = await sb.functions.invoke('ask-venturi', { body: { message: q, aircraft_id: id, history } });
    chat.push({ text: error ? 'Ask Venturi could not be reached. Try again, or email support@venturimx.co.' : data.fallback ? data.message : data.answer, asked: q, answered: !error && !data.fallback, plane: id });
    chatDraw();
}

const record = (e) => rpc('ad_record', { p_aircraft: plane.id, p_entry: { ad_number: ui.ad, ...e } });
const FORMS = {
    paste: async (d) => {
        const m = d.link.match(/invite=([0-9a-f]{48})/);
        if (!m) throw new Error("That isn't a mechanic invite link. Copy the whole link from the owner's message.");
        invite = { token: m[1], info: await rpc('mech_invite_preview', { p_token: m[1] }) };
        return '';
    },
    password: async (d) => {
        if (d.next !== d.again) throw new Error("The new passwords don't match.");
        const email = session.user.email;
        const check = await sb.auth.signInWithPassword({ email, password: d.current });
        if (check.error) throw new Error(check.error.code === 'invalid_credentials' ? 'Your current password is incorrect.' : 'Your password could not be checked. Try again.');
        session = check.data.session;
        const { error } = await sb.auth.updateUser({ password: d.next });
        if (error) throw new Error(error.message);
        return 'Password changed.';
    },
    erase: async () => {
        const { error } = await sb.functions.invoke('delete-account');
        if (error) throw new Error('Could not delete your account, so nothing was removed. Try again, or email support@venturimx.co.');
        await sb.auth.signOut().catch(() => {});
        session = home = plane = null;
        history.replaceState(null, '', window.location.pathname);
        return 'Your account was deleted.';
    },
    ask: async (d, f) => { f.reset(); await askSend(d.q.trim()); return null; },
    accept: async (d) => {
        const id = await rpc('mech_accept_invite', { p_token: invite.token, p_name: d.name, p_certificate: d.certificate });
        dropToken();
        remember(id);
        plane = null;
        await reloadHome();
        return 'This aircraft is now in your list.';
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
    report: async (d) => {
        const id = crypto.randomUUID();
        const photo = d.photo && d.photo.size ? await uploadPhoto(d.photo, 'squawk-photos', id) : null;
        await rpc('mech_report_squawk', { p_aircraft: plane.id, p_squawk: { id, title: d.title, details: d.details, severity: d.severity, photo_path: photo } });
        // Owners get a push for a grounded aircraft, as they do from the app.
        if (d.severity === 'grounded') sb.functions.invoke('notify-squawk', { body: { squawk_id: id } }).catch(() => {});
        return 'Reported. The owner can see it now.';
    },
    done: async (d, f) => {
        const photo = d.photo && d.photo.size ? await uploadPhoto(d.photo) : null;
        await rpc('mech_mark_done', { p_aircraft: plane.id, p_kind: f.dataset.kind, p_id: f.dataset.id, p_note: d.note, p_photo: photo });
        return 'Signed. The owner can see it now.';
    },
    serial: async (d, f) => { await rpc('ad_set_component', { p_aircraft: plane.id, p_kind: f.dataset.kind, p_serial: d.serial }); return 'Sent to the owner.'; },
    leave: async (d, f) => { await rpc('mech_remove', { p_aircraft: f.dataset.id, p_user: session.user.id }); plane = null; await reloadHome(); window.location.hash = '#/home'; return 'You no longer have access.'; },
};

document.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-a]');
    if (!b || b.disabled) return;
    b.disabled = true;
    try { if (await CLICKS[b.dataset.a](b.dataset.v, b) !== false) draw(); } catch (e) { toast(e.message); }
    b.disabled = false;
});
document.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.name === 'swap') signForm(t.value, true);
    if (['cover', 'from', 'to'].includes(t.id)) { ui[t.id] = t.value; if (t.id === 'cover' && !ui.to) ui.to = today(); draw(); }
});
document.addEventListener('toggle', (ev) => { const k = ev.target.dataset?.fold; if (k) (ui.open ??= {})[k] = ev.target.open; }, true);
document.addEventListener('input', (ev) => {
    if (ev.target.id !== 'find') return;
    const at = ev.target.selectionStart;
    ui.find = ev.target.value;
    draw();
    $('find').focus(); $('find').setSelectionRange(at, at);
});
document.addEventListener('click', (ev) => { const c = document.querySelector('.craft[open]'); if (c && !c.contains(ev.target)) c.open = false; });
document.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.target, btn = f.querySelector('button:not([type])'), err = f.querySelector('.err');
    if (btn.disabled) return;           // never sign twice on a double tap
    btn.disabled = true; err.hidden = true;
    const fromPlane = plane;
    try {
        const message = await FORMS[f.dataset.f](Object.fromEntries(new FormData(f)), f);
        if (message === null) { btn.disabled = false; return; }   // the chat stays open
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
    if (session) await reloadHome();
    if (token) invite = { token, info: await rpc('mech_invite_preview', { p_token: token }) };
    await show();
}
// A second invite link opened in the same tab only changes the part after #.
window.addEventListener('hashchange', () => {
    if (window.location.hash.includes('invite=')) { plane = null; boot(); return; }
    ui.ad = null;
    ui.filter = section() === 'ads' ? ui.filter : 'todo';
    show(true).catch((e) => toast(e.message));
});
// The owner may have changed the switches while this tab was in the background.
document.addEventListener('visibilitychange', async () => {
    if (document.hidden || !session || !plane || $('dlg').open || document.activeElement?.id === 'find') return;
    const before = JSON.stringify(home);
    try { await reloadHome(); if (JSON.stringify(home) !== before) { if (plane) { const id = plane.id; plane = null; remember(id); await reloadHome(); } await show(); } } catch (e) { /* stays as it was */ }
});
$('ask').innerHTML = icon('ask');
const boot = () => start().catch((e) => {
    $('app').innerHTML = `<div class="card door"><h1>Venturi could not load</h1><p>${E(e.message)}</p><div class="btns"><button class="b p" onclick="location.reload()">Try again</button></div></div>`;
});
boot();
