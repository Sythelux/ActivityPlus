<script lang="ts">
	import { settings } from '$lib/stores/settings';
	import { aggregatePlaceScore, reviewDisplayState, MAX_STARS } from '$lib/api/placeReviews';
	import { topKeywords, reviewBodyText } from '$lib/places/keywords';
	import { getPlacePage } from '$lib/places/placePage.svelte';
	import PlaceInfoCard from '$lib/components/PlaceInfoCard.svelte';
	import MapEmbed from '$lib/components/MapEmbed.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Place page: About tab (mid-2013 layout): three columns of
	 * top-ruled cards: Contact information (map on top on a merged page) |
	 * Review summary | Photos + People. Street View has no free source, so it
	 * is left out.
	 */
	const pageState = getPlacePage();
	const place = $derived(pageState.place!);
	const base = $derived(`/places/${place.osmType}/${place.osmId}`);

	const reviewPosts = $derived(pageState.posts.filter((p) => p.review !== null));
	const ratings = $derived(reviewPosts.map((p) => p.review!));
	const overall = $derived(aggregatePlaceScore(ratings));
	const displayState = $derived(reviewDisplayState(overall?.reviewCount ?? 0));
	const histogramMax = $derived(Math.max(1, ...(overall?.histogram ?? [0])));
	const keywords = $derived(
		topKeywords(
			reviewPosts.map((p) => reviewBodyText((p.status.reblog ?? p.status).content)),
			place.name
		)
	);

	const photos = $derived([
		...pageState.postMedia.map((m) => ({ key: m.id, src: m.previewUrl, href: m.url, alt: m.alt })),
		...pageState.commons.map((c) => ({ key: c.title, src: c.thumbUrl, href: c.pageUrl, alt: c.title.replace(/^File:/, '') }))
	]);

	/** Everyone who posted about the place, people you follow first, once each. */
	const people = $derived.by(() => {
		const seen = new Set<string>();
		return pageState.posts
			.map((p) => (p.status.reblog ?? p.status).account)
			.filter((a) => !seen.has(a.id) && seen.add(a.id));
	});

	let mapWidth = $state(0);
	let hoursOpen = $state(false);
	const weekdayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'long' });
</script>

<div class="about-grid">
	<div class="column">
		<PlaceInfoCard title={$t(I18nTags.places.contact_information)} tone="green">
			{#if pageState.merged && $settings.mapsTileTemplate}
				<div class="contact-map" bind:clientWidth={mapWidth}>
					{#if mapWidth > 0}
						<MapEmbed
							latitude={place.latitude}
							longitude={place.longitude}
							tileTemplate={$settings.mapsTileTemplate}
							width={mapWidth}
							height={170}
							label={place.name}
						/>
					{/if}
				</div>
			{/if}
			<dl class="contact">
				{#if place.address}
					<dt class="material-symbols-outlined" aria-hidden="true">place</dt>
					<dd>{place.address}</dd>
				{/if}
				{#if place.phone}
					<dt class="material-symbols-outlined" aria-hidden="true">call</dt>
					<dd><a href={`tel:${place.phone.replace(/\s+/g, '')}`}>{place.phone}</a></dd>
				{/if}
				{#if place.website}
					<dt class="material-symbols-outlined" aria-hidden="true">language</dt>
					<dd><a href={place.website} target="_blank" rel="noopener noreferrer">{place.website.replace(/^https?:\/\/(www\.)?/, '')}</a></dd>
				{/if}
				{#if pageState.hours || place.openingHours}
					<dt class="material-symbols-outlined" aria-hidden="true">schedule</dt>
					<dd>
						{#if pageState.hours}
							<button class="hours-toggle" type="button" aria-expanded={hoursOpen} onclick={() => (hoursOpen = !hoursOpen)}>
								{#if pageState.hours.today.allDay}
									{$t(I18nTags.places.open_24_hours)}
								{:else if pageState.hours.today.ranges.length > 0}
									{$t(I18nTags.places.today_hours, { hours: pageState.hours.today.ranges.join(', ') })}
								{:else}
									{$t(I18nTags.places.closed_today)}
								{/if}
							</button>
							{#if hoursOpen}
								<table class="week">
									<tbody>
										{#each pageState.hours.week as day (day.date.getTime())}
											<tr>
												<th scope="row">{weekdayFmt.format(day.date)}</th>
												<td>{day.allDay ? $t(I18nTags.places.open_24_hours) : day.ranges.length > 0 ? day.ranges.join(', ') : $t(I18nTags.places.closed)}</td>
											</tr>
										{/each}
									</tbody>
								</table>
							{/if}
						{:else}
							{place.openingHours}
						{/if}
					</dd>
				{/if}
			</dl>
			{#if place.description}
				<p class="description">{place.description}</p>
			{/if}
		</PlaceInfoCard>
	</div>

	<div class="column">
		<PlaceInfoCard title={$t(I18nTags.places.review_summary)} tone="orange">
			{#snippet action()}
				<button class="text-btn" type="button" onclick={() => (pageState.reviewOpen = true)}>
					<span class="material-symbols-outlined">edit</span>
					{$t(I18nTags.places.write_a_review)}
				</button>
			{/snippet}
			{#if displayState === 'none'}
				<p class="muted">{$t(I18nTags.places.no_reviews)}</p>
			{:else if overall}
				<div class="summary">
					<div class="summary-average">
						<span class="score-value">{overall.average.toFixed(1)}</span>
						<span class="summary-stars" aria-hidden="true">
							{#each Array.from({ length: MAX_STARS }, (_, i) => i + 1) as n (n)}
								<span class="material-symbols-outlined" class:filled={n <= Math.round(overall.average)}>star</span>
							{/each}
						</span>
						<span class="muted">{overall.reviewCount === 1 ? $t(I18nTags.places.review_count_one) : $t(I18nTags.places.review_count, { count: overall.reviewCount })}</span>
					</div>
					<div class="histogram">
						{#each [5, 4, 3, 2, 1] as n (n)}
							<div class="histogram-row">
								<span class="histogram-label muted">{$t(I18nTags.places.n_star, { n })}</span>
								<span class="histogram-track">
									<span class="histogram-bar" style="width:{(overall.histogram[n - 1]! / histogramMax) * 100}%"></span>
								</span>
							</div>
						{/each}
					</div>
				</div>
				{#if displayState === 'few'}
					<p class="muted small">{$t(I18nTags.places.few_reviews)}</p>
				{/if}
			{/if}
			{#if keywords.length > 0}
				<p class="talk">
					{$t(I18nTags.places.people_talk_about)}
					{#each keywords as word, i (word)}<a class="keyword" href={`${base}/posts?q=${encodeURIComponent(word)}`}>{word}</a>{i < keywords.length - 1 ? ', ' : ''}{/each}
				</p>
			{/if}
		</PlaceInfoCard>
	</div>

	<div class="column">
		<PlaceInfoCard title={$t(I18nTags.places.photos)} tone="blue">
			{#if photos.length === 0}
				<p class="muted">{$t(I18nTags.places.no_photos)}</p>
			{:else}
				<div class="thumbs">
					{#each photos.slice(0, 6) as photo (photo.key)}
						<a class="thumb" href={`${base}/photos`} title={photo.alt}>
							<img src={photo.src} alt={photo.alt} loading="lazy" />
						</a>
					{/each}
				</div>
				{#if photos.length > 6}
					<a class="view-all" href={`${base}/photos`}>{$t(I18nTags.places.view_all)}</a>
				{/if}
			{/if}
		</PlaceInfoCard>

		<PlaceInfoCard title={$t(I18nTags.places.people)} tone="blue">
			{#if people.length === 0}
				<p class="muted">{$t(I18nTags.places.no_people)}</p>
			{:else}
				<ul class="people">
					{#each people.slice(0, 6) as account (account.id)}
						<li>
							<a class="person" href={`/accounts/${encodeURIComponent(account.acct)}`}>
								<img class="person-avatar" src={account.avatar} alt="" loading="lazy" />
								<span class="person-name">{account.display_name || account.username}</span>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</PlaceInfoCard>
	</div>
</div>

<style>
	.about-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 16px;
		align-items: start;
	}
	.column {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	@media (max-width: 900px) {
		.about-grid {
			grid-template-columns: 1fr;
		}
	}
	.muted {
		margin: 0;
		color: var(--secondary-text);
		font-size: var(--type-body-size);
	}
	.small {
		margin-top: 8px;
		font-size: var(--type-small-size);
	}
	.contact-map {
		margin: -4px 0 12px;
	}
	.contact {
		display: grid;
		grid-template-columns: 20px 1fr;
		gap: 6px 8px;
		margin: 0;
		font-size: var(--type-body-size);
	}
	.contact dt {
		font-size: var(--type-small-size);
		color: var(--secondary-text);
	}
	.contact dd {
		margin: 0;
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.contact a,
	.hours-toggle {
		color: var(--primary);
	}
	.hours-toggle {
		padding: 0;
		border: none;
		background: none;
		font: inherit;
		cursor: pointer;
		text-align: left;
	}
	.week {
		margin-top: 6px;
		border-collapse: collapse;
		font-size: var(--type-small-size);
	}
	.week th {
		padding: 1px 12px 1px 0;
		font-weight: 400;
		text-align: left;
		color: var(--secondary-text);
	}
	.description {
		margin: 12px 0 0;
		font-size: var(--type-body-size);
		font-weight: 400;
		color: var(--text);
		/* running copy: the prose measure */
		max-inline-size: var(--measure-prose);
	}
	.text-btn {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 4px 8px;
		border: 1px solid var(--track);
		border-radius: 2px;
		background: var(--dialog-bg);
		color: var(--text);
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		cursor: pointer;
	}
	.text-btn .material-symbols-outlined {
		font-size: var(--icon-inline);
	}
	.text-btn:hover {
		background: var(--background);
	}
	.summary {
		display: flex;
		align-items: center;
		gap: 20px;
	}
	.summary-average {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
	}
	.score-value {
		font-size: var(--type-display-size);
		line-height: 1;
		color: var(--warning);
	}
	.summary-stars {
		display: flex;
		margin: 4px 0 2px;
		color: var(--warning);
	}
	.summary-stars .material-symbols-outlined {
		font-size: var(--icon-inline);
	}
	.summary-stars .filled {
		font-variation-settings: 'FILL' 1;
	}
	.histogram {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 3px;
	}
	.histogram-row {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.histogram-label {
		width: 40px;
		font-size: var(--type-meta-size);
	}
	.histogram-track {
		flex: 1;
		height: 9px;
	}
	.histogram-bar {
		display: block;
		height: 100%;
		background: color-mix(in srgb, var(--warning) 55%, var(--card-bg));
	}
	.talk {
		margin: 12px 0 0;
		font-size: var(--type-body-size);
		color: var(--text);
	}
	.keyword {
		font-weight: 400;
		color: var(--text);
		text-decoration: none;
	}
	.keyword:hover {
		text-decoration: underline;
	}
	.thumbs {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 6px;
	}
	.thumb {
		display: block;
		aspect-ratio: 1;
		background: var(--background);
	}
	.thumb img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.view-all {
		display: inline-block;
		margin-top: 8px;
		color: var(--primary);
		font-size: var(--type-body-size);
	}
	.people {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.person {
		display: flex;
		align-items: center;
		gap: 10px;
		color: var(--text);
		text-decoration: none;
		font-size: var(--type-body-size);
	}
	.person-avatar {
		width: 32px;
		height: 32px;
		border-radius: 50%;
	}
</style>
