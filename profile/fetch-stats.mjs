// Pulls your real numbers from GitHub and saves them to profile/data/stats.json.
// Runs in GitHub Actions every day. Uses PROFILE_TOKEN if you added one
// (counts private repos' languages), otherwise the built-in GITHUB_TOKEN.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(fs.readFileSync(path.join(here, 'config.json'), 'utf8'));
const token = process.env.PROFILE_TOKEN || process.env.GITHUB_TOKEN;
if (!token) { console.error('No token: set GITHUB_TOKEN or PROFILE_TOKEN'); process.exit(1); }

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

const login = config.username;

const main = await gql(`query($login:String!){
  user(login:$login){
    avatarUrl(size:200)
    followers { totalCount }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
    }
    repositories(ownerAffiliations: OWNER, isFork: false, first: 100, orderBy:{field:PUSHED_AT, direction:DESC}) {
      totalCount
      nodes { stargazerCount languages(first: 10, orderBy:{field:SIZE, direction:DESC}) { edges { size node { name color } } } }
    }
  }
}`, { login });

const u = main.user;
const cc = u.contributionsCollection;

// Languages, weighted by bytes across your own repos.
const langs = {};
for (const r of u.repositories.nodes) for (const e of r.languages.edges) {
  const k = e.node.name;
  langs[k] = langs[k] || { name: k, color: e.node.color || '#888', size: 0 };
  langs[k].size += e.size;
}
const languages = Object.values(langs).sort((a, b) => b.size - a.size);

// Projects: description, language and stars for each repo in config.
const projects = [];
for (const p of config.projects) {
  const owner = p.owner || login;
  try {
    const d = await gql(`query($o:String!,$n:String!){ repository(owner:$o,name:$n){ name description stargazerCount forkCount url primaryLanguage{ name color } } }`, { o: owner, n: p.repo });
    if (d.repository) projects.push(d.repository);
  } catch (e) { console.warn('Could not read repo', p.repo, e.message); }
}

const days = cc.contributionCalendar.weeks.flatMap(w => w.contributionDays.map(d => ({ date: d.date, count: d.contributionCount })));

const stats = {
  updated: new Date().toISOString(),
  commits: cc.totalCommitContributions + cc.restrictedContributionsCount,
  prs: cc.totalPullRequestContributions,
  issues: cc.totalIssueContributions,
  stars: u.repositories.nodes.reduce((s, r) => s + r.stargazerCount, 0),
  repos: u.repositories.totalCount,
  followers: u.followers.totalCount,
  totalContributions: cc.contributionCalendar.totalContributions,
  days,
  languages,
  projects,
};

const dataDir = path.join(here, 'data');
fs.mkdirSync(dataDir, { recursive: true });
fs.writeFileSync(path.join(dataDir, 'stats.json'), JSON.stringify(stats, null, 2));

// Save your avatar so the header can redraw it in squares (skipped if you added profile/photo.jpg or .png).
const hasPhoto = ['photo.jpg', 'photo.jpeg', 'photo.png'].some(f => fs.existsSync(path.join(here, f)));
if (!hasPhoto) {
  const img = await fetch(u.avatarUrl.replace(/([?&])s=\d+/, '$1s=200'));
  const buf = Buffer.from(await img.arrayBuffer());
  const ext = (img.headers.get('content-type') || '').includes('png') ? 'png' : 'jpg';
  for (const f of ['avatar.png', 'avatar.jpg']) fs.rmSync(path.join(dataDir, f), { force: true });
  fs.writeFileSync(path.join(dataDir, `avatar.${ext}`), buf);
}
console.log(`Saved stats: ${stats.totalContributions} contributions, ${languages.length} languages, ${projects.length} projects`);
