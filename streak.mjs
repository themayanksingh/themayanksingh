// Draws streak.svg from GitHub's contribution calendar. Run: GITHUB_TOKEN=... node streak.mjs
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const USER = 'themayanksingh';

export function streaks(days) {
  let run = [], longest = [];
  // Today can still be empty without ending the streak.
  const counted = days.at(-1)?.count === 0 ? days.slice(0, -1) : days;
  for (const day of counted) {
    run = day.count > 0 ? [...run, day.date] : [];
    if (run.length > longest.length) longest = run;
  }
  return { total: days.reduce((sum, day) => sum + day.count, 0), current: run, longest };
}

const sample = (...counts) => counts.map((count, i) => ({ count, date: `2026-01-0${i + 1}` }));
assert.equal(streaks(sample(1, 1, 1, 0, 2, 1, 0)).current.length, 2);
assert.equal(streaks(sample(1, 1, 1, 0, 2, 1, 0)).longest.length, 3);
assert.equal(streaks(sample(1, 0, 0)).current.length, 0);
assert.equal(streaks(sample(1, 2)).total, 3);

async function query(text) {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: `{ user(login: "${USER}") { ${text} } }` }),
  });
  const body = await response.json();
  if (!response.ok || body.errors) throw new Error(`GitHub ${response.status}: ${JSON.stringify(body.errors ?? body)}`);
  return body.data.user;
}

const now = new Date().toISOString();
const { contributionsCollection: { contributionYears } } = await query('contributionsCollection { contributionYears }');
const years = await query(contributionYears.map((year) => {
  const end = now.startsWith(`${year}`) ? now : `${year}-12-31T23:59:59Z`;
  return `y${year}: contributionsCollection(from: "${year}-01-01T00:00:00Z", to: "${end}") {
    contributionCalendar { weeks { contributionDays { date contributionCount } } } }`;
}).join('\n'));
const days = Object.values(years)
  .flatMap((year) => year.contributionCalendar.weeks.flatMap((week) => week.contributionDays))
  .map((day) => ({ date: day.date, count: day.contributionCount }))
  .sort((a, b) => a.date.localeCompare(b.date));

const { total, current, longest } = streaks(days);
const format = (date) => new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const range = (dates) => (dates.length ? `${format(dates[0])} - ${format(dates.at(-1))}` : 'No streak yet');
const short = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(total);
const first = days.find((day) => day.count > 0);

const column = (x, value, label, dates) => `
  <text x="${x}" y="72" class="value">${value}</text>
  <text x="${x}" y="108" class="label">${label}</text>
  <text x="${x}" y="134" class="dates">${dates}</text>`;

writeFileSync('streak.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="180" viewBox="0 0 540 180" role="img" aria-label="${short} total contributions, current streak ${current.length} days, longest streak ${longest.length} days">
  <style>
    text { font-family: -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; text-anchor: middle; fill: #59636e }
    .value { font-size: 28px; font-weight: 700; fill: #0969da }
    .label { font-size: 14px; font-weight: 600; fill: #1f2328 }
    .dates { font-size: 11px }
    line, rect { stroke: #d1d9e0 }
    @media (prefers-color-scheme: dark) {
      text { fill: #9198a1 } .value { fill: #4493f8 } .label { fill: #f0f6fc } line, rect { stroke: #3d444d }
    }
  </style>
  <rect x="0.5" y="0.5" width="539" height="179" rx="6" fill="none"/>
  <line x1="180" y1="36" x2="180" y2="144"/>
  <line x1="360" y1="36" x2="360" y2="144"/>${column(90, short, 'Total contributions', first ? `Since ${format(first.date)}` : '')}${column(270, current.length, 'Current streak', range(current))}${column(450, longest.length, 'Longest streak', range(longest))}
</svg>
`);
console.log({ total, current: [current.length, range(current)], longest: [longest.length, range(longest)] });
