#!/usr/bin/env python3
"""Writes the /learn pages and the shared footer into every page.

    python3 tools/build_site.py

Edit LESSONS or FOOTER here, never the generated pages in learn/. To add a video
to a lesson: put its YouTube id in video.js, then set "video" to that name here.
"""
import glob, html, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(ROOT)
APP = "https://apps.apple.com/us/app/venturi-mx/id6775712250"
SITE = "https://www.venturimx.co"

# (group, blurb, [lessons]); steps use the button names shown in the app.
GROUPS = [
 ("Start here", "Set up your aircraft and bring in the people you share it with.", [
  dict(slug="getting-started", title="Getting started", line="Create your account and add your aircraft by tail number.",
   why="One minute from download to seeing your airplane on the home screen.", video="overview", poster="overview-poster",
   steps=["<strong>Create an account</strong> with your email address and a password.",
          "<strong>Enter your tail number.</strong> Venturi looks it up in the FAA registry.",
          "<strong>Check the details</strong> and add the aircraft to your account.",
          "<strong>Look around the home page.</strong> It shows your hours, last annual, operating costs and what is coming due.",
          "<strong>Use the menu</strong> to log a flight, add fuel, track maintenance and see your costs."],
   tip="You can look around first. Tap Explore a demo without an account on the sign-in screen."),
  dict(slug="add-co-owners", title="Add your co-owners", line="Invite partners by email. They join free.",
   why="Everyone works from the same records, and nobody shares a password.", shot="coowners", alt="Co-owners screen with ownership shares and balances",
   steps=["Open <strong>Co-owners</strong> and tap <strong>Invite a co-owner</strong>.",
          "Pick the aircraft and enter your co-owner's email, then tap <strong>Send Invite</strong>.",
          "They create their own account and use the code from the invite to join the aircraft.",
          "Tap <strong>Edit ownership</strong> to set each person's share."],
   tip="Inviting is part of Premium, and only the owner needs it. Co-owners get every feature on that aircraft at no cost."),
 ]),
 ("Go flying", "Before, during and after each flight.", [
  dict(slug="pre-flight", title="Run your pre-flight", line="Checklist, open items and weather on one screen.",
   why="See what needs attention before you drive to the airport.", video="fly", poster="fly-poster", shot="fly", alt="Pre-flight screen with airworthiness status and checklist",
   steps=["Open <strong>Fly</strong>. The top of the screen shows whether anything is open on the aircraft.",
          "Tap <strong>View checklist</strong> and work through each category.",
          "Add your own items with <strong>Add item</strong>. Your co-owners see the same list, and your checkmarks stay on your device.",
          "Read the <strong>weather briefing</strong> and any upcoming maintenance."],
   tip="Venturi helps you stay organized. The pilot in command still decides whether the aircraft is safe to fly."),
  dict(slug="log-a-flight", title="Log a flight", line="Route, meter times and fuel in one form.",
   why="Accurate hours keep your maintenance due dates and cost splits right.", video="logbook", poster="logbook-poster", shot="logbook", alt="Logbook with total time and a recent flight",
   steps=["Open <strong>Logbook</strong> and tap <strong>Add flight</strong>.",
          "Enter the date, departure and arrival.",
          "Enter your <strong>Hobbs</strong> or <strong>Tach</strong> start and end. Use both, or skip the meter your aircraft does not have.",
          "Add fuel and choose the pilot, then save.",
          "Tap any flight later to view, edit or delete it."],
   tip="Already use ForeFlight? Import your flights from the Logbook. Venturi matches them by tail number."),
  dict(slug="track-fuel", title="Track fuel", line="Scan a receipt and see what you really pay.",
   why="Know your price per gallon and what fuel costs you each hour.", shot="fuel", alt="Fuel screen with total spent, gallons and average price",
   steps=["Open <strong>Fuel</strong> and tap <strong>Add fuel</strong>.",
          "Attach a photo of the receipt and Venturi fills in the gallons and price.",
          "Check the numbers and save.",
          "Use <strong>Destination fuel prices</strong> to compare prices where you plan to land."],
   tip="Fuel you log counts toward your operating costs automatically."),
 ]),
 ("Stay on top of it", "Know what is due before it is due.", [
  dict(slug="maintenance", title="Track maintenance", line="Due dates by calendar or by hours, with reminders.",
   why="Catch items early, while they are still cheap and easy to schedule.", shot="maintenance", alt="Maintenance list with completed items",
   steps=["Open <strong>Maintenance</strong> and tap <strong>Add item</strong>.",
          "Name it and set a due date, due hours, or both. Hours can follow Hobbs or Tach.",
          "When the work is done, mark it complete and fill in the cost.",
          "Tap <strong>Report</strong> for a PDF you can hand to your mechanic."],
   tip="Found a problem on the ramp? Use Report squawk so everyone on the aircraft sees it."),
  dict(slug="airworthiness-directives", title="Keep up with ADs", line="FAA directives matched to your aircraft.",
   why="ADs are mandatory, and a clean record helps when you sell.", shot="ads", alt="Airworthiness directives grouped by to do, complied with and not applicable",
   steps=["Open <strong>Maintenance</strong> and find <strong>Airworthiness directives</strong>.",
          "Tap <strong>See all</strong> to review the directives matched to your aircraft.",
          "Open one to read what it requires and who it covers.",
          "Go through the list with your mechanic and record what was done, or that it does not apply."],
   tip="Venturi never decides whether an AD applies. Your mechanic does, using the full FAA text."),
  dict(slug="stay-current", title="Stay current", line="Medical, flight review, registration and insurance.",
   why="Get reminded before a date passes, not after.", shot="currency", alt="Currency screen with overdue, due soon and on track counts",
   steps=["Open <strong>Currency</strong> and tap <strong>Add reminder</strong>.",
          "Start from a preset, or name your own.",
          "Set the due date, when to be reminded and whether it repeats.",
          "Choose who sees it: just you, or everyone who shares the aircraft."],
   tip="Reminders can arrive by email, push notification or both."),
 ]),
 ("Share the airplane", "Fair costs and no double bookings.", [
  dict(slug="split-costs", title="Split costs", line="See who paid, who owes, and settle up.",
   why="Everyone sees the same numbers, so nobody has to chase anybody.", video="costs", poster="costs-poster", shot="costs", alt="Costs and split screen with balances for four pilots",
   steps=["Log fuel and completed maintenance as you go. Those are the costs Venturi splits.",
          "On a maintenance item, set who paid and who it is split with.",
          "Open <strong>Costs and split</strong> to see each person's balance.",
          "Use <strong>Settle up</strong> once someone has paid. It moves to History."],
   tip="Hangar, insurance and loan payments are not tracked."),
  dict(slug="share-the-calendar", title="Share the calendar", line="Plan trips so everyone knows who has the airplane.",
   why="One shared calendar beats a group text.", shot="calendar", alt="Calendar with a planned three-day trip",
   steps=["Open <strong>Calendar</strong> and tap <strong>Add trip</strong>.",
          "Pick a start date, and a later end date for a multi-day trip.",
          "Add notes if they help, then save. Your co-owners see it on their calendar."],
   tip="Tap a day to see the trips planned for it."),
 ]),
 ("Know your numbers", "Turn your records into answers.", [
  dict(slug="read-your-analytics", title="Read your analytics", line="Cost, fuel and time charts, with a PDF export.",
   why="Know what an hour of flying costs you before the next partner meeting.", shot="analytics", alt="Analytics overview with total hours, fuel cost and hours by pilot",
   steps=["Open <strong>Analytics</strong>. The overview shows total hours, fuel cost and fuel cost per hour.",
          "Switch between the tabs for costs, fuel and time.",
          "Compare hours and fuel by pilot.",
          "Tap <strong>Export PDF</strong> to share a report."],
   tip="The charts fill in from the flights, fuel and maintenance you log."),
 ]),
]
ALL = [(g, l) for g, _, ls in GROUPS for l in ls]
e = html.escape

FOOTER = f'''<footer>
  <div class="container">
    <div class="foot-top">
      <div class="foot-about">
        <a href="/index.html" aria-label="Venturi home"><img src="/assets/venturi-mark.svg" alt="" width="35" height="30"></a>
        <p>Aircraft ownership, organized. For owners, partnerships and flying clubs.</p>
        <a href="{APP}">Get the app</a>
      </div>
      <div>
        <h2>Product</h2>
        <ul>
          <li><a href="/index.html#coowners">Co-owners</a></li>
          <li><a href="/index.html#settleup">Cost splits</a></li>
          <li><a href="/index.html#preflight">Pre-flight</a></li>
          <li><a href="/index.html#maintenance">Maintenance</a></li>
          <li><a href="/index.html#fuel">Fuel</a></li>
          <li><a href="/premium.html">Pricing</a></li>
        </ul>
      </div>
      <div>
        <h2>Learn</h2>
        <ul>
          <li><a href="/learn/">All lessons</a></li>
          <li><a href="/learn/getting-started/">Getting started</a></li>
          <li><a href="/learn/split-costs/">Split costs</a></li>
          <li><a href="/learn/maintenance/">Track maintenance</a></li>
          <li><a href="/learn/airworthiness-directives/">Keep up with ADs</a></li>
        </ul>
      </div>
      <div>
        <h2>Who it's for</h2>
        <ul>
          <li><a href="/index.html#coowners">Partnerships</a></li>
          <li><a href="/index.html#clubs">Flying clubs</a></li>
          <li><a href="/premium.html">Student pilots</a></li>
          <li><a href="/mechanic/">Mechanics</a></li>
        </ul>
      </div>
      <div>
        <h2>Help</h2>
        <ul>
          <li><a href="/support.html">Support</a></li>
          <li><a href="/login.html">Log in</a></li>
          <li><a href="mailto:support@venturimx.co">Email us</a></li>
        </ul>
      </div>
    </div>
    <div class="foot-base">
      <span>&copy; 2026 Venturi Aviation. All rights reserved.</span>
      <span><a href="/privacy.html">Privacy Policy</a> &nbsp; &nbsp; <a href="/terms.html">Terms of Service</a></span>
    </div>
  </div>
</footer>'''

def vid(l):
    return f'''<div class="vid" data-video="{l['video']}"><button type="button" data-title="{e(l['title'])}" aria-label="Play video: {e(l['title'])}"><img src="/assets/learn/{l['poster']}.webp" alt="" width="1280" height="720"><span class="play" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="#fff"><path d="M8 5.2v13.6L19 12z"/></svg></span></button></div>'''

def page(path, title, desc, body, extra=""):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    url = SITE + "/" + os.path.dirname(path) + "/"
    open(path, "w").write(f'''<!DOCTYPE html>
<html lang="en">
<head>
<!-- Generated by tools/build_site.py. Edit the lesson there, then run it again. -->
<!-- Cookie consent + Google Ads tag, same as every other page. -->
<script src="/consent.js"></script>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="description" content="{e(desc)}">
<title>{e(title)}</title>
<link rel="icon" type="image/svg+xml" href="/assets/favicon.svg">
<link rel="icon" type="image/png" sizes="32x32" href="/assets/favicon-32.png">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Venturi">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}/assets/screen-analytics.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700;800&family=Onest:wght@500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/forum.css">
<link rel="stylesheet" href="/learn/learn.css">
<link rel="stylesheet" href="/nav.css">
<script src="/nav.js" defer></script>
<script src="/video.js" defer></script>
<!-- Vercel Web Analytics -->
<script defer src="/_vercel/insights/script.js"></script>
</head>
<body>

<nav>
  <div class="nav-inner">
    <a href="/index.html" class="logo" aria-label="Venturi, back to home"><img src="/assets/venturi-mark.svg" alt="Venturi" width="35" height="30"></a>
    <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="nav-menu" aria-label="Menu"><span></span><span></span><span></span></button>
    <ul class="nav-links" id="nav-menu">
      <li><a href="/index.html#coowners">Co-Owners</a></li>
      <li><a href="/index.html#clubs">Clubs</a></li>
      <li><a class="is-active" href="/learn/">Learn</a></li>
      <li><a href="/premium.html">Pricing</a></li>
      <li><a href="/support.html">Support</a></li>
      <li><a class="nav-login" href="/login.html">Log In</a></li>
      <li><a class="nav-cta" href="{APP}">Download Today</a></li>
    </ul>
  </div>
</nav>

<main>
  <div class="container">
{body}
  </div>
</main>

{FOOTER}
</body>
</html>
''')

def side(cur):
    out = []
    for g, _, ls in GROUPS:
        out.append(f"<h2>{e(g)}</h2><ul>" + "".join(
            f'<li><a href="/learn/{l["slug"]}/"' + (' aria-current="page"' if l["slug"] == cur else "") + f'>{e(l["title"])}</a></li>' for l in ls) + "</ul>")
    return '<div class="learn-side">' + "".join(out) + "</div>"

first = ALL[0][1]
topics = "".join(f'''
    <section class="topic">
      <div><h2>{e(g)}</h2><p>{e(b)}</p></div>
      <ul>{"".join(f"""<li><a href="/learn/{l['slug']}/"><strong>{e(l['title'])}</strong>{'<em>Video</em>' if l.get('video') else ''}<span>{e(l['line'])}</span></a></li>""" for l in ls)}</ul>
    </section>''' for g, b, ls in GROUPS)
page("learn/index.html", "Learn Venturi - Short lessons for aircraft owners",
     "Short lessons on using Venturi: set up your aircraft, log flights, track maintenance and ADs, and split costs with co-owners.", f'''
    <header class="learn-head">
      <h1>Learn Venturi</h1>
      <p>Short lessons, in the order you will need them. Start with the one-minute tour, or go straight to what you want to do.</p>
    </header>
    <div class="start">
      {vid(first)}
      <div>
        <h2>New here? Take the 1&#8209;minute tour.</h2>
        <p>Create your account, add your airplane by tail number and see where everything lives.</p>
        <a class="btn-blue" href="/learn/getting-started/">Start the first lesson</a>
      </div>
    </div>{topics}
    <p class="learn-end">Still stuck? Ask Venturi inside the app, or <a href="mailto:support@venturimx.co">email us</a>.</p>''')

for i, (g, l) in enumerate(ALL):
    prev = ALL[i-1][1] if i else None
    nxt = ALL[i+1][1] if i + 1 < len(ALL) else None
    media = vid(l) if l.get("video") else f'<img class="shot" src="/assets/learn/{l["shot"]}.webp" alt="{e(l["alt"])}" width="1200" height="908">'
    page(f"learn/{l['slug']}/index.html", f"{l['title']} - Learn Venturi", f"{l['line']} {l['why']}", f'''
    <div class="learn-layout">
      <details class="learn-menu"><summary>All lessons</summary>{side(l["slug"])}</details>
      <aside aria-label="Lessons">{side(l["slug"])}</aside>
      <article class="lesson">
        <p class="crumb"><a href="/learn/">Learn</a> / {e(g)}</p>
        <h1>{e(l["title"])}</h1>
        <p class="why">{e(l["why"])}</p>
        {media}
        <div class="lesson-body">
          <h2>Step by step</h2>
          <ol class="steps">{"".join(f"<li><span>{s}</span></li>" for s in l["steps"])}</ol>
          <h2>Good to know</h2>
          <p>{e(l["tip"])}</p>
        </div>
        <div class="next">{f'<a class="prev" href="/learn/{prev["slug"]}/">Back: {e(prev["title"])}</a>' if prev else '<span></span>'}{f'<a class="btn-blue" href="/learn/{nxt["slug"]}/">Next: {e(nxt["title"])}</a>' if nxt else f'<a class="btn-blue" href="{APP}">Get the app</a>'}</div>
      </article>
    </div>''')

for f in glob.glob("*.html") + ["clubs/index.html", "cpa/index.html", "partners/index.html"]:
    s = open(f).read(); n, k = re.subn(r"<footer>.*?</footer>", lambda m: FOOTER, s, flags=re.S)
    assert k == 1, (f, k)
    if n != s: open(f, "w").write(n)

pages = ["", "premium.html", "support.html", "learn/"] + [f"learn/{l['slug']}/" for _, l in ALL] + ["privacy.html", "terms.html"]
open("sitemap.xml", "w").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"  <url><loc>{SITE}/{p}</loc></url>\n" for p in pages) + "</urlset>\n")
print(len(ALL), "lessons written")
