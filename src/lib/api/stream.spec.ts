import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
	StreamHub,
	backoffDelay,
	STOP_LEASH_MS,
	STREAM_BACKOFF_MS,
	STREAM_MAX_ATTEMPTS
} from './stream';
import type { StreamSocket } from './stream';

/**
 * A stand-in for megalodon's EventEmitter socket: records handlers, no network.
 *
 * It models what the *factory* does with the real thing: the connector
 * below calls `start()` once, the way `client.socket()` does, before handing the
 * socket over. `starts` therefore counts factory-side starts, the hub adding
 * another one is the regression.
 */
class FakeSocket implements StreamSocket {
	readonly listeners = new Map<string, Array<(...args: any[]) => void>>();
	/** How many times `start()` was called: exactly one, by the factory. */
	starts = 0;
	stopped = false;
	/** How many times `stop()` was called: the hub may stop one socket twice. */
	stops = 0;

	on(event: string, listener: (...args: any[]) => void) {
		const list = this.listeners.get(event) ?? [];
		list.push(listener);
		this.listeners.set(event, list);
		return this;
	}

	start(): void {
		this.starts += 1;
	}

	stop(): void {
		this.stopped = true;
		this.stops += 1;
	}

	emit(event: string, value?: unknown): void {
		for (const listener of this.listeners.get(event) ?? []) listener(value);
	}

	has(event: string): boolean {
		return (this.listeners.get(event)?.length ?? 0) > 0;
	}
}

function fakeHub() {
	const sockets: FakeSocket[] = [];
	const log: string[] = [];
	/** Sockets constructed, i.e. one per attempt. A factory-side counter. */
	let constructions = 0;
	const connect = vi.fn(async () => {
		const socket = new FakeSocket();
		constructions += 1;
		sockets.push(socket);
		// The factory owns starting it, exactly as megalodon's `client.socket()`
		// does: the hub receives a socket that is already connecting.
		socket.start();
		return socket;
	});
	const hub = new StreamHub(connect, (message) => log.push(message));
	return { hub, sockets, log, connect, constructions: () => constructions };
}

/** Let the resolved `connect()` promise deliver the socket and run `.then`. */
const flush = () => vi.advanceTimersByTimeAsync(0);

describe('backoffDelay', () => {
	it('spaces retries out and then gives up', () => {
		expect(backoffDelay(1)).toBe(1_000);
		expect(backoffDelay(2)).toBe(2_000);
		expect(backoffDelay(3)).toBe(5_000);
		expect(backoffDelay(4)).toBe(10_000);
		expect(backoffDelay(5)).toBe(30_000);
		expect(backoffDelay(6)).toBe(null);
		expect(backoffDelay(99)).toBe(null);
	});

	it('grows strictly and stops at the ceiling', () => {
		const delays = STREAM_BACKOFF_MS;
		expect(delays.length).toBe(STREAM_MAX_ATTEMPTS);
		for (let i = 1; i < delays.length; i += 1) {
			expect(delays[i] > delays[i - 1]).toBe(true);
		}
		expect(backoffDelay(STREAM_MAX_ATTEMPTS + 1)).toBe(null);
	});
});

describe('StreamHub', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('shares one socket between two subscribers and closes it with the last one', async () => {
		const { hub, sockets, connect } = fakeHub();
		const timeline = hub.subscribe('home');
		const notifications = hub.subscribe('home');
		await flush();

		expect(connect).toHaveBeenCalledTimes(1);
		expect(sockets.length).toBe(1);
		// Started once, by the factory. The hub must not add a start.
		expect(sockets[0].starts).toBe(1);

		const seenByTimeline: string[] = [];
		const seenByNotifications: string[] = [];
		timeline.onUpdate((status) => seenByTimeline.push(status.id));
		notifications.onNotification((n) => seenByNotifications.push(n.id));

		sockets[0].emit('update', { id: 'status-1' });
		sockets[0].emit('notification', { id: 'notification-1' });
		expect(seenByTimeline).toEqual(['status-1']);
		expect(seenByNotifications).toEqual(['notification-1']);

		timeline.close();
		expect(sockets[0].stopped).toBe(false);
		expect(hub.size).toBe(1);

		notifications.close();
		expect(sockets[0].stopped).toBe(true);
		expect(hub.size).toBe(0);
	});

	it('constructs one socket per attempt and never starts it from the hub', async () => {
		const { hub, sockets, constructions } = fakeHub();
		const handle = hub.subscribe('home');
		await flush();

		// The regression: the factory starts the socket it returns, and the hub
		// started it again. The second `start()` closed a socket that was still
		// CONNECTING (1006), which armed the library's own 10s reconnect, so one
		// attempt ended up with a dead socket, a resurrected one and no settled
		// connection. One attempt must therefore construct one socket and start
		// it once.
		expect(constructions()).toBe(1);
		expect(sockets[0].starts).toBe(1);

		sockets[0].emit('error', new Error('boom'));
		await vi.advanceTimersByTimeAsync(STREAM_BACKOFF_MS[0]);
		await flush();

		// The retry is a second attempt: still exactly one socket, one start.
		expect(constructions()).toBe(2);
		expect(sockets.map((socket) => socket.starts)).toEqual([1, 1]);
		handle.close();
	});

	it('keeps public and local streams separate from home', async () => {
		const { hub, sockets, connect } = fakeHub();
		const home = hub.subscribe('home');
		const local = hub.subscribe('local');
		await flush();
		expect(connect).toHaveBeenCalledTimes(2);
		expect(sockets.length).toBe(2);
		expect(hub.size).toBe(2);
		home.close();
		local.close();
		expect(sockets.every((socket) => socket.stopped)).toBe(true);
	});

	it('attaches an error handler to the started socket, so an emitted error never throws', async () => {
		const { hub, sockets } = fakeHub();
		const handle = hub.subscribe('home');
		await flush();

		// The factory has already started it; the listener the hub binds must
		// exist before the socket can dispatch anything.
		expect(sockets[0].starts).toBe(1);
		expect(sockets[0].has('error')).toBe(true);
		expect(() => sockets[0].emit('error', new Error('socket dropped'))).not.toThrow();
		expect(handle.state).toBe('retrying');
		handle.close();
	});

	it('retries on the backoff schedule, not on a fixed cadence', async () => {
		const { hub, sockets, connect } = fakeHub();
		const states: string[] = [];
		const handle = hub.subscribe('home');
		handle.onStateChange((state) => states.push(state));
		await flush();

		sockets[0].emit('error', new Error('boom'));
		expect(connect).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(999);
		expect(connect).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(1);
		expect(connect).toHaveBeenCalledTimes(2);
		await flush();
		expect(handle.state).toBe('retrying');

		// Second failure waits 2s, not the same 1s.
		sockets[1].emit('error', new Error('boom'));
		await vi.advanceTimersByTimeAsync(1_999);
		expect(connect).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(1);
		expect(connect).toHaveBeenCalledTimes(3);

		expect(states).toEqual(['retrying']);
		handle.close();
	});

	it('resets the schedule once a socket connects', async () => {
		const { hub, sockets, connect } = fakeHub();
		const handle = hub.subscribe('home');
		await flush();

		sockets[0].emit('error', new Error('boom'));
		await vi.advanceTimersByTimeAsync(1_000);
		await flush();
		sockets[1].emit('connect');
		expect(handle.state).toBe('open');

		sockets[1].emit('error', new Error('boom again'));
		await vi.advanceTimersByTimeAsync(1_000);
		expect(connect).toHaveBeenCalledTimes(3);
		handle.close();
	});

	it('stops retrying at the ceiling and logs once per state change', async () => {
		const { hub, sockets, connect, log } = fakeHub();
		const handle = hub.subscribe('home');
		await flush();

		for (let attempt = 0; attempt < STREAM_MAX_ATTEMPTS; attempt += 1) {
			sockets[sockets.length - 1].emit('error', new Error('boom'));
			const delay = backoffDelay(attempt + 1);
			expect(delay).not.toBe(null);
			await vi.advanceTimersByTimeAsync(delay as number);
			await flush();
		}

		// One more failure exhausts the schedule: no new socket is opened.
		sockets[sockets.length - 1].emit('error', new Error('boom'));
		expect(handle.state).toBe('failed');
		const connectCount = connect.mock.calls.length;
		await vi.advanceTimersByTimeAsync(600_000);
		expect(connect.mock.calls.length).toBe(connectCount);

		// One log for entering "retrying", one for "gave up": not one per attempt.
		expect(log.length).toBe(2);
		expect(log[0]).toContain('retrying with backoff');
		expect(log[1]).toContain('using REST polling');
		handle.close();
	});

	it('schedules one retry when a failing socket reports twice before the timer fires', async () => {
		const { hub, sockets, connect } = fakeHub();
		const handle = hub.subscribe('home');
		await flush();

		// A browser can report the same dead connection more than once, and the
		// hub is the only thing holding the retry schedule: two errors must not
		// become two timers racing to open two sockets.
		sockets[0].emit('error', new Error('boom'));
		sockets[0].emit('error', new Error('boom again'));

		await vi.advanceTimersByTimeAsync(60_000);
		await flush();

		expect(connect).toHaveBeenCalledTimes(2);
		expect(sockets.length).toBe(2);
		expect(sockets[1].starts).toBe(1);

		const delivered: string[] = [];
		handle.onUpdate((status) => delivered.push(status.id));
		sockets[1].emit('update', { id: 'from-live-socket' });
		sockets[0].emit('update', { id: 'from-stale-socket' });
		expect(delivered).toEqual(['from-live-socket']);
		handle.close();
	});

	it('ignores a late error from a socket a retry has already replaced', async () => {
		const { hub, sockets, connect } = fakeHub();
		const handle = hub.subscribe('home');
		await flush();

		sockets[0].emit('error', new Error('boom'));
		await vi.advanceTimersByTimeAsync(1_000);
		await flush();
		expect(sockets[1].starts).toBe(1);

		// The old socket's `error` can land after the retry's socket is live.
		// It must not stop the healthy one or buy another backoff step.
		sockets[0].emit('error', new Error('late boom'));

		expect(sockets[1].stopped).toBe(false);
		expect(handle.state).toBe('retrying');
		await vi.advanceTimersByTimeAsync(60_000);
		expect(connect).toHaveBeenCalledTimes(2);
		handle.close();
	});

	it('stops the socket when the last subscriber leaves while a connect is in flight', async () => {
		const { hub, sockets, connect } = fakeHub();
		const handle = hub.subscribe('home');
		handle.onUpdate(() => {
			throw new Error('a closed handle must not receive updates');
		});

		handle.close();
		await flush();

		// The factory had already started the socket by the time it resolved, so
		// there is nothing to "not start": the hub's job is to close it, once.
		expect(connect).toHaveBeenCalledTimes(1);
		expect(sockets[0].starts).toBe(1);
		expect(sockets[0].stopped).toBe(true);
		expect(sockets[0].has('update')).toBe(false);
		expect(hub.size).toBe(0);
		expect(() => sockets[0].emit('update', { id: 'late' })).not.toThrow();
	});

	it('hands out a fresh connection after a failed one is released', async () => {
		const { hub, sockets, connect } = fakeHub();
		const first = hub.subscribe('home');
		await flush();

		for (let attempt = 0; attempt < STREAM_MAX_ATTEMPTS; attempt += 1) {
			sockets[sockets.length - 1].emit('error', new Error('boom'));
			await vi.advanceTimersByTimeAsync(backoffDelay(attempt + 1) as number);
			await flush();
		}
		sockets[sockets.length - 1].emit('error', new Error('boom'));
		expect(first.state).toBe('failed');

		first.close();
		expect(hub.size).toBe(0);

		const second = hub.subscribe('home');
		await flush();
		expect(connect).toHaveBeenCalledTimes(STREAM_MAX_ATTEMPTS + 2);
		expect(second.state).toBe('connecting');
		second.close();
	});

	it('stops the socket and cancels a pending retry when the last subscriber leaves', async () => {
		const { hub, sockets, connect } = fakeHub();
		const handle = hub.subscribe('home');
		await flush();

		sockets[0].emit('error', new Error('boom'));
		expect(handle.state).toBe('retrying');
		handle.close();
		expect(handle.state).toBe('closed');
		await vi.advanceTimersByTimeAsync(60_000);
		expect(connect).toHaveBeenCalledTimes(1);
		expect(hub.size).toBe(0);
	});
});

/**
 * megalodon reports a *graceful* close (code 1000) as `close`, and
 * a close with any other code as nothing at all (it silently reconnects). An
 * error-only listener therefore misses the whole class of "the connection went
 * away", which is the class a network change or a server restart produces.
 */
describe('StreamHub close handling', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('treats a closed socket as a failure, not as silence', async () => {
		const { hub, sockets, connect } = fakeHub();
		const states: string[] = [];
		const handle = hub.subscribe('home');
		handle.onStateChange((state) => states.push(state));
		await flush();
		sockets[0].emit('connect');
		expect(handle.state).toBe('open');

		sockets[0].emit('close');

		// The hub owns the retry now: same backoff as an `error`, and the dead
		// socket is stopped rather than left to heal on megalodon's fixed loop.
		expect(handle.state).toBe('retrying');
		expect(sockets[0].stopped).toBe(true);
		expect(states).toEqual(['open', 'retrying']);

		await vi.advanceTimersByTimeAsync(1_000);
		await flush();
		expect(connect).toHaveBeenCalledTimes(2);
		handle.close();
	});

	it('counts a close against the ceiling so it gives up like any other failure', async () => {
		const { hub, sockets } = fakeHub();
		const handle = hub.subscribe('home');
		await flush();

		for (let attempt = 0; attempt < STREAM_MAX_ATTEMPTS; attempt += 1) {
			sockets[sockets.length - 1].emit('close');
			await vi.advanceTimersByTimeAsync(backoffDelay(attempt + 1) as number);
			await flush();
		}
		sockets[sockets.length - 1].emit('close');
		expect(handle.state).toBe('failed');
		handle.close();
	});

	it('opens no second socket when the last subscriber leaves after a close', async () => {
		const { hub, sockets, connect } = fakeHub();
		const handle = hub.subscribe('home');
		await flush();

		// A close arms our retry; closing the handle must cancel it, so nothing
		// can appear behind the subscriber's back.
		sockets[0].emit('close');
		handle.close();
		await vi.advanceTimersByTimeAsync(60_000);

		expect(connect).toHaveBeenCalledTimes(1);
		expect(sockets.length).toBe(1);
		expect(hub.size).toBe(0);
	});

	it('does not mistake its own stop() for a failure', async () => {
		// megalodon closes the raw socket with code 1000 when *we* call stop(),
		// which lands on the same emitter as a server-side close (immediately,
		// for a transport that reports synchronously).
		const sockets: FakeSocket[] = [];
		const hub = new StreamHub(
			vi.fn(async () => {
				const socket = new FakeSocket();
				const stop = socket.stop.bind(socket);
				socket.stop = () => {
					stop();
					socket.emit('close');
				};
				sockets.push(socket);
				return socket;
			}),
			() => {}
		);
		const handle = hub.subscribe('home');
		await flush();

		handle.close();

		expect(handle.state).toBe('closed');
		expect(hub.size).toBe(0);
		// A self-inflicted close must not have armed a retry for a released hub.
		await vi.advanceTimersByTimeAsync(60_000);
		expect(sockets.length).toBe(1);
	});

	it('sweeps up a socket the library resurrects after stop()', async () => {
		const { hub, sockets } = fakeHub();
		const handle = hub.subscribe('home');
		await flush();
		expect(sockets[0].stops).toBe(0);

		handle.close();
		expect(sockets[0].stops).toBe(1);

		// `stop()` cannot cancel a reconnect megalodon already armed; the leash
		// is a second stop, just past the library's own interval.
		await vi.advanceTimersByTimeAsync(STOP_LEASH_MS - 1);
		expect(sockets[0].stops).toBe(1);
		await vi.advanceTimersByTimeAsync(1);
		expect(sockets[0].stops).toBe(2);
	});
});
