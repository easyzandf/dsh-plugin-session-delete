#!/usr/bin/env node
/**
* apply-patches.mjs — install/verify/revert the core seams dsh-plugin-session-delete
* depends on. Three generic core capabilities the shipped deepseek-harness
* packages do not expose yet:
*   1. dsh-agent-loop         : AgentLoop.disposeAgent(id) — per-agent teardown
*   2. dsh-client-ui-workspace : pluggable session-row delete menu item
*   3. dsh-host-apiproxy      : session/erased host-stream forwarding (multi-tab)
*
* Usage:
*   node apply-patches.mjs [apply|check|revert] [--core <dir>]
*     apply   (default) idempotently apply every patch; skipped when present
*     check   report per-patch status without writing
*     revert  restore the pristine official files (reverse order)
*
* The core directory is auto-detected from the dsh CLI location
* ($HOME/.local/bin/dsh -> install/node_modules/@deepseek-ai) and can be
* overridden with --core or DSH_CORE_DIR.
*/
import { readFile, writeFile, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";

const MODE = process.argv.includes("check") ? "check" : process.argv.includes("revert") ? "revert" : "apply";
const coreFlag = process.argv.indexOf("--core");
const coreOverride = coreFlag >= 0 ? process.argv[coreFlag + 1] : process.env.DSH_CORE_DIR;

async function detectCoreDir() {
  if (coreOverride !== void 0) return coreOverride;
  const candidates = [];
  const bin = join(homedir(), ".local", "bin", "dsh");
  try {
    const resolved = await realpath(bin);
    candidates.push(join(dirname(dirname(dirname(resolved))), "node_modules", "@deepseek-ai"));
  } catch {}
  candidates.push(join(homedir(), ".local", "lib", "node_modules", "@deepseek-ai", "dsh", "node_modules", "@deepseek-ai"));
  for (const c of candidates) {
    try {
      await stat(join(c, "dsh-agent-loop"));
      return c;
    } catch {}
  }
  const which = spawnSync("which", ["dsh"], { encoding: "utf8" });
  if (which.status === 0 && which.stdout.trim() !== "") {
    const resolved = await realpath(which.stdout.trim());
    return join(dirname(dirname(dirname(resolved))), "node_modules", "@deepseek-ai");
  }
  throw new Error("cannot locate the dsh core packages; pass --core <dir> or set DSH_CORE_DIR");
}

const PATCHES = [
 {
  "file": "dsh-agent-loop/lib/index.js",
  "label": "agent-loop: AgentLoop.disposeAgent(id) + id-keyed teardown registry",
  "marker": "disposeAgent(id) {",
  "edits": [
   {
    "old": "\t/** Track one live agent's shared teardown until it has run. */\n\ttrack(dispose) {\n\t\tthis.disposals.set(id, dispose);\n\t\tthis.liveAgents.add(dispose);\n\t\treturn () => {\n\t\t\tif (this.disposals.get(id) === dispose) this.disposals.delete(id);\n\t\t\tthis.liveAgents.delete(dispose);\n\t\t};\n\t}\n",
    "new": "\t/** Track one live agent's shared teardown until it has run. */\n\ttrack(id, dispose) {\n\t\tthis.disposals.set(id, dispose);\n\t\tthis.liveAgents.add(dispose);\n\t\treturn () => {\n\t\t\tif (this.disposals.get(id) === dispose) this.disposals.delete(id);\n\t\t\tthis.liveAgents.delete(dispose);\n\t\t};\n\t}\n\t/** Resolve the exact teardown for one published agent id, if this factory published it. */\n\tdisposeFor(id) {\n\t\treturn this.disposals.get(id);\n\t}\n"
   },
   {
    "old": "\t\tconst untrack = this.ownership.track(dispose);\n",
    "new": "\t\tconst untrack = this.ownership.track(id, dispose);\n"
   },
   {
    "old": "\t/** Restore a materialized exact config identity on remount, or create it on first use. */",
    "new": "\t/**\n\t* Dispose one published agent by its shared agent/session id — the exact\n\t* teardown the factory registered at publication (turn cancellation, scope\n\t* disposal, registry detach, ownership untrack). Session-erasure flows use\n\t* this to stop a live agent before removing its artifacts.\n\t* @param id - the shared agent/session id.\n\t* @returns the settled teardown, or undefined when this loop did not publish an agent with that id.\n\t*/\n\tdisposeAgent(id) {\n\t\tconst dispose = this.ownership.disposeFor(id);\n\t\treturn dispose === void 0 ? void 0 : dispose();\n\t}\n\t/** Restore a materialized exact config identity on remount, or create it on first use. */"
   }
  ]
 },
 {
  "file": "dsh-client-ui-workspace/lib/client.js",
  "label": "ui-workspace: pluggable session-row delete menu item",
  "marker": "onDelete === void 0 ? []",
  "edits": [
   {
    "old": "\t\tfunction SessionNodeItem({ node, currentId, now, onOpen, onRename, onFork, onArchive, drag, flat = false, t }) {",
    "new": "\t\tfunction SessionNodeItem({ node, currentId, now, onOpen, onRename, onFork, onArchive, onDelete, drag, flat = false, t }) {"
   },
   {
    "old": "\t\t\t\t{\n\t\t\t\t\tid: \"archive\",\n\t\t\t\t\tlabel: t(\"menu.archiveSession\"),\n\t\t\t\t\ticon: (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconArchiveOutline20, { size: 16 })\n\t\t\t\t},\n\t\t\t];",
    "new": "\t\t\t\t{\n\t\t\t\t\tid: \"archive\",\n\t\t\t\t\tlabel: t(\"menu.archiveSession\"),\n\t\t\t\t\ticon: (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconArchiveOutline20, { size: 16 })\n\t\t\t\t},\n\t\t\t\t...(onDelete === void 0 ? [] : [{\n\t\t\t\t\tid: \"delete\",\n\t\t\t\t\tlabel: t(\"menu.deleteSession\"),\n\t\t\t\t\ticon: (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconTrashOutline16, {}),\n\t\t\t\t\tdanger: true\n\t\t\t\t}])\n\t\t\t];"
   },
   {
    "old": "\t\t\t\t\t\t\t\tonSelect: (id) => {\n\t\t\t\t\t\t\t\t\tsetMenuOpen(false);\n\t\t\t\t\t\t\t\t\tif (id === \"rename\") onRename(node.id, row.title);\n\t\t\t\t\t\t\t\t\tif (id === \"fork\") onFork(node.id);\n\t\t\t\t\t\t\t\t\tif (id === \"archive\") onArchive(node.id);\n\t\t\t\t\t\t\t\t},",
    "new": "\t\t\t\t\t\t\t\tonSelect: (id) => {\n\t\t\t\t\t\t\t\t\tsetMenuOpen(false);\n\t\t\t\t\t\t\t\t\tif (id === \"rename\") onRename(node.id, row.title);\n\t\t\t\t\t\t\t\t\tif (id === \"fork\") onFork(node.id);\n\t\t\t\t\t\t\t\t\tif (id === \"archive\") onArchive(node.id);\n\t\t\t\t\t\t\t\t\tif (id === \"delete\") onDelete(node.id, row.title);\n\t\t\t\t\t\t\t\t},"
   },
   {
    "old": "onSessionRename, onSessionArchive, insertWorkspaceBefore,",
    "new": "onSessionRename, onSessionArchive, onSessionDelete, insertWorkspaceBefore,"
   },
   {
    "old": "\t\t\t\t\t\t\t\t\t\t\tonArchive: onSessionArchive,",
    "new": "\t\t\t\t\t\t\t\t\t\t\tonArchive: onSessionArchive,\n\t\t\t\t\t\t\t\t\t\t\tonDelete: onSessionDelete,"
   },
   {
    "old": "onSessionRename, onSessionArchive, archivedSessionIds,",
    "new": "onSessionRename, onSessionArchive, onSessionDelete, archivedSessionIds,"
   },
   {
    "old": "\t\t\t\t\t\t\tonArchive: onSessionArchive,\n\t\t\t\t\t\t\tflat: true,",
    "new": "\t\t\t\t\t\t\tonArchive: onSessionArchive,\n\t\t\t\t\t\t\tonDelete: onSessionDelete,\n\t\t\t\t\t\t\tflat: true,"
   },
   {
    "old": "insertWorkspaceBefore, archiveSession, insertSessionBefore,",
    "new": "insertWorkspaceBefore, archiveSession, deleteSession, insertSessionBefore,"
   },
   {
    "old": "\t\t\tconst onSessionArchive = (sessionId) => {\n\t\t\t\tarchiveSession(sessionId).catch((reason) => {\n\t\t\t\t\tconsole.warn(\"session archive rejected:\", reason);\n\t\t\t\t});\n\t\t\t};\n\t\t\t\n",
    "new": "\t\t\tconst onSessionArchive = (sessionId) => {\n\t\t\t\tarchiveSession(sessionId).catch((reason) => {\n\t\t\t\t\tconsole.warn(\"session archive rejected:\", reason);\n\t\t\t\t});\n\t\t\t};\n\t\t\t/* Session deletion is a pluggable capability: the menu item renders\n\t\t\t* only when the injected deleteSession action is present (mounted by\n\t\t\t* the dsh-plugin-session-delete plugin, which owns the confirm dialog\n\t\t\t* and the erasure). */\n\t\t\tconst onSessionDelete = (sessionId, title) => {\n\t\t\t\tdeleteSession?.(sessionId, title);\n\t\t\t};\n"
   },
   {
    "old": "\t\t\t\t\t\t\tonSessionRename,\n\t\t\t\t\t\t\tonSessionArchive,\n\t\t\t\t\t\t\tarchivedSessionIds,",
    "new": "\t\t\t\t\t\t\tonSessionRename,\n\t\t\t\t\t\t\tonSessionArchive,\n\t\t\t\t\t\t\tonSessionDelete,\n\t\t\t\t\t\t\tarchivedSessionIds,"
   },
   {
    "old": "\t\t\t\t\t\t\tonSessionRename,\n\t\t\t\t\t\t\tonSessionArchive,\n\t\t\t\t\t\t\tforkSession,",
    "new": "\t\t\t\t\t\t\tonSessionRename,\n\t\t\t\t\t\t\tonSessionArchive,\n\t\t\t\t\t\t\tonSessionDelete,\n\t\t\t\t\t\t\tforkSession,"
   },
   {
    "old": "\t\t\t\tarchiveSession: async (sessionId) => {\n\t\t\t\t\tawait ctx.workspaces.archiveSession(sessionId);\n\t\t\t\t},",
    "new": "\t\t\t\tarchiveSession: async (sessionId) => {\n\t\t\t\t\tawait ctx.workspaces.archiveSession(sessionId);\n\t\t\t\t},\n\t\t\t\t/* Session deletion lives in dsh-plugin-session-delete when mounted\n\t\t\t\t* (its client half provides the \"sessionDelete\" service); without\n\t\t\t\t* the plugin the menu item is absent. */\n\t\t\t\tdeleteSession: ctx.get(\"sessionDelete\") === void 0 ? void 0 : (sessionId, title) => {\n\t\t\t\t\tctx.get(\"sessionDelete\")?.requestDelete(sessionId, title);\n\t\t\t\t},"
   },
   {
    "old": "\t\t\t\"menu.archiveSession\": \"归档会话\",",
    "new": "\t\t\t\"menu.archiveSession\": \"归档会话\",\n\t\t\t\"menu.deleteSession\": \"删除会话\","
   },
   {
    "old": "\t\t\t\"menu.archiveSession\": \"Archive session\",",
    "new": "\t\t\t\"menu.archiveSession\": \"Archive session\",\n\t\t\t\"menu.deleteSession\": \"Delete session\","
   }
  ]
 },
 {
  "file": "dsh-host-apiproxy/lib/index.js",
  "label": "apiproxy: forward session/erased as host/session-removed (multi-tab sync)",
  "marker": "ctx.on(\"session/erased\"",
  "edits": [
   {
    "old": "\t\t\t\t\tctx.on(\"session/disposed\", (session) => {\n\t\t\t\t\t\tqueue.push(frame({\n\t\t\t\t\t\t\ttype: \"host/session-removed\",\n\t\t\t\t\t\t\tsessionId: session.id\n\t\t\t\t\t\t}));\n\t\t\t\t\t}),",
    "new": "\t\t\t\t\tctx.on(\"session/disposed\", (session) => {\n\t\t\t\t\t\tqueue.push(frame({\n\t\t\t\t\t\t\ttype: \"host/session-removed\",\n\t\t\t\t\t\t\tsessionId: session.id\n\t\t\t\t\t\t}));\n\t\t\t\t\t}),\n\t\t\t\t\tctx.on(\"session/erased\", (sessionId) => {\n\t\t\t\t\t\tqueue.push(frame({\n\t\t\t\t\t\t\ttype: \"host/session-removed\",\n\t\t\t\t\t\t\tsessionId\n\t\t\t\t\t\t}));\n\t\t\t\t\t}),"
   }
  ]
 }
];

let failures = 0;
async function run() {
  const coreDir = await detectCoreDir();
  console.log("core dir: " + coreDir + "  mode: " + MODE);
  for (const patch of PATCHES) {
    const target = join(coreDir, patch.file);
    let content;
    try {
      content = await readFile(target, "utf8");
    } catch (error) {
      console.error("[MISS]  " + patch.file + ": " + error.message);
      failures++;
      continue;
    }
    const applied = content.includes(patch.marker);
    if (MODE === "check") {
      console.log(applied ? "[ OK ]  " + patch.label + " — already applied" : "[NEW?]  " + patch.label + " — not applied");
      continue;
    }
    if (applied) {
      if (MODE === "apply") console.log("[SKIP]  " + patch.label + " — already applied");
      continue;
    }
    if (MODE === "revert") {
      console.error("[SKIP]  " + patch.label + " — marker absent, nothing to revert");
      continue;
    }
    let next = content;
    let editOk = 0;
    for (const edit of patch.edits) {
      if (!next.includes(edit.old)) {
        console.error("[FAIL]  " + patch.file + ": anchor not found (" + edit.old.slice(0, 60) + "…)");
        failures++;
        continue;
      }
      next = next.replace(edit.old, edit.new);
      editOk++;
    }
    if (editOk === 0) continue;
    await writeFile(target, next);
    console.log("[DONE]  " + patch.label + " (" + editOk + " edits)");
  }
  if (MODE === "revert") {
    for (const patch of [...PATCHES].reverse()) {
      const target = join(coreDir, patch.file);
      let content;
      try {
        content = await readFile(target, "utf8");
      } catch {
        continue;
      }
      if (!content.includes(patch.marker)) continue;
      let next = content;
      let editOk = 0;
      for (const edit of [...patch.edits].reverse()) {
        if (!next.includes(edit.new)) continue;
        next = next.replace(edit.new, edit.old);
        editOk++;
      }
      if (editOk === 0) continue;
      await writeFile(target, next);
      console.log("[REVERT]  " + patch.label + " (" + editOk + " edits)");
    }
  }
  if (failures > 0) {
    console.error("\n" + failures + " issue(s) — a core version drift may need a manual touch.");
    process.exitCode = 1;
  } else if (MODE !== "check") {
    console.log("\nAll patches " + (MODE === "revert" ? "reverted" : "applied") + ". Restart \"dsh web\" to load them.");
  }
}
run().catch((error) => {
  console.error(error);
  process.exit(1);
});
