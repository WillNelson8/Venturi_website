/*
 * Venturi Premium — upgrade flow.
 *
 * Drives premium.html: the Monthly/Annual toggle, the four auth/subscription
 * states (signed out, signed-in free, signed-in premium, dormant), Stripe
 * Checkout, and the Stripe billing portal.
 *
 * While BILLING_ENABLED is false the page shows a "coming soon" state and the
 * Upgrade button is inert. Flip BILLING_ENABLED to true here AND set the
 * matching BILLING_ENABLED=true secret on the edge functions to go live.
 * See supabase/functions/_BILLING.md in the app repo.
 *
 * Reuses the same Supabase project + auth as forum.js / the iOS app, so the
 * signed-in user's account carries straight through to Stripe Checkout.
 */

const BILLING_ENABLED = true;  // live (function secret BILLING_ENABLED=true set 2026-06-12)

const SUPABASE_URL = 'https://crkeiitgmglbcbbyncme.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_Vh1Afm2RFFeK8vM0itPF-A_tyYaR81E';
const CHECKOUT_FN = SUPABASE_URL + '/functions/v1/create-checkout-session';
const PORTAL_FN = SUPABASE_URL + '/functions/v1/create-portal-session';

// Pricing copy (display only — the real charge comes from the Stripe Price ids
// configured on the edge function). Keep these in sync with Stripe.
const PLANS = {
    monthly: { amount: '$24.99', per: '/mo', sub: 'For owners. 30 days free.', cap: 'Billed monthly. Cancel anytime.', save: false },
    annual:  { amount: '$250', per: '/yr', sub: 'About $20.83/mo. 30 days free.', cap: 'Billed once a year. Cancel anytime.', save: true },
};
// Student plan (display only; Stripe products set the real price).
const STUDENT_PLANS = {
    monthly: { amount: '$9.99', per: '/mo', sub: 'For student pilots. 14 days free.' },
    annual:  { amount: '$99.99', per: '/yr', sub: 'About $8.33/mo. 14 days free.' },
};

// Partner pages (/cpa/, /clubs/) declare <body data-partner="cpa">. They show
// member pricing and send { partner } to create-checkout-session, which pre-applies
// the partner's Stripe promotion code server side. Display only, like PLANS: the
// real discount is the partner's coupon in Stripe (10%, forever).
const MEMBER_10_PLANS = {
    monthly: { amount: '$22.49', was: '$24.99', per: '/mo', sub: 'Billed monthly after your 30-day free trial.', cap: 'Billed monthly. Cancel anytime.', save: false },
    annual:  { amount: '$225', was: '$250', per: '/yr', sub: 'Billed yearly after your 30-day free trial.', cap: "That's $18.75/mo, billed once a year. Save ~$45.", save: true },
};
const PARTNER_PLANS = {
    cpa: MEMBER_10_PLANS,
    clubs: MEMBER_10_PLANS,
};
const PARTNER = (document.body && Object.prototype.hasOwnProperty.call(PARTNER_PLANS, document.body.dataset.partner))
    ? document.body.dataset.partner : null;
const ACTIVE_PLANS = PARTNER ? PARTNER_PLANS[PARTNER] : PLANS;
// Root-absolute so it also works from /cpa/ and /clubs/.
const LOGIN_URL = '/login.html?next=' + (PARTNER || 'premium');

// Flying clubs share /clubs/ and one discount. Each club is sent the same link
// with ?club=<name>, which checkout stores on the Stripe subscription so we can
// see which club a signup came from. The name is remembered for 30 days because
// signing up leaves this page (login, then the confirmation email) and comes
// back to /clubs/ without the query. Attribution only: it never changes the
// price, and the server normalizes it again (partner.ts normalizeClub).
const CLUB_KEY = 'venturi_club';
const CLUB_TTL_MS = 30 * 24 * 60 * 60 * 1000;
function normalizeClub(raw) {
    if (typeof raw !== 'string') return null;
    const club = raw.toLowerCase().trim()
        .replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-')
        .slice(0, 48).replace(/^-+|-+$/g, '');
    return club || null;
}
function clubTag() {
    if (PARTNER !== 'clubs') return null;
    let club = normalizeClub(new URLSearchParams(window.location.search).get('club'));
    try {
        if (club) {
            localStorage.setItem(CLUB_KEY, JSON.stringify({ c: club, t: Date.now() }));
        } else {
            const saved = JSON.parse(localStorage.getItem(CLUB_KEY) || 'null');
            if (saved && Date.now() - saved.t < CLUB_TTL_MS) club = normalizeClub(saved.c);
        }
    } catch (e) { /* storage blocked: use the URL only */ }
    return club;
}
const CLUB = clubTag();

function checkoutBody() {
    if (!PARTNER) return { plan: selectedPlan };
    return CLUB ? { plan: selectedPlan, partner: PARTNER, club: CLUB } : { plan: selectedPlan, partner: PARTNER };
}

let selectedPlan = 'monthly';

let sb = null;
async function client() {
    if (sb) return sb;
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    return sb;
}

function setMsg(text, type) {
    const m = document.getElementById('billingMsg');
    if (!m) return;
    m.textContent = text;
    m.className = 'form-msg ' + (type || '');
}

function renderPrice() {
    const p = ACTIVE_PLANS[selectedPlan];
    const was = document.getElementById('premiumWas');
    if (was) { was.textContent = p.was || ''; was.style.display = p.was ? 'inline' : 'none'; }
    const amt = document.getElementById('premiumPrice');
    const per = document.getElementById('premiumPer');
    const sub = document.getElementById('premiumSub');
    const save = document.getElementById('savePill');
    const cap = document.getElementById('toggleCap');
    if (amt) amt.textContent = p.amount;
    if (per) per.textContent = p.per;
    if (sub) sub.textContent = p.sub;
    if (cap) cap.textContent = p.cap;
    if (save) save.style.display = p.save ? 'inline-block' : 'none';
    const st = STUDENT_PLANS[selectedPlan];
    const sAmt = document.getElementById('studentPrice');
    const sPer = document.getElementById('studentPer');
    const sSub = document.getElementById('studentSub');
    if (sAmt) sAmt.textContent = st.amount;
    if (sPer) sPer.textContent = st.per;
    if (sSub) sSub.textContent = st.sub;
}

function wireToggle() {
    const m = document.getElementById('tabMonthly');
    const a = document.getElementById('tabAnnual');
    if (!m || !a) return;
    function pick(plan) {
        selectedPlan = plan;
        m.classList.toggle('active', plan === 'monthly');
        a.classList.toggle('active', plan === 'annual');
        m.setAttribute('aria-selected', plan === 'monthly');
        a.setAttribute('aria-selected', plan === 'annual');
        renderPrice();
    }
    m.addEventListener('click', () => pick('monthly'));
    a.addEventListener('click', () => pick('annual'));
}

function wireFaq() {
    document.querySelectorAll('.faq-item .faq-q').forEach((q) => {
        q.addEventListener('click', () => q.closest('.faq-item').classList.toggle('open'));
    });
}

function showPremiumState(profile) {
    const btn = document.getElementById('upgradeBtn');
    const active = document.getElementById('premiumActive');
    const coming = document.getElementById('comingSoon');
    if (btn) btn.style.display = 'none';
    if (coming) coming.style.display = 'none';
    if (active) active.style.display = 'block';

    const line = document.getElementById('renewalLine');
    // App Store subscribers manage billing in iOS; the Stripe portal has no record of them.
    if (profile?.subscription_provider === 'apple') {
        const manage = document.getElementById('manageBtn');
        if (manage) manage.style.display = 'none';
        if (line) line.textContent = PARTNER
            ? 'Your Premium is billed through the App Store. To switch to member pricing, cancel it in iPhone Settings, then come back here when it ends.'
            : 'Your Premium is billed through the App Store. Manage it in iPhone Settings.';
        return;
    }
    if (line) {
        const end = profile?.subscription_current_period_end;
        if (end) {
            const d = new Date(end);
            const nice = d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
            const canceling = profile?.subscription_status === 'canceled';
            line.textContent = canceling
                ? 'Premium is active until ' + nice + '. It will not renew.'
                : 'Renews ' + nice + '.';
        } else {
            line.textContent = 'Your subscription is active.';
        }
    }
}

async function openPortal(token) {
    const btn = document.getElementById('manageBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Opening...'; }
    try {
        const res = await fetch(PORTAL_FN, {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + token, 'apikey': SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
        });
        const out = await res.json();
        if (res.ok && out.url) { window.location.href = out.url; return; }
        setMsg('Could not open the billing portal. Please email support@venturimx.co.', 'error');
    } catch (e) {
        console.error('portal error:', e);
        setMsg('Something went wrong. Please try again shortly.', 'error');
    }
    if (btn) { btn.disabled = false; btn.textContent = 'Manage billing'; }
}

async function startCheckout(c) {
    const btn = document.getElementById('upgradeBtn');
    const { data: { session: s } } = await c.auth.getSession();
    if (!s) { window.location.href = LOGIN_URL; return; }

    if (btn) btn.disabled = true;
    setMsg('Redirecting to secure checkout...', 'info');
    try {
        const res = await fetch(CHECKOUT_FN, {
            method: 'POST',
            headers: {
                'Authorization': 'Bearer ' + s.access_token,
                'apikey': SUPABASE_ANON_KEY,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(checkoutBody()),
        });
        const out = await res.json();
        if (res.ok && out.url) {
            window.location.href = out.url;
        } else if (out.error === 'already_premium') {
            setMsg('You already have Premium. Thank you.', 'success');
            if (btn) btn.disabled = false;
        } else if (out.error === 'already_student') {
            setMsg('You have the Student plan. To move to Premium, email support@venturimx.co and we will switch it for you.', 'info');
            if (btn) btn.disabled = false;
        } else {
            setMsg('Could not start checkout. Please try again, or email support@venturimx.co.', 'error');
            if (btn) btn.disabled = false;
        }
    } catch (e) {
        console.error('checkout error:', e);
        setMsg('Something went wrong. Please try again shortly.', 'error');
        if (btn) btn.disabled = false;
    }
}

// Student plan: its own buttons, sent as plan student_monthly / student_annual.
// The 14-day trial and the price come from the server and Stripe.
function setStudentMsg(text, type) {
    const m = document.getElementById('studentMsg');
    if (!m) return;
    m.textContent = text;
    m.className = 'form-msg ' + (type || '');
}

function studentButtons() {
    return ['studentBtn'].map((id) => document.getElementById(id)).filter(Boolean);
}

async function startStudentCheckout(c, plan) {
    const { data: { session: s } } = await c.auth.getSession();
    if (!s) { window.location.href = '/login.html?next=premium'; return; }
    studentButtons().forEach((b) => { b.disabled = true; });
    setStudentMsg('Redirecting to secure checkout...', 'info');
    try {
        const res = await fetch(CHECKOUT_FN, {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + s.access_token, 'apikey': SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
            body: JSON.stringify({ plan }),
        });
        const out = await res.json();
        if (res.ok && out.url) { window.location.href = out.url; return; }
        if (out.error === 'already_premium') setStudentMsg('You have Premium, which already includes everything in Student.', 'success');
        else if (out.error === 'already_student') setStudentMsg('You already have the Student plan. Thank you.', 'success');
        else setStudentMsg('Could not start checkout. Please try again, or email support@venturimx.co.', 'error');
    } catch (e) {
        console.error('student checkout error:', e);
        setStudentMsg('Something went wrong. Please try again shortly.', 'error');
    }
    studentButtons().forEach((b) => { b.disabled = false; });
}

function wireStudent(c, profile) {
    const card = document.getElementById('studentCard');
    if (!card) return;
    // Partner pages sell discounted Premium only.
    if (PARTNER) { card.style.display = 'none'; return; }
    const paid = profile && profile.subscription_provider !== 'promo';
    if (paid && (profile.subscription_tier === 'premium' || profile.subscription_tier === 'student')) {
        studentButtons().forEach((b) => { b.style.display = 'none'; });
        const note = document.getElementById('studentNote');
        if (note) note.textContent = profile.subscription_tier === 'student'
            ? (profile.subscription_provider === 'apple'
                ? 'You have the Student plan, billed through the App Store. Manage it in iPhone Settings.'
                : 'You have the Student plan. Manage it from Premium, or email support@venturimx.co.')
            : 'You have Premium, which already includes everything in Student.';
        return;
    }
    const [b] = studentButtons();
    if (b) b.addEventListener('click', () => startStudentCheckout(c, selectedPlan === 'annual' ? 'student_annual' : 'student_monthly'));
}

(async function () {
    const btn = document.getElementById('upgradeBtn');
    const comingSoon = document.getElementById('comingSoon');

    wireToggle();
    wireFaq();
    renderPrice();

    const c = await client();
    const { data: { session } } = await c.auth.getSession();

    // Nav auth chip (mirrors forum.js so the header matches the rest of the site)
    const slot = document.getElementById('navAuthSlot');
    if (slot) {
        slot.textContent = '';
        const li = document.createElement('li');
        const a = document.createElement('a');
        if (session) {
            a.className = 'nav-user';
            const name = (session.user.user_metadata?.pilot_name || '').trim()
                || (session.user.email || '').split('@')[0] || 'Pilot';
            const dot = document.createElement('span'); dot.className = 'udot';
            a.appendChild(dot); a.appendChild(document.createTextNode(name));
            a.href = '/forum.html';
        } else {
            // Plain link, not nav-cta: the Download button is the nav's only CTA.
            a.className = 'nav-login'; a.textContent = 'Log In'; a.href = LOGIN_URL;
        }
        li.appendChild(a); slot.appendChild(li);
    }

    // Quiet notice when the user backs out of Stripe Checkout.
    if (new URLSearchParams(window.location.search).get('canceled') === '1') {
        setMsg('Checkout canceled. You have not been charged.', 'info');
    }

    // DORMANT path: show coming-soon, keep the button inert.
    if (!BILLING_ENABLED) {
        studentButtons().forEach((b) => { b.disabled = true; });
        if (comingSoon) comingSoon.style.display = 'block';
        if (btn) { btn.textContent = 'Coming Soon'; btn.disabled = true; }
        return;
    }

    // Signed out: route to login, come back to premium after.
    if (!session) {
        wireStudent(c, null);
        if (btn) {
            btn.textContent = PARTNER ? 'Sign in to claim member price' : 'Start free trial';
            btn.addEventListener('click', () => { window.location.href = LOGIN_URL; });
        }
        return;
    }

    // Signed in: check current entitlement.
    const { data: profile } = await c
        .from('profiles')
        .select('subscription_tier, subscription_status, subscription_current_period_end, subscription_provider')
        .eq('id', session.user.id)
        .single();

    // A server-granted promo trial (every new signup) is Premium but unpaid, and
    // the owner's rule is that promo users may buy during the trial, so they get
    // the checkout button rather than the "You are Premium" state.
    const onPromoTrial = profile?.subscription_tier === 'premium' && profile?.subscription_provider === 'promo';
    wireStudent(c, profile);
    if (onPromoTrial) {
        const end = profile?.subscription_current_period_end;
        const nice = end ? new Date(end).toLocaleDateString(undefined, { month: 'long', day: 'numeric' }) : null;
        setMsg((nice ? 'Your free trial runs until ' + nice + '.' : 'Your free trial is active.')
            + ' Subscribe now to keep Premium when it ends.', 'info');
    }

    // Student on Stripe: the billing portal manages it (cancel, card, invoices).
    if (profile?.subscription_tier === 'student' && profile?.subscription_provider === 'stripe') {
        const manage = document.getElementById('manageBtn');
        const active = document.getElementById('premiumActive');
        if (manage && active) {
            active.style.display = 'block';
            active.querySelector('h3').textContent = 'You are on Student';
            const line = document.getElementById('renewalLine');
            if (line) line.textContent = 'Upgrade to Premium any time by emailing support@venturimx.co.';
            if (btn) btn.style.display = 'none';
            manage.addEventListener('click', () => openPortal(session.access_token));
        }
        return;
    }

    if (profile?.subscription_tier === 'premium' && !onPromoTrial) {
        showPremiumState(profile);
        const manage = document.getElementById('manageBtn');
        if (manage) manage.addEventListener('click', () => openPortal(session.access_token));
        return;
    }

    // Signed in, free: live upgrade path.
    if (btn) btn.addEventListener('click', () => startCheckout(c));
})();
