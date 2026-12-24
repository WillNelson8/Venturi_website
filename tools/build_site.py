#!/usr/bin/env python3
"""Writes the /learn pages and the shared footer into every page.

    python3 tools/build_site.py

Edit LESSONS or FOOTER here, never the generated pages in learn/. To add a video
to a lesson: put its YouTube id in video.js, then set "video" to that name here.
"""
import glob, html, json, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(ROOT)
APP = "https://apps.apple.com/us/app/venturi-mx/id6775712250"
SITE = "https://www.venturimx.co"

# Optional search fields on a lesson: h1, seo (page title), desc, uploaded, length (ISO 8601),
# transcript (paragraphs) and faq (question, answer pairs). Check every answer against the app.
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
   why="See what needs attention before you drive to the airport.", video="fly", poster="fly-poster",
   h1="Pre-flight checklist and METAR in one place", seo="Pre-Flight Checklist and METAR in One App | Venturi",
   desc="Keep an editable pre-flight checklist for your airplane and pull up the METAR on the same screen. Watch the 35-second video and follow the steps.",
   uploaded="2026-12-24T11:05:53-08:00", length="PT35S",
   transcript=["Before I head out and fly, I like to have two things pulled up: my checklist and the weather. In Venturi, both are available in the Fly tab.",
               "Here's the checklist for this airplane. I can edit it once, and the next time I fly it's already set up just the way I like to use it. Right here I can pull up the METAR to see what's being reported at the airport.",
               "Once I've finished my pre-flight and I'm ready to log the trip, I tap Start flight. I can go from getting organized to logging the flight on the same tab."],
   faq=[("Can I edit the pre-flight checklist for my airplane?", "Yes. Change the items to match your airplane and how you fly. The list is saved with the aircraft and shared with your co-owners, while your checkmarks stay on your own device."),
        ("Where does the METAR come from?", "Venturi reads it from aviationweather.gov, the National Weather Service's aviation site. Enter a departure and a destination airport, then tap a card to read the full METAR."),
        ("Does this replace a full weather briefing or the airplane's handbook?", "No. The Fly tab shows the METAR, not a complete briefing with forecasts and NOTAMs. Use your aircraft's approved checklist and get a full briefing before you go."),
        ("Is the checklist free?", "The checklist and weather are part of Premium. The aircraft's owner pays, and co-owners get them on that aircraft at no cost.")],
   shot="fly", alt="Pre-flight screen with airworthiness status and checklist",
   steps=["Open <strong>Fly</strong>. The top of the screen shows whether anything is open on the aircraft.",
          "Tap <strong>View checklist</strong> and work through each category.",
          "Add your own items with <strong>Add item</strong>. Your co-owners see the same list, and your checkmarks stay on your device.",
          "Read the <strong>weather briefing</strong> and any upcoming maintenance."],
   tip="Venturi helps you stay organized. The pilot in command still decides whether the aircraft is safe to fly."),
  dict(slug="log-a-flight", title="Log a flight", line="Route, meter times and fuel in one form.",
   why="Accurate hours keep your maintenance due dates and cost splits right.", video="logbook", poster="logbook-poster",
   h1="How to keep a digital aircraft logbook", seo="Digital Aircraft Logbook With ForeFlight Import | Venturi",
   desc="Keep your airplane's flight history in a digital logbook: import flights from ForeFlight, log Hobbs and Tach time, search, and export to CSV or PDF.",
   uploaded="2026-12-24T11:07:32-08:00", length="PT50S",
   transcript=["Whether you're at your hangar or back home, you can pull up your airplane's flight history right from your device. Already logging flights in ForeFlight? Import them into Venturi so the time you've already logged comes with you.",
               "To log a new flight, enter the details and tap save. It'll show up right here in your airplane's history. Tap the Flights tab to view any past flights in either the table or calendar view.",
               "For a bigger picture on how you've been using your airplane, tap Analyze. It brings all your flight data together so you can see your activity over time.",
               "Looking for a particular flight? Search for it by airport or by pilot. And finally, you can export all your flying data with one tap."],
   faq=[("How do I import my ForeFlight logbook?", "Export your logbook from ForeFlight as a CSV file, then choose Import CSV in Venturi's Logbook. Each flight goes to the aircraft with the matching tail number. Flights on tail numbers you have not added are skipped."),
        ("Will importing the same file twice create duplicates?", "No. Importing a file again fills in missing details on flights you already have."),
        ("Can I export my flights?", "Yes, as a CSV file for a spreadsheet or as a PDF. Export and import are part of Premium. Logging flights is free."),
        ("Does it replace my aircraft's maintenance logbooks?", "No. This is a record of the airplane's flights and hours. Keep the airframe, engine and propeller logbooks your mechanic signs.")],
   shot="logbook", alt="Logbook with total time and a recent flight",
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
   why="Everyone sees the same numbers, so nobody has to chase anybody.", video="costs", poster="costs-poster",
   h1="How to split airplane costs with co-owners", seo="How to Split Airplane Costs With Co-Owners | Venturi",
   desc="See how aircraft partners split shared maintenance costs, who owes whom, and how to settle up. A 30-second video, simple steps and common questions.",
   uploaded="2026-12-24T11:04:39-08:00", length="PT30S",
   transcript=["Every aircraft partnership has sent some version of this text. In Venturi, open the Costs and split tab and see who owes what. For example, George owes $355.82.",
               "And just like that, settle up without having to dig through couch cushions and car seats for old receipts."],
   faq=[("How do co-owners usually split airplane costs?", "Many partnerships share fixed costs such as hangar, insurance and the annual evenly or by ownership share, and have each pilot pay for the hours they fly. Whatever you choose, put it in your partnership agreement."),
        ("How does Venturi work out who owes what?", "It adds up the maintenance items that have a cost and a Paid by name, then divides the total evenly among the people named on those items. Anyone who paid more than an even share is owed the difference."),
        ("Is fuel part of the balances?", "Not today. Fuel you log counts toward your fuel total and cost per hour, but the who-owes-whom balances use maintenance costs only."),
        ("Does Settle up send money?", "No. Pay each other however you like, then use Settle up to record it. The balances go back to zero and the payments stay in History.")],
   shot="costs", alt="Costs and split screen with balances for four pilots",
   steps=["Open a shared <strong>maintenance</strong> item and enter what it cost.",
          "Fill in <strong>Paid by</strong> and <strong>Split with</strong> so Venturi knows who is sharing.",
          "Open <strong>Costs and split</strong> to see each person's balance.",
          "Use <strong>Settle up</strong> once everyone has paid. The payments move to History."],
   tip="Hangar, insurance and loan payments are not tracked.",
   link=' To split those too, along with fuel, use the free <a href="/airplane-cost-calculator/">cost split calculator</a>.'),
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
          <li><a href="/airplane-cost-calculator/">Cost split calculator</a></li>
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

VIDEO_IDS = dict(re.findall(r"^\s+(\w+): '([\w-]{11})'", open("video.js").read(), flags=re.M))

def video_ld(l):
    """Tells search engines about the video; the player itself only loads on a click."""
    if not l.get("uploaded"): return ""
    i = VIDEO_IDS[l["video"]]
    d = {"@context": "https://schema.org", "@type": "VideoObject", "name": l["h1"], "description": l["desc"],
         "thumbnailUrl": [f"{SITE}/assets/learn/{l['poster']}.webp", f"https://i.ytimg.com/vi/{i}/hqdefault.jpg"],
         "uploadDate": l["uploaded"], "duration": l["length"], "embedUrl": f"https://www.youtube.com/embed/{i}",
         "transcript": " ".join(l["transcript"])}
    return '<script type="application/ld+json">' + json.dumps(d).replace("<", "\\u003c") + "</script>\n"

def more(l):
    out = ""
    if l.get("faq"): out += "\n          <h2>Common questions</h2>" + "".join(f"\n          <h3>{e(q)}</h3>\n          <p>{e(a)}</p>" for q, a in l["faq"])
    if l.get("transcript"): out += "\n          <h2>Video transcript</h2>" + "".join(f"\n          <p>{e(t)}</p>" for t in l["transcript"])
    return out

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
{extra}<!-- Vercel Web Analytics -->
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
    <p class="learn-end">Working out a partnership? Try the free <a href="/airplane-cost-calculator/">airplane cost split calculator</a>.<br>Still stuck? Ask Venturi inside the app, or <a href="mailto:support@venturimx.co">email us</a>.</p>''')

for i, (g, l) in enumerate(ALL):
    prev = ALL[i-1][1] if i else None
    nxt = ALL[i+1][1] if i + 1 < len(ALL) else None
    media = vid(l) if l.get("video") else f'<img class="shot" src="/assets/learn/{l["shot"]}.webp" alt="{e(l["alt"])}" width="1200" height="908">'
    page(f"learn/{l['slug']}/index.html", l.get("seo", f"{l['title']} - Learn Venturi"), l.get("desc", f"{l['line']} {l['why']}"), f'''
    <div class="learn-layout">
      <details class="learn-menu"><summary>All lessons</summary>{side(l["slug"])}</details>
      <aside aria-label="Lessons">{side(l["slug"])}</aside>
      <article class="lesson">
        <p class="crumb"><a href="/learn/">Learn</a> / {e(g)}</p>
        <h1>{e(l.get("h1", l["title"]))}</h1>
        <p class="why">{e(l["why"])}</p>
        {media}
        <div class="lesson-body">
          <h2>Step by step</h2>
          <ol class="steps">{"".join(f"<li><span>{s}</span></li>" for s in l["steps"])}</ol>
          <h2>Good to know</h2>
          <p>{e(l["tip"])}{l.get("link", "")}</p>{more(l)}
        </div>
        <div class="next">{f'<a class="prev" href="/learn/{prev["slug"]}/">Back: {e(prev["title"])}</a>' if prev else '<span></span>'}{f'<a class="btn-blue" href="/learn/{nxt["slug"]}/">Next: {e(nxt["title"])}</a>' if nxt else f'<a class="btn-blue" href="{APP}">Get the app</a>'}</div>
      </article>
    </div>''', video_ld(l))

CALC_FAQ = [
    ("What airplane costs should co-owners split?", "Usually hangar or tiedown, insurance, the annual inspection, maintenance and any loan. Fuel is often paid by whoever flew, but if you share it, add it here like any other cost."),
    ("What is a fair way to split airplane costs?", "Many partnerships share fixed costs evenly or by ownership, and have each partner pay for the hours they fly. This calculator splits everything evenly, so leave out anything you handle another way."),
    ("What if one partner flies more than the others?", "Split the fixed costs here, then have each pilot pay for their own fuel and an hourly amount toward maintenance. Put the rule in your partnership agreement."),
    ("Are my numbers saved?", "No. The math runs in your browser, and what you type is not stored or sent to Venturi."),
]
calc_desc = "Free calculator for aircraft partnerships. Add what each co-owner paid for fuel, hangar, insurance or maintenance and see who owes whom."
calc_ld = json.dumps({"@context": "https://schema.org", "@type": "WebApplication", "name": "Airplane cost split calculator",
    "url": SITE + "/airplane-cost-calculator/", "description": calc_desc, "applicationCategory": "FinanceApplication",
    "operatingSystem": "Any", "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"}})
page("airplane-cost-calculator/index.html", "Airplane Cost Split Calculator for Co-Owners | Venturi", calc_desc,
     open("tools/calculator.html").read().replace("{APP}", APP).replace("{FAQ}", "\n      ".join(f"<h3>{e(q)}</h3>\n      <p>{e(a)}</p>" for q, a in CALC_FAQ)),
     '<link rel="stylesheet" href="/airplane-cost-calculator/calc.css">\n<script src="/airplane-cost-calculator/calc.js" defer></script>\n'
     f'<script type="application/ld+json">{calc_ld}</script>\n')

for f in glob.glob("*.html") + ["clubs/index.html", "cpa/index.html", "partners/index.html"]:
    s = open(f).read(); n, k = re.subn(r"<footer>.*?</footer>", lambda m: FOOTER, s, flags=re.S)
    assert k == 1, (f, k)
    if n != s: open(f, "w").write(n)

pages = ["", "premium.html", "support.html", "airplane-cost-calculator/", "learn/"] + [f"learn/{l['slug']}/" for _, l in ALL] + ["privacy.html", "terms.html"]
open("sitemap.xml", "w").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"  <url><loc>{SITE}/{p}</loc></url>\n" for p in pages) + "</urlset>\n")
print(len(ALL), "lessons written")
