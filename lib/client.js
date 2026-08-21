window.__ModuleLoader__.load({
	id: "dsh-plugin-session-delete",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");
		let _deepseek_ai_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
		//#region lib/client/DeleteConfirmModal.css
		const css = ".sdDeleteAction{min-width:72px}.sdDeleteError,.sdDeleteStatus{margin-top:8px;font-size:12px;line-height:18px}.sdDeleteError{color:var(--dsw-alias-state-error-primary)}.sdDeleteStatus{color:var(--dsw-alias-label-secondary)}";
		const tagId = "dsh-plugin-session-delete/DeleteConfirmModal.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-plugin-session-delete";
			tag.dataset.pluginCss = tagId;
			tag.textContent = css;
			document.head.appendChild(tag);
		}
		const cssClass = {
			"deleteAction": "sdDeleteAction",
			"deleteError": "sdDeleteError",
			"deleteStatus": "sdDeleteStatus"
		};
		//#endregion
		//#region lib/client/locales.js
		/**
		* `session-delete` namespace dictionaries: the delete-confirm dialog
		* strings (the sidebar menu label lives in the workspace browser's own
		* dictionary, since the core renders the menu item).
		*/
		const zh = {
			"title": "删除会话",
			"desc": "彻底删除会话“{name}”以及它在磁盘上的全部记录，此操作不可撤销。",
			"pending": "正在删除会话…",
			"confirm": "删除会话",
			"cancel": "取消",
			"close": "关闭"
		};
		const en = {
			"title": "Delete session",
			"desc": "This permanently deletes session “{name}” and all of its records on disk. This action cannot be undone.",
			"pending": "Deleting session…",
			"confirm": "Delete session",
			"cancel": "Cancel",
			"close": "Close"
		};
		const NS = "session-delete";
		//#endregion
		//#region lib/client/index.js
		/**
		* Browser half of dsh-plugin-session-delete. Mounts the
		* `sessionDelete/delete` Remote descriptor (matching the Host service's
		* SRC-derived endpoint), provides the `sessionDelete` client service the
		* workspace browser's row menu delegates to, and renders the destructive
		* confirm dialog into the `shell.overlay` list slot (the Modal itself
		* portals to document.body). On success the local list mirror drops the
		* session and, when it was the current selection, a fresh session opens
		* in the same workspace.
		*/
		/** Strict-codec passthrough schema: the Host SRC endpoint carries no compiled schema. */
		const passthroughSchema = { parse: (value) => value };
		/** The Remote contribution this bundle mounts. */
		const contribution = {
			package: "dsh-plugin-session-delete",
			descriptors: [{
				id: "dsh-plugin-session-delete#sessionDelete/delete",
				service: "sessionDelete",
				namespace: "sessionDelete",
				method: "delete",
				invocation: { kind: "direct" },
				parameters: [{
					name: "request",
					wire: "request",
					source: "json",
					codec: {
						mode: "strict",
						typeSymbol: "dsh-plugin-session-delete/types#SessionDeleteRequest",
						schema: passthroughSchema
					}
				}],
				result: {
					mode: "strict",
					typeSymbol: "dsh-plugin-session-delete/types#SessionDeleteResult",
					schema: passthroughSchema
				}
			}]
		};
		/** Delete-flow state shared by the service and the confirm dialog. */
		let flowTarget = null;
		let flowBusy = false;
		let flowError = null;
		const flowListeners = /* @__PURE__ */ new Set();
		/** Cached snapshot: useSyncExternalStore requires an identity-stable object between changes. */
		let flowSnapshot = {
			target: flowTarget,
			busy: flowBusy,
			error: flowError
		};
		const flowSource = {
			getSnapshot: () => flowSnapshot,
			subscribe: (listener) => {
				flowListeners.add(listener);
				return () => {
					flowListeners.delete(listener);
				};
			}
		};
		const flowNotify = () => {
			flowSnapshot = {
				target: flowTarget,
				busy: flowBusy,
				error: flowError
			};
			for (const listener of [...flowListeners]) listener();
		};
		/** Required services: the Remote mount, the session/workspace mirrors, the overlay slot, and the locale seat. */
		const inject = ["remote", "sessions", "workspaces", "slots", "locale"];
		/**
		* Client plugin body.
		* @param ctx - client root context.
		* @returns disposer after the Remote namespace is mounted.
		*/
		async function apply(ctx) {
			const disposeMount = await ctx.remote.$mount(contribution);
			const remoteDelete = (payload) => {
				const namespace = ctx.get("remote.sessionDelete");
				if (namespace === void 0) return Promise.resolve({
					ok: false,
					error: {
						code: "unavailable",
						message: "sessionDelete remote is not mounted"
					}
				});
				return namespace.delete(payload);
			};
			const service = {
				/** Open the confirm dialog for one session row. */
				requestDelete(sessionId, title) {
					flowTarget = { sessionId, title };
					flowBusy = false;
					flowError = null;
					flowNotify();
				},
				/** Dismiss the confirm dialog. */
				cancelDelete() {
					if (flowBusy) return;
					flowTarget = null;
					flowError = null;
					flowNotify();
				},
				/** Run the erasure; on success drop the local mirror row and, if it was current, open a fresh session. */
				async confirmDelete() {
					if (flowBusy || flowTarget === null) return;
					flowBusy = true;
					flowError = null;
					flowNotify();
					const { sessionId } = flowTarget;
					try {
						const result = await remoteDelete({ sessionId });
						if (!result.ok) {
							flowError = `${result.error.message}${result.error.code === void 0 ? "" : ` (${result.error.code})`}`;
							flowBusy = false;
							flowNotify();
							return;
						}
						flowTarget = null;
						flowBusy = false;
						flowNotify();
						ctx.sessions.remove(sessionId);
						const workspaces = ctx.workspaces.list.getSnapshot();
						const current = ctx.sessions.list.getSnapshot().current;
						if (current === sessionId) {
							const workspaceId = workspaces.items.find((workspace) => workspace.sessionIds.includes(sessionId))?.workspaceId;
							ctx.workspaces.startSession(workspaceId);
						}
					} catch (reason) {
						flowError = reason instanceof Error ? reason.message : String(reason);
						flowBusy = false;
						flowNotify();
					}
				}
			};
			ctx.reflect.provide("sessionDelete", service, void 0);
			ctx.effect(() => ctx.locale.register(NS, {
				zh,
				en
			}), "session-delete: dictionaries");
			ctx.slots.inject("shell.overlay", () => ctx.slots.register({
				name: "shell.overlay",
				id: "session-delete-confirm",
				order: 100,
				locale: NS,
				inject: () => ({
					onCancelDelete: () => service.cancelDelete(),
					onConfirmDelete: () => service.confirmDelete()
				})
			}, DeleteConfirmModal));
			return async () => {
				await disposeMount();
			};
		}
		/**
		* The destructive confirm dialog. Rendered from the shell overlay (the
		* Modal portals to document.body); null-renders while no session is
		* pending deletion.
		* @param props - overlay seat plus the service callbacks.
		* @returns the dialog element, or null.
		*/
		function DeleteConfirmModal({ onCancelDelete, onConfirmDelete, t }) {
			const flow = react.useSyncExternalStore(flowSource.subscribe, flowSource.getSnapshot);
			if (flow.target === null) return null;
			return (0, react_jsx_runtime.jsxs)(_deepseek_ai_dsh_client_ui_primitives.Modal, {
				open: true,
				onClose: onCancelDelete,
				closeLabel: t("close"),
				title: t("title"),
				description: t("desc", { name: flow.target.title }),
				footer: (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [(0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					variant: "outline",
					disabled: flow.busy,
					onClick: onCancelDelete,
					children: t("cancel")
				}), (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					variant: "outline",
					className: cssClass.deleteAction,
					disabled: flow.busy,
					onClick: onConfirmDelete,
					children: t("confirm")
				})] }),
				children: [flow.busy && (0, react_jsx_runtime.jsx)("div", {
					className: cssClass.deleteStatus,
					role: "status",
					children: t("pending")
				}), flow.error !== null && (0, react_jsx_runtime.jsx)("div", {
					className: cssClass.deleteError,
					role: "alert",
					children: flow.error
				})]
			});
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map
