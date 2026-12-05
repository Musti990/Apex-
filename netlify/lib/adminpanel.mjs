// ⚙️ Admin-Panel (nur Turnierleitung): alle wichtigen Werkzeuge als Buttons
import { COLOR } from "./data.mjs";
const b = (label, id, emoji, style = 2, disabled = false) => ({ type: 2, style, label, custom_id: id, emoji: { name: emoji }, disabled });
const row = (...c) => ({ type: 1, components: c });

const ST = { anmeldung: ["📝", "Anmeldung offen"], checkin: ["🕗", "Check-in läuft"], gruppen: ["⚽", "Gruppenphase"], ko: ["⚔️", "K.-o.-Phase"], fertig: ["🏁", "beendet"], abgesagt: ["❌", "abgesagt"], geloescht: ["🗑️", "ersetzt"] };
/** Übersicht aller Cups: offene zuerst, dann die letzten beendeten */
function cupList(cups = []) {
  const open = cups.filter((c) => ["anmeldung", "checkin", "gruppen", "ko"].includes(c.status)).sort((a, b) => (a.times?.kickoff || 0) - (b.times?.kickoff || 0));
  const done = cups.filter((c) => !open.includes(c) && c.status !== "geloescht").sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 3);
  const line = (c) => {
    const [e, txt] = ST[c.status] || ["•", c.status];
    const extra = c.status === "anmeldung" ? ` · ${c.reg.length} Teams · Anpfiff <t:${Math.floor(c.times.kickoff / 1000)}:f>` : c.status === "checkin" ? ` · ${c.checked.length}/${c.reg.length} eingecheckt` : c.status === "gruppen" ? ` · Spieltag ${c.round}` : c.status === "fertig" && c.champion ? ` · 🏆 ${c.champion}` : "";
    return `${e} **${c.name}**${c.test ? " 🧪" : ""} · ${txt}${extra} · <#${c.channelId}>`;
  };
  return [
    `**🟢 Offene Cups (${open.length})**`, ...(open.length ? open.map(line) : ["-# keiner – mit *Neuer Cup* starten"]),
    ...(done.length ? ["", "**⚪ Zuletzt beendet**", ...done.map(line)] : []),
  ].join("\n").slice(0, 1800);
}

const ts = (ms) => `<t:${Math.floor(ms / 1000)}:t>`, rel = (ms) => `<t:${Math.floor(ms / 1000)}:R>`;
const mLine = (m) => `\`#${m.id}\` ${m.home} – ${m.away}`;

/**
 * 🏆 Cup-Panel (eigener Kanal, nur Turnierleitung): Live-Stand des Cups + nur die Knöpfe, die gerade passen.
 * koName: Funktion (t) → Name der laufenden K.-o.-Runde
 */
export function cupPanel(t, { koName = () => "K.-o.-Phase" } = {}) {
  const st = t && ["anmeldung", "checkin", "gruppen", "ko"].includes(t.status) ? t.status : null;
  const lines = [];
  let rows = [];
  if (!st) {
    lines.push("💤 **Gerade läuft kein Cup.**");
    if (t?.status === "fertig") lines.push(`🏁 Zuletzt: **${t.name}** · 🏆 ${t.champion || "?"}`);
    lines.push("", "Starte einen neuen Cup mit **Neuer Cup**.");
    rows = [row(b("Neuer Cup", "adm:new", "🆕", 3), b("Aktualisieren", "adm:cprefresh", "🔄", 2))];
  } else {
    const head = { anmeldung: "📝 Anmeldung offen", checkin: "🕗 Check-in läuft", gruppen: `⚽ Gruppenphase · Spieltag ${t.round}/${t.maxRounds}`, ko: `⚔️ ${koName(t)}` }[st];
    lines.push(`## ${t.name}${t.test ? " 🧪" : ""}`, `**${head}**`, "");
    const free = t.reg.filter((n) => /^freilos/i.test(n)).length;
    if (st === "anmeldung") {
      lines.push(`👥 **${t.reg.length - free}** Teams angemeldet${free ? ` · 🎟️ ${free} Freilos${free > 1 ? "e" : ""}` : ""}`);
      lines.push(`⏩ Anmeldeschluss: ${ts(t.times.close)} (${rel(t.times.close)})`, `🟢 Anpfiff: ${ts(t.times.kickoff)}`);
    }
    if (st === "checkin") {
      lines.push(`✅ Eingecheckt: **${t.checked.length}/${t.playing.length}**${t.wait.length ? ` · ⏳ Warteliste: ${t.waitChecked.length}/${t.wait.length} eingecheckt` : ""}`);
      const miss = t.playing.filter((c) => !t.checked.includes(c) && !/^freilos/i.test(c));
      if (miss.length) lines.push(`❌ Fehlen noch: ${miss.slice(0, 12).join(", ")}${miss.length > 12 ? ` (+${miss.length - 12})` : ""}`);
      lines.push(`🕗 Check-in endet: ${ts(t.times.checkinEnd)} (${rel(t.times.checkinEnd)})`);
    }
    if (st === "gruppen" || st === "ko") {
      const cur = t.matches.filter((m) => (st === "gruppen" ? m.phase === "gruppe" && m.round === t.round : m.phase === "ko" && m.round === t.koRound));
      const done = cur.filter((m) => m.status === "fertig").length, conf = cur.filter((m) => m.status === "konflikt");
      const wait = cur.filter((m) => m.status === "offen" && m.pendingBy);
      lines.push(`📋 Spiele dieser Runde: **${done}/${cur.length}** fertig${wait.length ? ` · ⏳ ${wait.length} wartet auf Bestätigung` : ""}`);
      lines.push(`👥 ${st === "gruppen" ? `${t.playing.filter((c) => !/^freilos/i.test(c) && !t.out.includes(c)).length} Teams in ${t.groups.length} Gruppen` : `${cur.length * 2} Teams in dieser Runde`}`);
      if (conf.length) lines.push("", `⚠️ **Konflikte (${conf.length})** – bitte mit *Ergebnis bearbeiten* lösen:`, ...conf.slice(0, 6).map(mLine));
      const open = cur.filter((m) => m.status === "offen" && !m.pendingBy);
      if (open.length && open.length <= 8) lines.push("", `⏳ **Noch offen:**`, ...open.map(mLine));
    }
    const cancel = b("Cup abbrechen", "adm:cancel", "🛑", 4);
    if (st === "anmeldung") rows = [
      row(b("Anmeldeschluss jetzt", "adm:close", "⏩", 1), b("Team hinzufügen", "adm:add", "➕", 2), b("Team abmelden", "adm:rem", "➖", 2)),
      row(b("Freilos +", "adm:fl+", "🎟️", 2), b("Freilos −", "adm:fl-", "🎟️", 2), cancel, b("Aktualisieren", "adm:cprefresh", "🔄", 2)),
    ];
    if (st === "checkin") rows = [
      row(b("Check-in beenden", "adm:ciend", "✅", 1), b("Nachrücker", "adm:sub", "🔁", 1), b("Team hinzufügen", "adm:add", "➕", 2), b("Team abmelden", "adm:rem", "➖", 2)),
      row(cancel, b("Aktualisieren", "adm:cprefresh", "🔄", 2)),
    ];
    if (st === "gruppen" || st === "ko") rows = [
      row(b("Ergebnis bearbeiten", "adm:edit", "✏️", 1), b("Offene Spiele", "adm:games", "📋", 2), b("Nachrücker", "adm:sub", "🔁", 1)),
      row(b("Rollen-Check", "adm:rcheck", "🎭", 2), cancel, b("Aktualisieren", "adm:cprefresh", "🔄", 2)),
    ];
  }
  return {
    embeds: [{ color: COLOR, title: "🏆 CUP-PANEL · APEX ARENA", description: lines.join("\n").slice(0, 3900), footer: { text: "Nur Turnierleitung · aktualisiert sich automatisch · Antworten siehst nur du" } }],
    components: rows,
  };
}

export function adminPanel(t, cups = [], { cupPanelCh = null } = {}) {
  const st = t?.status;
  const statusLine = !t ? "💤 **Kein Cup aktiv** – mit *Neuer Cup* starten"
    : st === "anmeldung" ? `📝 **${t.name}** · Anmeldung offen · ${t.reg.length} Teams angemeldet`
    : st === "checkin" ? `🕗 **${t.name}** · Check-in läuft · ${t.checked.length}/${t.reg.length} eingecheckt`
    : st === "gruppen" ? `⚽ **${t.name}** · Gruppenphase · Spieltag ${t.round}`
    : st === "ko" ? `⚔️ **${t.name}** · K.-o.-Phase`
    : `🏁 **${t.name}** · beendet`;
  if (cupPanelCh) return {
    embeds: [{
      color: COLOR,
      title: "⚙️ ADMIN-PANEL · APEX ARENA",
      description: [
        statusLine,
        `🏆 **Cup steuern** (Anmeldung, Check-in, Ergebnisse, Nachrücker): <#${cupPanelCh}>`,
        "",
        cupList(cups),
        "",
        "**👥 Teams** – Team auflösen · EA verknüpfen · TOTT posten",
        "**🚫 Sperren** – sperren · Sperre aufheben",
        "**🧪 Test & Pflege** – Test-Cup · Test-Spiele · Kanäle säubern · Panel einzeln posten · alle Panels · Rechte · Status",
      ].join("\n"),
      footer: { text: "Nur Turnierleitung · Antworten siehst nur du" },
    }],
    components: [
      row(b("Team auflösen", "adm:del", "🗑️", 4), b("EA verknüpfen", "adm:ea", "🔗", 2), b("TOTT posten", "adm:tott", "⭐", 2)),
      row(b("Sperren", "ban_start", "🚫", 4), b("Sperre aufheben", "ban_lift", "🔓", 2)),
      row(b("Test-Cup", "adm:test", "🧪", 2), b("Test-Spiele ausspielen", "adm:testgo", "▶️", 2), b("Kanäle säubern", "adm:clean", "🧹", 2)),
      row(b("Panel posten", "adm:post", "📌", 2), b("Panels aktualisieren", "adm:panels", "🔄", 2), b("Rechte setzen", "adm:perms", "🔐", 2), b("Status", "adm:status", "📊", 2)),
    ],
  };
  return {
    embeds: [{
      color: COLOR,
      title: "⚙️ ADMIN-PANEL · APEX ARENA",
      description: [
        statusLine,
        "",
        cupList(cups),
        "",
        "**🏆 Cup** – Neuer Cup · Anmeldeschluss · Check-in beenden · Abbrechen",
        "**👥 Teams** – Team hinzufügen · abmelden · Freilos + / − · Team auflösen",
        "**⚽ Spiele** – offene Spiele · Ergebnis bearbeiten · Nachrücker einsetzen · EA verknüpfen · TOTT posten",
        "**🚫 Sperren** – sperren · Sperre aufheben",
        "**🧪 Test & Pflege** – Test-Cup · Test-Spiele · Kanäle säubern · Panel einzeln posten · alle Panels · Rechte · Status",
      ].join("\n"),
      footer: { text: "Nur Turnierleitung · Antworten siehst nur du" },
    }],
    components: [
      row(b("Neuer Cup", "adm:new", "🆕", 3, !!t && ["anmeldung", "checkin", "gruppen", "ko"].includes(st)), b("Anmeldeschluss", "adm:close", "⏩", 1, st !== "anmeldung"), b("Check-in beenden", "adm:ciend", "✅", 1, st !== "checkin"), b("Cup abbrechen", "adm:cancel", "🛑", 4, !t || st === "fertig")),
      row(b("Team hinzufügen", "adm:add", "➕", 2), b("Team abmelden", "adm:rem", "➖", 2), b("Freilos +", "adm:fl+", "🎟️", 2), b("Freilos −", "adm:fl-", "🎟️", 2), b("Team auflösen", "adm:del", "🗑️", 4)),
      row(b("Offene Spiele", "adm:games", "📋", 2), b("Ergebnis bearbeiten", "adm:edit", "✏️", 1, !["gruppen", "ko"].includes(st)), b("Nachrücker", "adm:sub", "🔁", 1, !["checkin", "gruppen", "ko"].includes(st)), b("EA verknüpfen", "adm:ea", "🔗", 2), b("TOTT posten", "adm:tott", "⭐", 2)),
      row(b("Sperren", "ban_start", "🚫", 4), b("Sperre aufheben", "ban_lift", "🔓", 2), b("Test-Cup", "adm:test", "🧪", 2), b("Test-Spiele ausspielen", "adm:testgo", "▶️", 2)),
      row(b("Kanäle säubern", "adm:clean", "🧹", 2), b("Panel posten", "adm:post", "📌", 2), b("Panels aktualisieren", "adm:panels", "🔄", 2), b("Rechte setzen", "adm:perms", "🔐", 2), b("Status", "adm:status", "📊", 2)),
    ],
  };
}

const modal = (id, title, fields) => ({ type: 9, data: { custom_id: id, title, components: fields.map((f) => row({ type: 4, style: f.long ? 2 : 1, required: f.req !== false, ...f, long: undefined, req: undefined })) } });
export const newCupModal = () => modal("admm:new", "Neuer Cup", [
  { custom_id: "name", label: "Name des Cups", min_length: 3, max_length: 60, placeholder: "z. B. Apex Arena #1" },
  { custom_id: "anpfiff", label: "Anpfiff (TT.MM.JJJJ HH:MM)", min_length: 10, max_length: 16, placeholder: "28.11.2026 20:00" },
]);
export const resultModal = () => modal("admm:result", "Ergebnis festlegen", [
  { custom_id: "spiel", label: "Spiel-Nr. (siehe Offene Spiele)", max_length: 4, placeholder: "z. B. 7" },
  { custom_id: "heim", label: "Tore Heim", max_length: 2, placeholder: "2" },
  { custom_id: "gast", label: "Tore Gast", max_length: 2, placeholder: "1" },
  { custom_id: "elfmeter", label: "Elfmeter (nur K.-o. bei Unentschieden)", max_length: 5, placeholder: "4:3", req: false },
]);
/** ✏️ Ergebnis bearbeiten: Spiel auswählen */
export function matchPick(matches, label) {
  if (!matches.length) return { content: "Gerade gibt es kein Spiel, das du bearbeiten kannst.", components: [] };
  const sc = (m) => (m.status === "fertig" && m.h != null ? `${m.h}:${m.a}${m.pen ? ` (${m.pen[0]}:${m.pen[1]} i.E.)` : ""}` : m.status === "konflikt" ? "Konflikt" : "offen");
  return { content: "**✏️ Welches Spiel willst du bearbeiten?**\n-# Gruppenspiele: alle, solange die Gruppenphase läuft. K.-o.: laufende Runde und die vorige, solange in der nächsten Runde noch nichts gemeldet ist.", components: [row({ type: 3, custom_id: "adm:editpick", placeholder: "Spiel wählen…", options: matches.slice(0, 25).map((m) => ({
    label: `#${m.id} ${m.home} – ${m.away}`.slice(0, 100), value: String(m.id), emoji: { name: m.status === "konflikt" ? "⚠️" : m.status === "fertig" ? "✅" : "⏳" },
    description: `${label(m)} · ${sc(m)}`.slice(0, 100),
  })) })] };
}
/** ✏️ Formular mit dem aktuellen Ergebnis vorausgefüllt */
export function editModal(m) {
  const v = (x) => (x == null ? undefined : String(x));
  return modal(`admm:edit:${m.id}`, `Spiel #${m.id} bearbeiten`.slice(0, 45), [
    { custom_id: "heim", label: `Tore ${m.home}`.slice(0, 45), max_length: 2, placeholder: "2", value: v(m.h) },
    { custom_id: "gast", label: `Tore ${m.away}`.slice(0, 45), max_length: 2, placeholder: "1", value: v(m.a) },
    ...(m.phase === "ko" ? [{ custom_id: "elfmeter", label: "Elfmeter (nur bei Unentschieden)", max_length: 5, placeholder: "4:3", req: false, value: m.pen ? `${m.pen[0]}:${m.pen[1]}` : undefined }] : []),
  ]);
}
/** 🔁 Nachrücker: wer kommt rein? (Warteliste zuerst) */
export function subInPick(oldC, wait, others) {
  const opts = [...wait.map((n) => ({ label: n.slice(0, 100), value: n.slice(0, 100), emoji: { name: "⏳" }, description: "Warteliste" })), ...others.map((n) => ({ label: n.slice(0, 100), value: n.slice(0, 100) }))];
  const more = opts.length > 24;
  return { content: `**🔁 Wer rückt für ${oldC} nach?**${more ? "\n-# Nicht in der Liste? Ganz unten *Anderes Team eintippen* wählen." : ""}`, components: [row({ type: 3, custom_id: "adm:subin", placeholder: "Nachrücker wählen…", options: [...opts.slice(0, 24), ...(more || !opts.length ? [{ label: "Anderes Team eintippen…", value: "__type", emoji: { name: "✏️" } }] : [])] })] };
}
export const subNameModal = () => modal("admm:subname", "Nachrücker eintippen", [
  { custom_id: "team", label: "Teamname (genau wie in der Übersicht)", max_length: 30 },
]);
export const eaModal = () => modal("admm:ea", "EA-Club verknüpfen", [
  { custom_id: "team", label: "Teamname (genau wie in der Übersicht)", max_length: 30 },
  { custom_id: "ea_id", label: "EA-Club-ID (leer = per Name suchen)", max_length: 12, req: false },
]);
export const delTeamModal = () => modal("admm:del", "Team auflösen", [
  { custom_id: "team", label: "Teamname (genau wie in der Übersicht)", max_length: 30 },
  { custom_id: "grund", label: "Grund (wird dem Manager geschickt)", max_length: 200, req: false, placeholder: "z. B. inaktiv, Regelverstoß …" },
]);

/** 📌 Auswahl: welches Panel einzeln (neu) gepostet wird */
export function panelPick() {
  const o = (label, value, emoji) => ({ label, value, emoji: { name: emoji } });
  return { content: "📌 **Welches Panel soll neu gepostet werden?**\n-# Es erscheint unten in seinem Kanal, das alte wird gelöscht. Anderer Kanal: dort `/cup-einrichten kanal typ: …` ausführen.", components: [row({ type: 3, custom_id: "adm:postpick", placeholder: "Panel wählen…", options: [
    o("Regelwerk", "rules", "📜"), o("Rollenauswahl", "roles", "🎭"), o("Team registrieren", "reg", "✍️"), o("Meine Mannschaft", "team", "🛡️"),
    o("Mannschaftsübersicht", "over", "👥"), o("Team-Statistiken", "teamstats", "📊"), o("Sperrliste", "ban", "🚫"), o("Support (Tickets)", "support", "🎫"),
    o("Staff-Bewerbung", "bewerbung", "💼"), o("Live-Spielplan", "live", "📺"), o("EA-Verknüpfungen (EA-Status)", "eastatus", "📡"), o("Admin-Panel", "adminpanel", "🛠️"), o("Cup-Panel", "cuppanel", "🏆"),
  ] })] };
}

/** 🧹 Auswahl: welche Kanäle gesäubert werden */
export function cleanPick() {
  const o = (label, value, emoji, description) => ({ label, value, emoji: { name: emoji }, description });
  return { content: "🧹 **Welche Kanäle sollen gesäubert werden?** (Mehrfachauswahl)\n-# Panels und die Posts des laufenden Cups bleiben immer stehen. Nur Nachrichten der letzten 13 Tage lassen sich löschen.", components: [row({ type: 3, custom_id: "adm:cleanpick", placeholder: "Kanäle wählen…", min_values: 1, max_values: 6, options: [
    o("Gruppenkanäle", "groups", "⚽", "Gruppe A–H"),
    o("Ergebnis-Kanäle", "results", "📥", "A–H-Ergebnisse + KO-Ergebnisse"),
    o("K.-o.-Kanal", "ko", "⚔️", "KO-Phase"),
    o("Live-Spielplan", "live", "📺"),
    o("Admin-Panel-Kanal", "admin", "🛠️", "z. B. Reste vom Test-Cup"),
    o("Alles oben", "all", "🧹", "alle Turnier-Kanäle + Admin-Panel"),
  ] })] };
}

/** Auswahl eines Teams (für hinzufügen/abmelden) */
export function teamPick(id, names, placeholder) {
  if (!names.length) return { content: "Keine passenden Teams.", components: [] };
  return { content: placeholder, components: [row({ type: 3, custom_id: id, placeholder: "Team wählen…", options: names.slice(0, 25).map((n) => ({ label: n.slice(0, 100), value: n.slice(0, 100) })) })] };
}
