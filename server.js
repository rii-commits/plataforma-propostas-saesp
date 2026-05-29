const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { randomUUID } = require("crypto");
const { createRequire } = require("module");

const PORT = Number(process.env.PORT || 4173);
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = process.env.PROPOSAL_DATA_DIR ? path.resolve(process.env.PROPOSAL_DATA_DIR) : path.join(ROOT, "data");
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const DB_FILE = path.join(DATA_DIR, "db.json");
const bundledRoot = path.join(os.homedir(), ".cache", "codex-runtimes", "codex-primary-runtime", "dependencies", "node", "node_modules");
const bundledRequire = createRequire(path.join(bundledRoot, "docx", "package.json"));
const pnpmRequire = createRequire(path.join(bundledRoot, ".pnpm", "node_modules", "jszip", "package.json"));

function loadPackage(name) {
  try {
    return require(name);
  } catch {}
  try {
    return bundledRequire(name);
  } catch {}
  try {
    return pnpmRequire(name);
  } catch (error) {
    throw error;
  }
}

const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } = loadPackage("docx");
const JSZip = loadPackage("jszip");

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

const workflowStages = [
  "Em confeccao",
  "Proposta enviada",
  "Em formalizacao",
  "Em realizacao",
  "Finalizado"
];

const proposalStatuses = [
  "Rascunho",
  "Enviada",
  "Aprovada",
  "Recusada",
  "Cancelada",
  "Final"
];

function ensureStorage() {
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });

  if (!fs.existsSync(DB_FILE)) {
    const now = new Date().toISOString();
    const adminId = randomUUID();
    const editorId = randomUUID();
    const readerId = randomUUID();
    const companyId = randomUUID();
    const eventId = randomUUID();
    const templateId = randomUUID();
    const counterpartIds = [randomUUID(), randomUUID(), randomUUID()];

    writeDb({
      users: [
        { id: adminId, name: "Admin", email: "admin@propostas.local", password: "admin123", role: "Admin", createdAt: now },
        { id: editorId, name: "Editor", email: "editor@propostas.local", password: "editor123", role: "Editor", createdAt: now },
        { id: readerId, name: "Leitor", email: "leitor@propostas.local", password: "leitor123", role: "Leitor", createdAt: now }
      ],
      companies: [
        {
          id: companyId,
          name: "Empresa Exemplo",
          cnpj: "00.000.000/0001-00",
          address: "Av. Paulista, 1000 - Sao Paulo - SP",
          contacts: "contato@empresaexemplo.com",
          notes: "Empresa demonstrativa para validar o fluxo de propostas.",
          createdAt: now,
          updatedAt: now
        }
      ],
      events: [
        {
          id: eventId,
          name: "Festival de Inovacao 2026",
          date: "2026-08-20",
          location: "Sao Paulo, SP",
          description: "Evento demonstrativo de patrocinios e ativacoes.",
          companyId,
          createdAt: now,
          updatedAt: now
        }
      ],
      templates: [
        {
          id: templateId,
          name: "Carta de Patrocinio - Padrao",
          type: "Patrocinio",
          variables: ["empresa", "endereco", "evento", "data", "local", "valor", "responsavel", "contrapartidas", "conteudo"],
          importedFileName: "",
          importedFilePath: "",
          content: "Prezados(as) {{empresa}},\n{{endereco}}\n\nApresentamos a oportunidade de parceria para o evento {{evento}}, que acontecera em {{data}}, em {{local}}.\n\nValor proposto: {{valor}}.\n\nContrapartidas contempladas:\n{{contrapartidas}}\n\nPermanecemos a disposicao para ajustes e alinhamentos.\n\nAtenciosamente,\n{{responsavel}}",
          createdAt: now,
          updatedAt: now
        }
      ],
      counterparts: [
        {
          id: counterpartIds[0],
          title: "Exposicao de marca",
          category: "Visibilidade",
          description: "Insercao da marca nos materiais oficiais de divulgacao do evento.",
          estimatedValue: "5000",
          active: true,
          createdAt: now,
          updatedAt: now
        },
        {
          id: counterpartIds[1],
          title: "Post em redes sociais",
          category: "Digital",
          description: "Publicacao dedicada nos canais oficiais do evento.",
          estimatedValue: "2500",
          active: true,
          createdAt: now,
          updatedAt: now
        },
        {
          id: counterpartIds[2],
          title: "Credenciais VIP",
          category: "Relacionamento",
          description: "Disponibilizacao de credenciais VIP para convidados da empresa patrocinadora.",
          estimatedValue: "3500",
          active: true,
          createdAt: now,
          updatedAt: now
        }
      ],
      proposals: [],
      proposalVersions: [],
      proposalChangeLogs: [],
      proposalNotes: []
    });
  }
}

function readDb() {
  ensureStorage();
  const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  let changed = false;
  if (!Array.isArray(db.proposalChangeLogs)) {
    db.proposalChangeLogs = [];
    changed = true;
  }
  if (!Array.isArray(db.proposalNotes)) {
    db.proposalNotes = [];
    changed = true;
  }
  db.companies.forEach(company => {
    if (typeof company.address === "undefined") {
      company.address = "";
      changed = true;
    }
    if (typeof company.contactPerson === "undefined") {
      company.contactPerson = "";
      changed = true;
    }
    if (!company.contactPerson && company.contacts && !String(company.contacts).includes("@") && String(company.contacts).length <= 80) {
      company.contactPerson = company.contacts;
      changed = true;
    }
  });
  db.templates.forEach(template => {
    const existing = new Set(template.variables || []);
    ["endereco", "conteudo", "codigo", "data_evento"].forEach(variable => {
      if (!existing.has(variable)) {
        existing.add(variable);
        changed = true;
      }
    });
    template.variables = Array.from(existing);
  });
  db.proposals.forEach(proposal => {
    if (!workflowStages.includes(proposal.workflowStage)) {
      proposal.workflowStage = proposal.status === "Final" ? "Finalizado" : "Em confeccao";
      changed = true;
    }
    if (typeof proposal.recipientName === "undefined") {
      const company = db.companies.find(item => item.id === proposal.companyId);
      proposal.recipientName = company?.contactPerson || "";
      changed = true;
    }
  });
  if (normalizeExistingProposalControlCodes(db)) changed = true;
  db.counterparts.forEach(counterpart => {
    if (typeof counterpart.year === "undefined") {
      counterpart.year = "";
      changed = true;
    }
    if (typeof counterpart.eventId === "undefined") {
      counterpart.eventId = "";
      changed = true;
    }
    if (!counterpart.eventId) {
      const sourceText = `${counterpart.sourceFileName || ""} ${counterpart.category || ""} ${counterpart.title || ""}`.toLowerCase();
      const matchedEvent = db.events.find(event => {
        const eventName = String(event.name || "").toLowerCase();
        return sourceText.includes(eventName) || (sourceText.includes("copa saesp") && eventName.includes("copa saesp"));
      });
      if (matchedEvent) {
        counterpart.eventId = matchedEvent.id;
        changed = true;
      }
    }
    if (typeof counterpart.sourceFileName === "undefined") {
      counterpart.sourceFileName = "";
      changed = true;
    }
  });
  const proposalIds = new Set(db.proposals.map(item => item.id));
  const versions = db.proposalVersions.filter(item => proposalIds.has(item.proposalId));
  if (versions.length !== db.proposalVersions.length) {
    db.proposalVersions = versions;
    changed = true;
  }
  if (changed) writeDb(db);
  return db;
}

function writeDb(db) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function send(res, status, body, headers = {}) {
  const payload = typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": Buffer.isBuffer(body) ? "application/octet-stream" : "application/json; charset=utf-8",
    ...headers
  });
  res.end(payload);
}

function notFound(res) {
  send(res, 404, { error: "Recurso nao encontrado." });
}

function forbidden(res) {
  send(res, 403, { error: "Permissao insuficiente para esta acao." });
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", chunk => chunks.push(chunk));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function getUser(req, db) {
  const userId = req.headers["x-user-id"];
  return db.users.find(user => user.id === userId);
}

function canWrite(user) {
  return user && ["Admin", "Editor"].includes(user.role);
}

function canAdmin(user) {
  return user && user.role === "Admin";
}

function publicUser(user) {
  if (!user) return null;
  const { password, ...safeUser } = user;
  return safeUser;
}

function nowStamp() {
  return new Date().toISOString();
}

function collectionName(resource) {
  return {
    users: "users",
    companies: "companies",
    events: "events",
    templates: "templates",
    counterparts: "counterparts",
    proposals: "proposals"
  }[resource];
}

function normalizeText(value) {
  return String(value || "").trim();
}

function sanitizeEntity(resource, body) {
  const base = { ...body };
  delete base.id;
  delete base.createdAt;
  delete base.updatedAt;

  if (resource === "users") {
    base.name = normalizeText(base.name);
    base.email = normalizeText(base.email).toLowerCase();
    base.role = ["Admin", "Editor", "Leitor"].includes(base.role) ? base.role : "Leitor";
    base.password = base.password || "senha123";
  }

  if (resource === "companies") {
    base.name = normalizeText(base.name);
    base.cnpj = normalizeText(base.cnpj);
    base.address = normalizeText(base.address);
    base.contactPerson = normalizeText(base.contactPerson);
    base.contacts = normalizeText(base.contacts);
    base.notes = normalizeText(base.notes);
  }

  if (resource === "events") {
    base.name = normalizeText(base.name);
    base.date = normalizeText(base.date);
    base.location = normalizeText(base.location);
    base.description = normalizeText(base.description);
    base.companyId = base.companyId || "";
  }

  if (resource === "templates") {
    base.name = normalizeText(base.name);
    base.type = normalizeText(base.type) || "Patrocinio";
    base.content = String(base.content || "");
    base.variables = Array.isArray(base.variables) ? base.variables : extractVariables(base.content);
    base.importedFileName = base.importedFileName || "";
    base.importedFilePath = base.importedFilePath || "";
  }

  if (resource === "counterparts") {
    base.title = normalizeText(base.title);
    base.category = normalizeText(base.category);
    base.description = normalizeText(base.description);
    base.estimatedValue = normalizeText(base.estimatedValue);
    base.year = normalizeText(base.year);
    base.eventId = base.eventId || "";
    base.sourceFileName = normalizeText(base.sourceFileName);
    base.active = Boolean(base.active);
  }

  if (resource === "proposals") {
    delete base.controlCode;
    delete base.controlSequence;
    delete base.controlYear;
    delete base.issuedAt;
    base.title = normalizeText(base.title);
    base.companyId = base.companyId || "";
    base.eventId = base.eventId || "";
    base.templateId = base.templateId || "";
    base.ownerId = base.ownerId || "";
    base.recipientName = normalizeText(base.recipientName);
    base.status = proposalStatuses.includes(base.status) ? base.status : "Rascunho";
    base.workflowStage = workflowStages.includes(base.workflowStage) ? base.workflowStage : "Em confeccao";
    base.value = normalizeText(base.value);
    base.counterpartIds = Array.isArray(base.counterpartIds) ? base.counterpartIds : [];
    base.content = String(base.content || "");
  }

  return base;
}

function extractVariables(content) {
  return Array.from(new Set(String(content || "").match(/\{\{[^}]+\}\}/g) || []))
    .map(item => item.replace(/[{}]/g, "").trim())
    .filter(Boolean);
}

function formatDate(value) {
  if (!value) return "";
  const [year, month, day] = String(value).split("-");
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}

function formatLongDate(value) {
  const source = value ? new Date(value) : new Date();
  if (Number.isNaN(source.getTime())) return "";
  const day = String(source.getDate()).padStart(2, "0");
  const months = [
    "janeiro",
    "fevereiro",
    "mar\u00e7o",
    "abril",
    "maio",
    "junho",
    "julho",
    "agosto",
    "setembro",
    "outubro",
    "novembro",
    "dezembro"
  ];
  return `${day} de ${months[source.getMonth()]} de ${source.getFullYear()}`;
}

function validYear(value) {
  const year = String(value || "").slice(0, 4);
  return /^\d{4}$/.test(year) ? year : String(new Date().getFullYear());
}

function formatControlCode(sequence, year) {
  return `C ${String(sequence).padStart(3, "0")}/${year}`;
}

function parseControlCode(value) {
  const match = String(value || "").match(/C\s*(\d{1,})\s*\/\s*(\d{4})/i);
  if (!match) return null;
  return { sequence: Number(match[1]), year: match[2] };
}

function nextControlSequence(db, year) {
  const used = new Set(
    db.proposals
      .filter(item => String(item.controlYear || "") === String(year))
      .map(item => Number(item.controlSequence))
      .filter(Number.isFinite)
  );
  let sequence = 1;
  while (used.has(sequence)) sequence += 1;
  return sequence;
}

function normalizeExistingProposalControlCodes(db) {
  const usedByYear = new Map();
  let changed = false;
  const proposals = [...db.proposals].sort((a, b) => String(a.issuedAt || a.createdAt || "").localeCompare(String(b.issuedAt || b.createdAt || "")));

  proposals.forEach(proposal => {
    const parsed = parseControlCode(proposal.controlCode);
    const year = validYear(proposal.controlYear || parsed?.year || proposal.issuedAt || proposal.createdAt);
    if (!usedByYear.has(year)) usedByYear.set(year, new Set());
    const used = usedByYear.get(year);
    let sequence = Number(proposal.controlSequence || parsed?.sequence);
    if (!Number.isFinite(sequence) || sequence < 1 || used.has(sequence)) {
      sequence = 1;
      while (used.has(sequence)) sequence += 1;
    }
    used.add(sequence);

    const code = formatControlCode(sequence, year);
    if (proposal.controlYear !== year) {
      proposal.controlYear = year;
      changed = true;
    }
    if (proposal.controlSequence !== sequence) {
      proposal.controlSequence = sequence;
      changed = true;
    }
    if (proposal.controlCode !== code) {
      proposal.controlCode = code;
      changed = true;
    }
    if (!proposal.issuedAt) {
      proposal.issuedAt = proposal.createdAt || nowStamp();
      changed = true;
    }
  });

  return changed;
}

function ensureProposalControlCode(db, proposal) {
  if (!proposal) return null;
  if (proposal.controlCode && proposal.controlSequence && proposal.controlYear && proposal.issuedAt) return proposal.controlCode;
  const year = validYear(proposal.issuedAt || proposal.createdAt || new Date().toISOString());
  const sequence = nextControlSequence(db, year);
  proposal.controlYear = year;
  proposal.controlSequence = sequence;
  proposal.controlCode = formatControlCode(sequence, year);
  proposal.issuedAt = proposal.issuedAt || nowStamp();
  return proposal.controlCode;
}

function proposalYear(db, payload) {
  const event = db.events.find(item => item.id === payload.eventId);
  const source = event?.date || payload.createdAt || new Date().toISOString();
  const year = String(source).slice(0, 4);
  return /^\d{4}$/.test(year) ? year : String(new Date().getFullYear());
}

function proposalSearchCode(db, payload) {
  return payload.controlCode || formatControlCode(nextControlSequence(db, validYear(new Date().toISOString())), validYear(new Date().toISOString()));
}

function buildCounterpartsText(counterparts) {
  if (!counterparts.length) return "- A definir";
  return counterparts.map(item => `- ${item.title}: ${item.description}`).join("\n");
}

function buildProposalReplacements(db, payload) {
  const company = db.companies.find(item => item.id === payload.companyId);
  const event = db.events.find(item => item.id === payload.eventId);
  const owner = db.users.find(item => item.id === payload.ownerId);
  const counterparts = db.counterparts.filter(item => (payload.counterpartIds || []).includes(item.id));
  const recipientName = payload.recipientName || company?.contactPerson || owner?.name || "";
  return {
    empresa: company?.name || "",
    endereco: company?.address || "",
    evento: event?.name || "",
    data: formatLongDate(payload.createdAt || payload.updatedAt || new Date().toISOString()),
    data_evento: formatDate(event?.date),
    local: event?.location || "",
    valor: payload.value || "",
    responsavel: recipientName,
    responsavel_interno: owner?.name || "",
    contrapartidas: buildCounterpartsText(counterparts),
    conteudo: payload.content || "",
    codigo: proposalSearchCode(db, payload)
  };
}

function fillTemplate(db, payload) {
  const template = db.templates.find(item => item.id === payload.templateId);
  const replacements = buildProposalReplacements(db, payload);

  let content = template?.content || "";
  Object.entries(replacements).forEach(([key, value]) => {
    content = content.replaceAll(`{{${key}}}`, value);
  });
  return content;
}

function escapeXml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&apos;");
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function xmlTextWithBreaks(value) {
  return escapeXml(value).split(/\r?\n/).join("</w:t><w:br/><w:t>");
}

function placeholderXmlPattern(variable) {
  const placeholder = `{{${variable}}}`;
  return new RegExp(placeholder.split("").map(char => `${escapeRegex(escapeXml(char))}(?:<[^>]+>)*`).join(""), "g");
}

function replacePlaceholdersInXml(xml, replacements) {
  let nextXml = xml;
  let changed = false;
  Object.entries(replacements).forEach(([key, value]) => {
    const direct = new RegExp(escapeRegex(escapeXml(`{{${key}}}`)), "g");
    nextXml = nextXml.replace(direct, () => {
      changed = true;
      return xmlTextWithBreaks(value);
    });
  });
  return { xml: nextXml, changed };
}

function textToWordRuns(text) {
  const parts = String(text ?? "").split(/(\t|\r?\n)/);
  return parts.map(part => {
    if (part === "\t") return "<w:tab/>";
    if (part === "\n" || part === "\r\n") return "<w:br/>";
    return `<w:t xml:space="preserve">${escapeXml(part)}</w:t>`;
  }).join("");
}

function paragraphXml(text) {
  return `<w:p><w:r>${textToWordRuns(text)}</w:r></w:p>`;
}

function paragraphText(paragraph) {
  return (paragraph.match(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g) || [])
    .map(item => item.replace(/<[^>]+>/g, ""))
    .join("")
    .trim();
}

function replaceParagraphText(paragraph, text) {
  let consumed = false;
  let nextParagraph = paragraph.replace(/<w:r\b[^>]*>[\s\S]*?<\/w:r>/g, run => {
    if (!/<w:t\b|<w:tab\/>|<w:br\/>/.test(run)) return run;
    const rPrMatch = run.match(/<w:rPr[\s\S]*?<\/w:rPr>/);
    if (!consumed) {
      consumed = true;
      return run.replace(/(<w:r\b[^>]*>)[\s\S]*(<\/w:r>)/, `$1${rPrMatch ? rPrMatch[0] : ""}${textToWordRuns(text)}$2`);
    }
    return run.replace(/(<w:r\b[^>]*>)[\s\S]*(<\/w:r>)/, `$1${rPrMatch ? rPrMatch[0] : ""}<w:t></w:t>$2`);
  });

  if (!consumed) {
    nextParagraph = nextParagraph.replace("</w:p>", `<w:r>${textToWordRuns(text)}</w:r></w:p>`);
  }
  return nextParagraph;
}

function forceLeftAlignment(paragraph) {
  if (/<w:pPr[\s\S]*?<\/w:pPr>/.test(paragraph)) {
    return paragraph.replace(/<w:pPr[\s\S]*?<\/w:pPr>/, pPr => {
      const withoutJustification = pPr.replace(/<w:jc\b[^>]*\/>/g, "");
      return withoutJustification.replace("</w:pPr>", "<w:jc w:val=\"left\"/></w:pPr>");
    });
  }
  return paragraph.replace(/(<w:p\b[^>]*>)/, "$1<w:pPr><w:jc w:val=\"left\"/></w:pPr>");
}

function replaceParagraphBlock(paragraph, text) {
  const lines = String(text ?? "")
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

  if (lines.length <= 1) {
    const shouldForceLeft = /^[-•*]\s/.test(String(text || "").trim());
    return replaceParagraphText(shouldForceLeft ? forceLeftAlignment(paragraph) : paragraph, text);
  }

  const baseParagraph = forceLeftAlignment(paragraph);
  return lines.map(line => replaceParagraphText(baseParagraph, line)).join("");
}

function normalizeProposalContentForDocx(content, replacements) {
  return String(content || "")
    .split(/\n{2,}/)
    .map(block => {
      const text = block.trim();
      if (/^S[aã]o Paulo,/i.test(text)) return `S\u00e3o Paulo, ${replacements.data}.`;
      if (/^At\.\s*S/i.test(text)) return `At. Sr(a). ${replacements.responsavel}`;
      if (/^Prezad[ao]/i.test(text)) return `Prezado(a) ${replacements.responsavel},`;
      if (/^Andr[eé]\s+Maciel/i.test(text) && /Julia/i.test(text)) return "Andr\u00e9 Maciel\t\t\t\tJulia Araujo";
      if (/^CEO/i.test(text) && /(Analista|Assistente)/i.test(text)) return "CEO\t\t\t\tAnalista de Rela\u00e7\u00f5es P\u00fablicas";
      return text;
    })
    .join("\n\n");
}

function buildDocumentXmlByFillingParagraphs(documentXml, replacements) {
  const bodyMatch = documentXml.match(/<w:body>([\s\S]*)<\/w:body>/);
  if (!bodyMatch) return null;

  const lines = normalizeProposalContentForDocx(replacements.conteudo, replacements)
    .split(/\n{2,}/)
    .map(block => block.trim())
    .filter(Boolean);
  if (!lines.length) return null;

  let lineIndex = 0;
  const nextXml = documentXml.replace(/<w:p[\s\S]*?<\/w:p>/g, paragraph => {
    if (paragraph.includes("<w:drawing")) return paragraph;
    if (!paragraphText(paragraph)) return paragraph;
    const nextText = lines[lineIndex] || "";
    lineIndex += 1;
    return replaceParagraphBlock(paragraph, nextText);
  });

  return nextXml;
}

function replaceFooterSearchCode(xml, code) {
  const textNodeRegex = /<w:t\b([^>]*)>([\s\S]*?)<\/w:t>/g;
  const nodes = [];
  let visible = "";
  let match;

  while ((match = textNodeRegex.exec(xml))) {
    const start = visible.length;
    const decoded = match[2]
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, "\"")
      .replace(/&apos;/g, "'");
    visible += decoded;
    nodes.push({
      start,
      end: visible.length,
      full: match[0],
      attrs: match[1],
      text: decoded
    });
  }

  const codeMatch = visible.match(/0+\s*X\s*C\s*\d{2}|\d{3}\s*C\s*\d{2}|C\s*\d{3}\s*\/\s*\d{4}/i);
  if (!codeMatch || typeof codeMatch.index !== "number") return xml;

  const start = codeMatch.index;
  const end = start + codeMatch[0].length;
  let consumed = false;
  const replacementByIndex = new Map();

  nodes.forEach((node, index) => {
    if (node.end <= start || node.start >= end) return;
    if (!consumed) {
      consumed = true;
      const attrs = node.attrs.replace(/\s+xml:space="[^"]*"/, "");
      replacementByIndex.set(index, `<w:t${attrs} xml:space="preserve">${escapeXml(code)}</w:t>`);
    } else {
      const attrs = node.attrs.replace(/\s+xml:space="[^"]*"/, "");
      replacementByIndex.set(index, `<w:t${attrs}></w:t>`);
    }
  });

  let index = 0;
  return xml.replace(textNodeRegex, full => {
    const replacement = replacementByIndex.get(index);
    index += 1;
    return replacement || full;
  });
}

function buildDocumentXmlFromContent(documentXml, content) {
  const bodyMatch = documentXml.match(/<w:body>([\s\S]*)<\/w:body>/);
  if (!bodyMatch) return documentXml;

  const body = bodyMatch[1];
  const sectPrMatch = body.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/);
  const sectPr = sectPrMatch ? sectPrMatch[0] : "";
  const drawingParagraphs = (body.match(/<w:p[\s\S]*?<\/w:p>/g) || [])
    .filter(paragraph => paragraph.includes("<w:drawing"));
  const textBlocks = String(content || "")
    .split(/\n{2,}/)
    .map(block => block.trim())
    .filter(Boolean);

  const signatureIndex = textBlocks.findIndex(block => /Andre|Andr[eé]|Julia|CEO|Analista|Assistente/i.test(block));
  const paragraphs = textBlocks.map(paragraphXml);
  const insertAt = signatureIndex >= 0 ? signatureIndex : paragraphs.length;
  paragraphs.splice(insertAt, 0, ...drawingParagraphs);

  const nextBody = `${paragraphs.join("")}${sectPr}`;
  return documentXml.replace(/<w:body>[\s\S]*<\/w:body>/, `<w:body>${nextBody}</w:body>`);
}

async function generateFromImportedTemplate(template, replacements) {
  if (!template.importedFilePath || !fs.existsSync(template.importedFilePath)) return null;
  const buffer = fs.readFileSync(template.importedFilePath);
  const zip = await JSZip.loadAsync(buffer);
  const xmlFiles = Object.keys(zip.files).filter(name => name.startsWith("word/") && name.endsWith(".xml"));
  let replacedAnyPlaceholder = false;

  await Promise.all(xmlFiles.map(async fileName => {
    const file = zip.file(fileName);
    if (!file) return;
    const xml = await file.async("string");
    let nextXml = xml;
    if (/^word\/footer\d*\.xml$/.test(fileName)) {
      nextXml = replaceFooterSearchCode(nextXml, replacements.codigo);
    }
    const replaced = replacePlaceholdersInXml(nextXml, replacements);
    if (replaced.changed) replacedAnyPlaceholder = true;
    zip.file(fileName, replaced.xml);
  }));

  if (!replacedAnyPlaceholder) {
    const documentFile = zip.file("word/document.xml");
    if (documentFile) {
      const documentXml = await documentFile.async("string");
      zip.file("word/document.xml", buildDocumentXmlByFillingParagraphs(documentXml, replacements) || buildDocumentXmlFromContent(documentXml, normalizeProposalContentForDocx(replacements.conteudo, replacements)));
    }
  }

  return zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 }
  });
}

function addVersion(db, proposalId, reason, user = null) {
  const proposal = db.proposals.find(item => item.id === proposalId);
  if (!proposal) return;
  db.proposalVersions.push({
    id: randomUUID(),
    proposalId,
    controlCode: proposal.controlCode || "",
    reason,
    status: proposal.status,
    content: proposal.content,
    changedById: user?.id || "",
    changedByName: user?.name || "Sistema",
    createdAt: nowStamp()
  });
}

function counterpartSummary(db, ids = []) {
  const names = ids
    .map(id => db.counterparts.find(item => item.id === id)?.title)
    .filter(Boolean);
  return names.length ? names.join("; ") : "Nenhuma";
}

function sameIdList(left = [], right = []) {
  const a = [...left].sort().join("|");
  const b = [...right].sort().join("|");
  return a === b;
}

function proposalSnapshot(db, proposal) {
  return {
    proposalId: proposal.id,
    controlCode: proposal.controlCode || "",
    proposalTitle: proposal.title || "Proposta sem título",
    companyId: proposal.companyId || "",
    companyName: db.companies.find(item => item.id === proposal.companyId)?.name || "Sem empresa",
    eventId: proposal.eventId || "",
    eventName: db.events.find(item => item.id === proposal.eventId)?.name || "Sem evento"
  };
}

function addProposalChangeLog(db, previous, current, user, action = "Atualização") {
  if (!current) return;
  const changes = [];

  if (!previous) {
    changes.push({ field: "created", label: "Proposta", from: "", to: "Criada" });
    changes.push({ field: "controlCode", label: "Código", from: "", to: current.controlCode || "Pendente" });
  } else if (action === "Exclusão") {
    changes.push({ field: "deleted", label: "Proposta", from: previous.title || "", to: "Excluída" });
  } else {
    if (normalizeText(previous.controlCode) !== normalizeText(current.controlCode)) {
      changes.push({ field: "controlCode", label: "Código", from: previous.controlCode || "Pendente", to: current.controlCode || "Pendente" });
    }
    if (normalizeText(previous.value) !== normalizeText(current.value)) {
      changes.push({ field: "value", label: "Valor", from: previous.value || "Sem valor", to: current.value || "Sem valor" });
    }
    if (!sameIdList(previous.counterpartIds || [], current.counterpartIds || [])) {
      changes.push({
        field: "counterpartIds",
        label: "Contrapartidas",
        from: counterpartSummary(db, previous.counterpartIds || []),
        to: counterpartSummary(db, current.counterpartIds || [])
      });
    }
  }

  if (!changes.length) return;

  db.proposalChangeLogs.push({
    id: randomUUID(),
    ...proposalSnapshot(db, current),
    action,
    changedById: user?.id || "",
    changedByName: user?.name || "Sistema",
    changes,
    createdAt: nowStamp()
  });
}

function addProposalNote(db, proposalId, content, user) {
  const proposal = db.proposals.find(item => item.id === proposalId);
  const text = normalizeText(content);
  if (!proposal || !text) return null;

  const note = {
    id: randomUUID(),
    proposalId,
    content: text,
    createdById: user?.id || "",
    createdByName: user?.name || "Sistema",
    createdAt: nowStamp()
  };

  db.proposalNotes.push(note);
  db.proposalChangeLogs.push({
    id: randomUUID(),
    ...proposalSnapshot(db, proposal),
    action: "Observação",
    changedById: user?.id || "",
    changedByName: user?.name || "Sistema",
    changes: [{ field: "note", label: "Observação", from: "", to: text }],
    createdAt: note.createdAt
  });

  return note;
}

function listPayload(db) {
  return {
    users: db.users.map(publicUser),
    companies: db.companies,
    events: db.events,
    templates: db.templates,
    counterparts: db.counterparts,
    proposals: db.proposals,
    proposalVersions: db.proposalVersions,
    proposalChangeLogs: db.proposalChangeLogs || [],
    proposalNotes: db.proposalNotes || []
  };
}

async function importDocx(body) {
  const fileName = normalizeText(body.fileName || "modelo.docx").replace(/[\\/:*?"<>|]/g, "-");
  const base64 = String(body.base64 || "");
  const buffer = Buffer.from(base64, "base64");
  const id = randomUUID();
  const storedName = `${id}-${fileName}`;
  const storedPath = path.join(UPLOAD_DIR, storedName);
  fs.writeFileSync(storedPath, buffer);

  const zip = await JSZip.loadAsync(buffer);
  const documentXml = await zip.file("word/document.xml")?.async("string");
  if (!documentXml) {
    throw new Error("Nao foi possivel ler word/document.xml do arquivo.");
  }

  const paragraphs = documentXml
    .split(/<\/w:p>/)
    .map(paragraph => paragraph
      .replace(/<w:tab\/>/g, "\t")
      .replace(/<w:br\/>/g, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, "\"")
      .trim())
    .filter(Boolean);

  return {
    fileName,
    storedPath,
    content: paragraphs.join("\n\n")
  };
}

async function extractDocxParagraphs(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const documentXml = await zip.file("word/document.xml")?.async("string");
  if (!documentXml) throw new Error("Nao foi possivel ler word/document.xml do arquivo.");
  return documentXml
    .split(/<\/w:p>/)
    .map(paragraph => paragraph
      .replace(/<w:tab\/>/g, "\t")
      .replace(/<w:br\/>/g, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, "\"")
      .replace(/\s+/g, " ")
      .trim())
    .filter(Boolean);
}

function parseMoney(value) {
  const match = String(value || "").match(/R\$\s*[\d.,]+/i);
  return match ? match[0].replace(/\s+/g, " ").trim() : "";
}

function stripMoney(value) {
  return String(value || "").replace(/[-–—]?\s*R\$\s*[\d.,]+/i, "").trim();
}

function isMoneyLine(value) {
  return /^R\$\s*[\d.,]+$/i.test(String(value || "").trim());
}

function isBulletLine(value) {
  return /^[•\-*]\s*/.test(String(value || "").trim());
}

function cleanBullet(value) {
  return String(value || "").replace(/^[•\-*]\s*/, "").trim();
}

function isSectionHeading(value, nextValue) {
  const text = String(value || "").trim();
  if (!text || parseMoney(text) || isBulletLine(text)) return false;
  if (/^Patroc[ií]nios?/i.test(text)) return true;
  if (/^(COPA SAESP Experience|Destaque sua marca|Materiais dos|Atividades sociais)/i.test(text) && !isMoneyLine(nextValue)) return true;
  if (/^Workshops$/i.test(text)) return true;
  return false;
}

function parseCounterpartItems(paragraphs, year, eventId, sourceFileName) {
  const items = [];
  let section = "Geral";
  let current = null;

  function flush() {
    if (!current || !current.title || !current.estimatedValue) return;
    items.push({
      title: current.title,
      category: current.category || section,
      description: current.description.length ? current.description.join("\n") : current.title,
      estimatedValue: current.estimatedValue,
      year,
      eventId,
      sourceFileName,
      active: true
    });
  }

  for (let index = 0; index < paragraphs.length; index += 1) {
    const line = paragraphs[index];
    const next = paragraphs[index + 1] || "";
    if (/^\d+\s*Patroc[ií]nios/i.test(line)) {
      section = line.replace(/^\d+\s*/, "").trim();
      continue;
    }
    if (isSectionHeading(line, next)) {
      flush();
      current = null;
      section = line;
      continue;
    }

    const inlineValue = parseMoney(line);
    if (inlineValue && !isMoneyLine(line)) {
      flush();
      current = {
        title: stripMoney(line),
        category: section,
        estimatedValue: inlineValue,
        description: []
      };
      continue;
    }

    if (!parseMoney(line) && isMoneyLine(next)) {
      flush();
      current = {
        title: line,
        category: section,
        estimatedValue: parseMoney(next),
        description: []
      };
      index += 1;
      continue;
    }

    if (current && !isMoneyLine(line)) {
      current.description.push(cleanBullet(line));
    }
  }
  flush();

  const seen = new Set();
  return items.filter(item => {
    const key = `${item.year}|${item.eventId}|${item.category}|${item.title}|${item.estimatedValue}`.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function importCounterpartsFromDocx(db, body) {
  const fileName = normalizeText(body.fileName || "contrapartidas.docx").replace(/[\\/:*?"<>|]/g, "-");
  const year = normalizeText(body.year || new Date().getFullYear());
  const eventId = normalizeText(body.eventId || "");
  const buffer = Buffer.from(String(body.base64 || ""), "base64");
  const paragraphs = await extractDocxParagraphs(buffer);
  const parsed = parseCounterpartItems(paragraphs, year, eventId, fileName);
  const now = nowStamp();
  const existing = new Set(db.counterparts.map(item => `${item.year}|${item.eventId || ""}|${item.category}|${item.title}|${item.estimatedValue}`.toLowerCase()));
  const created = [];

  parsed.forEach(item => {
    const key = `${item.year}|${item.eventId || ""}|${item.category}|${item.title}|${item.estimatedValue}`.toLowerCase();
    if (existing.has(key)) return;
    const counterpart = {
      id: randomUUID(),
      ...item,
      createdAt: now,
      updatedAt: now
    };
    db.counterparts.push(counterpart);
    existing.add(key);
    created.push(counterpart);
  });

  return { fileName, year, eventId, parsedCount: parsed.length, createdCount: created.length, created };
}

function parseDocParagraphs(content) {
  return String(content || "")
    .split(/\n{2,}/)
    .map(block => block.trim())
    .filter(Boolean)
    .map((block, index) => {
      const lines = block.split("\n").map(line => line.trim()).filter(Boolean);
      if (index === 0 && lines.length === 1) {
        return new Paragraph({
          text: lines[0],
          heading: HeadingLevel.HEADING_1,
          spacing: { after: 240 }
        });
      }
      return new Paragraph({
        children: lines.map((line, lineIndex) => new TextRun({ text: `${lineIndex > 0 ? "\n" : ""}${line}` })),
        spacing: { after: 180 }
      });
    });
}

async function generateDocx(db, proposalId) {
  const proposal = db.proposals.find(item => item.id === proposalId);
  if (!proposal) return null;
  const company = db.companies.find(item => item.id === proposal.companyId);
  const event = db.events.find(item => item.id === proposal.eventId);
  const template = db.templates.find(item => item.id === proposal.templateId);
  const replacements = buildProposalReplacements(db, proposal);
  const importedDocx = template ? await generateFromImportedTemplate(template, replacements) : null;
  if (importedDocx) return importedDocx;

  const doc = new Document({
    sections: [{
      properties: {},
      headers: {},
      footers: {},
      children: [
        new Paragraph({
          children: [
            new TextRun({ text: "Proposta Comercial", bold: true, size: 32 }),
            new TextRun({ text: "\nSociedade - Plataforma Interna", size: 18 })
          ],
          alignment: AlignmentType.CENTER,
          spacing: { after: 320 }
        }),
        new Paragraph({
          children: [
            new TextRun({ text: `Empresa: ${company?.name || "Nao informada"}`, bold: true }),
            new TextRun({ text: `\nCódigo: ${replacements.codigo}` }),
            new TextRun({ text: `\nEvento: ${event?.name || "Nao informado"}` }),
            new TextRun({ text: `\nStatus: ${proposal.status}` })
          ],
          spacing: { after: 260 }
        }),
        ...parseDocParagraphs(proposal.content),
        new Paragraph({
          children: [new TextRun({ text: `Gerado em ${new Date().toLocaleDateString("pt-BR")}`, italics: true, size: 18 })],
          spacing: { before: 360 }
        })
      ]
    }]
  });

  return Packer.toBuffer(doc);
}

function serveStatic(req, res) {
  const requestUrl = new URL(req.url, `http://${req.headers.host}`);
  let filePath = path.normalize(path.join(PUBLIC_DIR, requestUrl.pathname));
  if (!filePath.startsWith(PUBLIC_DIR)) return notFound(res);

  if (requestUrl.pathname === "/" || !path.extname(filePath)) {
    filePath = path.join(PUBLIC_DIR, "index.html");
  }

  if (!fs.existsSync(filePath)) {
    filePath = path.join(PUBLIC_DIR, "index.html");
  }

  const ext = path.extname(filePath);
  res.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
}

async function handleApi(req, res) {
  const db = readDb();
  const url = new URL(req.url, `http://${req.headers.host}`);
  const segments = url.pathname.split("/").filter(Boolean);

  try {
    if (url.pathname === "/api/login" && req.method === "POST") {
      const body = await parseBody(req);
      const user = db.users.find(item => item.email === String(body.email || "").toLowerCase() && item.password === body.password);
      if (!user) return send(res, 401, { error: "Email ou senha invalidos." });
      return send(res, 200, { user: publicUser(user) });
    }

    const user = getUser(req, db);
    if (!user) return send(res, 401, { error: "Login necessario." });

    if (url.pathname === "/api/bootstrap" && req.method === "GET") {
      return send(res, 200, { ...listPayload(db), currentUser: publicUser(user) });
    }

    if (url.pathname === "/api/templates/import-docx" && req.method === "POST") {
      if (!canWrite(user)) return forbidden(res);
      const body = await parseBody(req);
      const imported = await importDocx(body);
      return send(res, 200, imported);
    }

    if (url.pathname === "/api/counterparts/import-docx" && req.method === "POST") {
      if (!canWrite(user)) return forbidden(res);
      const body = await parseBody(req);
      const imported = await importCounterpartsFromDocx(db, body);
      writeDb(db);
      return send(res, 200, imported);
    }

    if (segments[0] === "api" && segments[1] === "proposals" && segments[3] === "generate-docx" && req.method === "POST") {
      if (!canWrite(user)) return forbidden(res);
      const proposal = db.proposals.find(item => item.id === segments[2]);
      ensureProposalControlCode(db, proposal);
      const buffer = await generateDocx(db, segments[2]);
      if (!buffer) return notFound(res);
      addVersion(db, segments[2], "Exportação DOCX", user);
      writeDb(db);
      return send(res, 200, buffer, {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="proposta-${segments[2]}.docx"`
      });
    }

    if (segments[0] === "api" && segments[1] === "proposals" && segments[3] === "notes" && req.method === "POST") {
      if (!canWrite(user)) return forbidden(res);
      const body = await parseBody(req);
      const note = addProposalNote(db, segments[2], body.content, user);
      if (!note) return send(res, 400, { error: "Informe uma observação para salvar." });
      writeDb(db);
      return send(res, 201, note);
    }

    if (segments[0] !== "api") return notFound(res);
    const resource = segments[1];
    const collection = collectionName(resource);
    if (!collection) return notFound(res);

    if (resource === "users" && !canAdmin(user)) {
      if (req.method !== "GET") return forbidden(res);
    }

    if (req.method === "GET") {
      return send(res, 200, db[collection].map(item => resource === "users" ? publicUser(item) : item));
    }

    if (!canWrite(user)) return forbidden(res);

    if (resource === "users" && !canAdmin(user)) return forbidden(res);

    if (req.method === "POST") {
      const body = await parseBody(req);
      const payload = sanitizeEntity(resource, body);
      const item = { id: randomUUID(), ...payload, createdAt: nowStamp(), updatedAt: nowStamp() };
      db[collection].push(item);
      if (resource === "proposals") {
        ensureProposalControlCode(db, item);
        if (!item.content) item.content = fillTemplate(db, item);
        addProposalChangeLog(db, null, item, user, "Criação");
        if (item.status === "Final") addVersion(db, item.id, "Criação finalizada", user);
      }
      writeDb(db);
      return send(res, 201, resource === "users" ? publicUser(item) : item);
    }

    if (req.method === "PUT" && segments[2]) {
      const body = await parseBody(req);
      const index = db[collection].findIndex(item => item.id === segments[2]);
      if (index === -1) return notFound(res);
      const previous = db[collection][index];
      const payload = sanitizeEntity(resource, body);
      if (resource === "proposals" && body.regenerateContent) payload.content = fillTemplate(db, { ...previous, ...payload });
      const item = { ...previous, ...payload, id: previous.id, createdAt: previous.createdAt, updatedAt: nowStamp() };
      db[collection][index] = item;
      if (resource === "proposals") {
        addProposalChangeLog(db, previous, item, user, "Atualização");
        if (previous.status !== "Final" && item.status === "Final") addVersion(db, item.id, "Marcada como Final", user);
      }
      writeDb(db);
      return send(res, 200, resource === "users" ? publicUser(item) : item);
    }

    if (req.method === "DELETE" && segments[2]) {
      const index = db[collection].findIndex(item => item.id === segments[2]);
      if (index === -1) return notFound(res);
      const [deleted] = db[collection].splice(index, 1);
      if (resource === "proposals") {
        addProposalChangeLog(db, deleted, deleted, user, "Exclusão");
        db.proposalVersions = db.proposalVersions.filter(item => item.proposalId !== segments[2]);
      }
      writeDb(db);
      return send(res, 200, { deleted: resource === "users" ? publicUser(deleted) : deleted });
    }

    return notFound(res);
  } catch (error) {
    console.error(error);
    return send(res, 500, { error: error.message || "Erro interno." });
  }
}

ensureStorage();

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/api/")) {
    handleApi(req, res);
  } else {
    serveStatic(req, res);
  }
});

server.listen(PORT, () => {
  console.log(`Plataforma de propostas rodando em http://localhost:${PORT}`);
});
