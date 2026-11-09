/**
 * Realtime stream hub: one socket per stream kind, many subscribers, and a
 * single place that owns the failure policy.
 *
 * Why this exists: both streaming call sites used to open their
 * own socket and attach only data handlers. `WebSocketInterface` is an
 * EventEmitter, so an emitted `error` with no listener throws, and the caller
 * was responsible for a handler it could forget. On top of that, Home mounted
 * two sockets for the same `home` stream.
 *
 * Design:
 *
 * - `StreamHub.subscribe(kind, listId?)` returns a `StreamHandle`. All
 *   subscribers of the same key share one connection, so a second subscriber
 *   costs nothing and closing one does not disturb the other.
 * - The connection attaches `error`, `connect`, `update`, `delete` and
 *   `notification` handlers itself, so no caller can forget the error path.
 * - Opening and starting a socket is the *factory's* job; this hub only
 *   binds handlers, retries and sweeps. It used to start the socket too, and a
 *   second `start()` resets a connection that is still CONNECTING, see the
 *   ownership note on `StreamConnect`.
 * - Repeated failures back off (`STREAM_BACKOFF_MS`) instead of reconnecting on
 *   a fixed cadence, and stop after the last step: the REST poll the components
 *   already run takes over. The state is logged once per transition, not once
 *   per attempt.
 * - Streaming stays best-effort: a failed connection never rejects, never
 *   throws, and never blocks the fetched feed.
 * - A socket that closes *without* an `error` (network change, server restart,
 *   laptop sleep) goes through the same failure path: the hub listens for
 *   `close` too. See the library notes below for the part it
 *   cannot see.
 *
 * Not owned, but contained: megalodon reconnects on its own fixed 10s loop when
 * a socket closes with a code other than 1000, and `stop()` does not cancel a
 * reconnect that is already armed. Two consequences
 * and what this hub does about them:
 *
 * - that close emits no event at all, so the hub cannot report it: delivery
 *   still works (megalodon rebinds the same emitter, which is the one this hub
 *   holds) but the state stays `open`. Nothing in the public API exposes it.
 * - `stop()` cannot cancel the armed retry, which will open a socket nobody
 *   holds. Every stop therefore arms a leash: one late `stop()` after the
 *   library's own interval, which closes whatever it resurrected. A 1000 close
 *   (the one the hub can see, and the one its own `stop()` causes) is not
 *   retried by the library, so the leash always has the last word.
 */
import type { Entity } from 'megalodon';

/** The timeline kinds a realtime streaming socket can be opened for. */
export type TimelineStreamKind = 'home' | 'public' | 'local' | 'list';

/** Lifecycle state of a stream connection, surfaced to subscribers. */
export type StreamState = 'connecting' | 'open' | 'retrying' | 'failed' | 'closed';

/**
 * The subset of megalodon's `WebSocketInterface` a connection needs.
 *
 * No `start()`: the socket handed over is already started, and starting it a
 * second time is the bug this shape exists to prevent.
 */
export interface StreamSocket {
	on(event: string, listener: (...args: any[]) => void): unknown;
	stop(): void;
}

/**
 * Opens a stream's socket **and starts it**, resolving with the started socket.
 * Rejects when the server cannot be reached.
 *
 * Ownership of `start()` is the point. megalodon's `client.socket()`
 * calls `streaming.start()` before it returns the socket, in every adapter
 * (mastodon / pleroma / gotosocial / firefish / friendica `api_client.js`). The
 * hub used to call `start()` again, which runs `_startWebSocketConnection()` →
 * `_resetConnection()`: it closed the socket that was still CONNECTING, the
 * browser reported that as 1006, and `_bindSocket`'s `onclose` armed the
 * library's own 10 s reconnect. That reconnect later opened a socket nobody
 * owned and closed the healthy one on its way in, so no attempt ever settled.
 */
export type StreamConnect = (kind: TimelineStreamKind, listId?: string) => Promise<StreamSocket>;

/** Delay in milliseconds before each retry, in order. Its length is the ceiling. */
export const STREAM_BACKOFF_MS: readonly number[] = [1_000, 2_000, 5_000, 10_000, 30_000];

/** How many times a failing stream is retried (one per backoff step) before giving up. */
export const STREAM_MAX_ATTEMPTS = STREAM_BACKOFF_MS.length;

/**
 * megalodon's own reconnect interval, in milliseconds. Private to
 * the library (`_reconnectInterval = 10000`, `_reconnectMaxAttempts =
 * Infinity`), read from `node_modules/megalodon/lib/esm/mastodon/web_socket.js`
 * rather than from its types. It matters here only because `stop()` cannot
 * cancel a reconnect that interval has already armed.
 */
export const LIBRARY_RECONNECT_MS = 10_000;

/**
 * When to sweep a stopped socket, in milliseconds: just past the library's
 * reconnect, so the late `stop()` lands after any resurrection it planned.
 */
export const STOP_LEASH_MS = LIBRARY_RECONNECT_MS + 500;

/**
 * Wait before retry number `attempt` (1-based), or `null` once the schedule is
 * exhausted, meaning "stop retrying and leave it to the REST polling".
 */
export function backoffDelay(attempt: number): number | null {
	if (attempt < 1) return STREAM_BACKOFF_MS[0];
	return STREAM_BACKOFF_MS[attempt - 1] ?? null;
}

export type StreamListener<T> = (value: T) => void;
export type Unsubscribe = () => void;

/** What a component gets back: its own view of a shared connection. */
export interface StreamHandle {
	/** Current state of the underlying connection. */
	readonly state: StreamState;
	onUpdate(listener: StreamListener<Entity.Status>): Unsubscribe;
	onDelete(listener: StreamListener<string>): Unsubscribe;
	onNotification(listener: StreamListener<Entity.Notification>): Unsubscribe;
	onStateChange(listener: StreamListener<StreamState>): Unsubscribe;
	/** Detach this subscriber; the socket closes when the last one leaves. */
	close(): void;
}

/** One socket shared by every subscriber of the same stream key. */
class StreamConnection {
	state: StreamState = 'connecting';

	readonly updates = new Set<StreamListener<Entity.Status>>();
	readonly deletes = new Set<StreamListener<string>>();
	readonly notifications = new Set<StreamListener<Entity.Notification>>();
	readonly states = new Set<StreamListener<StreamState>>();

	private socket: StreamSocket | null = null;
	private subscribers = 0;
	private attempts = 0;
	private timer: ReturnType<typeof setTimeout> | null = null;
	/** Late stops owed to sockets the library may reopen. Self-clearing. */
	private readonly leashes = new Set<ReturnType<typeof setTimeout>>();
	private disposed = false;

	constructor(
		private readonly kind: TimelineStreamKind,
		private readonly listId: string | undefined,
		private readonly connect: StreamConnect,
		private readonly onEmpty: () => void,
		private readonly log: (message: string) => void
	) {}

	subscribe(): StreamHandle {
		this.subscribers += 1;
		if (this.subscribers === 1) this.start(true);

		const owned: Unsubscribe[] = [];
		let closed = false;
		const connection = this;

		const add = <T>(set: Set<StreamListener<T>>, listener: StreamListener<T>): Unsubscribe => {
			set.add(listener);
			const off = () => {
				set.delete(listener);
			};
			owned.push(off);
			return off;
		};

		return {
			get state() {
				return connection.state;
			},
			onUpdate(listener) {
				return add(connection.updates, listener);
			},
			onDelete(listener) {
				return add(connection.deletes, listener);
			},
			onNotification(listener) {
				return add(connection.notifications, listener);
			},
			onStateChange(listener) {
				return add(connection.states, listener);
			},
			close() {
				if (closed) return;
				closed = true;
				for (const off of owned) off();
				connection.release();
			}
		};
	}

	private label(): string {
		return this.listId ? `${this.kind} list ${this.listId} stream` : `${this.kind} stream`;
	}

	private start(first: boolean): void {
		if (first) this.setState('connecting');
		this.connect(this.kind, this.listId)
			.then((socket) => {
				if (this.disposed) {
					socket.stop();
					return;
				}
				this.socket = socket;
				// The socket arrives already started. Binding here is still early
				// enough: the factory resolves on a microtask, and a WebSocket
				// dispatches open/error/close as tasks, so no listener can miss one.
				// Every handler belongs to the socket that produced it. A socket a
				// retry has already replaced keeps emitting until its close lands
				// (and megalodon re-binds the same emitter on its own reconnect),
				// so an unguarded `error` would stop the healthy successor and an
				// unguarded `update` would deliver every status twice.
				const current = () => this.socket === socket;
				socket.on('update', (status: Entity.Status) => {
					if (!current()) return;
					for (const listener of this.updates) listener(status);
				});
				socket.on('delete', (id: string) => {
					if (!current()) return;
					for (const listener of this.deletes) listener(id);
				});
				socket.on('notification', (notification: Entity.Notification) => {
					if (!current()) return;
					for (const listener of this.notifications) listener(notification);
				});
				socket.on('connect', () => {
					if (current()) this.handleOpen();
				});
				// The fix: a default error listener bound before any event
				// can be dispatched, so an emitted error can never become an
				// unhandled throw. (The factory started the socket, so this is the
				// first tick in which it could emit, see the note above.)
				socket.on('error', (error: unknown) => {
					if (current()) this.handleFailure(error);
				});
				// The fix: a server-side close (code 1000) is reported as
				// `close`, never as `error`, so an error-only listener left the
				// hub waiting on a socket that was already gone. Same failure
				// path: our backoff, our ceiling, our "fall back to REST" state.
				socket.on('close', () => {
					if (current()) this.handleFailure('the socket closed');
				});
			})
			.catch((error: unknown) => this.handleFailure(error));
	}

	private handleOpen(): void {
		if (this.disposed) return;
		this.attempts = 0;
		this.setState('open');
	}

	private handleFailure(error: unknown): void {
		if (this.disposed) return;
		this.stopSocket();
		this.attempts += 1;
		const delay = backoffDelay(this.attempts);
		if (delay === null) {
			this.log(`[stream] ${this.label()} gave up after repeated failures, using REST polling`);
			this.setState('failed');
			return;
		}
		if (this.state !== 'retrying') {
			this.log(`[stream] ${this.label()} unavailable, retrying with backoff (${errorText(error)})`);
		}
		this.setState('retrying');
		// One retry in flight at a time: a second failure before the timer fires
		// replaces the schedule instead of leaving a second timer to open a
		// second socket (the first would then never be stopped).
		if (this.timer) clearTimeout(this.timer);
		this.timer = setTimeout(() => {
			this.timer = null;
			if (!this.disposed) this.start(false);
		}, delay);
	}

	private setState(next: StreamState): void {
		if (this.state === next) return;
		this.state = next;
		for (const listener of this.states) listener(next);
	}

	private stopSocket(): void {
		if (!this.socket) return;
		const socket = this.socket;
		// Detach BEFORE stopping: megalodon's own `stop()` closes the raw socket
		// with code 1000, and 1000 is the one close code it reports as `close`.
		// A close this hub caused is not a failure, and must not buy a retry.
		this.socket = null;
		socket.stop();
		// megalodon may have a reconnect armed that `stop()` does not cancel.
		this.leash(socket);
	}

	/**
	 * Close a socket again after the library's own reconnect window.
	 *
	 * `stop()` sets `_connectionClosed`, but an already-armed `_reconnect`
	 * callback never reads it: it reopens the socket ~10s later, unowned. A late
	 * `stop()` is the only lever the public interface offers, and it is
	 * enough: the resurrected socket is closed with code 1000, which the library
	 * does not retry, so one sweep ends it.
	 */
	private leash(socket: StreamSocket): void {
		const timer = setTimeout(() => {
			this.leashes.delete(timer);
			try {
				socket.stop();
			} catch {
				// already gone
			}
		}, STOP_LEASH_MS);
		this.leashes.add(timer);
	}

	private release(): void {
		this.subscribers -= 1;
		if (this.subscribers <= 0) this.dispose();
	}

	private dispose(): void {
		if (this.disposed) return;
		this.disposed = true;
		this.stopSocket();
		if (this.timer) {
			clearTimeout(this.timer);
			this.timer = null;
		}
		this.setState('closed');
		this.updates.clear();
		this.deletes.clear();
		this.notifications.clear();
		this.states.clear();
		this.onEmpty();
	}
}

function errorText(error: unknown): string {
	if (error instanceof Error) return error.message;
	if (typeof error === 'string') return error;
	return 'no detail';
}

/**
 * Registry of shared connections, keyed by kind + list id. A hub is created
 * once by `openStream`; tests build their own with a fake connector.
 */
export class StreamHub {
	private readonly connections = new Map<string, StreamConnection>();

	constructor(
		private readonly connect: StreamConnect,
		private readonly log: (message: string) => void = (message) => console.warn(message)
	) {}

	/** Subscribe to a stream, sharing the socket with every other subscriber. */
	subscribe(kind: TimelineStreamKind, listId?: string): StreamHandle {
		const key = `${kind}:${listId ?? ''}`;
		let connection = this.connections.get(key);
		if (!connection) {
			connection = new StreamConnection(
				kind,
				listId,
				this.connect,
				() => this.connections.delete(key),
				this.log
			);
			this.connections.set(key, connection);
		}
		return connection.subscribe();
	}

	/** Live connections held by the hub (diagnostics and tests). */
	get size(): number {
		return this.connections.size;
	}
}
