// Invented people, servers and posts for the wiki screenshots. Nothing here is a real account:
// every server is under the reserved .example domain, and every name was made up for this file.

export const HOME = 'harbor.example';
export const ORIGIN = `https://${HOME}`;
export const MEDIA = 'https://media.harbor.example';

const COLORS = ['#00787d', '#b80085', '#a74900', '#0062d4', '#5a32ff', '#007f32', '#8c5f00', '#c60004', '#6d6e00', '#a400bc', '#636a72', '#0058bd'];

/** A round avatar with initials, as a data URL. */
function avatar(name, i) {
	const initials = name.split(' ').map((p) => p[0]).slice(0, 2).join('');
	const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='96' height='96'><rect width='96' height='96' fill='${COLORS[i % COLORS.length]}'/><text x='48' y='60' font-family='sans-serif' font-size='40' font-weight='700' text-anchor='middle' fill='#fff'>${initials}</text></svg>`;
	return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const PEOPLE = [
	['robin', 'Robin Vale', HOME, 'Gardener, cyclist, occasional baker.'],
	['ines', 'Ines Okafor', HOME, 'Urban sketcher. Coffee first.'],
	['tomas', 'Tomas Lindqvist', 'meadow.example', 'Night sky photos and bad puns.'],
	['priya', 'Priya Raman', 'coast.example', 'Marine biology, tide pools, kelp.'],
	['mateo', 'Mateo Alvarez', HOME, 'Bike mechanic. Ask me about chains.'],
	['hana', 'Hana Sato', 'ridge.example', 'Hiking, maps, trail notes.'],
	['owen', 'Owen Mbeki', 'meadow.example', 'Community radio on Thursdays.'],
	['clara', 'Clara Novak', HOME, 'Bread, jam and the allotment.'],
	['yusuf', 'Yusuf Demir', 'coast.example', 'Ferry timetables and harbour gossip.'],
	['lena', 'Lena Hoffmann', 'ridge.example', 'Board games and long walks.'],
	['ravi', 'Ravi Kapoor', HOME, 'Library volunteer. Reading too much.'],
	['noor', 'Noor Haddad', 'meadow.example', 'Pottery, glazes, kiln days.'],
	['felix', 'Felix Park', 'coast.example', 'Making small synths.'],
	['ada', 'Ada Moreau', 'ridge.example', 'Birds, mostly gulls.'],
	['mira', 'Mira Kowalski', 'meadow.example', 'Allotment neighbour. Tomatoes.'],
	['jonas', 'Jonas Berg', HOME, 'Sea kayaking and soup.'],
	['sofia', 'Sofia Esposito', 'coast.example', 'Lighthouse photographer.'],
	['kenji', 'Kenji Mori', 'ridge.example', 'Trail runner, slow on purpose.'],
];

export const accounts = PEOPLE.map(([user, name, server, note], i) => {
	const local = server === HOME;
	return {
		id: String(1000 + i),
		username: user,
		acct: local ? user : `${user}@${server}`,
		display_name: name,
		locked: false,
		bot: false,
		group: false,
		discoverable: true,
		created_at: '2024-03-14T09:12:00.000Z',
		note: `<p>${note}</p>`,
		url: `https://${server}/@${user}`,
		avatar: avatar(name, i),
		avatar_static: avatar(name, i),
		header: '',
		header_static: '',
		followers_count: 40 + i * 17,
		following_count: 30 + i * 5,
		statuses_count: 120 + i * 31,
		last_status_at: new Date().toISOString().slice(0, 10),
		emojis: [],
		fields: [],
		moved: null,
		suspended: false,
		limited: false,
		noindex: false,
	};
});
export const me = { ...accounts[0], source: { privacy: 'public', sensitive: false, language: 'en', note: '', fields: [] } };
const by = (user) => accounts.find((a) => a.username === user);

/** A landscape picture as SVG: sky, sun and hills in one hue. */
export function picture(n) {
	const hue = (n * 47) % 360;
	return `<svg xmlns='http://www.w3.org/2000/svg' width='800' height='520' viewBox='0 0 800 520'>
<defs><linearGradient id='s' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='hsl(${hue},60%,78%)'/><stop offset='1' stop-color='hsl(${(hue + 30) % 360},55%,90%)'/></linearGradient></defs>
<rect width='800' height='520' fill='url(#s)'/><circle cx='${560 + (n % 3) * 40}' cy='150' r='54' fill='hsl(${(hue + 40) % 360},90%,85%)'/>
<path d='M0 360 Q200 ${270 + (n % 4) * 15} 400 340 T800 320 V520 H0Z' fill='hsl(${hue},35%,52%)'/>
<path d='M0 420 Q240 370 460 420 T800 400 V520 H0Z' fill='hsl(${hue},40%,38%)'/></svg>`;
}

// [author, minutes ago, text, favs, boosts, replies, tags, images]
const POSTS = [
	['ines', 12, 'Sketched the old ferry terminal this morning. The light was doing that soft grey thing again.', 14, 3, 2, [], 1],
	['mateo', 25, 'Reminder: a clean chain is a fast chain. Degreaser, rag, two drops of oil per link. Done.', 31, 9, 6, ['cycling'], 0],
	['tomas', 40, 'Clear skies tonight over the meadow. Jupiter and three of its moons in a cheap pair of binoculars.', 52, 18, 7, ['astronomy'], 1],
	['priya', 55, 'Low tide at 6:40. Found a sea hare in the rock pool by the pier. Please look but do not touch.', 44, 12, 9, ['tidepools'], 1],
	['clara', 70, 'Sourdough attempt number twelve. The crumb finally opened up. Twelve is a good number.', 66, 11, 14, ['baking'], 1],
	['owen', 95, 'Community radio tonight at 8: an hour of field recordings from the harbour. Gulls guaranteed.', 19, 15, 3, ['radio'], 0],
	['hana', 120, 'Trail notes: the ridge path is muddy after the second gate. Boots, not trainers.', 27, 8, 5, ['hiking'], 0],
	['yusuf', 150, 'Ferry update: the 17:15 is running ten minutes late. The coffee on board is still excellent.', 9, 6, 4, [], 0],
	['lena', 180, 'Board game night was a success. Nobody flipped the table. Growth.', 38, 4, 11, ['boardgames'], 0],
	['ravi', 210, 'The library has a new shelf of local history. Somebody donated forty years of harbour newsletters.', 22, 13, 3, ['library'], 1],
	['noor', 245, 'Kiln day. Three bowls survived, one became modern art. Glaze tests below.', 57, 10, 8, ['pottery'], 1],
	['felix', 280, 'Finished the tiny synth. It makes exactly one sound and I love it.', 74, 21, 12, ['synth'], 1],
	['ada', 320, 'Counted 31 gulls on the breakwater. One of them was definitely judging me.', 41, 7, 6, ['birds'], 1],
	['ines', 360, 'Coffee shop window seat, sketchbook, rain. A perfect Tuesday.', 18, 2, 1, [], 0],
	['mateo', 400, 'Repair cafe this Saturday. Bring your squeaky brakes and your flat tyres.', 23, 19, 2, ['cycling'], 0],
	['clara', 450, 'Allotment haul: courgettes, beans and one heroic tomato.', 35, 5, 7, ['gardening'], 1],
	['tomas', 500, 'If you see a moving dot that blinks, it is a plane. If it does not blink, it is probably a satellite. Probably.', 29, 9, 10, ['astronomy'], 0],
	['priya', 560, 'Kelp forest documentary recommendations? I have watched all the ones I know twice.', 12, 3, 16, [], 0],
	['hana', 620, 'New map of the coastal walk is up at the visitor centre. They finally marked the steep bit.', 16, 6, 2, ['hiking'], 1],
	['robin', 680, 'First radishes of the year. Small, crunchy, worth it.', 21, 14, 4, ['gardening'], 1],
];

const minutesAgo = (m) => new Date(Date.now() - m * 60_000).toISOString();

export const statuses = POSTS.map(([user, ago, text, favs, boosts, replies, tags, images], i) => {
	const account = by(user);
	const id = String(9000 - i);
	const host = account.url.split('/')[2];
	const tagHtml = tags.map((t) => ` <a href="https://${HOME}/tags/${t}" class="mention hashtag" rel="tag">#<span>${t}</span></a>`).join('');
	return {
		id,
		uri: `https://${host}/users/${account.username}/statuses/${id}`,
		url: `https://${host}/@${account.username}/${id}`,
		account,
		in_reply_to_id: null,
		in_reply_to_account_id: null,
		reblog: null,
		content: `<p>${text}${tagHtml}</p>`,
		plain_content: null,
		created_at: minutesAgo(ago),
		edited_at: null,
		emojis: [],
		replies_count: replies,
		reblogs_count: boosts,
		favourites_count: favs,
		reblogged: false,
		favourited: i === 4,
		muted: false,
		sensitive: false,
		spoiler_text: '',
		visibility: 'public',
		media_attachments: images
			? [{ id: `m${i}`, type: 'image', url: `${MEDIA}/pic/${i}.svg`, preview_url: `${MEDIA}/pic/${i}.svg`, remote_url: null, text_url: null, meta: { original: { width: 800, height: 520, aspect: 800 / 520 }, small: { width: 800, height: 520, aspect: 800 / 520 } }, description: 'A drawn landscape', blurhash: null }]
			: [],
		mentions: [],
		tags: tags.map((t) => ({ name: t, url: `https://${HOME}/tags/${t}` })),
		card: null,
		poll: null,
		application: null,
		language: 'en',
		pinned: false,
		bookmarked: false,
		quote: null,
	};
});

// A boost, so streams show one.
statuses.splice(3, 0, {
	...statuses[9],
	id: '9500',
	uri: `${ORIGIN}/users/mateo/statuses/9500/activity`,
	url: null,
	account: by('mateo'),
	created_at: minutesAgo(48),
	content: '',
	reblog: statuses[9],
	media_attachments: [],
	tags: [],
});

export const lists = [
	{ id: 'l1', title: 'Neighbours', replies_policy: 'list', exclusive: false },
	{ id: 'l2', title: 'Makers', replies_policy: 'list', exclusive: false },
	{ id: 'l3', title: 'Outdoors', replies_policy: 'list', exclusive: false },
];
export const listMembers = {
	l1: ['ines', 'clara', 'yusuf', 'ravi', 'owen'].map(by),
	l2: ['mateo', 'noor', 'felix', 'ines'].map(by),
	l3: ['hana', 'tomas', 'priya', 'ada'].map(by),
};

const notif = (id, type, user, minutes, status) => ({ id, type, created_at: minutesAgo(minutes), account: by(user), status: status ?? null });
export const notifications = [
	notif('n1', 'mention', 'clara', 8, { ...statuses[5], id: '9601', content: '<p><span class="h-card"><a href="https://harbor.example/@robin" class="u-url mention">@<span>robin</span></a></span> your radishes inspired me, planting some this weekend.</p>', media_attachments: [] }),
	notif('n2', 'favourite', 'tomas', 22, statuses[statuses.length - 1]),
	notif('n3', 'reblog', 'hana', 35, statuses[statuses.length - 1]),
	notif('n4', 'follow', 'felix', 60),
	notif('n5', 'favourite', 'noor', 90, statuses[statuses.length - 1]),
	notif('n6', 'mention', 'mateo', 130, { ...statuses[2], id: '9602', content: '<p><span class="h-card"><a href="https://harbor.example/@robin" class="u-url mention">@<span>robin</span></a></span> repair cafe has a spare saddle for you.</p>', media_attachments: [] }),
	notif('n7', 'reblog', 'ada', 200, statuses[statuses.length - 1]),
	notif('n8', 'follow', 'lena', 300),
];

export const trendTags = ['astronomy', 'baking', 'cycling', 'tidepools', 'pottery'].map((name, i) => ({
	name,
	url: `${ORIGIN}/tags/${name}`,
	history: Array.from({ length: 7 }, (_, d) => ({ day: String(Math.floor(Date.now() / 1000) - d * 86400), uses: String(30 - i * 4 + ((d * 7) % 9)), accounts: String(12 - i + (d % 3)) })),
	following: false,
}));

export const trendLinks = [
	{ url: 'https://news.example/harbour-festival', title: 'Harbour festival returns with a longer programme', description: 'Three days of music, boats and food stalls on the quay.', type: 'link', author_name: '', provider_name: 'News Example', image: `${MEDIA}/pic/3.svg`, width: 800, height: 520, history: [{ day: String(Math.floor(Date.now() / 1000)), uses: '41', accounts: '33' }] },
	{ url: 'https://news.example/night-sky', title: 'Dark sky park proposed for the ridge', description: 'Residents want less light and more stars.', type: 'link', author_name: '', provider_name: 'News Example', image: `${MEDIA}/pic/7.svg`, width: 800, height: 520, history: [{ day: String(Math.floor(Date.now() / 1000)), uses: '28', accounts: '25' }] },
];

// The year report for the fixture user, in the shape a server answers (schema 2).
const myTop = statuses.find((s) => !s.reblog && s.account.id === me.id);
export const annualReport = {
	annual_reports: [
		{
			year: 2026,
			schema_version: 2,
			share_url: `${ORIGIN}/@${me.username}/wrapstodon/2026/ab12cd34`,
			account_id: me.id,
			data: {
				archetype: 'replier',
				time_series: [8, 12, 15, 21, 18, 25, 19, 14, 22, 30, 27, 20].map((n, i) => ({ month: i + 1, statuses: n, followers: [1, 2, 0, 3, 2, 4, 1, 0, 3, 5, 2, 2][i] })),
				top_hashtags: [{ name: 'gardening', count: 41 }],
				top_statuses: { by_reblogs: myTop.id, by_replies: myTop.id, by_favourites: myTop.id },
			},
		},
	],
	accounts: [me],
	statuses: [myTop],
};
