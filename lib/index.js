import { createHash } from "node:crypto";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { Remote, TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";

/**
* dsh-plugin-session-delete — host half.
*
* Exposes the `sessionDelete/delete` Remote endpoint (Typert SRC discovery:
* the Gateway derives the descriptor from this service's own binding and
* method signature at runtime). One call permanently erases a session:
*  1. disposes the live agent if one is attached (through AgentLoop's public
*     per-agent teardown),
*  2. removes the session log directory from disk (JSONL backend `delete`),
*  3. drops the session's projection-cache rows,
*  4. removes every workspace-accounting reference and archive-set entry,
*  5. best-effort cleanup of the session's spill directory,
* then broadcasts `session/erased` so every connected browser removes the
* row (the Host stream already forwards that event as `host/session-removed`).
*
* Mount as a loader row: `- id: session-delete\n  name: dsh-plugin-session-delete`.
*/
const initializers = [];
Remote("delete")(void 0, {
	kind: "method",
	name: "delete",
	static: false,
	private: false,
	addInitializer: (fn) => initializers.push(fn)
});

/** The plugin Service; the loader instantiates it from the default export. */
class SessionDeleteService extends TypertRemoteService {
	/** Required services; optional peers (spillStore) resolve lazily via ctx.get. */
	static inject = [
		"agents",
		"sessions",
		"sessionPersistence",
		"sessionProjectionCache",
		"workspaceRegistry",
		"agentLoop"
	];
	/** Apply the @Remote("delete") marker (the TS decorator compiles to this). */
	resolved = (() => {
		for (const fn of initializers) fn.call(this);
	})();
	constructor(ctx) {
		super(ctx, "sessionDelete");
	}
	/**
	* Permanently erase one session and every artifact it owns.
	* @param request - `{ sessionId }` payload.
	* @param signal - optional cancellation (SRC cancellation parameter).
	* @returns `{ deleted: true }` once every artifact is gone.
	* @throws when the session is unknown, live but not stoppable, or an
	*   artifact removal failed (the Gateway wraps the rejection).
	*/
	async delete(request, signal) {
		const sessionId = request.sessionId;
		const ctx = this.ctx;
		const agents = ctx.get("agents");
		const sessions = ctx.get("sessions");
		const live = agents?.get(sessionId);
		const attached = sessions?.get(sessionId);
		const subagentOwned = live?.session.header.origin === "subagent" || attached?.header.origin === "subagent";
		if (subagentOwned) throw new Error(`cannot delete session "${sessionId}": it is owned by subagent routing`);
		const persistence = ctx.get("sessionPersistence");
		let persisted = false;
		if (persistence !== void 0) {
			const headers = await persistence.list(signal);
			persisted = headers.some((header) => header.id === sessionId);
		}
		let found = live !== void 0 || attached !== void 0 || persisted;
		if (live !== void 0 || attached !== void 0) {
			const agentLoop = ctx.get("agentLoop");
			const dispose = agentLoop?.disposeAgent?.(sessionId);
			/* disposeAgent invokes the teardown and returns its settled promise. */
			if (dispose === void 0) throw new Error(`cannot delete live session "${sessionId}": its lifecycle handle is unavailable`);
			await dispose;
		}
		const failures = [];
		if (persistence !== void 0) try {
			/* NOTE: never `||=` here — the RHS must run even when the session
			* was found live; a short-circuit would skip the artifact erasure. */
			found = (await persistence.delete(sessionId, signal)) || found;
		} catch (error) {
			failures.push(`session log: ${String(error)}`);
		}
		const projectionCache = ctx.get("sessionProjectionCache");
		if (projectionCache !== void 0) try {
			found = (await projectionCache.delete(sessionId)) || found;
		} catch (error) {
			failures.push(`projection cache: ${String(error)}`);
		}
		const workspaceRegistry = ctx.get("workspaceRegistry");
		if (workspaceRegistry !== void 0) try {
			found = (await workspaceRegistry.deleteSession(sessionId)) || found;
		} catch (error) {
			failures.push(`workspace registry: ${String(error)}`);
		}
		/* A fully unknown id is the only rejection: the cleanup steps are
		* idempotent, so a partially-erased session still converges, and the
		* caller's list mirror drops the row through the session/erased broadcast. */
		if (!found) throw new Error(`session "${sessionId}" not found`);
		const spill = ctx.get("spillStore");
		if (spill !== void 0 && typeof spill.root === "string") try {
			await rm(join(spill.root, `session-${createHash("sha256").update(sessionId).digest("hex").slice(0, 12)}`), {
				recursive: true,
				force: true
			});
		} catch (error) {
			failures.push(`spill cache: ${String(error)}`);
		}
		if (failures.length > 0) throw new Error(`session "${sessionId}" was stopped but its artifacts could not be fully removed: ${failures.join("; ")}`);
		ctx.emit("session/erased", sessionId);
		return { deleted: true };
	}
}
export { SessionDeleteService, SessionDeleteService as default };
