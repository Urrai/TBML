import React, { useState, useRef, useSyncExternalStore, useEffect } from "react";
import {
  LayoutDashboard, Plug, ScanSearch, Inbox, Flag, Briefcase, Upload, Loader2,
  ArrowRight, Play, Search, ChevronLeft, ChevronRight, Check, CircleCheck, Landmark, TriangleAlert,
  History as HistoryIcon, FileText, Mic, Save as SaveIcon, Server, Database, Radio, Square, Gavel,
  CornerDownLeft as Undo,
} from "lucide-react";

/* =========================================================================
   SWIFT SENTINEL · Message Monitoring & Screening
   ISO 20022 (pacs) + MT parsing → sanctions screening → red-flag rules → cases
   ========================================================================= */

export const SWIFT_NAV = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "integration", label: "Integration Hub", icon: Plug },
  { id: "screen", label: "Screen Message", icon: ScanSearch },
  { id: "register", label: "Message Register", icon: Inbox },
  { id: "rules", label: "Red-Flag Rules", icon: Flag },
  { id: "cases", label: "Case Management", icon: Briefcase },
];
export const SWIFT_TITLES = Object.fromEntries(SWIFT_NAV.map((n) => [n.id, n.label]));

/* ---------- reference data (sample, fictional — not live lists) ---------- */
const ISO = { US: "United States", GB: "United Kingdom", DE: "Germany", FR: "France", CH: "Switzerland", AE: "UAE", IN: "India", CN: "China", HK: "Hong Kong", SG: "Singapore", IR: "Iran", KP: "North Korea", SY: "Syria", CU: "Cuba", RU: "Russia", BY: "Belarus", MM: "Myanmar", SD: "Sudan", PA: "Panama", KY: "Cayman Islands", SC: "Seychelles", VG: "British Virgin Islands", VU: "Vanuatu", TR: "Turkey", NL: "Netherlands", NG: "Nigeria", GR: "Greece", CA: "Canada", AU: "Australia", JP: "Japan", CY: "Cyprus", VE: "Venezuela" };
const RESTRICTED = ["IR", "KP", "SY", "CU", "RU", "BY", "MM", "SD"];
const OFFSHORE = ["PA", "KY", "SC", "VG", "VU"];
const BIC_WATCH = { PRSGIRTH: "Persia Gulf Bank (sample)", KORYKPPY: "Koryo Trade Bank (sample)", DAMSSYDA: "Damascus Commerce Bank (sample)" };
const BANNED = ["WEAPON", "RIFLE", "AMMUNITION", "EXPLOSIVE", "NARCOTIC", "COCAINE", "HEROIN", "FENTANYL", "MISSILE", "URANIUM", "RADIOACTIVE", "GUNPOWDER", "DETONATOR", "CHEMICAL PRECURSOR", "IVORY"];
const EVASION = ["DO NOT MENTION", "DO NOT DISCLOSE", "NO NAME", "STS TRANSFER", "SHIP TO SHIP", "TRANSSHIP", "ROUTE VIA"];
const VAGUE = ["PAYMENT", "GOODS", "INVOICE", "TRANSFER", "SERVICES", "FUNDS", "MISC", "OTHERS", "BILL"];
const SHELL = ["HOLDINGS", "OFFSHORE", "NOMINEE", "TRADING FZE", "GENERAL TRADING"];
const FX = { USD: 1, EUR: 1.08, GBP: 1.27, CHF: 1.12, AED: 0.272, INR: 0.012, SGD: 0.74, JPY: 0.0067, CNY: 0.14, HKD: 0.128 };
const WATCH = [
  { list: "OFAC SDN (sample)", name: "NOVA PETRO TRADING FZE", ctry: "AE" },
  { list: "OFAC SDN (sample)", name: "SEA PEARL SHIPPING LLC", ctry: "PA" },
  { list: "OFAC SDN (sample)", name: "PERSIA GULF EXPORTS CO", ctry: "IR" },
  { list: "OFAC SDN (sample)", name: "VOLGA DEFENSE SYSTEMS", ctry: "RU" },
  { list: "OFAC SDN (sample)", name: "KARIM AL HASSAN", ctry: "SY" },
  { list: "UN Consolidated (sample)", name: "EASTERN LIGHT HOLDINGS", ctry: "HK" },
  { list: "UN Consolidated (sample)", name: "AL NOOR TRADING EST", ctry: "SY" },
  { list: "EU Consolidated (sample)", name: "BALTIC ARMS LOGISTICS", ctry: "BY" },
  { list: "EU Consolidated (sample)", name: "ZENITH MARITIME SERVICES", ctry: "CY" },
  { list: "UK HMT (sample)", name: "NORTHERN STAR REFINING", ctry: "RU" },
  { list: "UK HMT (sample)", name: "OMAR FAROUK ABDALLA", ctry: "SD" },
  { list: "PEP Database (sample)", name: "HASSAN RAHIMI", ctry: "IR" },
  { list: "PEP Database (sample)", name: "MARIA VELASQUEZ", ctry: "VE" },
  { list: "Internal Watchlist (sample)", name: "ORIENT STAR LOGISTICS", ctry: "CN" },
];
const LISTS = ["OFAC SDN", "UN Consolidated", "EU Consolidated", "UK HMT", "PEP Database", "Internal Watchlist"];
const KW = [["BANDAR ABBAS", "IR"], ["TEHRAN", "IR"], ["IRAN", "IR"], ["DAMASCUS", "SY"], ["SYRIA", "SY"], ["MOSCOW", "RU"], ["RUSSIA", "RU"], ["HAVANA", "CU"], ["CUBA", "CU"], ["PYONGYANG", "KP"], ["NORTH KOREA", "KP"], ["MINSK", "BY"], ["BELARUS", "BY"], ["MYANMAR", "MM"], ["KHARTOUM", "SD"], ["SUDAN", "SD"], ["PANAMA", "PA"], ["CAYMAN", "KY"], ["SEYCHELLES", "SC"], ["JEBEL ALI", "AE"], ["ABU DHABI", "AE"], ["DUBAI", "AE"], ["UAE", "AE"], ["HONG KONG", "HK"], ["SINGAPORE", "SG"], ["LONDON", "GB"], ["UNITED KINGDOM", "GB"], ["NEW YORK", "US"], ["USA", "US"], ["MUMBAI", "IN"], ["PUNE", "IN"], ["SURAT", "IN"], ["INDIA", "IN"], ["BERLIN", "DE"], ["GERMANY", "DE"], ["ZURICH", "CH"], ["SWITZERLAND", "CH"], ["PARIS", "FR"], ["FRANCE", "FR"], ["ISTANBUL", "TR"], ["TURKEY", "TR"], ["LAGOS", "NG"], ["NIGERIA", "NG"], ["PIRAEUS", "GR"], ["GREECE", "GR"], ["SHANGHAI", "CN"], ["CHINA", "CN"]];
const STAGES = ["Received", "Parsed", "Sanctions Screened", "Rule Check", "Decision"];
const SEV_W = { Critical: 45, High: 28, Medium: 15, Low: 6 };
const STOP = new Set(["LTD", "LLC", "GMBH", "SARL", "CO", "COMPANY", "INC", "LIMITED", "SA", "AG", "PVT", "CORP", "THE", "PTE", "EST", "FZE", "PLC"]);

/* ---------- small helpers ---------- */
const up = (s) => String(s || "").toUpperCase();
const nrm = (s) => up(s).replace(/[^A-Z0-9]/g, "");
const money = (n, c = "") => `${c ? c + " " : ""}${Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const when = (ms) => new Date(ms).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const cname = (c) => ISO[c] || c || "—";
const bicCtry = (b) => (b && b.length >= 6 ? b.slice(4, 6).toUpperCase() : "");
function detectCtry(text) {
  const t = up(text);
  for (const [k, c] of KW) if (new RegExp("(^|[^A-Z])" + k + "([^A-Z]|$)").test(t)) return c;
  return "";
}
function normName(n) {
  const toks = up(n).replace(/[^A-Z0-9 ]/g, " ").split(/\s+/).filter((t) => t && !STOP.has(t));
  return (toks.length ? toks : [up(n)]).sort().join(" ");
}
function similarity(a, b) {
  if (!a || !b) return 0;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return Math.round((1 - d[a.length][b.length] / Math.max(a.length, b.length)) * 100);
}

/* ---------- parsing: ISO 20022 pacs (MX) ---------- */
function parseMX(raw) {
  let doc;
  try { doc = new DOMParser().parseFromString(raw, "application/xml"); } catch (e) { return { error: "Could not read the XML." }; }
  if (doc.getElementsByTagName("parsererror").length) return { error: "The message is not well-formed XML. Check for a missing tag or quote." };
  const root = doc.documentElement;
  const els = (r: any, n: string): any[] => (r ? Array.from(r.getElementsByTagName("*") as any[]).filter((e: any) => e.localName === n) : []);
  const first = (r, n) => els(r, n)[0] || null;
  const txt = (r, n) => { const e = first(r, n); return e ? (e.textContent || "").trim() : ""; };
  const tm = ((root.namespaceURI || "") + " " + raw.slice(0, 400)).match(/pacs\.(\d{3})/);
  if (!tm) return { error: "NOT SCREENED: not a pacs message. Expected an ISO 20022 payment message such as pacs.008 or pacs.009." };
  if (!["008", "009"].includes(tm[1])) return { error: `NOT SCREENED: pacs.${tm[1]} is not supported. Only pacs.008 and pacs.009 are screened.` };
  if (els(root, "CdtTrfTxInf").length > 1) return { error: "NOT SCREENED: several transactions in one message. Split them before screening." };
  const tx = first(root, "CdtTrfTxInf");
  if (!tx) return { error: "No payment instruction (CdtTrfTxInf) found in the message." };
  const grp = first(root, "GrpHdr");
  const msgType = "pacs." + tm[1];
  const party = (tag, acctTag) => {
    const e = first(tx, tag);
    const adr = [...els(e, "AdrLine").map((a) => (a.textContent || "").trim()), txt(e, "TwnNm")].filter(Boolean).join(", ");
    const acc = first(tx, acctTag);
    const bic = txt(e, "BICFI");
    return { name: txt(e, "Nm"), address: adr, account: txt(acc, "IBAN") || txt(acc, "Id"), bic, country: txt(e, "Ctry") || detectCtry(adr) || bicCtry(bic) };
  };
  const und = first(tx, "UndrlygCstmrCdtTrf");
  const cover = msgType === "pacs.009";
  let orig = party("Dbtr", "DbtrAcct"), bene = party("Cdtr", "CdtrAcct");
  let underlyingMissing = false;
  if (cover) {
    const ud = und ? { name: txt(first(und, "Dbtr"), "Nm"), country: txt(first(und, "Dbtr"), "Ctry") } : null;
    const uc = und ? { name: txt(first(und, "Cdtr"), "Nm"), country: txt(first(und, "Cdtr"), "Ctry") } : null;
    if (ud && ud.name && uc && uc.name) { orig = { ...orig, ...ud, address: "" }; bene = { ...bene, ...uc, address: "" }; } else underlyingMissing = true;
  }
  const otherParties: any[] = [];
  const addParty = (role, e) => {
    const name = txt(e, "Nm"), bic = txt(e, "BICFI") || txt(e, "AnyBIC");
    const country = txt(e, "Ctry") || txt(e, "CtryOfRes") || detectCtry(txt(e, "AdrLine") + " " + txt(e, "TwnNm")) || bicCtry(bic);
    if (name || country) otherParties.push([role, { name, country, bic }]);
  };
  const walk = (node) => Array.from((node ? node.children : []) as any[]).forEach((e: any) => {
    if (/^(UltmtDbtr|UltmtCdtr|InitgPty|Dbtr|Cdtr|DbtrAgt|CdtrAgt|(Prvs)?InstgAgt\d?|InstdAgt|IntrmyAgt\d)$/.test(e.localName)) addParty(e.parentNode.localName === "UndrlygCstmrCdtTrf" ? `Underlying ${e.localName}` : e.localName, e);
    else walk(e);
  });
  walk(tx); walk(grp);
  const amtEl = first(tx, "IntrBkSttlmAmt") || first(tx, "InstdAmt");
  const dbtrAgt = txt(first(tx, "DbtrAgt"), "BICFI"), cdtrAgt = txt(first(tx, "CdtrAgt"), "BICFI");
  return {
    format: "MX", msgType, msgId: txt(grp, "MsgId") || txt(tx, "EndToEndId") || "NOTPROVIDED", uetr: txt(tx, "UETR"), endToEnd: txt(tx, "EndToEndId"),
    msgDate: txt(grp, "CreDtTm"), valueDate: txt(tx, "IntrBkSttlmDt"),
    senderBic: txt(first(grp, "InstgAgt"), "BICFI") || dbtrAgt, receiverBic: txt(first(grp, "InstdAgt"), "BICFI") || cdtrAgt,
    amount: amtEl ? parseFloat(amtEl.textContent) || 0 : 0, currency: amtEl ? amtEl.getAttribute("Ccy") || "" : "",
    originator: orig, beneficiary: bene, origBank: dbtrAgt, beneBank: cdtrAgt,
    intermediaries: ["IntrmyAgt1", "IntrmyAgt2", "IntrmyAgt3"].map((t) => txt(first(tx, t), "BICFI")).filter(Boolean),
    charges: txt(tx, "ChrgBr"), remittance: els(tx, "Ustrd").map((e) => (e.textContent || "").trim()).join(" "), purpose: txt(first(tx, "Purp"), "Cd"),
    cover, underlyingMissing, interbank: cover && underlyingMissing, otherParties,
  };
}

/* ---------- parsing: classic SWIFT MT ---------- */
function mtFields(body) {
  const f = {}; let tag = null;
  body.split(/\r?\n/).forEach((line) => {
    const m = line.match(/^:(\d{2}[A-Z]?):(.*)$/);
    if (m) { tag = m[1]; f[tag] = m[2]; } else if (tag) f[tag] += "\n" + line;
  });
  Object.keys(f).forEach((k) => (f[k] = f[k].replace(/^\s*\n/, "").trim()));
  return f;
}
function mtParty(v) {
  const lines = String(v || "").split("\n").map((l) => l.trim().replace(/^\d\//, "")).filter(Boolean);
  const account = lines[0] && lines[0].startsWith("/") ? lines.shift().slice(1) : "";
  const address = lines.slice(1).join(", ");
  return { name: lines[0] || "", address, account, bic: "", country: detectCtry(address) || detectCtry(lines[0]) };
}
function parseMT(raw) {
  const m = raw.match(/(?:\{1:([^}]*)\})?\s*(?:\{2:([^}]*)\})?\s*(?:\{3:((?:\{[^}]*\})+)\})?\s*\{4:([\s\S]*?)\n?-?\}/);
  if (!m) return { error: "No SWIFT MT message found. Expected blocks such as {1:…}{2:…}{4: … -}." };
  const [, h1 = "", h2 = "", h3 = "", body] = m;
  const f = mtFields(body);
  const mt = (h2.match(/^[IO](\d{3})/) || [])[1] || (f["58A"] ? "202" : f["59"] || f["59A"] || f["59F"] ? "103" : "");
  if (!["103", "202", "205"].includes(mt)) return { error: `NOT SCREENED: ${mt ? "MT" + mt : "this MT message"} is not supported. Only MT103, MT202 and MT205 are screened.` };
  const cover = /119:COV/.test(h3);
  const a = (f["32A"] || "").match(/^(\d{6})([A-Z]{3})([\d,.]+)/);
  // Received (O) headers carry the sender inside the MIR; block 1 is then the receiver.
  const received = h2.startsWith("O");
  const senderBic = received ? h2.slice(14, 22) : h1.slice(3, 11), receiverBic = received ? h1.slice(3, 11) : h2.slice(4, 12);
  const cust = f["50K"] || f["50A"] || f["50F"] || f["50"];
  const bene59 = f["59"] || f["59A"] || f["59F"];
  const isCust = mt === "103" || (mt !== "103" && cover && cust && bene59);
  let orig, bene, interbank = false, underlyingMissing = false;
  if (isCust) { orig = mtParty(cust); bene = mtParty(bene59); }
  else {
    orig = { name: f["52A"] || senderBic, address: "", account: "", bic: f["52A"] || senderBic, country: bicCtry(f["52A"] || senderBic) };
    bene = { name: f["58A"] || receiverBic, address: "", account: "", bic: f["58A"] || receiverBic, country: bicCtry(f["58A"] || receiverBic) };
    interbank = true; underlyingMissing = cover;
  }
  return {
    format: "MT", msgType: cover ? `MT${mt} COV` : `MT${mt}`, msgId: f["20"] || "NOTPROVIDED", uetr: (h3.match(/121:([\w-]+)/) || [])[1] || "", endToEnd: f["21"] || "",
    msgDate: a ? `20${a[1].slice(0, 2)}-${a[1].slice(2, 4)}-${a[1].slice(4, 6)}` : "", valueDate: a ? `20${a[1].slice(0, 2)}-${a[1].slice(2, 4)}-${a[1].slice(4, 6)}` : "",
    senderBic, receiverBic, amount: a ? parseFloat(a[3].replace(",", ".")) || 0 : 0, currency: a ? a[2] : "",
    originator: orig, beneficiary: bene, origBank: f["52A"] || senderBic, beneBank: f["57A"] || f["58A"] || receiverBic,
    intermediaries: [f["56A"]].filter(Boolean), charges: f["71A"] || "", remittance: (f["70"] || "").replace(/\n/g, " "), purpose: "",
    cover, underlyingMissing, interbank,
  };
}

/* ---------- split a file holding several messages (MX and/or MT) ---------- */
function splitMessages(text: string): string[] {
  const m = text.match(/(?:<\?xml[^>]*>\s*)?<((?:[\w-]+:)?Document)[\s>][\s\S]*?<\/\1>|\{1:[^}]*\}[\s\S]*?\{4:[\s\S]*?\}/g);
  // One screening record per transaction: repeat the message wrapper around each CdtTrfTxInf.
  return (m && m.length ? m : [text]).flatMap((msg) => {
    const tx = msg.match(/<((?:[\w-]+:)?CdtTrfTxInf)[\s>][\s\S]*?<\/\1>/g);
    if (!tx || tx.length < 2) return [msg];
    const start = msg.indexOf(tx[0]), end = msg.lastIndexOf(tx[tx.length - 1]) + tx[tx.length - 1].length;
    return tx.map((t) => msg.slice(0, start) + t + msg.slice(end));
  });
}

/* ---------- state ---------- */
const S: any = { v: 0, messages: [], cases: [], rules: [], good: new Set<string>(), seq: { m: 1000, c: 100, r: 5000 }, selCase: null, sim: { CBS: 0, SWIFT: 0 } };
const subs = new Set<() => void>();
const emit = () => { S.v++; subs.forEach((f) => f()); };
const useStore = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => S.v);

/* ---------- sanctions screening ---------- */
function screenMsg(m) {
  const hits = [];
  const seenNames = new Set<string>();
  const others = m.otherParties || [];
  const parties = [["Originator", m.originator], ["Beneficiary", m.beneficiary], ...others].filter((p) => p[1] && p[1].name && !seenNames.has(nrm(p[1].name)) && seenNames.add(nrm(p[1].name)));
  parties.forEach(([role, p]) => {
    const n = normName(p.name);
    WATCH.forEach((e) => {
      const score = similarity(n, normName(e.name));
      if (score < 75) return;
      const key = nrm(p.name) + "|" + e.name;
      if (S.good.has(key)) return;
      const ctryDiff = p.country && e.ctry && p.country !== e.ctry;
      const pep = e.list.startsWith("PEP");
      hits.push({
        type: pep ? "PEP" : "Name", subject: `${role} — ${p.name}`, list: e.list, entry: e.name, score, key,
        level: score >= 92 ? "Hit" : "Possible match", severity: pep ? "High" : score >= 92 ? "Critical" : "High",
        detail: score >= 99 ? "Exact match after normalisation (legal suffixes and word order ignored)." : `"${n}" vs "${normName(e.name)}" — ${score}% similar.`,
        countryNote: ctryDiff ? `Message country (${cname(p.country)}) differs from the listed country (${cname(e.ctry)}).` : "",
      });
    });
  });
  const ctrs = [["Originator", m.originator.country], ["Beneficiary", m.beneficiary.country], ["Sender BIC", bicCtry(m.senderBic)], ["Receiver BIC", bicCtry(m.receiverBic)], ...m.intermediaries.map((b) => ["Intermediary BIC", bicCtry(b)]), ...others.map(([role, p]) => [role, p.country])];
  const seen = new Set();
  ctrs.forEach(([w, c]) => { if (c && RESTRICTED.includes(c) && !seen.has(c)) { seen.add(c); hits.push({ type: "Country", subject: `${w} — ${cname(c)}`, list: "Restricted Jurisdictions (sample)", entry: cname(c), score: 100, level: "Hit", severity: "Critical", detail: `${cname(c)} is on the restricted-jurisdiction list.`, countryNote: "" }); } });
  [m.senderBic, m.receiverBic, m.origBank, m.beneBank, ...m.intermediaries, ...others.map(([, p]) => p.bic)].filter(Boolean).forEach((b) => {
    const k = Object.keys(BIC_WATCH).find((x) => b.startsWith(x));
    if (k && !hits.find((h) => h.type === "BIC" && h.entry === k)) hits.push({ type: "BIC", subject: `Bank — ${b}`, list: "High-Risk BIC List (sample)", entry: `${k} · ${BIC_WATCH[k]}`, score: 100, level: "Hit", severity: "Critical", detail: "Bank code is linked to a high-risk jurisdiction.", countryNote: "" });
  });
  const text = up(`${m.remittance} ${m.purpose}`);
  BANNED.filter((w) => text.includes(w)).forEach((w) => hits.push({ type: "Banned Goods", subject: "Remittance information", list: "Prohibited Goods List (sample)", entry: w, score: 100, level: "Hit", severity: "Critical", detail: `Remittance text refers to "${w}".`, countryNote: "" }));
  return hits;
}

/* ---------- red-flag rules ---------- */
const usd = (m) => m.amount * (FX[m.currency] || 1);
const RULES = [
  { id: "SW01", name: "Originator information incomplete", cat: "Data quality", sev: "High", desc: "Originator name, address or account is missing, which breaks FATF R.16 travel-rule data requirements.", why: "Incomplete originator data prevents sanctions screening and hides the source of funds.", fn: (m) => { if (m.interbank) return null; const x = []; if (!m.originator.name) x.push("name"); if (!m.originator.address && !m.originator.account) x.push("address / account"); return x.length ? `Originator ${x.join(" and ")} not provided.` : null; } },
  { id: "SW02", name: "Beneficiary information incomplete", cat: "Data quality", sev: "High", desc: "Beneficiary name or account is missing from a customer payment.", why: "A payment with no identifiable beneficiary cannot be screened or traced.", fn: (m) => { if (m.interbank) return null; const x = []; if (!m.beneficiary.name) x.push("name"); if (!m.beneficiary.account && !m.beneficiary.address) x.push("account / address"); return x.length ? `Beneficiary ${x.join(" and ")} not provided.` : null; } },
  { id: "SW03", name: "Restricted jurisdiction or high-risk bank in route", cat: "Sanctions exposure", sev: "Critical", desc: "A party, bank or intermediary is located in an embargoed or restricted jurisdiction, or uses a high-risk BIC.", why: "Direct exposure to embargoed jurisdictions can breach sanctions law.", fn: (m, c) => { const h = c.hits.filter((x) => x.type === "Country" || x.type === "BIC"); return h.length ? h.map((x) => `${x.subject}${x.type === "BIC" ? " (" + x.entry + ")" : ""}`).join("; ") : null; } },
  { id: "SW04", name: "Amount just below reporting threshold", cat: "Structuring", sev: "Medium", desc: "Payment value sits between USD 9,000 and 9,999, just under the 10,000 reporting threshold.", why: "Keeping amounts just under thresholds is a classic structuring tactic.", fn: (m, c) => (c.usd >= 9000 && c.usd < 10000 ? `${money(m.amount, m.currency)} (≈ USD ${money(c.usd)}) is just below USD 10,000.` : null) },
  { id: "SW05", name: "Structuring pattern across payments", cat: "Structuring", sev: "High", desc: "Three or more sub-threshold payments from the same originator within 7 days totalling over USD 20,000.", why: "Splitting a large sum into smaller payments is used to avoid detection.", fn: (m, c) => { const p = c.prior.filter((x) => nrm(x.originator.name) === nrm(m.originator.name) && Math.abs(m.createdAt - x.createdAt) < 7 * 864e5 && usd(x) >= 5000 && usd(x) < 10000); const tot = p.reduce((s, x) => s + usd(x), 0) + c.usd; return p.length >= 2 && c.usd < 10000 && tot > 20000 ? `${p.length + 1} sub-threshold payments in 7 days totalling USD ${money(tot)}.` : null; } },
  { id: "SW06", name: "Round-sum payment", cat: "Behavioural", sev: "Low", desc: "Payment is a large round amount (multiple of 5,000).", why: "Round sums are often unrelated to genuine invoices.", fn: (m) => (m.amount >= 10000 && m.amount % 5000 === 0 ? `Round amount ${money(m.amount, m.currency)}.` : null) },
  { id: "SW07", name: "High-value payment", cat: "Value", sev: "Medium", desc: "Payment value exceeds USD 250,000.", why: "Large values increase the potential impact of any underlying issue.", fn: (m, c) => (c.usd > 250000 ? `Value ≈ USD ${money(c.usd)} exceeds 250,000.` : null) },
  { id: "SW08", name: "Cover payment without underlying customer details", cat: "Transparency", sev: "High", desc: "A cover payment (pacs.009 / MT202 COV) does not name the underlying ordering and beneficiary customers.", why: "Cover payments without customer data can hide the real parties.", fn: (m) => (m.cover && m.underlyingMissing ? "Underlying ordering customer and beneficiary are missing from the cover message." : null) },
  { id: "SW09", name: "Vague or missing remittance information", cat: "Data quality", sev: "Medium", desc: "Remittance text is empty, very short or a single generic word.", why: "Vague purpose text prevents assessing the economic rationale.", fn: (m) => { if (m.interbank) return null; const r = up(m.remittance).trim(); return !r ? "No remittance information provided." : r.length < 8 || VAGUE.includes(r) ? `Remittance text "${m.remittance}" is too generic.` : null; } },
  { id: "SW10", name: "IBAN country differs from beneficiary country", cat: "Data consistency", sev: "Medium", desc: "The country prefix of the beneficiary IBAN does not match the beneficiary's stated country.", why: "Mismatches can indicate re-routing or falsified details.", fn: (m) => { const a = m.beneficiary.account || ""; const i = /^[A-Z]{2}\d{2}/.test(a) ? a.slice(0, 2) : ""; return i && m.beneficiary.country && i !== m.beneficiary.country ? `IBAN country ${cname(i)} vs beneficiary country ${cname(m.beneficiary.country)}.` : null; } },
  { id: "SW11", name: "Beneficiary bank country differs from beneficiary country", cat: "Data consistency", sev: "Medium", desc: "The beneficiary's bank BIC is in a different country from the beneficiary's address.", why: "Funds sent to an unexpected jurisdiction may be layered onward.", fn: (m) => { const b = bicCtry(m.beneBank); return b && m.beneficiary.country && b !== m.beneficiary.country && !m.interbank ? `Bank BIC country ${cname(b)} vs beneficiary country ${cname(m.beneficiary.country)}.` : null; } },
  { id: "SW12", name: "Shell-company indicators", cat: "Entity risk", sev: "Medium", desc: "A party name contains shell-company wording and is located in an offshore or free-zone jurisdiction.", why: "Shell entities in free zones are commonly used to obscure ownership.", fn: (m) => { const x = [["Originator", m.originator], ["Beneficiary", m.beneficiary]].find(([, p]) => SHELL.some((w) => up(p.name).includes(w)) && (OFFSHORE.includes(p.country) || ["AE", "HK"].includes(p.country))); return x ? `${x[0]} "${x[1].name}" looks like a shell entity in ${cname(x[1].country)}.` : null; } },
  { id: "SW13", name: "Pass-through / rapid movement of funds", cat: "Layering", sev: "High", desc: "The originator was the beneficiary of a similar-value payment within the last 3 days.", why: "Funds that arrive and leave quickly suggest layering.", fn: (m, c) => { const p = c.prior.find((x) => nrm(x.beneficiary.name) === nrm(m.originator.name) && m.originator.name && Math.abs(m.createdAt - x.createdAt) < 3 * 864e5 && Math.abs(usd(x) - c.usd) / Math.max(usd(x), 1) < 0.15); return p ? `Received ${money(p.amount, p.currency)} in ${p.msgId} and sent ≈ ${money(m.amount, m.currency)} onward.` : null; } },
  { id: "SW14", name: "Circuitous routing via third country", cat: "Routing", sev: "Medium", desc: "An intermediary bank is in a country that is neither the originator's nor the beneficiary's.", why: "Unnecessary intermediaries can be used to mask the true route.", fn: (m) => { const x = m.intermediaries.find((b) => bicCtry(b) && bicCtry(b) !== m.originator.country && bicCtry(b) !== m.beneficiary.country); return x ? `Intermediary ${x} (${cname(bicCtry(x))}) is outside both parties' countries.` : null; } },
  { id: "SW15", name: "Sanctions-evasion wording", cat: "Sanctions exposure", sev: "High", desc: "Remittance text contains wording used to avoid screening, such as 'do not mention' or ship-to-ship transfer.", why: "Evasion language is a strong indicator of deliberate concealment.", fn: (m) => { const w = EVASION.find((x) => up(m.remittance).includes(x)); return w ? `Remittance text contains "${w}".` : null; } },
  { id: "SW16", name: "Prohibited or dual-use goods referenced", cat: "Sanctions exposure", sev: "Critical", desc: "Remittance text refers to weapons, narcotics or other prohibited goods.", why: "Payments for prohibited goods may breach export-control and sanctions law.", fn: (m, c) => { const h = c.hits.filter((x) => x.type === "Banned Goods"); return h.length ? `Remittance mentions ${h.map((x) => `"${x.entry}"`).join(", ")}.` : null; } },
  { id: "SW17", name: "Offshore-jurisdiction counterparty", cat: "Entity risk", sev: "Medium", desc: "Originator or beneficiary is located in a recognised offshore jurisdiction.", why: "Offshore centres offer secrecy that can hide beneficial owners.", fn: (m) => { const x = [["Originator", m.originator], ["Beneficiary", m.beneficiary]].find(([, p]) => OFFSHORE.includes(p.country)); return x ? `${x[0]} is in ${cname(x[1].country)}.` : null; } },
  { id: "SW18", name: "Sanctioned-party name match", cat: "Sanctions screening", sev: "Critical", desc: "A party name matches a sanctions list entry at 92% or higher.", why: "Dealing with a listed party can be a direct sanctions breach.", fn: (m, c) => { const h = c.hits.filter((x) => x.type === "Name" && x.score >= 92); return h.length ? h.map((x) => `${x.subject.split(" — ")[0]} matches ${x.list.replace(" (sample)", "")} entry "${x.entry}" (${x.score}%)`).join("; ") : null; } },
  { id: "SW19", name: "Possible sanctions name match", cat: "Sanctions screening", sev: "High", desc: "A party name resembles a sanctions list entry (75–91% similarity) and needs review.", why: "Near matches may be the same entity with a spelling variation.", fn: (m, c) => { const h = c.hits.filter((x) => x.type === "Name" && x.score < 92); return h.length ? h.map((x) => `${x.subject.split(" — ")[0]} resembles "${x.entry}" on ${x.list.replace(" (sample)", "")} (${x.score}%)`).join("; ") : null; } },
  { id: "SW20", name: "Politically exposed person involved", cat: "Entity risk", sev: "High", desc: "A party matches the PEP database.", why: "PEP transactions need enhanced due diligence for corruption risk.", fn: (m, c) => { const h = c.hits.filter((x) => x.type === "PEP"); return h.length ? h.map((x) => `${x.subject.split(" — ")[0]} matches PEP "${x.entry}" (${x.score}%)`).join("; ") : null; } },
];
S.rules = RULES.map((r) => ({ ...r, enabled: true, hits: 0 }));

/* ---------- pipeline ---------- */
function analyse(m) {
  const hits = screenMsg(m);
  const ctx = { hits, usd: usd(m), prior: S.messages };
  const flags = [];
  S.rules.forEach((r) => { if (!r.enabled) return; const reason = r.fn(m, ctx); if (reason) flags.push({ ruleId: r.id, name: r.name, cat: r.cat, severity: r.sev, description: r.desc, why: r.why, reason }); });
  const risk = Math.min(99, flags.reduce((s, f) => s + SEV_W[f.severity], 0));
  return { hits, flags, risk };
}
const priorityOf = (r) => (r >= 80 ? "Critical" : r >= 55 ? "High" : r >= 30 ? "Medium" : "Low");
function finalize(rec) {
  if (rec.flags.length) {
    const c = { id: `CS-${++S.seq.c}`, msgId: rec.id, createdAt: Date.now(), status: "Open", risk: rec.risk, priority: priorityOf(rec.risk), flags: rec.flags, hits: rec.hits, log: [{ ts: Date.now(), by: "SWIFT Sentinel", action: "Case opened", note: `${rec.flags.length} red flag(s) raised` }], strRef: null, narr: [], strDraft: null };
    S.cases.unshift(c); rec.caseId = c.id; rec.stage = 4;
    S.rules.forEach((r) => { if (rec.flags.find((f) => f.ruleId === r.id)) r.hits++; });
  } else rec.stage = 5;
}
function ingest(raw: string, opt: any = {}): any {
  const format = raw.trim().startsWith("<") ? "MX" : "MT";
  const p = format === "MX" ? parseMX(raw) : parseMT(raw);
  if (p.error) return { error: p.error };
  const createdAt = opt.createdAt || Date.now();
  const rec = { ...p, id: `SM-${++S.seq.m}`, source: opt.source || "Manual Upload", entity: opt.entity || "", group: opt.group || "", createdAt, stage: 1, caseId: null, raw };
  const a = analyse(rec);
  Object.assign(rec, a);
  S.messages.unshift(rec);
  if (opt.instant) { rec.stage = 4; finalize(rec); } else {
    [[350, 2], [900, 3], [1500, 4]].forEach(([d, st]) => setTimeout(() => { rec.stage = st; emit(); }, d));
    setTimeout(() => { finalize(rec); emit(); }, 1900);
  }
  emit();
  return { rec };
}
function decide(id, key, note = "") {
  const c = S.cases.find((x) => x.id === id); if (!c) return;
  const m = S.messages.find((x) => x.id === c.msgId);
  c.status = { TP: "Closed – True Positive", FP: "Closed – False Positive", BLOCK: "Blocked", ESCALATE: "Escalated", STR: "STR/SAR Filed" }[key];
  if (key === "STR") c.strRef = `STR-${new Date().getFullYear()}-${String(++S.seq.r).padStart(5, "0")}`;
  c.log.unshift({ ts: Date.now(), by: ANALYST, action: c.status, note });
  if (m) m.stage = 5;
  if (key === "FP") c.hits.filter((h) => h.key).forEach((h) => S.good.add(h.key));
  emit();
}
const ANALYST = "Surajkumar Rai";
function saveNarration(id, text, tag = "") {
  const c = S.cases.find((x) => x.id === id); const t = String(text || "").trim(); if (!c || !t) return null;
  const n = { ts: Date.now(), by: ANALYST, text: t, tag };
  c.narr = c.narr || []; c.narr.unshift(n);
  c.log.unshift({ ts: n.ts, by: ANALYST, action: tag ? `Narration saved with decision (${tag})` : "Narration saved", note: t });
  emit(); return n;
}
function saveStrDraft(id, text) {
  const c = S.cases.find((x) => x.id === id); if (!c) return;
  c.strDraft = { text, ts: Date.now() };
  c.log.unshift({ ts: Date.now(), by: ANALYST, action: "STR / SAR narrative draft saved", note: "" });
  emit();
}
const msgStatus = (m) => { if (m.stage < 4) return "Processing"; const c = S.cases.find((x) => x.id === m.caseId); return !c ? "Cleared" : c.status === "Open" ? "Case Open" : c.status; };

/* ---------- AI explanation (simulated, derived from case evidence) ---------- */
function explain(c, m) {
  const strong = c.hits.filter((h) => h.type === "Name" && h.score >= 92);
  const weak = c.hits.filter((h) => (h.type === "Name" || h.type === "PEP") && h.score < 92);
  const restricted = c.flags.some((f) => f.ruleId === "SW03"), banned = c.flags.some((f) => f.ruleId === "SW16");
  const supp = c.flags.map((f) => `${f.name} — ${f.reason}`);
  const mit = [];
  weak.forEach((h) => { mit.push(`${h.subject.split(" — ")[0]} is a ${h.score}% name match to "${h.entry}" — identity not confirmed (check date of birth, address, country).`); if (h.countryNote) mit.push(h.countryNote); });
  if (usd(m) < 10000 && !strong.length) mit.push("Low payment value.");
  if (!c.flags.some((f) => f.severity === "Critical" || f.severity === "High")) mit.push("No critical or high-severity red flag was raised.");
  const conf = Math.max(5, Math.min(97, Math.round((0.3 + (c.risk / 100) * 0.55 + (strong.length ? 0.12 : 0) + (restricted || banned ? 0.08 : 0) - mit.length * 0.04) * 100)));
  let key = "REVIEW", rec = "Manual review — request clarification from the originator or beneficiary bank";
  if (strong.length || banned || (restricted && c.risk >= 70)) { key = "BLOCK"; rec = "BLOCK the payment and ESCALATE to the Sanctions Officer"; }
  else if (c.risk >= 55) { key = "ESCALATE"; rec = "ESCALATE for enhanced due diligence and consider an STR/SAR"; }
  else if (conf < 45) { key = "FP"; rec = "Close as FALSE POSITIVE — low risk; document the rationale"; }
  const steps = { BLOCK: ["Place the payment on hold.", "Notify the Sanctions Officer and record the match evidence.", "Do not release funds until cleared; consider STR/SAR."], ESCALATE: ["Request enhanced due diligence on both parties.", "Obtain the underlying invoice or contract.", "File an STR/SAR if the explanation is unsatisfactory."], FP: ["Confirm the matched entity is a different party.", "Close the case; the party is added to the good-guy list to avoid repeat alerts."], REVIEW: ["Ask the sending bank for the purpose of payment.", "Re-assess once information arrives."] }[key];
  return { conf, rec, key, supp, mit, steps };
}

/* ---------- Customer 360: historical behaviour ----------
   CBS history (12 months of payments, prior alerts, periodic screening) is generated
   deterministically per customer for the demo, then merged with live CrossFraud records. */
function seeded(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
const CP_POOL = [
  ["Kowloon Freight Forwarders Ltd", "HK"], ["Rotterdam Bulk Terminals BV", "NL"], ["Marina Bay Commodities Pte Ltd", "SG"], ["Gulf Star Logistics LLC", "AE"],
  ["Hamburg Industrial Supplies GmbH", "DE"], ["Lakeshore Packaging Inc", "US"], ["Thames Valley Components Ltd", "GB"], ["Coastal Agro Exports Pvt Ltd", "IN"],
  ["Shenzhen Brightway Electronics Co", "CN"], ["Anatolia Textile Mills AS", "TR"], ["Piraeus Ship Chandlers SA", "GR"], ["Osaka Precision Parts KK", "JP"],
  ["Swiss Alpine Trading AG", "CH"], ["Lagos Commodity Hub Ltd", "NG"], ["Colon Free Zone Distributors SA", "PA"], ["Seychelles Maritime Holdings", "SC"],
];
const ANALYSTS = ["Priya Kulkarni", "Arjun Menon", "Neha Deshpande", "Surajkumar Rai", "Vikram Iyer"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function partyRisk(p) {
  const n = normName(p.name);
  const listed = WATCH.some((e) => similarity(n, normName(e.name)) >= 92);
  const near = !listed && WATCH.some((e) => similarity(n, normName(e.name)) >= 75);
  const hiCtry = RESTRICTED.includes(p.country) || OFFSHORE.includes(p.country);
  const shell = SHELL.some((w) => up(p.name).includes(w));
  return { listed, near, hiCtry, shell, score: (listed ? 3 : 0) + (near ? 1 : 0) + (hiCtry ? 1 : 0) + (shell ? 1 : 0) };
}
function custProfile(p, r, risk) {
  const n = up(p.name);
  const corp = /(LTD|LLC|INC|GMBH|PVT|CORP|CO\b|SA\b|AG\b|EST|FZE|PTE|HOLDINGS|TRADING|SERVICES|PARTNERS|SHIPPING|LOGISTIC)/.test(n);
  const bank = /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(n.replace(/\s/g, "")) && !n.includes(" ");
  const biz = bank ? "Correspondent banking" : /SHIP|MARITIME|HARBOUR|FREIGHT|LOGISTIC/.test(n) ? "Shipping & freight" : /PETRO|FUEL|ENERGY|OIL|REFIN/.test(n) ? "Oil & energy trading" : /METAL|STEEL|ORE/.test(n) ? "Metals trading" : /TEXTILE/.test(n) ? "Textiles manufacturing" : /MACHIN|FABRICAT|COMPONENT|TOOL/.test(n) ? "Engineering & machinery" : /ARMS|DEFENSE/.test(n) ? "Logistics (declared)" : /CAPITAL|PARTNERS|ADVIS/.test(n) ? "Investment advisory" : /TRADING|TRADERS|IMPORT|EXPORT|SUPPL/.test(n) ? "General trading" : corp ? "Business services" : "Individual – salaried / self-employed";
  const rating = risk.listed || risk.score >= 2 ? "High" : risk.score === 1 ? "Medium" : r() < 0.7 ? "Low" : "Medium";
  return {
    cif: "CIF" + String(Math.floor(100000 + r() * 899999)),
    segment: bank ? "Financial institution" : corp ? (biz.includes("trading") || biz.includes("Shipping") ? "Corporate – Trade finance" : "Corporate – SME") : "Retail – Individual",
    biz, rating, corp: corp || bank,
    since: new Date(Date.now() - (1 + Math.floor(r() * 8)) * 365 * 864e5 - Math.floor(r() * 300) * 864e5),
    lastKyc: new Date(Date.now() - (1 + Math.floor(r() * 14)) * 30 * 864e5),
    pep: risk.listed && WATCH.some((e) => e.list.startsWith("PEP") && similarity(normName(p.name), normName(e.name)) >= 92),
  };
}
function buildHistory(p, refUsd, ccy) {
  const key = nrm(p.name) || "UNKNOWN";
  S.hist = S.hist || {};
  if (S.hist[key]) return S.hist[key];
  const r = seeded(key);
  const risk = partyRisk(p);
  const prof = custProfile(p, r, risk);
  const sus = risk.listed || risk.score >= 2;
  const base = Math.max(400, sus ? refUsd / (4 + r() * 4) : refUsd * (0.55 + r() * 0.6));
  const perMonth = prof.corp ? [2, 6] : [1, 3];
  const pool = CP_POOL.filter((c) => c[1] !== p.country).sort(() => r() - 0.5);
  const cps = pool.slice(0, prof.corp ? 4 + Math.floor(r() * 3) : 2 + Math.floor(r() * 2));
  if (sus && r() < 0.8) cps.push(pick(r, CP_POOL.filter((c) => OFFSHORE.includes(c[1]))));
  const txns = [];
  const now = new Date();
  for (let mo = 11; mo >= 1; mo--) {
    const n = perMonth[0] + Math.floor(r() * (perMonth[1] - perMonth[0] + 1));
    for (let k = 0; k < n; k++) {
      const d = new Date(now.getFullYear(), now.getMonth() - mo, 1 + Math.floor(r() * 27), 9 + Math.floor(r() * 8), Math.floor(r() * 59));
      const [cp, ctry] = pick(r, cps);
      const amt = Math.round((base * (0.45 + r() * 1.1)) / 10) * 10;
      const roll = r();
      const scr = roll < (sus ? 0.12 : 0.04) ? "Possible match – cleared" : "Clear";
      const channel = r() < 0.6 ? "CBS" : "SWIFT";
      txns.push({ ts: d.getTime(), ref: channel === "CBS" ? "CBSPAY" + (2025000000 + Math.floor(r() * 9999999)) : "SWF" + (700000 + Math.floor(r() * 99999)), dir: r() < 0.72 ? "Outward" : "Inward", cp, ctry, usd: amt, ccy: ccy || "USD", type: channel === "CBS" ? "pacs.008" : r() < 0.85 ? "MT103" : "pacs.008", channel, scr, score: scr === "Clear" ? 0 : 76 + Math.floor(r() * 12), live: false });
    }
  }
  txns.sort((a, b) => b.ts - a.ts);
  const outcomesSus = ["Escalated – EDD completed", "Closed – False Positive", "Closed – True Positive", "STR/SAR Filed", "Closed – False Positive"];
  const triggers = ["Possible sanctions name match", "Offshore-jurisdiction counterparty", "Vague or missing remittance information", "Shell-company indicators", "Circuitous routing via third country", "Pass-through / rapid movement of funds"];
  const nAlerts = sus ? 2 + Math.floor(r() * 3) : r() < 0.45 ? 1 : 0;
  const alerts = [];
  const flagged = txns.filter((t) => t.scr !== "Clear");
  for (let i = 0; i < nAlerts; i++) {
    const t = flagged[i] || txns[Math.floor(r() * txns.length)];
    const outcome = sus ? outcomesSus[i % outcomesSus.length] : "Closed – False Positive";
    const trig = sus ? triggers[(i * 2 + Math.floor(r() * 2)) % triggers.length] : pick(r, ["Possible sanctions name match", "IBAN country differs from beneficiary country", "Vague or missing remittance information"]);
    const note = outcome.includes("False") ? (trig.includes("name") ? "Name similarity only – date of incorporation and address differ from list entry. Closed." : "Payment supported by invoice and consistent with declared business. Closed.")
      : outcome.includes("EDD") ? "Enhanced due diligence completed; beneficial-owner declaration obtained. Customer moved to high-risk monitoring."
      : outcome.includes("True") ? "Counterparty linked to restricted trade route; payment returned to remitter."
      : "Pattern inconsistent with customer profile; STR filed with FIU-IND.";
    alerts.push({ ts: t.ts + 36e5 * 3, id: `AL-${new Date(t.ts).getFullYear()}-${String(1000 + Math.floor(r() * 8999))}`, trig, ref: t.ref, risk: outcome.includes("False") ? 30 + Math.floor(r() * 25) : 60 + Math.floor(r() * 35), outcome, by: pick(r, ANALYSTS), note, live: false });
    if (t.scr === "Clear") t.scr = outcome.includes("False") ? "Alert – closed FP" : "Alert – actioned";
  }
  alerts.sort((a, b) => b.ts - a.ts);
  const rescreens = [];
  for (let q = 1; q <= 4; q++) rescreens.push({ ts: Date.now() - q * 91 * 864e5 + Math.floor(r() * 5) * 864e5, kind: "Periodic customer re-screening", ref: prof.cif, result: risk.listed && q <= 1 ? "Possible match – under review" : "No match", score: risk.listed && q <= 1 ? 88 : 0 });
  rescreens.push({ ts: prof.since.getTime(), kind: "Onboarding screening (KYC)", ref: prof.cif, result: "No match", score: 0 });
  const h = { key, prof, risk, sus, txns, alerts, rescreens, expected: Math.round(base * (prof.corp ? 4.5 : 2.2) / 100) * 100 };
  S.hist[key] = h;
  return h;
}
const sameParty = (a, b) => a && b && nrm(a) === nrm(b);
function customerView(p, c, m) {
  const h = buildHistory(p, usd(m), m.currency);
  const liveMsgs = S.messages.filter((x) => x.id !== m.id && (sameParty(x.originator.name, p.name) || sameParty(x.beneficiary.name, p.name)));
  const liveTx = liveMsgs.map((x) => {
    const out = sameParty(x.originator.name, p.name);
    const cp = out ? x.beneficiary : x.originator;
    const cc = S.cases.find((k) => k.id === x.caseId);
    return { ts: x.createdAt, ref: x.msgId, dir: out ? "Outward" : "Inward", cp: cp.name || "—", ctry: cp.country, usd: Math.round(usd(x)), ccy: x.currency, type: x.msgType, channel: x.source, scr: x.hits.length ? (x.hits.some((y) => y.level === "Hit") ? "Hit" : "Possible match") : x.flags.length ? "Rule alert" : "Clear", score: x.hits.reduce((s, y) => Math.max(s, y.score), 0), live: true, caseId: cc ? cc.id : null };
  });
  const txns = [...liveTx, ...h.txns].sort((a, b) => b.ts - a.ts);
  const liveAlerts = S.cases.filter((k) => k.id !== c.id && liveMsgs.some((x) => x.id === k.msgId)).map((k) => ({ ts: k.log[0] ? k.log[0].ts : k.createdAt, id: k.id, trig: k.flags.map((f) => f.name).slice(0, 2).join(", "), ref: (S.messages.find((x) => x.id === k.msgId) || {}).msgId, risk: k.risk, outcome: k.status, by: (k.log.find((l) => l.by !== "SWIFT Sentinel") || { by: "—" }).by, note: (k.log.find((l) => l.note && l.by !== "SWIFT Sentinel") || { note: "" }).note, live: true }));
  const alerts = [...liveAlerts, ...h.alerts].sort((a, b) => b.ts - a.ts);
  const screens = [
    ...txns.map((t) => ({ ts: t.ts, kind: t.live ? "Payment screening (CrossFraud live)" : "Payment screening", ref: t.ref, result: t.scr === "Clear" ? "No match" : t.scr, score: t.score, live: t.live })),
    ...h.rescreens.map((x) => ({ ...x, live: false })),
  ].sort((a, b) => b.ts - a.ts);
  // behaviour metrics (12 months, outward + inward)
  const yr = txns.filter((t) => Date.now() - t.ts < 366 * 864e5);
  const tot = yr.reduce((s, t) => s + t.usd, 0);
  const avg = yr.length ? tot / yr.length : 0;
  const max = yr.reduce((s, t) => Math.max(s, t.usd), 0);
  const cur = usd(m);
  const isOrig = sameParty(m.originator.name, p.name);
  const other = isOrig ? m.beneficiary : m.originator;
  const cpSeen = yr.filter((t) => sameParty(t.cp, other.name)).length;
  const ctrySeen = yr.some((t) => t.ctry === other.country);
  const hiVal = yr.filter((t) => RESTRICTED.includes(t.ctry) || OFFSHORE.includes(t.ctry)).reduce((s, t) => s + t.usd, 0);
  const fp = alerts.filter((a) => /False/.test(a.outcome)).length;
  const tp = alerts.filter((a) => /True|STR|Blocked/.test(a.outcome)).length;
  const esc = alerts.filter((a) => /Escalat|EDD|Open/.test(a.outcome)).length;
  const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 11 + i); return { k: `${d.getFullYear()}-${d.getMonth()}`, label: MON[d.getMonth()], v: 0, n: 0 }; });
  yr.forEach((t) => { const d = new Date(t.ts); const b = months.find((x) => x.k === `${d.getFullYear()}-${d.getMonth()}`); if (b) { b.v += t.usd; b.n++; } });
  const monthAvg = months.slice(0, 11).reduce((s, b) => s + b.v, 0) / 11;
  const insights = [];
  const ratio = avg ? cur / avg : 0;
  if (ratio >= 3) insights.push({ tone: "red", t: `Current payment (USD ${money(Math.round(cur))}) is ${ratio.toFixed(1)}× the 12-month average of USD ${money(Math.round(avg))}.` });
  else if (avg) insights.push({ tone: "green", t: `Current payment is ${ratio.toFixed(1)}× the 12-month average — within the customer's normal range.` });
  if (max && cur > max * 1.2) insights.push({ tone: "orange", t: `Largest payment in 12 months — previous high was USD ${money(Math.round(max))}.` });
  if (other.name) insights.push(cpSeen ? { tone: "green", t: `Known counterparty: ${cpSeen} payment(s) with ${other.name} in the last 12 months.` } : { tone: "orange", t: `First payment with ${other.name} — no prior relationship on record.` });
  if (other.country && !ctrySeen) insights.push({ tone: RESTRICTED.includes(other.country) || OFFSHORE.includes(other.country) ? "red" : "amber", t: `New corridor: no previous payments involving ${cname(other.country)}.` });
  if (cur > h.expected) insights.push({ tone: "orange", t: `Exceeds declared expected monthly turnover of USD ${money(h.expected)} (KYC profile).` });
  if (hiVal) insights.push({ tone: "amber", t: `${Math.round((hiVal / Math.max(tot, 1)) * 100)}% of 12-month value involved offshore or restricted jurisdictions.` });
  if (alerts.length) insights.push({ tone: tp ? "red" : esc ? "orange" : "green", t: `${alerts.length} prior alert(s): ${fp} closed as false positive${esc ? `, ${esc} escalated / EDD` : ""}${tp ? `, ${tp} confirmed, blocked or reported (STR/SAR)` : ""}.` });
  else insights.push({ tone: "green", t: "No previous alerts on this customer." });
  if (h.prof.rating === "High") insights.push({ tone: "orange", t: `Customer is rated High risk in KYC (last review ${h.prof.lastKyc.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}).` });
  const score = Math.min(99, Math.round((ratio >= 3 ? 25 : ratio >= 1.5 ? 10 : 0) + (cpSeen ? 0 : 12) + (ctrySeen ? 0 : 10) + tp * 15 + (h.prof.rating === "High" ? 20 : h.prof.rating === "Medium" ? 8 : 0) + (hiVal ? 8 : 0)));
  return { h, txns, alerts, screens, tot, avg, max, cur, cpSeen, months, monthAvg, insights, fp, tp, esc, score, isOrig, cps: new Set(yr.map((t) => nrm(t.cp))).size, ctrys: new Set(yr.map((t) => t.ctry).filter(Boolean)).size, n: yr.length };
}

/* ---------- sample message builders (used for seed data and simulation) ---------- */
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
function mkMX(o) {
  const cov = o.type === "pacs.009";
  const pty = (tag, p, acct) => `<${tag}>${p.name ? `<Nm>${esc(p.name)}</Nm>` : ""}<PstlAdr>${p.town ? `<TwnNm>${esc(p.town)}</TwnNm>` : ""}${p.ctry ? `<Ctry>${p.ctry}</Ctry>` : ""}${p.adr ? `<AdrLine>${esc(p.adr)}</AdrLine>` : ""}</PstlAdr></${tag}>${p.acct ? `<${acct}><Id><IBAN>${p.acct}</IBAN></Id></${acct}>` : ""}`;
  const fi = (tag, b, n) => `<${tag}><FinInstnId><BICFI>${b}</BICFI>${n ? `<Nm>${esc(n)}</Nm>` : ""}</FinInstnId></${tag}>`;
  const d = new Date(o.at || Date.now());
  const body = cov
    ? `${fi("Dbtr", o.from, o.fromName)}${fi("Cdtr", o.to, o.toName)}${o.underlying ? `<UndrlygCstmrCdtTrf><Dbtr><Nm>${esc(o.underlying[0])}</Nm></Dbtr><Cdtr><Nm>${esc(o.underlying[1])}</Nm></Cdtr></UndrlygCstmrCdtTrf>` : "<UndrlygCstmrCdtTrf/>"}`
    : `${pty("Dbtr", o.dbtr, "DbtrAcct")}<DbtrAgt><FinInstnId><BICFI>${o.from}</BICFI></FinInstnId></DbtrAgt>${(o.via || []).map((b, i) => `<IntrmyAgt${i + 1}><FinInstnId><BICFI>${b}</BICFI></FinInstnId></IntrmyAgt${i + 1}>`).join("")}<CdtrAgt><FinInstnId><BICFI>${o.to}</BICFI></FinInstnId></CdtrAgt>${pty("Cdtr", o.cdtr, "CdtrAcct")}${o.rmt ? `<RmtInf><Ustrd>${esc(o.rmt)}</Ustrd></RmtInf>` : ""}`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<Document xmlns="urn:iso:std:iso:20022:tech:xsd:${o.type || "pacs.008"}.001.08">\n  <FIToFICstmrCdtTrf>\n    <GrpHdr>\n      <MsgId>${o.id}</MsgId>\n      <CreDtTm>${d.toISOString()}</CreDtTm>\n      <NbOfTxs>1</NbOfTxs>\n      <InstgAgt><FinInstnId><BICFI>${o.from}</BICFI></FinInstnId></InstgAgt>\n      <InstdAgt><FinInstnId><BICFI>${o.to}</BICFI></FinInstnId></InstdAgt>\n    </GrpHdr>\n    <CdtTrfTxInf>\n      <PmtId><EndToEndId>E2E-${o.id}</EndToEndId><UETR>${o.uetr || "7f1c2b9e-4a55-4e1d-9b2e-00" + o.id.slice(-10).toLowerCase().padStart(10, "0")}</UETR></PmtId>\n      <IntrBkSttlmAmt Ccy="${o.ccy}">${Number(o.amt).toFixed(2)}</IntrBkSttlmAmt>\n      <IntrBkSttlmDt>${d.toISOString().slice(0, 10)}</IntrBkSttlmDt>\n      <ChrgBr>SHAR</ChrgBr>\n      ${body}\n    </CdtTrfTxInf>\n  </FIToFICstmrCdtTrf>\n</Document>`;
}
function mkMT(o) {
  const d = new Date(o.at || Date.now());
  const ymd = d.toISOString().slice(2, 10).replace(/-/g, "");
  const pty = (p) => `${p.acct ? "/" + p.acct + "\n" : ""}${p.name ? p.name + "\n" : ""}${p.adr ? p.adr + "\n" : ""}`.trimEnd();
  const cov = o.mt === "202" && o.cov;
  return `{1:F01${o.from}AXXX0000000000}{2:I${o.mt}${o.to}XXXXN}${cov ? "{3:{119:COV}}" : "{3:{121:" + (o.uetr || "265c245f-2682-4291-ad67-2a41e530cd36") + "}}"}\n{4:\n:20:${o.ref}\n${o.mt === "103" ? ":23B:CRED\n" : ""}:32A:${ymd}${o.ccy}${Number(o.amt).toFixed(2).replace(".", ",")}\n${o.mt === "103" ? `:50K:${pty(o.dbtr)}\n${o.bank ? ":57A:" + o.bank + "\n" : ""}:59:${pty(o.cdtr)}\n${o.rmt ? ":70:" + o.rmt + "\n" : ""}:71A:SHA\n` : `:52A:${o.from}\n:58A:${o.to}\n`}-}`;
}
const H = 36e5;
S.seeded = false;
function ensureSeed() {
  if (S.seeded) return; S.seeded = true;
  const now = Date.now();
  const built: any[] = [
    // [factory, source] — oldest first
    ["MX", { id: "CBSPAY2026120003", at: now - 50 * H, from: "HDFCINBB", to: "EBILAEAD", amt: 9500, ccy: "USD", dbtr: { name: "Rahul Mehta", ctry: "IN", town: "Pune", adr: "Baner Road", acct: "IN4012345678" }, cdtr: { name: "Quickfix Services LLC", ctry: "AE", town: "Dubai", adr: "Business Bay", acct: "AE460260001234567890123" }, rmt: "Consulting services invoice 1042" }, "CBS"],
    ["MX", { id: "CBSPAY2026120001", at: now - 40 * H, from: "BANKUS33", to: "DEUTDEFF", amt: 45200, ccy: "EUR", dbtr: { name: "Acme Imports Inc", ctry: "US", town: "New York", adr: "200 Park Avenue", acct: "US64SVBKUS6S3300958879" }, cdtr: { name: "Berlin Machinery GmbH", ctry: "DE", town: "Berlin", adr: "Friedrichstrasse 12", acct: "DE89370400440532013000" }, rmt: "Invoice INV-20931 machine spare parts shipment" }, "CBS"],
    ["MT", { ref: "SWF7701", at: now - 38 * H, from: "BARCGB22", to: "HDFCINBB", mt: "103", amt: 12350, ccy: "GBP", dbtr: { acct: "GB29NWBK60161331926819", name: "Helen Carter", adr: "14 Baker Street, London" }, cdtr: { acct: "50100234567891", name: "Priya Nair", adr: "Andheri, Mumbai" }, bank: "HDFCINBB", rmt: "Family support rent for November" }, "SWIFT"],
    ["MX", { id: "CBSPAY2026120002", at: now - 36 * H, from: "BANKUS33", to: "DBSSSGSG", amt: 480000, ccy: "USD", dbtr: { name: "Nova Petro Trading FZE", ctry: "AE", town: "Dubai", adr: "Jebel Ali Free Zone", acct: "AE070331234567890123456" }, cdtr: { name: "Global Energy Partners Ltd", ctry: "SG", town: "Singapore", adr: "1 Raffles Quay", acct: "SG1234567890123" }, rmt: "Crude oil cargo payment CARGO-7781" }, "CBS"],
    ["MT", { ref: "SWF7702", at: now - 33 * H, from: "SBININBB", to: "PRSGIRTH", mt: "103", amt: 87000, ccy: "USD", dbtr: { acct: "30123456789", name: "Rahim Textiles Pvt Ltd", adr: "Ring Road, Surat" }, cdtr: { acct: "IR120170000000123456789", name: "Persia Gulf Exports Co", adr: "Bandar Abbas, Iran" }, bank: "PRSGIRTH", rmt: "Textile machinery parts" }, "SWIFT"],
    ["MT", { ref: "SWF7703", at: now - 30 * H, from: "NWBKGB2L", to: "CHASUS33", mt: "202", cov: true, amt: 1250000, ccy: "USD" }, "SWIFT"],
    ["MX", { id: "CBSPAY2026120004", at: now - 26 * H, from: "HDFCINBB", to: "EBILAEAD", amt: 9800, ccy: "USD", dbtr: { name: "Rahul Mehta", ctry: "IN", town: "Pune", adr: "Baner Road", acct: "IN4012345678" }, cdtr: { name: "Quickfix Services LLC", ctry: "AE", town: "Dubai", adr: "Business Bay", acct: "AE460260001234567890123" }, rmt: "Consulting services invoice 1043" }, "CBS"],
    ["MX", { id: "CBSPAY2026120006", at: now - 22 * H, from: "DBSSSGSG", to: "TCZBTR2A", amt: 64000, ccy: "USD", dbtr: { name: "Frontier Supplies Pte Ltd", ctry: "SG", town: "Singapore", adr: "Marina Boulevard", acct: "SG9988776655" }, cdtr: { name: "Atlas Trading Co", ctry: "TR", town: "Istanbul", adr: "Karakoy", acct: "TR330006100519786457841326" }, rmt: "Purchase of rifle ammunition and spare parts" }, "CBS"],
    ["MT", { ref: "SWF7704", at: now - 20 * H, from: "SCBLINBB", to: "FBNINGLA", mt: "103", amt: 7400, ccy: "USD", dbtr: { name: "ABC TRADERS" }, cdtr: { acct: "0123456789", name: "Kofi Mensah", adr: "Lagos, Nigeria" }, bank: "FBNINGLA", rmt: "PAYMENT" }, "SWIFT"],
    ["MX", { id: "CBSPAY2026120007", at: now - 18 * H, from: "UBSWCHZH", to: "EBILAEAD", amt: 220000, ccy: "USD", dbtr: { name: "Orion Capital Partners", ctry: "CH", town: "Zurich", adr: "Bahnhofstrasse 1", acct: "CH9300762011623852957" }, cdtr: { name: "Hassan Rahimi", ctry: "AE", town: "Dubai", adr: "Palm Jumeirah", acct: "AE070331234567890999999" }, rmt: "Advisory retainer for Q4" }, "CBS"],
    ["MT", { ref: "SWF7705", at: now - 6 * H, from: "ETHNGRAA", to: "BBPAPAPA", mt: "103", amt: 150000, ccy: "USD", dbtr: { acct: "GR1601101250000000012300695", name: "Zenith Maritime Svcs", adr: "Akti Miaouli, Piraeus, Greece" }, cdtr: { acct: "PA7000123456", name: "Blue Harbour Shipping SA", adr: "Panama City, Panama" }, bank: "BBPAPAPA", rmt: "Bunker fuel STS TRANSFER, DO NOT MENTION VESSEL NAME" }, "SWIFT"],
    ["MX", { id: "CBSPAY2026120005", at: now - 2 * H, from: "HDFCINBB", to: "EBILAEAD", amt: 9700, ccy: "USD", dbtr: { name: "Rahul Mehta", ctry: "IN", town: "Pune", adr: "Baner Road", acct: "IN4012345678" }, cdtr: { name: "Quickfix Services LLC", ctry: "AE", town: "Dubai", adr: "Business Bay", acct: "AE460260001234567890123" }, rmt: "Consulting services invoice 1044" }, "CBS"],
    ["MX", { id: "CBSPAY2026120008", at: now - 1 * H, from: "BBPAPAPA", to: "HSBCHKHH", amt: 148500, ccy: "USD", dbtr: { name: "Blue Harbour Shipping SA", ctry: "PA", town: "Panama City", adr: "Calle 50", acct: "PA7000123456" }, cdtr: { name: "Meridian Metals Corp", ctry: "HK", town: "Hong Kong", adr: "Queen's Road Central", acct: "HK1234567890" }, rmt: "Metal ore supply settlement" }, "CBS"],
  ];
  const out = built.map(([k, o, src]) => ingest(k === "MX" ? mkMX(o) : mkMT(o), { source: src, instant: true, createdAt: o.at }).rec);
  const byRef = (r) => out.find((x) => x.msgId === r);
  const cs = (r) => byRef(r) && byRef(r).caseId;
  if (cs("CBSPAY2026120003")) decide(cs("CBSPAY2026120003"), "FP", "Single sub-threshold payment, customer profile consistent.");
  if (cs("SWF7702")) decide(cs("SWF7702"), "BLOCK", "Beneficiary bank in restricted jurisdiction. Payment held.");
  if (cs("SWF7703")) decide(cs("SWF7703"), "ESCALATE", "Escalated to Level 2 for underlying customer details.");
  if (cs("CBSPAY2026120002")) decide(cs("CBSPAY2026120002"), "STR", "Confirmed OFAC-listed originator. STR filed.");
  S.messages.sort((a, b) => b.createdAt - a.createdAt);
}
ensureSeed();

const EX_MX = mkMX({ id: "UPLOAD2026120001", from: "BANKUS33", to: "DBSSSGSG", amt: 310000, ccy: "USD", dbtr: { name: "Al Noor Trading Est", ctry: "SY", town: "Damascus", adr: "Old City", acct: "SY1234567890" }, cdtr: { name: "Pacific Metals Ltd", ctry: "SG", town: "Singapore", adr: "Raffles Place", acct: "SG5544332211" }, rmt: "Steel coils shipment settlement" });
const EX_MT = mkMT({ ref: "EX0001", from: "BARCGB22", to: "SBININBB", mt: "103", amt: 25000, ccy: "USD", dbtr: { acct: "GB29NWBK60161331926819", name: "Baltic Arms Logistic", adr: "Minsk, Belarus" }, cdtr: { acct: "30123456789", name: "Delta Fabricators Pvt Ltd", adr: "Pune, India" }, bank: "SBININBB", rmt: "Payment for goods ROUTE VIA third country" });

/* simulated inbound traffic (Integration Hub) */
const SIM = {
  CBS: [
    (n) => mkMX({ id: `CBSPAY${n}`, from: "BANKUS33", to: "DEUTDEFF", amt: 21000 + (n % 7) * 1350, ccy: "EUR", dbtr: { name: "Harbor Lights Retail Inc", ctry: "US", town: "New York", adr: "5th Avenue", acct: "US64SVBKUS6S3300958879" }, cdtr: { name: "Munich Components GmbH", ctry: "DE", town: "Berlin", adr: "Leopoldstrasse 8", acct: "DE89370400440532013000" }, rmt: "Invoice 88231 for components order" }),
    (n) => mkMX({ id: `CBSPAY${n}`, from: "HDFCINBB", to: "EBILAEAD", amt: 410000, ccy: "USD", dbtr: { name: "Sundaram Metals Pvt Ltd", ctry: "IN", town: "Pune", adr: "MIDC", acct: "IN9988776655" }, cdtr: { name: "Eastern Light Holdings", ctry: "HK", town: "Hong Kong", adr: "Wan Chai", acct: "HK5544332211" }, rmt: "Metal scrap supply contract payment" }),
    (n) => mkMX({ id: `CBSPAY${n}`, from: "DBSSSGSG", to: "TCZBTR2A", amt: 52000, ccy: "USD", dbtr: { name: "Frontier Supplies Pte Ltd", ctry: "SG", town: "Singapore", adr: "Marina Boulevard", acct: "SG9988776655" }, cdtr: { name: "Atlas Trading Co", ctry: "TR", town: "Istanbul", adr: "Karakoy", acct: "TR330006100519786457841326" }, rmt: "Explosive detonator components order" }),
    (n) => mkMX({ id: `CBSPAY${n}`, from: "UBSWCHZH", to: "BBPAPAPA", amt: 175000, ccy: "USD", dbtr: { name: "Orion Capital Partners", ctry: "CH", town: "Zurich", adr: "Bahnhofstrasse 1", acct: "CH9300762011623852957" }, cdtr: { name: "Maria Velasquez", ctry: "PA", town: "Panama City", adr: "Calle 50", acct: "PA7000999888" }, rmt: "Consultancy retainer agreement" }),
  ],
  SWIFT: [
    (n) => mkMT({ ref: `SWF${n}`, from: "BARCGB22", to: "HDFCINBB", mt: "103", amt: 8200, ccy: "GBP", dbtr: { acct: "GB29NWBK60161331926819", name: "Oliver Hughes", adr: "22 High Street, London" }, cdtr: { acct: "50100234567891", name: "Anita Rao", adr: "Mumbai" }, bank: "HDFCINBB", rmt: "Tuition fees for semester 2" }),
    (n) => mkMT({ ref: `SWF${n}`, from: "SBININBB", to: "DAMSSYDA", mt: "103", amt: 64000, ccy: "USD", dbtr: { acct: "30123456789", name: "Rahim Textiles Pvt Ltd", adr: "Surat, India" }, cdtr: { acct: "SY998877665544", name: "Al Noor Trading Est", adr: "Damascus, Syria" }, bank: "DAMSSYDA", rmt: "Spare parts for textile line" }),
    (n) => mkMT({ ref: `SWF${n}`, from: "ETHNGRAA", to: "BBPAPAPA", mt: "103", amt: 95000, ccy: "USD", dbtr: { acct: "GR1601101250000000012300695", name: "Zenith Maritime Services", adr: "Piraeus, Greece" }, cdtr: { acct: "PA7000123456", name: "Blue Harbour Shipping SA", adr: "Panama City, Panama" }, bank: "BBPAPAPA", rmt: "Fuel supply, DO NOT MENTION VESSEL" }),
  ],
};

/* =========================================================================
   UI
   ========================================================================= */
const TONES = { slate: "bg-slate-100 text-slate-700 border-slate-200", blue: "bg-blue-50 text-blue-700 border-blue-200", green: "bg-green-50 text-green-700 border-green-200", amber: "bg-amber-50 text-amber-800 border-amber-200", orange: "bg-orange-50 text-orange-700 border-orange-200", red: "bg-red-50 text-red-700 border-red-200" };
const Pill = ({ tone = "slate", children }) => <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded border px-2 py-0.5 text-xs font-medium ${TONES[tone]}`}>{children}</span>;
const sevTone = (s) => ({ Critical: "red", High: "orange", Medium: "amber", Low: "slate" }[s] || "slate");
const statusTone = (s) => (s === "Cleared" ? "green" : s === "Processing" ? "amber" : s === "Case Open" ? "orange" : s === "Blocked" ? "red" : s === "Escalated" ? "orange" : s === "STR/SAR Filed" ? "blue" : "slate");
const Card = ({ title = "", right = null, children, className = "" }: any) => (
  <section className={`rounded-lg border border-slate-200 bg-white shadow-sm ${className}`}>
    {(title || right) && <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3"><h3 className="text-sm font-semibold text-slate-800">{title}</h3>{right}</div>}
    <div className="p-5">{children}</div>
  </section>
);
const PageHeader = ({ kicker, title, desc, right = null }) => (
  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 border-l-4 border-l-[#1f3b5c] bg-white px-5 py-4 shadow-sm">
    <div><div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{kicker}</div><h2 className="text-2xl font-bold text-slate-900">{title}</h2><p className="mt-0.5 text-sm text-slate-600">{desc}</p></div>
    {right}
  </div>
);
const Btn = ({ onClick, children, tone = "primary", disabled = false, className = "" }) => (
  <button onClick={onClick} disabled={disabled} className={`rounded-md px-4 py-2 text-sm font-medium transition-colors disabled:opacity-40 ${tone === "primary" ? "bg-[#1f3b5c] text-white hover:bg-[#162c46]" : tone === "danger" ? "bg-red-600 text-white hover:bg-red-700" : "border border-slate-300 text-slate-700 hover:bg-slate-50"} ${className}`}>{children}</button>
);
function StageBar({ m, wide = false }) {
  const label = m.stage < 4 ? `${STAGES[m.stage]}…` : m.stage === 4 ? "Awaiting decision" : "Completed";
  return (
    <div className={wide ? "w-full" : "w-44"}>
      <div className="flex gap-1">{STAGES.map((s, i) => <div key={s} title={s} className={`h-1.5 flex-1 rounded-full ${i < m.stage ? "bg-[#1f3b5c]" : i === m.stage && m.stage < 4 ? "animate-pulse bg-amber-400" : "bg-slate-200"}`} />)}</div>
      {wide ? <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">{STAGES.map((s, i) => <span key={s} className={i < m.stage ? "font-semibold text-[#1f3b5c]" : ""}>{s}</span>)}</div> : <div className="mt-1 text-[11px] text-slate-500">{label}</div>}
    </div>
  );
}
const Risk = ({ v }) => <span className={`inline-flex h-7 min-w-[2rem] items-center justify-center rounded-md px-1.5 text-xs font-bold ${v >= 80 ? "bg-red-100 text-red-700" : v >= 55 ? "bg-orange-100 text-orange-700" : v >= 30 ? "bg-amber-100 text-amber-800" : v > 0 ? "bg-slate-100 text-slate-600" : "bg-green-100 text-green-700"}`}>{v}</span>;
const ctryLine = (p) => `${p.name || "—"}${p.country ? ` (${cname(p.country)})` : ""}`;

/* ---------- Dashboard ---------- */
function DashboardPage({ goTo }) {
  useStore();
  const ms = S.messages;
  const mt = ms.filter((m) => m.format === "MT").length, mx = ms.length - mt;
  const matches = ms.filter((m) => m.flags.length && m.stage >= 4).length;
  const open = S.cases.filter((c) => ["Open", "Escalated"].includes(c.status)).length;
  const cnt = (t) => ms.filter((m) => m.hits.some((h) => h.type === t)).length;
  const tiles = [["N", "Name", "Party names checked against sanction, PEP and internal lists.", "bg-[#1f3b5c]", cnt("Name") + cnt("PEP")], ["C", "Country", "Restricted jurisdictions named anywhere in the message.", "bg-teal-700", cnt("Country")], ["B", "BIC", "Bank codes linked to high-risk jurisdictions.", "bg-amber-700", cnt("BIC")], ["G", "Banned Goods", "Weapons, narcotics and other prohibited goods in remittance text.", "bg-red-800", cnt("Banned Goods")]];
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader kicker="SWIFT Sentinel · Message Monitoring & Screening" title="Dashboard" desc="Every message from CBS and the SWIFT network is screened for name, country, BIC and banned-goods hits, then checked against red-flag rules." right={<Btn onClick={() => goTo("screen")}>Screen SWIFT Message</Btn>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[["Messages screened", ms.length, "border-t-[#1f3b5c]"], ["Messages with matches", matches, "border-t-red-700"], ["MT messages", mt, "border-t-green-700"], ["MX (pacs) messages", mx, "border-t-amber-600"]].map(([l, v, b]) => (
          <div key={l} className={`rounded-lg border border-slate-200 border-t-4 bg-white p-4 shadow-sm ${b}`}><div className="text-3xl font-bold text-slate-900">{v}</div><div className="text-xs text-slate-500">{l}</div></div>))}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[["Open / escalated cases", open], ["Payments blocked", S.cases.filter((c) => c.status === "Blocked").length], ["STR / SAR filed", S.cases.filter((c) => c.status === "STR/SAR Filed").length], ["Good-guy suppressions", S.good.size]].map(([l, v]) => (
          <div key={l} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"><div className="text-2xl font-bold text-slate-800">{v}</div><div className="text-xs text-slate-500">{l}</div></div>))}
      </div>
      <Card title="Screening checks">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {tiles.map(([k, t, d, bg, n]) => (
            <div key={t} className="flex gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3"><div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-white ${bg}`}>{k}</div><div><div className="text-sm font-semibold text-slate-800">{t} <span className="font-normal text-slate-400">· {n} hit{n === 1 ? "" : "s"}</span></div><div className="text-xs text-slate-500">{d}</div></div></div>))}
        </div>
      </Card>
      <Card title="Recent screenings" right={<button onClick={() => goTo("register")} className="text-xs font-medium text-[#1f3b5c] hover:underline">View register</button>}>
        {ms.length === 0 ? <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-500">No messages screened yet. Choose Screen SWIFT Message to run a check.</div> : (
          <div className="divide-y divide-slate-100">{ms.slice(0, 6).map((m) => (
            <div key={m.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm"><span className="w-20 font-mono text-xs text-slate-400">{m.id}</span><Pill tone={m.format === "MX" ? "blue" : "slate"}>{m.msgType}</Pill><div className="min-w-0 flex-1 truncate text-slate-700">{m.originator.name || "—"} → {m.beneficiary.name || "—"}</div><span className="text-xs text-slate-600">{money(m.amount, m.currency)}</span><Risk v={m.risk} /><Pill tone={statusTone(msgStatus(m))}>{msgStatus(m)}</Pill></div>))}</div>)}
      </Card>
    </div>
  );
}

/* ---------- Integration Hub · end-to-end flow demo ---------- */
const FLOW_SCEN = {
  CBS: {
    clean: { label: "Clean trade payment → auto-release", build: (n) => mkMX({ id: `CBSPAY${n}`, from: "HDFCINBB", to: "DEUTDEFF", amt: 38420, ccy: "EUR", dbtr: { name: "Pune Precision Tools Pvt Ltd", ctry: "IN", town: "Pune", adr: "Chakan MIDC Phase 2", acct: "IN5512345678901" }, cdtr: { name: "Berlin Machinery GmbH", ctry: "DE", town: "Berlin", adr: "Friedrichstrasse 12", acct: "DE89370400440532013000" }, rmt: "Invoice INV-55120 CNC machine spares against PO-8812" }) },
    sanction: { label: "Sanctioned party (Sea Pearl Shipping) → hold + case", build: (n) => mkMX({ id: `CBSPAY${n}`, from: "BBPAPAPA", to: "DBSSSGSG", amt: 275000, ccy: "USD", dbtr: { name: "Sea Pearl Shipping LLC", ctry: "PA", town: "Panama City", adr: "Calle 50, Torre Global", acct: "PA7000555123" }, cdtr: { name: "Oceanic Fuels Ltd", ctry: "SG", town: "Singapore", adr: "8 Marina View", acct: "SG7766554433" }, rmt: "Bunker fuel supply contract BF-2291" }) },
    review: { label: "Structuring pattern (Rahul Mehta) → case for review", build: (n) => mkMX({ id: `CBSPAY${n}`, from: "HDFCINBB", to: "EBILAEAD", amt: 9650, ccy: "USD", dbtr: { name: "Rahul Mehta", ctry: "IN", town: "Pune", adr: "Baner Road", acct: "IN4012345678" }, cdtr: { name: "Quickfix Services LLC", ctry: "AE", town: "Dubai", adr: "Business Bay", acct: "AE460260001234567890123" }, rmt: "SERVICES" }) },
  },
  SWIFT: {
    clean: { label: "Inward family remittance → auto-release", build: (n) => mkMT({ ref: `SWF${n}`, from: "BARCGB22", to: "HDFCINBB", mt: "103", amt: 4250, ccy: "GBP", dbtr: { acct: "GB29NWBK60161331926819", name: "Helen Carter", adr: "14 Baker Street, London" }, cdtr: { acct: "50100234567891", name: "Priya Nair", adr: "Andheri, Mumbai" }, bank: "HDFCINBB", rmt: "Family support rent for December" }) },
    sanction: { label: "EU-listed vessel operator + evasion wording → hold + case", build: (n) => mkMT({ ref: `SWF${n}`, from: "ETHNGRAA", to: "BBPAPAPA", mt: "103", amt: 95000, ccy: "USD", dbtr: { acct: "GR1601101250000000012300695", name: "Zenith Maritime Services", adr: "Akti Miaouli, Piraeus, Greece" }, cdtr: { acct: "PA7000123456", name: "Blue Harbour Shipping SA", adr: "Panama City, Panama" }, bank: "BBPAPAPA", rmt: "Fuel supply, DO NOT MENTION VESSEL" }) },
    review: { label: "Incomplete originator data → case for review", build: (n) => mkMT({ ref: `SWF${n}`, from: "SCBLINBB", to: "FBNINGLA", mt: "103", amt: 7400, ccy: "USD", dbtr: { name: "ABC TRADERS" }, cdtr: { acct: "0123456789", name: "Kofi Mensah", adr: "Lagos, Nigeria" }, bank: "FBNINGLA", rmt: "PAYMENT" }) },
  },
};
const decisionOf = (risk, flags) => (!flags.length ? "RELEASE" : flags.some((f) => f.severity === "Critical") || risk >= 70 ? "HOLD" : "REVIEW");
const DEC_TONE = { RELEASE: "green", REVIEW: "amber", HOLD: "red" };
const hms = (ms) => { const d = new Date(ms); return d.toLocaleTimeString("en-GB", { hour12: false }) + "." + String(d.getMilliseconds()).padStart(3, "0"); };
const flowNodes = (src) => [
  { icon: src === "CBS" ? Landmark : Server, t: src === "CBS" ? "Core Banking (CBS)" : "SWIFT Alliance Gateway", d: src === "CBS" ? "Payment released by maker-checker" : "FIN / MX message on the network" },
  { icon: Plug, t: "Integration adapter", d: "IBM MQ / REST · copy before send" },
  { icon: Database, t: "CrossFraud ingestion", d: "Validate · de-duplicate · enrich" },
  { icon: FileText, t: "Parse & normalise", d: "MX / MT → canonical payment" },
  { icon: ScanSearch, t: "Sanctions screening", d: "Names · countries · BICs · goods" },
  { icon: Flag, t: "Red-flag monitoring", d: `${RULES.length} rules + customer history` },
  { icon: Gavel, t: "Decision engine", d: "Risk score → hold / release" },
  { icon: Briefcase, t: "Case & response", d: "Case opened · status to source" },
];
function FlowDemo({ goTo }) {
  useStore();
  const [src, setSrc] = useState("CBS");
  const [scen, setScen] = useState("sanction");
  const [speed, setSpeed] = useState("normal");
  const [manual, setManual] = useState(false);
  const [step, setStep] = useState(-1);
  const [logs, setLogs] = useState([]);
  const [view, setView] = useState("");
  const runRef = useRef(null);
  const logRef = useRef(null);
  const run = runRef.current;
  const nodes = flowNodes(run ? run.src : src);
  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight; }, [logs]);
  const push = (lines) => { const r = runRef.current; setLogs((l) => [...l, ...lines.map(([sys, msg, tone]) => { r.clock += 4 + Math.floor(Math.random() * 40); return { t: r.clock, sys, msg, tone: tone || "" }; })]); };
  const enter = (i) => {
    const r = runRef.current; if (!r) return;
    const p = r.dry.p, cbs = r.src === "CBS";
    const amt = money(p.amount, p.currency);
    if (i === 0) push(cbs ? [["CBS", `Payment ${p.msgId} for ${amt} authorised by checker; status RELEASED_FOR_TRANSMISSION`], ["CBS", `${p.msgType}.001.08 generated · UETR ${p.uetr}`]] : [["SWIFT", `${p.msgType} ${p.msgId} received from ${p.senderBic} for ${amt}`], ["SWIFT", `Message held in Alliance Access queue CF_COMPLIANCE before delivery`]]);
    if (i === 1) push([["MQ", `PUT ${cbs ? "CF.CBS.PAYMENTS.IN" : "CF.SWIFT.MSG.IN"} · msgId=${p.msgId} · ${r.raw.length} bytes · corrId=${r.corr}`], ["MQ", `ACK returned to ${cbs ? "CBS payment hub" : "SWIFT gateway"} in 11 ms`]]);
    if (i === 2) push([["CF-INGEST", p.format === "MX" ? "XSD validation passed (pacs.008.001.08)" : "MT syntax check passed (blocks 1, 2, 3, 4)"], ["CF-INGEST", `Duplicate check on ${p.uetr ? "UETR" : "reference"}: unique`], ["CF-INGEST", `Enriched with CBS customer data: ${r.cif} · KYC risk ${r.kyc}`]]);
    if (i === 3) push([["CF-PARSE", `Mapped to canonical model: originator "${p.originator.name || "—"}" (${cname(p.originator.country)}), beneficiary "${p.beneficiary.name || "—"}" (${cname(p.beneficiary.country)})`], ["CF-PARSE", `Agents ${p.senderBic} → ${p.receiverBic}${p.intermediaries.length ? " via " + p.intermediaries.join(", ") : ""} · remittance "${p.remittance || "—"}"`]]);
    if (i === 4) push([["CF-SCREEN", `Screening 2 parties, ${[p.senderBic, p.receiverBic, ...p.intermediaries].filter(Boolean).length} BICs and remittance text against ${LISTS.length} lists`], ...(r.dry.hits.length ? r.dry.hits.map((h) => ["CF-SCREEN", `${h.level.toUpperCase()} · ${h.subject} ↔ ${h.entry} · ${h.list} · ${h.score}%`, "bad"]) : [["CF-SCREEN", "No matches on any list", "ok"]])]);
    if (i === 5) push([["CF-RULES", `${RULES.length} red-flag rules evaluated in ${18 + Math.floor(Math.random() * 30)} ms`], ...(r.dry.flags.length ? r.dry.flags.map((f) => ["CF-RULES", `[${f.ruleId}] ${f.name} (${f.severity}) — ${f.reason}`, f.severity === "Critical" || f.severity === "High" ? "bad" : "warn"]) : [["CF-RULES", "No red flags raised", "ok"]])]);
    if (i === 6) {
      const res = ingest(r.raw, { source: r.src, instant: true, entity: "E2E-DEMO" });
      r.rec = res.rec; r.dec = decisionOf(res.rec.risk, res.rec.flags);
      push([["CF-DECIDE", `Risk score ${res.rec.risk} (${priorityOf(res.rec.risk)}) → ${r.dec}`, r.dec === "RELEASE" ? "ok" : r.dec === "HOLD" ? "bad" : "warn"], ["CF-REGISTER", `Recorded as ${res.rec.id} in the Message Register`]]);
    }
    if (i === 7) push(r.rec.caseId ? [["CF-CASE", `Case ${r.rec.caseId} opened · priority ${priorityOf(r.rec.risk)} · queue "${r.dec === "HOLD" ? "Sanctions L1" : "AML Review L1"}"`, "warn"], ["CF-CASE", "Assigned to Surajkumar Rai (Trade Compliance Analyst)"]] : [["CF-CASE", "No case required — message auto-cleared", "ok"]]);
    if (i === 8) push([["MQ", `PUT ${cbs ? "CF.CBS.PAYMENTS.OUT" : "CF.SWIFT.MSG.OUT"} · decision=${r.dec} · corrId=${r.corr}`], cbs ? ["CBS", r.dec === "RELEASE" ? `Payment ${p.msgId} released to SWIFT network` : r.dec === "HOLD" ? `Payment ${p.msgId} moved to Compliance Hold queue — funds earmarked` : `Payment ${p.msgId} parked pending analyst review (SLA 4 h)`, r.dec === "RELEASE" ? "ok" : r.dec === "HOLD" ? "bad" : "warn"] : ["SWIFT", r.dec === "RELEASE" ? `${p.msgId} delivered to back office for credit` : r.dec === "HOLD" ? `${p.msgId} held — credit to beneficiary blocked pending review` : `${p.msgId} parked — RFI to ${p.senderBic} pending`, r.dec === "RELEASE" ? "ok" : r.dec === "HOLD" ? "bad" : "warn"], ["CF", "End-to-end processing complete"]]);
  };
  const go = (i) => { enter(i); setStep(i); };
  useEffect(() => {
    if (!runRef.current || manual || step < 0 || step >= 8) return;
    const t = setTimeout(() => go(step + 1), speed === "fast" ? 650 : speed === "slow" ? 2600 : 1500);
    return () => clearTimeout(t);
  }, [step, manual, speed]);
  const start = () => {
    const n = String(Date.now()).slice(-8);
    const raw = FLOW_SCEN[src][scen].build(n);
    const p = raw.trim().startsWith("<") ? parseMX(raw) : parseMT(raw);
    if (p.error) { alert(p.error); return; }
    const dry = { p, ...analyse({ ...p, createdAt: Date.now() }) };
    const hp = buildHistory(p.originator, usd(p), p.currency);
    runRef.current = { src, scen, raw, dry, rec: null, dec: decisionOf(dry.risk, dry.flags), corr: "CF-" + Math.random().toString(36).slice(2, 10).toUpperCase(), cif: hp.prof.cif, kyc: hp.prof.rating, clock: Date.now() };
    setLogs([]); setView(""); go(0);
  };
  const reset = () => { runRef.current = null; setStep(-1); setLogs([]); setView(""); };
  const done = run && step >= 8;
  const active = run && step >= 0 && step < 8 ? step : -1;
  const nodeRes = (i) => {
    if (!run || step < i) return null;
    const p = run.dry.p, d = run.dry;
    const dec = run.rec ? decisionOf(run.rec.risk, run.rec.flags) : run.dec;
    return [[`${p.msgType} · ${money(p.amount, p.currency)}`, ""], ["Captured · ACK sent", "ok"], [`${run.cif} · KYC ${run.kyc}`, run.kyc === "High" ? "warn" : "ok"], [`${p.format} → canonical`, "ok"], [d.hits.length ? `${d.hits.length} hit${d.hits.length > 1 ? "s" : ""}` : "No match", d.hits.length ? "bad" : "ok"], [d.flags.length ? `${d.flags.length} red flag${d.flags.length > 1 ? "s" : ""}` : "No red flags", d.flags.length ? (d.flags.some((f) => f.severity === "Critical") ? "bad" : "warn") : "ok"], [`${dec} · risk ${run.rec ? run.rec.risk : d.risk}`, dec === "RELEASE" ? "ok" : dec === "HOLD" ? "bad" : "warn"], [run.rec && run.rec.caseId ? `Case ${run.rec.caseId}` : "Cleared · no case", run.rec && run.rec.caseId ? "warn" : "ok"]][i];
  };
  const tab = view || (!run ? "raw" : step <= 2 ? "raw" : step <= 7 ? "canon" : "resp");
  const canon = run ? JSON.stringify({ messageType: run.dry.p.msgType, reference: run.dry.p.msgId, uetr: run.dry.p.uetr || null, valueDate: run.dry.p.valueDate, amount: run.dry.p.amount, currency: run.dry.p.currency, originator: { name: run.dry.p.originator.name, country: run.dry.p.originator.country, account: run.dry.p.originator.account, cif: run.cif }, beneficiary: { name: run.dry.p.beneficiary.name, country: run.dry.p.beneficiary.country, account: run.dry.p.beneficiary.account }, senderBic: run.dry.p.senderBic, receiverBic: run.dry.p.receiverBic, intermediaries: run.dry.p.intermediaries, remittance: run.dry.p.remittance, source: run.src }, null, 2) : "";
  const resp = run && run.rec ? JSON.stringify({ type: "CF.SCREENING.RESULT", correlationId: run.corr, reference: run.dry.p.msgId, uetr: run.dry.p.uetr || null, decision: decisionOf(run.rec.risk, run.rec.flags), riskScore: run.rec.risk, caseId: run.rec.caseId, reasonCodes: run.rec.flags.map((f) => f.ruleId), sanctionsHits: run.rec.hits.length, instruction: run.src === "CBS" ? { RELEASE: "Release payment to SWIFT", HOLD: "Keep in Compliance Hold queue; do not transmit", REVIEW: "Park payment pending analyst review" }[decisionOf(run.rec.risk, run.rec.flags)] : { RELEASE: "Deliver for credit to beneficiary", HOLD: "Block credit; await compliance release", REVIEW: "Park; request information from sender bank" }[decisionOf(run.rec.risk, run.rec.flags)], processedAt: new Date().toISOString() }, null, 2) : "";
  const finalDec = run && run.rec ? decisionOf(run.rec.risk, run.rec.flags) : null;
  const toneCls = (t) => (t === "bad" ? "text-red-700" : t === "warn" ? "text-amber-700" : t === "ok" ? "text-green-700" : "text-slate-600");
  return (
    <Card title={<span className="inline-flex items-center gap-2"><Play size={14} className="text-[#1f3b5c]" /> End-to-end flow · CBS / SWIFT → CrossFraud monitoring</span>} right={<Pill tone="blue">Demo · simulated systems</Pill>}>
      <div className="flex flex-wrap items-end gap-3">
        <div><div className="mb-1 text-xs font-medium text-slate-500">Source system</div>
          <div className="inline-flex overflow-hidden rounded-md border border-slate-300 text-sm">{[["CBS", "CBS payment hub · pacs.008"], ["SWIFT", "SWIFT gateway · MT103"]].map(([k, l]) => <button key={k} disabled={!!run && !done} onClick={() => setSrc(k)} className={`px-3 py-2 font-medium disabled:opacity-60 ${src === k ? "bg-[#1f3b5c] text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`}>{l}</button>)}</div></div>
        <label className="text-xs font-medium text-slate-500">Scenario<select value={scen} disabled={!!run && !done} onChange={(e) => setScen(e.target.value)} className="mt-1 block rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800">{Object.entries(FLOW_SCEN[src]).map(([k, v]: any) => <option key={k} value={k}>{v.label}</option>)}</select></label>
        <label className="text-xs font-medium text-slate-500">Speed<select value={speed} onChange={(e) => setSpeed(e.target.value)} className="mt-1 block rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"><option value="slow">Slow (presenting)</option><option value="normal">Normal</option><option value="fast">Fast</option></select></label>
        <label className="mb-2 inline-flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={manual} onChange={(e) => setManual(e.target.checked)} /> Step manually</label>
        <div className="ml-auto flex gap-2">
          {(!run || done) && <Btn onClick={start}><span className="inline-flex items-center gap-1.5"><Play size={13} /> {done ? "Run again" : "Run flow"}</span></Btn>}
          {run && !done && manual && <Btn onClick={() => go(step + 1)}><span className="inline-flex items-center gap-1.5">Next step <ChevronRight size={14} /></span></Btn>}
          {run && !done && !manual && <Btn tone="ghost" disabled onClick={() => {}}><span className="inline-flex items-center gap-1.5"><Loader2 size={14} className="animate-spin" /> Running…</span></Btn>}
          {run && <Btn tone="ghost" onClick={reset}>Reset</Btn>}
        </div>
      </div>

      <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4">
        <div className="cf-flowgrid cf-flowlabels mb-2"><div className="cf-lab">Source system</div><div className="cf-lab">Middleware</div><div className="cf-lab cf-span6">CrossFraud · monitoring &amp; screening</div></div>
        <div className="cf-flowgrid">
          {nodes.map((nd, i) => {
            const r = nodeRes(i); const isAct = active === i; const isDone = run && step > i || (done && i <= 7);
            const tone = r ? r[1] : "";
            const border = isAct ? "border-[#1f3b5c] bg-[#e8f0fa] cf-pulse" : isDone ? (tone === "bad" ? "border-red-300 bg-red-50" : tone === "warn" ? "border-amber-300 bg-amber-50" : "border-green-300 bg-green-50") : "border-slate-200 bg-white";
            const Ico = nd.icon;
            return (
              <div key={i} className={`relative rounded-lg border p-2.5 transition-colors ${border} ${i === 0 ? "cf-srcnode" : ""}`}>
                <div className="flex items-center justify-between"><div className={`flex h-8 w-8 items-center justify-center rounded-md ${i === 0 ? "bg-slate-700" : i === 1 ? "bg-teal-700" : "bg-[#1f3b5c]"} text-white`}><Ico size={16} /></div><span className="text-[10px] font-semibold text-slate-400">{i + 1}</span></div>
                <div className="mt-1.5 text-xs font-semibold leading-tight text-slate-800">{nd.t}</div>
                <div className="text-[10px] leading-tight text-slate-500">{nd.d}</div>
                <div className={`mt-1.5 min-h-[1rem] text-[11px] font-semibold leading-tight ${toneCls(tone)}`}>{isAct && !r ? "…" : r ? <span className="inline-flex items-center gap-1">{isDone && <Check size={11} />}{r[0]}</span> : ""}</div>
              </div>);
          })}
        </div>
        <div className="mt-3 space-y-2">
          <div className="flex items-center gap-2"><span className="w-20 shrink-0 text-[10px] font-semibold uppercase text-slate-400">Message</span><div className="cf-track">{run && <div className="cf-dot" style={{ left: `${((Math.min(Math.max(step, 0), 7) + 0.5) / 8) * 100}%` }} />}</div><ArrowRight size={14} className="text-slate-400" /></div>
          <div className="flex items-center gap-2"><span className="w-20 shrink-0 text-[10px] font-semibold uppercase text-slate-400">Response</span><Undo size={14} className="text-slate-400" /><div className="cf-track">{run && step >= 7 && <div className={`cf-dot cf-dot-${finalDec || "REVIEW"}`} style={{ left: step >= 8 ? "6.25%" : "93.75%" }} />}</div></div>
        </div>
        {done && run.rec && (
          <div className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3 ${finalDec === "RELEASE" ? "border-green-300 bg-green-50" : finalDec === "HOLD" ? "border-red-300 bg-red-50" : "border-amber-300 bg-amber-50"}`}>
            <div className="flex items-center gap-3">{finalDec === "RELEASE" ? <CircleCheck size={22} className="text-green-700" /> : <TriangleAlert size={22} className={finalDec === "HOLD" ? "text-red-700" : "text-amber-700"} />}
              <div><div className="text-sm font-semibold text-slate-900">{finalDec === "RELEASE" ? `${run.dry.p.msgId} cleared and released` : finalDec === "HOLD" ? `${run.dry.p.msgId} held — ${run.src === "CBS" ? "payment stopped before transmission" : "credit blocked"}` : `${run.dry.p.msgId} parked for analyst review`}</div>
                <div className="text-xs text-slate-600">Risk score {run.rec.risk} · {run.rec.hits.length} screening hit(s) · {run.rec.flags.length} red flag(s){run.rec.caseId ? ` · case ${run.rec.caseId} opened` : ""} · decision returned to {run.src === "CBS" ? "CBS" : "SWIFT gateway"}</div></div></div>
            <div className="flex gap-2">{run.rec.caseId && <Btn onClick={() => { S.selCase = run.rec.caseId; goTo("cases"); }}>Open case {run.rec.caseId}</Btn>}<Btn tone="ghost" onClick={() => goTo("register")}>View in Message Register</Btn></div>
          </div>)}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0">
          <div className="mb-1.5 flex items-center justify-between"><span className="text-xs font-semibold uppercase text-slate-500">Message in flight</span>
            <div className="inline-flex overflow-hidden rounded border border-slate-300 text-[11px]">{[["raw", run ? (run.dry.p.format === "MX" ? "Raw pacs XML" : "Raw MT") : "Raw message"], ["canon", "Canonical (parsed)"], ["resp", "Response to source"]].map(([k, l]) => <button key={k} onClick={() => setView(k)} className={`px-2 py-1 font-medium ${tab === k ? "bg-[#1f3b5c] text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`}>{l}</button>)}</div></div>
          <pre className="cf-code">{!run ? "Choose a source and scenario, then Run flow." : tab === "raw" ? run.raw : tab === "canon" ? (step >= 3 ? canon : "Available once the message is parsed (step 4).") : resp || "Available once the decision is made (step 7)."}</pre>
        </div>
        <div className="min-w-0">
          <div className="mb-1.5 flex items-center justify-between"><span className="text-xs font-semibold uppercase text-slate-500">Integration console</span><span className="text-[11px] text-slate-400">{logs.length} events</span></div>
          <div ref={logRef} className="cf-console">{logs.length === 0 ? <div className="cf-muted">Waiting for messages…</div> : logs.map((l, i) => <div key={i}><span className="cf-muted">{hms(l.t)}</span> <span className="cf-sys">{l.sys.padEnd(11, " ")}</span> <span className={l.tone === "bad" ? "cf-bad" : l.tone === "warn" ? "cf-warn" : l.tone === "ok" ? "cf-ok" : ""}>{l.msg}</span></div>)}</div>
        </div>
      </div>
    </Card>
  );
}

function simOne(src) { const arr = SIM[src]; const n = Date.now() % 1e9; const raw = arr[S.sim[src]++ % arr.length](n); return ingest(raw, { source: src }); }
function LiveFeed({ goTo }) {
  useStore();
  const [on, setOn] = useState(false);
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!on) return;
    let k = 0;
    const tick = () => { simOne(k++ % 3 === 2 ? "SWIFT" : "CBS"); setCount((c) => c + 1); };
    tick(); const t = setInterval(tick, 3500);
    return () => clearInterval(t);
  }, [on]);
  const rows = S.messages.filter((m) => m.source === "CBS" || m.source === "SWIFT").slice(0, 8);
  return (
    <Card title={<span className="inline-flex items-center gap-2"><Radio size={15} className={on ? "text-green-600" : "text-slate-400"} /> Live inbound feed</span>} right={<div className="flex items-center gap-3">{on && <span className="text-xs text-slate-500">{count} message(s) streamed this session</span>}<Btn tone={on ? "danger" : "primary"} onClick={() => setOn(!on)}><span className="inline-flex items-center gap-1.5">{on ? <Square size={12} /> : <Play size={13} />}{on ? "Stop feed" : "Start live feed"}</span></Btn></div>}>
      <p className="mb-3 text-sm text-slate-600">Streams a CBS or SWIFT message every few seconds so you can watch messages move through the screening stages in real time. Flagged messages open cases automatically.</p>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs text-slate-500"><th className="pb-2">Received</th><th>Source</th><th>Reference</th><th>Originator → Beneficiary</th><th>Amount</th><th>Risk</th><th>Status</th><th>Stage</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{rows.map((m) => (
          <tr key={m.id} className="align-middle"><td className="py-2 pr-3 text-xs text-slate-500">{when(m.createdAt)}</td><td className="pr-3"><Pill tone={m.source === "CBS" ? "blue" : "slate"}>{m.source} · {m.msgType}</Pill></td><td className="pr-3 font-mono text-xs">{m.msgId}</td><td className="pr-3 text-xs text-slate-700">{m.originator.name || "—"} → {m.beneficiary.name || "—"}</td><td className="pr-3 text-xs">{money(m.amount, m.currency)}</td><td className="pr-3"><Risk v={m.risk} /></td><td className="pr-3">{m.caseId ? <button onClick={() => { S.selCase = m.caseId; goTo("cases"); }}><Pill tone={statusTone(msgStatus(m))}>{msgStatus(m)} · {m.caseId}</Pill></button> : <Pill tone={statusTone(msgStatus(m))}>{msgStatus(m)}</Pill>}</td><td><StageBar m={m} /></td></tr>))}</tbody></table></div>
    </Card>
  );
}

/* ---------- Integration Hub ---------- */
function IntegrationPage({ goTo }) {
  useStore();
  const ch = [
    { id: "CBS", name: "Core Banking System (CBS)", proto: "REST / MQ · ISO 20022 pacs via payment hub", note: "Outbound customer and trade payments are pushed from the CBS payment hub the moment they are released.", map: [["DebtorName", "originator.name"], ["CreditorName", "beneficiary.name"], ["InstructedAmt / Ccy", "amount, currency"], ["DebtorAgentBIC", "senderBic"], ["RemittanceInfo", "remittance"]] },
    { id: "SWIFT", name: "SWIFT Network Gateway", proto: "Alliance Access · MT103 / MT202 / pacs.008 / pacs.009", note: "Inbound and outbound FIN and MX traffic is copied from the SWIFT gateway before settlement.", map: [["Block 1 / 2 (BIC)", "senderBic, receiverBic"], ["Field 50K / 59", "originator, beneficiary"], ["Field 32A", "valueDate, currency, amount"], ["Field 70", "remittance"], ["Field 56A / 57A", "intermediaries, beneficiary bank"]] },
  ];
  const sim = (src) => { const r = simOne(src); if (r.error) alert(r.error); };
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader kicker="SWIFT Sentinel · Message Monitoring & Screening" title="Integration Hub" desc="How payment messages flow from the Core Banking System and the SWIFT gateway into CrossFraud for screening, monitoring and case management. Source systems are simulated in this prototype." right={<Btn tone="ghost" onClick={() => goTo("register")}>Open message register</Btn>} />
      <FlowDemo goTo={goTo} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {ch.map((c) => {
          const mine = S.messages.filter((m) => m.source === c.id);
          const last = mine.reduce((t, m) => Math.max(t, m.createdAt), 0);
          return (
            <Card key={c.id} title={c.name} right={<Pill tone="green"><span className="h-1.5 w-1.5 rounded-full bg-green-500" /> Connected (simulated)</Pill>}>
              <p className="text-sm text-slate-600">{c.note}</p>
              <div className="mt-3 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-md bg-slate-50 p-2"><div className="text-xl font-bold text-slate-800">{mine.length}</div><div className="text-[11px] text-slate-500">Messages received</div></div>
                <div className="rounded-md bg-slate-50 p-2"><div className="text-xl font-bold text-slate-800">{mine.filter((m) => m.flags.length).length}</div><div className="text-[11px] text-slate-500">With red flags</div></div>
                <div className="rounded-md bg-slate-50 p-2"><div className="text-sm font-bold text-slate-800">{last ? when(last) : "—"}</div><div className="text-[11px] text-slate-500">Last message</div></div>
              </div>
              <div className="mt-3 text-xs text-slate-500">Protocol: <span className="font-medium text-slate-700">{c.proto}</span></div>
              <table className="mt-3 w-full text-xs"><thead><tr className="text-left text-slate-400"><th className="pb-1">Source field</th><th>CrossFraud field</th></tr></thead><tbody className="divide-y divide-slate-100">{c.map.map(([a, b]) => <tr key={a}><td className="py-1 text-slate-600">{a}</td><td className="font-mono text-slate-700">{b}</td></tr>)}</tbody></table>
              <div className="mt-4"><Btn onClick={() => sim(c.id)}><span className="inline-flex items-center gap-1.5"><Play size={13} /> Simulate inbound {c.id === "CBS" ? "CBS" : "SWIFT"} message</span></Btn></div>
            </Card>);
        })}
      </div>
      <LiveFeed goTo={goTo} />
    </div>
  );
}

/* ---------- Screen Message ---------- */
function ScreenPage({ goTo }) {
  useStore();
  const [fmt, setFmt] = useState("MX");
  const [entity, setEntity] = useState("");
  const [group, setGroup] = useState("");
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [cur, setCur] = useState(null);
  const [batch, setBatch] = useState([]);
  const fileRef = useRef(null);
  const rec = cur && S.messages.find((m) => m.id === cur);
  function go() {
    setErr("");
    if (!text.trim()) { setErr("Paste or upload a SWIFT message first."); return; }
    const ids = [], errs = [];
    splitMessages(text).forEach((part, i, all) => {
      const r = ingest(part, { source: "Manual Upload", entity, group });
      if (r.error) errs.push(all.length > 1 ? `Message ${i + 1}: ${r.error}` : r.error); else ids.push(r.rec.id);
    });
    setErr(errs.join(" · "));
    if (!ids.length) { setCur(null); setBatch([]); return; }
    setBatch(ids); setCur(ids[0]);
    const f = S.messages.find((m) => m.id === ids[0]); if (f) setFmt(f.format);
  }
  const busy = batch.some((id) => { const m = S.messages.find((x) => x.id === id); return m && m.stage < 4; });
  const done = rec && rec.stage >= 4;
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader kicker="SWIFT Sentinel · Message Monitoring & Screening" title="Screen SWIFT Message" desc="Upload or paste a pacs (MX) or MT message. It is screened against the sanction lists and then checked against the red-flag rules." />
      <Card title="Screening Input">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="text-sm font-medium text-slate-700">Message Type<select value={fmt} onChange={(e) => setFmt(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"><option>MX</option><option>MT</option></select></label>
          <label className="text-sm font-medium text-slate-700">Entity Code<input value={entity} onChange={(e) => setEntity(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" /></label>
          <label className="text-sm font-medium text-slate-700">Entity Group Code<input value={group} onChange={(e) => setGroup(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" /></label>
        </div>
        <div className="mt-4 flex items-center justify-between"><label className="text-sm font-medium text-slate-700">SWIFT Message</label>
          <div className="flex gap-3 text-xs"><button onClick={() => { setFmt("MX"); setText(EX_MX); }} className="text-[#1f3b5c] hover:underline">Insert MX example</button><button onClick={() => { setFmt("MT"); setText(EX_MT); }} className="text-[#1f3b5c] hover:underline">Insert MT example</button></div></div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} placeholder={fmt === "MX" ? "Paste the pacs.008 / pacs.009 XML message (one or several messages)" : "Paste the MT103 / MT202 message (one or several messages)"} className="mt-1 h-56 w-full resize-y rounded-md border border-slate-300 p-3 font-mono text-xs text-slate-800 focus:border-[#1f3b5c] focus:outline-none" />
        {err && <div className="mt-2 text-sm text-red-600">{err}</div>}
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn onClick={go} disabled={busy}>Do Screening</Btn>
          <Btn tone="ghost" onClick={() => fileRef.current && fileRef.current.click()}><span className="inline-flex items-center gap-1.5"><Upload size={14} /> Upload message file</span></Btn>
          <input ref={fileRef} type="file" accept=".xml,.txt,.fin,.mt" className="hidden" onChange={(e) => { const f = e.target.files[0]; if (f) f.text().then((t) => { setText(t); setFmt(t.trim().startsWith("<") ? "MX" : "MT"); }); e.target.value = ""; }} />
        </div>
      </Card>
      <Card title="Screening Alerts">
        {!rec ? <p className="text-sm text-slate-600">Sanction and rule screening alerts will appear here after you choose Do Screening.</p> : (
          <div className="space-y-5">
            {batch.length > 1 && (() => {
              const rows = batch.map((id) => S.messages.find((x) => x.id === id)).filter(Boolean);
              const alerts = rows.filter((m) => m.stage >= 4 && m.flags.length).length;
              return (
                <div>
                  <div className="mb-2 text-sm font-semibold text-slate-800">Batch result <span className="font-normal text-slate-400">· {rows.length} messages screened · {alerts} with alerts · click a row to see its alerts</span></div>
                  <div className="overflow-x-auto rounded-md border border-slate-200"><table className="w-full text-sm"><thead className="bg-slate-50"><tr className="text-left text-xs text-slate-500"><th className="px-3 py-2">#</th><th>Reference</th><th>Type</th><th>Originator → Beneficiary</th><th>Amount</th><th>Flags</th><th>Risk</th><th>Status</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">{rows.map((m, i) => (
                      <tr key={m.id} onClick={() => setCur(m.id)} className={`cursor-pointer ${m.id === cur ? "bg-[#e8f0fa]" : "hover:bg-slate-50"}`}><td className="px-3 py-2 text-xs text-slate-400">{i + 1}</td><td className="font-mono text-xs">{m.msgId}</td><td className="text-xs">{m.msgType}</td><td className="text-xs text-slate-700">{m.originator.name || "—"} → {m.beneficiary.name || "—"}</td><td className="text-xs">{money(m.amount, m.currency)}</td><td className="text-xs">{m.stage >= 4 ? m.flags.length : "…"}</td><td><Risk v={m.risk} /></td><td><Pill tone={statusTone(msgStatus(m))}>{msgStatus(m)}</Pill></td></tr>))}</tbody></table></div>
                </div>);
            })()}
            <StageBar m={rec} wide />
            {!done ? <div className="flex items-center gap-2 text-sm text-slate-600"><Loader2 size={15} className="animate-spin text-[#1f3b5c]" /> {rec.stage < 3 ? "Parsing message and screening against sanction lists…" : "Running red-flag rules…"}</div> : (
              <>
                <div className="rounded-md bg-slate-50 p-3 text-sm text-slate-700">
                  <div className="flex flex-wrap items-center gap-2"><Pill tone="blue">{rec.msgType}</Pill><span className="font-mono text-xs">{rec.msgId}</span><span>·</span><b>{money(rec.amount, rec.currency)}</b></div>
                  <div className="mt-1 text-xs text-slate-600">{ctryLine(rec.originator)} → {ctryLine(rec.beneficiary)} · {rec.senderBic} → {rec.receiverBic}</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">{LISTS.map((l) => <Pill key={l} tone="slate">{l}</Pill>)}</div>
                </div>
                <div>
                  <div className="mb-2 text-sm font-semibold text-slate-800">Sanction screening alerts <span className="font-normal text-slate-400">({rec.hits.length})</span></div>
                  {rec.hits.length === 0 ? <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">No matches on any sanction list, restricted country, BIC or banned-goods check.</div> : (
                    <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs text-slate-500"><th className="pb-2">Check</th><th>Subject</th><th>List</th><th>Matched entry</th><th>Score</th><th>Result</th></tr></thead>
                      <tbody className="divide-y divide-slate-100">{rec.hits.map((h, i) => (<tr key={i} className="align-top"><td className="py-2 pr-3 text-slate-700">{h.type}</td><td className="pr-3 text-slate-800">{h.subject}<div className="text-[11px] text-slate-500">{h.detail} {h.countryNote}</div></td><td className="pr-3 text-xs text-slate-500">{h.list}</td><td className="pr-3 text-xs text-slate-800">{h.entry}</td><td className="pr-3 text-xs">{h.score}%</td><td><Pill tone={h.level === "Hit" ? "red" : "amber"}>{h.level}</Pill></td></tr>))}</tbody></table></div>)}
                </div>
                <div>
                  <div className="mb-2 text-sm font-semibold text-slate-800">Rule screening alerts <span className="font-normal text-slate-400">({rec.flags.length})</span></div>
                  {rec.flags.length === 0 ? <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">No red-flag rules were triggered.</div> : (
                    <div className="space-y-2">{rec.flags.map((f) => (<div key={f.ruleId} className="rounded-md border border-slate-200 p-3"><div className="flex items-center gap-2"><span className="font-mono text-xs text-slate-400">{f.ruleId}</span><span className="text-sm font-medium text-slate-800">{f.name}</span><Pill tone={sevTone(f.severity)}>{f.severity}</Pill></div><div className="mt-1 text-sm text-slate-700"><b>Reason:</b> {f.reason}</div><div className="text-xs text-slate-500"><b>Description:</b> {f.description}</div></div>))}</div>)}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-2 text-sm text-slate-600">Risk score <Risk v={rec.risk} /> <Pill tone={statusTone(msgStatus(rec))}>{msgStatus(rec)}</Pill></div>
                  {rec.caseId && <Btn onClick={() => { S.selCase = rec.caseId; goTo("cases"); }}>Open case {rec.caseId}</Btn>}
                </div>
              </>)}
          </div>)}
      </Card>
    </div>
  );
}

/* ---------- Message Register ---------- */
function RegisterPage({ goTo }) {
  useStore();
  const [q, setQ] = useState(""); const [src, setSrc] = useState("All"); const [st, setSt] = useState("All"); const [open, setOpen] = useState(null);
  const rows = S.messages.filter((m) => (src === "All" || m.source === src) && (st === "All" || msgStatus(m) === st) && (!q || up(`${m.msgId} ${m.originator.name} ${m.beneficiary.name} ${m.senderBic} ${m.receiverBic}`).includes(up(q))));
  const statuses = ["All", ...(Array.from(new Set(S.messages.map(msgStatus))) as string[])];
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader kicker="SWIFT Sentinel · Message Monitoring & Screening" title="Message Register" desc="All messages received from CBS and the SWIFT gateway, with status and processing stage." />
      <Card>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative"><Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search reference, party, BIC" className="w-64 rounded-md border border-slate-300 py-2 pl-8 pr-3 text-sm" /></div>
          <select value={src} onChange={(e) => setSrc(e.target.value)} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">{["All", "CBS", "SWIFT", "Manual Upload"].map((x) => <option key={x}>{x}</option>)}</select>
          <select value={st} onChange={(e) => setSt(e.target.value)} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">{statuses.map((x) => <option key={x}>{x}</option>)}</select>
          <span className="text-xs text-slate-500">{rows.length} of {S.messages.length} messages</span>
        </div>
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-slate-500"><th className="pb-2">Reference</th><th>Source</th><th>Type</th><th>Received</th><th>Sender → Receiver</th><th>Originator → Beneficiary</th><th>Amount</th><th>Risk</th><th>Status</th><th>Stage</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{rows.map((m) => (
            <React.Fragment key={m.id}>
              <tr onClick={() => setOpen(open === m.id ? null : m.id)} className="cursor-pointer align-top hover:bg-slate-50">
                <td className="py-2.5 pr-3"><div className="font-mono text-xs text-slate-800">{m.msgId}</div><div className="font-mono text-[10px] text-slate-400">{m.id}{m.entity ? ` · ${m.entity}` : ""}</div></td>
                <td className="pr-3"><Pill tone={m.source === "CBS" ? "blue" : m.source === "SWIFT" ? "slate" : "amber"}>{m.source}</Pill></td>
                <td className="pr-3 text-xs text-slate-700">{m.msgType}</td><td className="pr-3 text-xs text-slate-500">{when(m.createdAt)}</td>
                <td className="pr-3 font-mono text-xs text-slate-600">{m.senderBic} → {m.receiverBic}</td>
                <td className="pr-3 text-xs text-slate-700">{m.originator.name || "—"} → {m.beneficiary.name || "—"}</td>
                <td className="pr-3 text-xs font-medium text-slate-800">{money(m.amount, m.currency)}</td><td className="pr-3"><Risk v={m.risk} /></td>
                <td className="pr-3"><Pill tone={statusTone(msgStatus(m))}>{msgStatus(m)}</Pill></td><td><StageBar m={m} /></td>
              </tr>
              {open === m.id && (
                <tr className="bg-slate-50"><td colSpan={10} className="px-4 py-3 text-xs text-slate-700">
                  <div className="grid gap-3 md:grid-cols-3">
                    <div><div className="font-semibold">Originator</div>{m.originator.name || "—"}<div className="text-slate-500">{m.originator.address || "no address"} · {m.originator.account || "no account"}</div></div>
                    <div><div className="font-semibold">Beneficiary</div>{m.beneficiary.name || "—"}<div className="text-slate-500">{m.beneficiary.address || "no address"} · {m.beneficiary.account || "no account"}</div></div>
                    <div><div className="font-semibold">Remittance</div>{m.remittance || "—"}<div className="text-slate-500">Charges {m.charges || "—"} · UETR {m.uetr || "—"}</div></div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">{m.flags.length ? m.flags.map((f) => <Pill key={f.ruleId} tone={sevTone(f.severity)}>{f.name}</Pill>) : <span className="text-green-700">No red flags</span>}{m.caseId && <button onClick={(e) => { e.stopPropagation(); S.selCase = m.caseId; goTo("cases"); }} className="ml-2 font-medium text-[#1f3b5c] hover:underline">Open case {m.caseId}</button>}</div>
                </td></tr>)}
            </React.Fragment>))}</tbody></table></div>
      </Card>
    </div>
  );
}

/* ---------- Red-Flag Rules ---------- */
function RulesPage() {
  useStore();
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader kicker="SWIFT Sentinel · Message Monitoring & Screening" title="Red-Flag Rules" desc="Library of SWIFT red flags with description and reason. Disabled rules are skipped for new messages." />
      <Card>
        <div className="mb-3 text-xs text-slate-500">{S.rules.filter((r) => r.enabled).length} of {S.rules.length} rules enabled</div>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs text-slate-500"><th className="pb-2">ID</th><th>Red flag</th><th>Category</th><th>Severity</th><th>Description</th><th>Why it matters</th><th>Hits</th><th>Enabled</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{S.rules.map((r) => (
            <tr key={r.id} className={`align-top ${r.enabled ? "" : "opacity-50"}`}><td className="py-2.5 pr-3 font-mono text-xs text-slate-500">{r.id}</td><td className="pr-3 font-medium text-slate-800">{r.name}</td><td className="pr-3 text-xs text-slate-500">{r.cat}</td><td className="pr-3"><Pill tone={sevTone(r.sev)}>{r.sev}</Pill></td><td className="pr-3 text-xs text-slate-600">{r.desc}</td><td className="pr-3 text-xs text-slate-500">{r.why}</td><td className="pr-3 text-xs font-medium">{r.hits}</td>
              <td><button onClick={() => { r.enabled = !r.enabled; emit(); }} className={`relative h-5 w-9 rounded-full transition-colors ${r.enabled ? "bg-[#1f3b5c]" : "bg-slate-300"}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${r.enabled ? "left-[1.1rem]" : "left-0.5"}`} /></button></td></tr>))}</tbody></table></div>
      </Card>
      <Card title="Good-guy list (automatic false-positive suppression)" right={S.good.size ? <button onClick={() => { S.good.clear(); emit(); }} className="text-xs text-red-600 hover:underline">Clear list</button> : null}>
        {S.good.size === 0 ? <p className="text-sm text-slate-500">Empty. When a case is closed as False Positive, its matched names are added here so the same alert is not raised again.</p> : <div className="flex flex-wrap gap-2">{(Array.from(S.good) as string[]).map((k) => <Pill key={k} tone="slate">{String(k).split("|")[1]} ← {String(k).split("|")[0]}</Pill>)}</div>}
      </Card>
    </div>
  );
}

/* ---------- Customer 360 · historical behaviour (Case Management) ---------- */
const scrTone = (s) => (/^Clear|No match/.test(s) ? "green" : /Hit|actioned|under review/.test(s) ? "red" : /Alert|Rule/.test(s) ? "orange" : "amber");
const outTone = (s) => (/False/.test(s) ? "green" : /True|Blocked|STR/.test(s) ? "red" : /Escalat|EDD|Open/.test(s) ? "orange" : "slate");
const dShort = (ms) => new Date(ms).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" });
function CustomerHistory({ c, m }) {
  useStore();
  const [who, setWho] = useState("originator");
  const [tab, setTab] = useState("overview");
  const [all, setAll] = useState(false);
  const p = m[who];
  if (!p || !p.name) return null;
  const v = customerView(p, c, m);
  const { h } = v;
  const peak = Math.max(1, ...v.months.map((b) => b.v), v.cur);
  const tabs = [["overview", "Behaviour overview"], ["txns", `Transactions (${v.txns.length})`], ["screen", `Screening history (${v.screens.length})`], ["alerts", `Alert conclusions (${v.alerts.length})`]];
  const rows = (arr) => (all ? arr : arr.slice(0, 12));
  return (
    <Card title={<span className="inline-flex items-center gap-2"><HistoryIcon size={15} className="text-[#1f3b5c]" /> Customer 360 · Historical behaviour</span>} right={<div className="flex items-center gap-2"><Pill tone="slate">CBS history simulated · live CrossFraud records merged</Pill></div>}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="mb-1 inline-flex overflow-hidden rounded-md border border-slate-300 text-xs">
            {[["originator", "Originator"], ["beneficiary", "Beneficiary"]].map(([k, l]) => <button key={k} onClick={() => { setWho(k); setAll(false); }} className={`px-3 py-1.5 font-medium ${who === k ? "bg-[#1f3b5c] text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`}>{l}</button>)}
          </div>
          <div className="text-base font-semibold text-slate-900">{p.name}</div>
          <div className="text-xs text-slate-500">{h.prof.cif} · {h.prof.segment} · {h.prof.biz} · {cname(p.country)}</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5"><Pill tone={h.prof.rating === "High" ? "red" : h.prof.rating === "Medium" ? "amber" : "green"}>KYC risk: {h.prof.rating}</Pill><Pill tone="slate">Customer since {h.prof.since.getFullYear()}</Pill><Pill tone="slate">Last KYC review {h.prof.lastKyc.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</Pill><Pill tone="slate">Expected turnover USD {money(h.expected)} / month</Pill>{h.prof.pep && <Pill tone="red">PEP</Pill>}</div>
        </div>
        <div className="text-right"><div className="text-[11px] uppercase text-slate-400">Behaviour deviation</div><div className={`text-3xl font-bold ${v.score >= 60 ? "text-red-700" : v.score >= 30 ? "text-amber-600" : "text-green-700"}`}>{v.score}</div><div className="text-[11px] text-slate-500">{v.score >= 60 ? "Out of pattern" : v.score >= 30 ? "Partly unusual" : "In line with history"}</div></div>
      </div>
      <div className="mt-4 flex flex-wrap gap-1 border-b border-slate-200">
        {tabs.map(([k, l]) => <button key={k} onClick={() => { setTab(k); setAll(false); }} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === k ? "border-[#1f3b5c] text-[#1f3b5c]" : "border-transparent text-slate-500 hover:text-slate-800"}`}>{l}</button>)}
      </div>
      {tab === "overview" && (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[["Payments (12 months)", v.n, `${v.cps} counterparties · ${v.ctrys} countries`], ["Total value (USD)", money(Math.round(v.tot)), `Average ${money(Math.round(v.avg))}`], ["This payment vs average", v.avg ? `${(v.cur / v.avg).toFixed(1)}×` : "—", `USD ${money(Math.round(v.cur))}`], ["Prior alerts", v.alerts.length, `${v.fp} false positive · ${v.esc} escalated · ${v.tp} confirmed`]].map(([l, val, sub]) => (
              <div key={l} className="rounded-md border border-slate-200 bg-slate-50 p-3"><div className="text-[11px] text-slate-500">{l}</div><div className="text-xl font-bold text-slate-900">{val}</div><div className="text-[11px] text-slate-500">{sub}</div></div>))}
          </div>
          <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
            <div>
              <div className="mb-2 flex items-center justify-between text-xs"><span className="font-semibold uppercase text-slate-500">Monthly payment value · last 12 months (USD)</span><span className="flex items-center gap-3 text-slate-500"><span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm bg-[#1f3b5c]" />History</span><span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm bg-red-600" />This payment</span></span></div>
              <div className="relative flex h-40 items-end gap-1.5 rounded-md border border-slate-200 bg-white px-2 pb-6 pt-3">
                <div className="cf-avgline" style={{ bottom: `calc(1.5rem + ${Math.round((v.monthAvg / peak) * 0.78 * 124)}px)` }} title={`Monthly average USD ${money(Math.round(v.monthAvg))}`} />
                {v.months.map((b, i) => {
                  const last = i === v.months.length - 1;
                  return (
                    <div key={b.k} className="relative flex h-full flex-1 flex-col items-center justify-end" title={`${b.label}: USD ${money(Math.round(b.v))} · ${b.n} payment(s)`}>
                      {last && <div className="w-full rounded-t-sm bg-red-600" style={{ height: `${(v.cur / peak) * 78}%` }} />}
                      <div className={`w-full ${last ? "" : "rounded-t-sm"} bg-[#1f3b5c] opacity-80`} style={{ height: `${(b.v / peak) * 78}%`, minHeight: b.v ? 2 : 0 }} />
                      <div className="absolute -bottom-5 text-[10px] text-slate-500">{b.label}</div>
                    </div>);
                })}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Dashed line: average monthly value USD {money(Math.round(v.monthAvg))}. Hover a bar for details.</div>
            </div>
            <div>
              <div className="mb-2 text-xs font-semibold uppercase text-slate-500">What the history tells us</div>
              <ul className="space-y-1.5">{v.insights.map((x, i) => <li key={i} className="flex gap-2 text-sm text-slate-700"><span className={`mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full ${x.tone === "red" ? "bg-red-600" : x.tone === "orange" ? "bg-orange-500" : x.tone === "amber" ? "bg-amber-500" : "bg-green-600"}`} />{x.t}</li>)}</ul>
            </div>
          </div>
          {v.alerts.length > 0 && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm">
              <div className="mb-1 text-xs font-semibold uppercase text-slate-500">Most recent alert conclusion</div>
              <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs text-slate-500">{v.alerts[0].id}</span><Pill tone={outTone(v.alerts[0].outcome)}>{v.alerts[0].outcome}</Pill><span className="text-xs text-slate-500">{dShort(v.alerts[0].ts)} · {v.alerts[0].by}</span></div>
              <div className="mt-1 text-slate-700">{v.alerts[0].note || v.alerts[0].trig}</div>
            </div>)}
        </div>)}
      {tab === "txns" && (
        <div className="mt-3">
          <div className="max-h-96 overflow-auto rounded-md border border-slate-200"><table className="w-full text-sm"><thead className="sticky top-0 bg-slate-50"><tr className="text-left text-xs text-slate-500"><th className="px-3 py-2">Date</th><th>Reference</th><th>Direction</th><th>Counterparty</th><th>Channel</th><th className="text-right">Amount (USD)</th><th className="pl-3">Screening</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{rows(v.txns).map((t, i) => (
              <tr key={i} className={t.live ? "bg-[#e8f0fa]" : ""}><td className="whitespace-nowrap px-3 py-2 text-xs text-slate-500">{dShort(t.ts)}</td><td className="whitespace-nowrap pr-2 font-mono text-xs text-slate-700">{t.ref}{t.live && <span className="ml-1 text-[10px] font-semibold text-[#1f3b5c]">LIVE</span>}</td><td className="pr-2 text-xs">{t.dir}</td><td className="text-xs text-slate-700">{t.cp}<span className="text-slate-400"> · {cname(t.ctry)}</span></td><td className="whitespace-nowrap text-xs text-slate-500">{t.channel} · {t.type}</td><td className="text-right text-xs font-medium text-slate-800">{money(t.usd)}</td><td className="pl-3"><Pill tone={scrTone(t.scr)}>{t.scr}</Pill></td></tr>))}</tbody></table></div>
          {v.txns.length > 12 && <button onClick={() => setAll(!all)} className="mt-2 text-xs font-medium text-[#1f3b5c] hover:underline">{all ? "Show fewer" : `Show all ${v.txns.length} payments`}</button>}
        </div>)}
      {tab === "screen" && (
        <div className="mt-3">
          <div className="max-h-96 overflow-auto rounded-md border border-slate-200"><table className="w-full text-sm"><thead className="sticky top-0 bg-slate-50"><tr className="text-left text-xs text-slate-500"><th className="px-3 py-2">Date</th><th>Screening event</th><th>Reference</th><th>Lists</th><th>Best score</th><th>Result</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{rows(v.screens).map((x, i) => (
              <tr key={i} className={x.live ? "bg-[#e8f0fa]" : ""}><td className="whitespace-nowrap px-3 py-2 text-xs text-slate-500">{dShort(x.ts)}</td><td className="text-xs text-slate-700">{x.kind}</td><td className="font-mono text-xs text-slate-600">{x.ref}</td><td className="text-xs text-slate-500">6 lists</td><td className="text-xs">{x.score ? `${x.score}%` : "—"}</td><td><Pill tone={scrTone(x.result)}>{x.result}</Pill></td></tr>))}</tbody></table></div>
          {v.screens.length > 12 && <button onClick={() => setAll(!all)} className="mt-2 text-xs font-medium text-[#1f3b5c] hover:underline">{all ? "Show fewer" : `Show all ${v.screens.length} screening events`}</button>}
        </div>)}
      {tab === "alerts" && (
        <div className="mt-3">
          {v.alerts.length === 0 ? <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">No previous alerts for this customer.</div> : (
            <div className="space-y-2">{v.alerts.map((a, i) => (
              <div key={i} className={`rounded-md border p-3 ${a.live ? "border-[#1f3b5c] bg-[#e8f0fa]" : "border-slate-200"}`}>
                <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs text-slate-500">{a.id}</span><Pill tone={outTone(a.outcome)}>{a.outcome}</Pill><Risk v={a.risk} /><span className="text-xs text-slate-500">{dShort(a.ts)} · concluded by {a.by}{a.live ? " · this system" : ""}</span></div>
                <div className="mt-1 text-xs text-slate-500">Trigger: <span className="text-slate-700">{a.trig}</span> · Payment {a.ref || "—"}</div>
                {a.note && <div className="mt-1 text-sm text-slate-700">“{a.note}”</div>}
              </div>))}</div>)}
        </div>)}
    </Card>
  );
}

/* ---------- STR / SAR screen ---------- */
function StrScreen({ c, m, onBack, onDone }) {
  const auto = () => `This report concerns SWIFT message ${m.msgId} (${m.msgType}) dated ${m.valueDate || when(m.createdAt)}, for ${money(m.amount, m.currency)}, from ${ctryLine(m.originator)} to ${ctryLine(m.beneficiary)}. Monitoring raised ${c.flags.length} red flag(s): ${c.flags.map((f) => `${f.name} (${f.reason})`).join("; ")}. ${c.hits.length ? `Sanctions screening returned ${c.hits.length} alert(s): ${c.hits.map((h) => `${h.subject} against ${h.entry} on ${h.list} (${h.score}%)`).join("; ")}. ` : ""}${(c.narr || []).length ? `Analyst narration: ${c.narr.slice().reverse().map((n) => n.text).join(" ")} ` : ""}The activity is considered suspicious and is reported for regulatory filing.`;
  const [text, setText] = useState(c.strDraft ? c.strDraft.text : auto());
  const [savedAt, setSavedAt] = useState(c.strDraft ? c.strDraft.ts : 0);
  const dirty = !c.strDraft ? true : text !== c.strDraft.text;
  const save = () => { saveStrDraft(c.id, text); setSavedAt(Date.now()); };
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-center justify-between"><Btn tone="ghost" onClick={onBack}><span className="inline-flex items-center gap-1"><ChevronLeft size={14} /> Back</span></Btn><div className="text-xs font-medium uppercase tracking-wide text-slate-400">STR / SAR Filing — {c.id}</div></div>
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Subject"><div className="font-semibold text-slate-800">{m.originator.name || "—"}</div><div className="text-xs text-slate-500">{cname(m.originator.country)} · {m.originator.account || "no account"}</div></Card>
        <Card title="Counterparty"><div className="font-semibold text-slate-800">{m.beneficiary.name || "—"}</div><div className="text-xs text-slate-500">{cname(m.beneficiary.country)} · {m.beneficiary.account || "no account"}</div></Card>
      </div>
      <Card title="Grounds for suspicion"><div className="flex flex-wrap gap-2">{c.flags.map((f) => <Pill key={f.ruleId} tone={sevTone(f.severity)}>{f.name}</Pill>)}</div></Card>
      <Card title="Narrative (editable)" right={dirty ? <Pill tone="amber">Unsaved changes</Pill> : <Pill tone="green"><Check size={12} /> Draft saved {when(savedAt)}</Pill>}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); save(); } }} className="h-44 w-full rounded-md border border-slate-300 p-3 text-sm" />
        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500"><span>Tip: Ctrl + S saves the draft. The draft stays with the case until the report is submitted.</span><button onClick={() => setText(auto())} className="font-medium text-[#1f3b5c] hover:underline">Regenerate from case evidence</button></div>
      </Card>
      <div className="flex flex-wrap gap-2"><Btn tone="danger" onClick={() => onDone(text)}>Submit STR / SAR</Btn><Btn onClick={save} disabled={!dirty}><span className="inline-flex items-center gap-1.5"><SaveIcon size={14} /> Save draft</span></Btn><Btn tone="ghost" onClick={() => { if (dirty) saveStrDraft(c.id, text); onBack(); }}>Save draft &amp; go back</Btn></div>
    </div>
  );
}

/* ---------- Narration box (Case Management) ---------- */
const SR: any = typeof window !== "undefined" ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : null;
function NarrationBox({ c, draft, setDraft }) {
  const [saved, setSaved] = useState(null);
  const [rec, setRec] = useState(false);
  const [micErr, setMicErr] = useState("");
  const recRef = useRef(null);
  useEffect(() => () => { if (recRef.current) try { recRef.current.stop(); } catch (e) {} }, []);
  useEffect(() => { setSaved(null); setMicErr(""); if (recRef.current) try { recRef.current.stop(); } catch (e) {} }, [c.id]);
  const save = () => { const n = saveNarration(c.id, draft); if (n) { setSaved(n.ts); setDraft(""); } };
  const dictate = () => {
    if (rec && recRef.current) { recRef.current.stop(); return; }
    try {
      const r = new SR(); r.lang = "en-IN"; r.continuous = true; r.interimResults = false;
      r.onresult = (e) => { let t = ""; for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) t += e.results[i][0].transcript; if (t) setDraft((d) => (d ? d.replace(/\s*$/, " ") : "") + t.trim()); };
      r.onerror = (e) => setMicErr(e.error === "not-allowed" ? "Microphone access was blocked by the browser." : "Dictation stopped: " + e.error);
      r.onend = () => setRec(false);
      recRef.current = r; r.start(); setRec(true); setMicErr("");
    } catch (e) { setMicErr("Dictation is not available in this browser."); }
  };
  const status = rec ? <Pill tone="red"><span className="cf-rec" /> Recording…</Pill> : draft.trim() ? <Pill tone="amber">Unsaved</Pill> : saved ? <Pill tone="green"><Check size={12} /> Saved {when(saved)}</Pill> : null;
  return (
    <div className="mt-3 rounded-md border border-slate-300">
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3 py-1.5"><span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Analyst narration</span>{status}</div>
      <textarea value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && (e.key === "Enter" || e.key === "s")) { e.preventDefault(); save(); } }} rows={3} placeholder="Record your narration — what you checked, what you found and why you reached your decision" className="block w-full resize-y border-0 px-3 py-2 text-sm focus:outline-none" />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-3 py-2">
        <span className="text-[11px] text-slate-500">{micErr ? <span className="text-red-600">{micErr}</span> : "Saved narrations go to the case file and activity log. Ctrl + Enter saves. A decision button also saves any unsaved text."}</span>
        <div className="flex gap-2">
          {SR && <Btn tone="ghost" onClick={dictate}><span className="inline-flex items-center gap-1.5">{rec ? <Square size={13} /> : <Mic size={14} />}{rec ? "Stop" : "Dictate"}</span></Btn>}
          <Btn tone="ghost" onClick={() => setDraft("")} disabled={!draft}>Clear</Btn>
          <Btn onClick={save} disabled={!draft.trim()}><span className="inline-flex items-center gap-1.5"><SaveIcon size={14} /> Save narration</span></Btn>
        </div>
      </div>
    </div>
  );
}

/* ---------- Case Management ---------- */
function CasesPage({ goTo }) {
  useStore();
  const [flt, setFlt] = useState("Active"); const [showAi, setShowAi] = useState({}); const [filing, setFiling] = useState(false); const [drafts, setDrafts] = useState({});
  const list = S.cases.filter((c) => flt === "All" || (flt === "Active" ? ["Open", "Escalated"].includes(c.status) : !["Open", "Escalated"].includes(c.status))).sort((a, b) => b.risk - a.risk);
  const sel = S.cases.find((c) => c.id === S.selCase) || list[0];
  const m = sel && S.messages.find((x) => x.id === sel.msgId);
  const ai = sel && m ? explain(sel, m) : null;
  if (filing && sel && m) return <StrScreen c={sel} m={m} onBack={() => setFiling(false)} onDone={(t) => { decide(sel.id, "STR", t); setFiling(false); }} />;
  const draft = (sel && drafts[sel.id]) || "";
  const setDraft = (v) => setDrafts((d) => ({ ...d, [sel.id]: typeof v === "function" ? v(d[sel.id] || "") : v }));
  const act = (k) => { const t = draft.trim(); decide(sel.id, k, t); if (t) { const c = S.cases.find((x) => x.id === sel.id); c.narr = c.narr || []; c.narr.unshift({ ts: Date.now(), by: ANALYST, text: t, tag: c.status }); } setDraft(""); };
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader kicker="SWIFT Sentinel · Message Monitoring & Screening" title="Case Management" desc="One case per message, grouped by the distinct red flags that matched. Ranked by risk score." />
      <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
        <Card title={`Cases (${list.length})`} right={<select value={flt} onChange={(e) => setFlt(e.target.value)} className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"><option>Active</option><option>Closed</option><option>All</option></select>}>
          <div className="-mx-2 max-h-[34rem] space-y-1 overflow-y-auto px-2">
            {list.map((c) => { const mm = S.messages.find((x) => x.id === c.msgId); const e = explain(c, mm); return (
              <button key={c.id} onClick={() => { S.selCase = c.id; setFiling(false); emit(); }} className={`w-full rounded-md border p-2.5 text-left ${sel && sel.id === c.id ? "border-[#1f3b5c] bg-[#e8f0fa]" : "border-slate-200 hover:bg-slate-50"}`}>
                <div className="flex items-center justify-between"><span className="font-mono text-xs text-slate-500">{c.id}</span><Risk v={c.risk} /></div>
                <div className="mt-1 truncate text-sm font-medium text-slate-800">{mm.originator.name || "—"} → {mm.beneficiary.name || "—"}</div>
                <div className="mt-1 flex flex-wrap items-center gap-1"><Pill tone={c.status === "Open" ? "orange" : c.status === "Blocked" ? "red" : c.status === "STR/SAR Filed" ? "blue" : c.status === "Escalated" ? "orange" : "slate"}>{c.status}</Pill><Pill tone="slate">{c.flags.length} flag{c.flags.length > 1 ? "s" : ""}</Pill></div>
                <div className="mt-1 text-[11px] text-slate-500">AI: {e.key === "BLOCK" ? "Block" : e.key === "ESCALATE" ? "Escalate" : e.key === "FP" ? "Likely false positive" : "Review"} · {e.conf}%</div>
              </button>); })}
            {list.length === 0 && <div className="py-6 text-center text-sm text-slate-500">No cases in this view.</div>}
          </div>
        </Card>
        {sel && m && ai && (
          <div className="space-y-4">
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><div className="flex items-center gap-2"><span className="font-mono text-sm text-slate-500">{sel.id}</span><Pill tone={sevTone(sel.priority)}>{sel.priority} priority</Pill><Pill tone={sel.status === "Open" ? "orange" : "slate"}>{sel.status}</Pill>{sel.strRef && <Pill tone="blue">{sel.strRef}</Pill>}</div>
                  <div className="mt-1 text-lg font-semibold text-slate-900">{m.originator.name || "—"} → {m.beneficiary.name || "—"}</div>
                  <div className="text-xs text-slate-500">{m.msgType} · {m.msgId} · {money(m.amount, m.currency)} · {ctryLine(m.originator)} → {ctryLine(m.beneficiary)}</div></div>
                <div className="text-right"><div className="text-[11px] uppercase text-slate-400">Risk score</div><div className="text-3xl font-bold text-slate-900">{sel.risk}</div></div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Btn tone="ghost" onClick={() => act("TP")}>True Positive</Btn><Btn tone="ghost" onClick={() => act("FP")}>False Positive</Btn><Btn tone="danger" onClick={() => act("BLOCK")}>Block</Btn><Btn tone="ghost" onClick={() => act("ESCALATE")}>Escalate</Btn><Btn onClick={() => setFiling(true)}>STR / SAR Report</Btn>
                <Btn tone="ghost" onClick={() => setShowAi((s) => ({ ...s, [sel.id]: !s[sel.id] }))}>{showAi[sel.id] ? "Hide AI Explanation" : "Show AI Explanation"}</Btn>
              </div>
              <NarrationBox c={sel} draft={draft} setDraft={setDraft} />
            </Card>
            {showAi[sel.id] && (
              <Card title="AI Explanation" right={<Pill tone="slate">Simulated · derived from case evidence</Pill>}>
                <div className="grid gap-4 md:grid-cols-2">
                  <div><div className="text-xs text-slate-500">Confidence this is a true positive</div><div className="mt-1 flex items-center gap-3"><div className="h-2.5 flex-1 rounded-full bg-slate-200"><div className={`h-2.5 rounded-full ${ai.conf >= 70 ? "bg-red-600" : ai.conf >= 45 ? "bg-amber-500" : "bg-green-600"}`} style={{ width: `${ai.conf}%` }} /></div><span className="text-lg font-bold text-slate-900">{ai.conf}%</span></div></div>
                  <div><div className="text-xs text-slate-500">AI recommendation</div><div className="mt-1 text-sm font-semibold text-[#1f3b5c]">{ai.rec}</div></div>
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div><div className="mb-1 text-xs font-semibold uppercase text-slate-500">Evidence supporting suspicion</div><ul className="list-disc space-y-1 pl-4 text-sm text-slate-700">{ai.supp.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
                  <div><div className="mb-1 text-xs font-semibold uppercase text-slate-500">Mitigating factors</div>{ai.mit.length ? <ul className="list-disc space-y-1 pl-4 text-sm text-slate-700">{ai.mit.map((s, i) => <li key={i}>{s}</li>)}</ul> : <div className="text-sm text-slate-500">None identified.</div>}</div>
                </div>
                <div className="mt-4"><div className="mb-1 text-xs font-semibold uppercase text-slate-500">Suggested next steps</div><ol className="list-decimal space-y-1 pl-4 text-sm text-slate-700">{ai.steps.map((s, i) => <li key={i}>{s}</li>)}</ol></div>
              </Card>)}
            <CustomerHistory c={sel} m={m} />
            <Card title={`Red flags matched (${sel.flags.length})`}>
              <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs text-slate-500"><th className="pb-2">Red flag</th><th>Severity</th><th>Reason</th><th>Description</th></tr></thead>
                <tbody className="divide-y divide-slate-100">{sel.flags.map((f) => (<tr key={f.ruleId} className="align-top"><td className="py-2 pr-3 text-slate-800"><span className="font-mono text-xs text-slate-400">{f.ruleId}</span><div>{f.name}</div></td><td className="pr-3"><Pill tone={sevTone(f.severity)}>{f.severity}</Pill></td><td className="pr-3 text-xs text-slate-700">{f.reason}</td><td className="text-xs text-slate-500">{f.description}</td></tr>))}</tbody></table></div>
            </Card>
            {sel.hits.length > 0 && (
              <Card title={`Sanction screening hits (${sel.hits.length})`}>
                <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs text-slate-500"><th className="pb-2">Check</th><th>Subject</th><th>List / entry</th><th>Score</th><th>Result</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">{sel.hits.map((h, i) => (<tr key={i} className="align-top"><td className="py-2 pr-3">{h.type}</td><td className="pr-3">{h.subject}<div className="text-[11px] text-slate-500">{h.detail} {h.countryNote}</div></td><td className="pr-3 text-xs">{h.list}<div className="font-medium">{h.entry}</div></td><td className="pr-3 text-xs">{h.score}%</td><td><Pill tone={h.level === "Hit" ? "red" : "amber"}>{h.level}</Pill></td></tr>))}</tbody></table></div>
              </Card>)}
            <Card title={`Case narrations (${(sel.narr || []).length})`} right={(sel.narr || []).length ? <span className="text-[11px] text-slate-400">Newest first · included in the STR / SAR narrative</span> : null}>
              {(sel.narr || []).length === 0 ? <p className="text-sm text-slate-500">No narration saved yet. Use the narration box above and choose Save narration.</p> : (
                <div className="space-y-2">{sel.narr.map((n, i) => <div key={n.ts + "-" + i} className="rounded-md border border-slate-200 bg-slate-50 p-3"><div className="flex flex-wrap items-center gap-2 text-xs text-slate-500"><FileText size={13} className="text-[#1f3b5c]" /><span className="font-medium text-slate-700">{n.by}</span><span>{when(n.ts)}</span>{n.tag && <Pill tone="blue">{n.tag}</Pill>}</div><div className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{n.text}</div></div>)}</div>)}
            </Card>
            <Card title="Activity log"><div className="space-y-2">{sel.log.map((l, i) => <div key={i} className="flex gap-3 text-sm"><span className="w-28 shrink-0 text-xs text-slate-400">{when(l.ts)}</span><div><span className="font-medium text-slate-800">{l.action}</span> <span className="text-xs text-slate-500">by {l.by}</span>{l.note && <div className="text-xs text-slate-600">{l.note}</div>}</div></div>)}</div></Card>
          </div>)}
      </div>
    </div>
  );
}

export default function SwiftSentinel({ page, goTo }) {
  useStore();
  switch (page) {
    case "integration": return <IntegrationPage goTo={goTo} />;
    case "screen": return <ScreenPage goTo={goTo} />;
    case "register": return <RegisterPage goTo={goTo} />;
    case "rules": return <RulesPage />;
    case "cases": return <CasesPage goTo={goTo} />;
    default: return <DashboardPage goTo={goTo} />;
  }
}

export const __test = { splitMessages, S, ingest, parseMX, parseMT, mkMX, mkMT, explain, RULES, decide, saveNarration, buildHistory, customerView };
