/**
 * Realtime stream hub: one socket per stream kind, many subscribers, and a
 * single place that owns the failure policy.
 *
 * Why this exists (issue #117): both streaming call sites used to open their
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
 * - Repeated failures back off (`STREAM_BACKOFF_MS`) instead of reconnecting on
 *   a fixed cadence, and stop after the last step: the REST poll the components
 *   already run takes over. The state is logged once per transition, not once
 *   per attempt.
 * - Streaming stays best-effort: a failed connection never rejects, never
 *   throws, and never blocks the fetched feed.
 *
 * Not owned here: megalodon also reconnects on its own when a socket *closes*
 * without an `error` event (server-side idle close). This hub cannot see that
 * and cannot cancel the retry megalodon has already armed (see
 * `learnings/servers.md`), so such a connection heals on megalodon's fixed 10s
 * loop rather than the backoff schedule below. Delivery stays correct: events
 * from a socket this hub no longer holds are dropped.
 */
import type { Entity } from 'megalodon';

/** The timeline kinds a realtime streaming socket can be opened for. */
export type TimelineStreamKind = 'home' | 'public' | 'local' | 'list';

/** Lifecycle state of a stream connection, surfaced to subscribers. */
export type StreamState = 'connecting' | 'open' | 'retrying' | 'failed' | 'closed';

/** The subset of megalodon's `WebSocketInterface` a connection needs. */
export interface StreamSocket {
	on(event: string, listener: (...args: any[]) => void): unknown;
	start(): void;
	stop(): void;
}

/** Opens a fresh socket for a stream. Rejects when the server cannot be reached. */
export type StreamConnect = (kind: TimelineStreamKind, listId?: string) => Promise<StreamSocket>;

/** Delay in milliseconds before each retry, in order. Its length is the ceiling. */
export const STREAM_BACKOFF_MS: readonly number[] = [1_000, 2_000, 5_000, 10_000, 30_000];

/** How many times a failing stream is retried (one per backoff step) before giving up. */
export const STREAM_MAX_ATTEMPTS = STREAM_BACKOFF_MS.length;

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
				// The fix for #117: a default error listener before the socket
				// starts, so an emitted error can never become an unhandled throw.
				socket.on('error', (error: unknown) => {
					if (current()) this.handleFailure(error);
				});
				socket.start();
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
		this.socket.stop();
		this.socket = null;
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
