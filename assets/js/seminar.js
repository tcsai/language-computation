// Lists the talks in schedule.md: upcoming talks first (soonest first), then
// past talks (most recent first). A talk counts as upcoming until its end time
// in Amsterdam (start + 1 hour if only a start time is given, the end of the
// day if no time is given), whatever the visitor's time zone.
// Each talk has a fixed address, seminar.html#<date>-<speaker> (for example
// #2026-10-08-hosein-mohebbi), which .github/scripts/seminar_ics.py also
// builds for the calendar: keep the two in step.
(function () {
  // Button that copies the calendar address; without JavaScript it stays
  // hidden and the address can be copied from the field by hand.
  var url = document.querySelector(".calendar-url"), copy = document.querySelector(".calendar-copy");
  if (url) url.addEventListener("focus", function () { url.select(); });
  if (url && copy && navigator.clipboard) {
    copy.hidden = false;
    copy.addEventListener("click", function () {
      navigator.clipboard.writeText(url.value).then(function () {
        copy.textContent = "Copied";
        setTimeout(function () { copy.textContent = "Copy address"; }, 2000);
      }, function () { url.focus(); url.select(); });
    });
  }

  var box = document.getElementById("seminar-talks");
  if (!box) return;

  var FIELD = /^(Date|Time|Room|Speaker|Title|Abstract):[ \t]*(.*)$/i;
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // Each talk starts at a "Date:" line; anything before the first one is
  // ignored. Lines that do not start a field continue the previous field.
  function parse(text) {
    var talks = [], talk = null, key = null;
    text.split(/\r?\n/).forEach(function (line) {
      var m = line.match(FIELD);
      if (m) {
        key = m[1].toLowerCase();
        if (key === "date") talks.push(talk = {});
        if (talk) talk[key] = m[2];
      } else if (talk && key) {
        talk[key] += "\n" + line;
      }
    });
    return talks;
  }

  // YYYY-MM-DD, or D-M-YYYY as a fallback. Returns a local Date or null.
  function parseDate(s) {
    var m = s.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/), y, mo, d;
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = s.trim().match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{4})$/))) { y = +m[3]; mo = +m[2]; d = +m[1]; }
    else return null;
    var date = new Date(y, mo - 1, d);
    return date.getMonth() === mo - 1 && date.getDate() === d ? date : null;
  }

  function oneLine(s) {
    return (s || "").replace(/\s+/g, " ").trim();
  }

  function paragraphs(s) {
    return (s || "").trim().split(/\n\s*\n/).map(oneLine).filter(Boolean);
  }

  // Letters that lose their accent but have no plain form in Unicode.
  var LETTERS = { "ł": "l", "ø": "o", "đ": "d", "ð": "d", "þ": "th", "æ": "ae", "œ": "oe", "ß": "ss", "ı": "i" };

  function slug(s) {
    return oneLine(s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[łøđðþæœßı]/g, function (c) { return LETTERS[c]; })
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function isoDate(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  // The talk's anchor, from its date and speaker, so it stays the same when
  // the title or abstract change or the talk moves to Past.
  function id(talk) {
    return [isoDate(talk.date), slug(talk.speaker)].filter(Boolean).join("-");
  }

  function renderTalk(talk) {
    var d = talk.date, title = oneLine(talk.title), abstract = paragraphs(talk.abstract);
    var when = [DAYS[d.getDay()] + " " + d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear(),
      oneLine(talk.time).replace(/\s*-\s*/, "–"), oneLine(talk.room)].filter(Boolean).join(", ");
    return '<li class="talk" id="' + escapeHtml(talk.id) + '">' +
      '<p class="talk-date"><span>' + escapeHtml(when) + "</span>" +
      '<a class="talk-link" href="#' + escapeHtml(talk.id) + '">' + LINK_LABEL + "</a></p>" +
      '<p class="talk-speaker">' + escapeHtml(oneLine(talk.speaker)) + "</p>" +
      (title ? '<p class="talk-title">' + escapeHtml(title) + "</p>"
             : '<p class="talk-title talk-tba">Title to be announced</p>') +
      (abstract.length ? "<details><summary>Abstract</summary>" +
        abstract.map(function (p) { return "<p>" + escapeHtml(p) + "</p>"; }).join("") +
        "</details>" : "") +
      "</li>";
  }

  function section(heading, talks) {
    return "<h2>" + heading + "</h2>" +
      '<ul class="talks">' + talks.map(renderTalk).join("") + "</ul>";
  }

  var talks = parse(JSON.parse(box.dataset.schedule || '""')).filter(function (talk) {
    talk.date = parseDate(talk.date);
    if (!talk.date) console.warn("Seminar: skipping talk with unreadable date", talk);
    return talk.date;
  });
  talks.sort(function (a, b) { return a.date - b.date; });

  // Two talks with the same date and speaker get -2, -3, … in file order.
  var seen = {};
  talks.forEach(function (talk) {
    var base = id(talk);
    seen[base] = (seen[base] || 0) + 1;
    talk.id = seen[base] > 1 ? base + "-" + seen[base] : base;
  });
  var LINK_LABEL = navigator.clipboard ? "Copy link" : "Link";

  // The moment given as a date and minutes after midnight in Amsterdam.
  var AMSTERDAM = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Amsterdam", hourCycle: "h23",
    year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
  function amsterdamTime(d, minutes) {
    var guess = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 0, minutes);
    for (var i = 0; i < 2; i++) {
      var p = {};
      AMSTERDAM.formatToParts(new Date(guess)).forEach(function (part) { p[part.type] = +part.value; });
      var shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
      guess += Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 0, minutes) - shown;
    }
    return guess;
  }

  function endsAt(talk) {
    var t = oneLine(talk.time).match(/^(\d{1,2})[:.](\d{2})(?:\s*-\s*(\d{1,2})[:.](\d{2}))?/);
    if (!t) return amsterdamTime(talk.date, 24 * 60);
    return amsterdamTime(talk.date, t[3] ? +t[3] * 60 + +t[4] : +t[1] * 60 + +t[2] + 60);
  }

  var now = Date.now();
  var upcoming = talks.filter(function (talk) { return endsAt(talk) > now; });
  var past = talks.filter(function (talk) { return endsAt(talk) <= now; }).reverse();

  box.innerHTML = (upcoming.length ? section("Upcoming", upcoming)
      : "<h2>Upcoming</h2><p>No upcoming talks scheduled yet.</p>") +
    (past.length ? section("Past", past) : "");

  // The talk named in the address, if any. A link whose speaker no longer
  // matches (a corrected name) still finds the only talk on that date.
  function target() {
    var hash;
    try { hash = decodeURIComponent(location.hash.slice(1)); } catch (e) { return null; }
    if (!hash) return null;
    var el = document.getElementById(hash);
    if (el && el.classList.contains("talk")) return el;
    var day = hash.match(/^\d{4}-\d{2}-\d{2}/);
    var same = day ? talks.filter(function (talk) { return isoDate(talk.date) === day[0]; }) : [];
    if (same.length !== 1) return null;
    history.replaceState(null, "", "#" + same[0].id);
    return document.getElementById(same[0].id);
  }

  // Marks the talk; when arriving at it, also opens its abstract and scrolls to it.
  function highlight(el, arrive) {
    box.querySelectorAll(".talk-target").forEach(function (t) { t.classList.remove("talk-target"); });
    if (!el) return;
    el.classList.add("talk-target");
    if (!arrive) return;
    var details = el.querySelector("details");
    if (details) details.open = true;
    el.scrollIntoView();
  }

  highlight(target(), true);
  window.addEventListener("hashchange", function () { highlight(target(), true); });

  // "Copy link" puts the talk's address in the address bar and on the
  // clipboard without jumping to the talk.
  box.addEventListener("click", function (e) {
    var link = e.target.closest(".talk-link");
    if (!link) return;
    e.preventDefault();
    var el = link.closest(".talk");
    history.replaceState(null, "", "#" + el.id);
    highlight(el, false);
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(location.href).then(function () {
      link.textContent = "Copied";
      setTimeout(function () { link.textContent = LINK_LABEL; }, 2000);
    });
  });
})();
