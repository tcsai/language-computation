# Tilburg Language and Computation — website

Source for the website of the Tilburg Language and Computation unit at the
Research Center for Cognitive Science and Artificial Intelligence, Tilburg
University. GitHub Pages turns the Markdown files into the website on every
push; there is no build step to run.

## Editing content

Every page is a plain Markdown file in the top folder:

| Page | File |
| --- | --- |
| Research (home page) | `index.md` |
| People | `people.md` |
| Publications | `publications.md` |
| News | `news.md` |
| Seminar | `schedule.md` |

The easiest way to edit is in the browser: open the file on GitHub (or click
*Edit this page* at the bottom of any page on the site), click the pencil
icon, and commit. The site updates within a minute or two.

The first `#` heading of each file becomes the page title. Link between pages
with the Markdown file name, e.g. `[People](people.md)`.

**Adding a page:** create a new file, e.g. `teaching.md`, starting with
`# Teaching`, and add it to the `navigation` list in `_config.yml` to show it
in the menu.

**Home page photos:** the photo at the top of the home page is picked at
random from the list in `_data/photos.yml` and changes every 30 seconds. To
add a photo, crop it to 1600 × 727 pixels, put it in `assets/img/`, and add an
entry to the list with its file name, a short description for screen readers
and the caption.

**News feed:** the News page shows the latest Bluesky posts by the accounts in
the `bluesky_feed` list in `_config.yml`, fetched in the visitor's browser.
Reposts, replies and posts quoting someone outside that list are left out. To
add or remove a member, edit the list. Announcements written in `news.md` above
the feed appear as normal text.

**Seminar:** the Seminar page lists the talks in `schedule.md`, one block per
talk (`Date`, `Time`, `Room`, `Speaker`, `Title`, `Abstract`) with dates written as
`YYYY-MM-DD`. The page sorts them in the visitor's browser into upcoming and
past talks, so a talk moves to *Past* by itself once its end time (Amsterdam time) has passed. A GitHub
Action (`.github/workflows/seminar-calendar.yml`) turns `schedule.md` into
`seminar.ics` on every change, so people can subscribe to the talks in their
calendar; don't edit `seminar.ics` by hand. Times are Dutch local time.
Each talk has its own link, made from its date and speaker (e.g.
`seminar.html#2026-10-08-hosein-mohebbi`), which its *Copy link* button
copies and its calendar entry points to. The link stays the same when the
title or abstract change or the talk moves to *Past*; if the speaker's name is
corrected, old links still work as long as there is only one talk that day.

**Monthly update:** on the 1st of each month a scheduled Claude agent looks for
new publications and news by members and opens a pull request for review.
Nothing changes on the site until the pull request is merged. Its instructions,
including the rules for each page and the sources it checks for each member,
are in `CLAUDE.md`; update the table there when people join or leave.

Other settings:

- Site title, description and menu: `_config.yml`
- Header, menu and footer: `_layouts/default.html`
- Colours and fonts: `assets/css/style.css`
- LinkedIn cover image (2256 × 382): `assets/img/linkedin-banner.png`

## Hosting

The site lives in the repository
[tcsai/language-computation](https://github.com/tcsai/language-computation)
and is served at **<https://tcsai.github.io/language-computation/>**.

GitHub Pages is set to *Deploy from a branch*, branch `main`, folder
`/ (root)` (*Settings → Pages*).

If the repository is renamed, change `baseurl` in `_config.yml` to match.

**Custom domain:** to use a domain like `language-computation.example.org`, add
it under *Settings → Pages → Custom domain* and create the DNS `CNAME` record
GitHub shows you. Then set `url` to the new domain and `baseurl` to `""` in
`_config.yml`.

## Previewing locally

Optional. Requires Ruby (with the `ruby-dev` package on Debian/Ubuntu) and
Bundler.

```sh
bundle install
bundle exec jekyll serve
```

Then open <http://localhost:4000/language-computation/>.
