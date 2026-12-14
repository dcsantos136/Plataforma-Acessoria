const FIT_EPOCH_SECONDS = 631065600;
const MAX_FILE_BYTES = 12 * 1024 * 1024;
const INVALID_ACTIVITY = "Escolha um arquivo FIT ou TCX válido com uma única atividade gravada.";
export const workoutFileZone = "America/Sao_Paulo";
export const workoutFileSportLabels = {
  running: "Corrida", cycling: "Ciclismo", swimming: "Natação", walking: "Caminhada", other: "Outra atividade",
};

export function fitCrc(bytes) {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xa001 : 0);
  }
  return crc;
}

function readFit(buffer, collector) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let cursor = view.getUint8(0);
  const end = cursor + view.getUint32(4, true);
  if (![12, 14].includes(cursor) || String.fromCharCode(...bytes.subarray(8, 12)) !== ".FIT" ||
      end + 2 !== bytes.length || fitCrc(bytes) !== 0 ||
      (cursor === 14 && view.getUint16(12, true) !== 0 && fitCrc(bytes.subarray(0, 14)) !== 0)) {
    throw new Error(INVALID_ACTIVITY);
  }

  const definitions = new Map();
  let session;
  const readByte = () => {
    if (cursor >= end) throw new Error(INVALID_ACTIVITY);
    return view.getUint8(cursor++);
  };
  function readFields() {
    const count = readByte();
    return Array.from({ length: count }, () => {
      const number = readByte();
      const size = readByte();
      const type = readByte();
      return { number, size, type };
    });
  }

  while (cursor < end) {
    const header = readByte();
    const compressed = (header & 0x80) !== 0;
    const local = compressed ? (header >> 5) & 3 : header & 15;
    if (!compressed && (header & 0x40)) {
      readByte();
      const architecture = readByte();
      if (architecture > 1 || cursor + 2 > end) throw new Error(INVALID_ACTIVITY);
      const little = architecture === 0;
      const message = view.getUint16(cursor, little);
      cursor += 2;
      const fields = readFields();
      const developerSize = (header & 0x20) ? readFields().reduce((sum, field) => sum + field.size, 0) : 0;
      definitions.set(local, { message, little, fields, developerSize });
      continue;
    }
    const definition = definitions.get(local);
    if (!definition) throw new Error(INVALID_ACTIVITY);
    collector?.message(view,cursor,definition,header);
    const summary = {};
    for (const { number, size } of definition.fields) {
      if (compressed && number === 253) continue; // Timestamp is encoded in the message header.
      if (cursor + size > end) throw new Error(INVALID_ACTIVITY);
      if (definition.message === 18) {
        if (size === 4 && [2, 8, 9].includes(number)) {
          const value = view.getUint32(cursor, definition.little);
          if (value !== 0xffffffff) summary[number] = value;
        }
        if (number === 5 && size === 1) summary[number] = view.getUint8(cursor);
      }
      cursor += size;
    }
    cursor += definition.developerSize;
    if (cursor > end) throw new Error(INVALID_ACTIVITY);
    if (definition.message === 18) {
      if (session) throw new Error(INVALID_ACTIVITY);
      session = summary;
    }
  }
  if (!session || !Number.isFinite(session[2]) || !Number.isFinite(session[8])) throw new Error(INVALID_ACTIVITY);
  return {
    startedAt: new Date((session[2] + FIT_EPOCH_SECONDS) * 1000).toISOString(),
    sport: ({ 1: "running", 2: "cycling", 5: "swimming", 11: "walking" })[session[5]] || "other",
    durationSeconds: session[8] / 1000,
    distanceMeters: session[9] === undefined ? null : session[9] / 100,
  };
}

function readTcx(xml) {
  if (/<!DOCTYPE/i.test(xml)) throw new Error(INVALID_ACTIVITY);
  const document = new DOMParser().parseFromString(xml, "application/xml");
  const ns = "http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2";
  const root = document.documentElement;
  const children = (element, name) => Array.from(element.children)
    .filter(child => child.localName === name && child.namespaceURI === ns);
  if (root.localName !== "TrainingCenterDatabase" || root.namespaceURI !== ns ||
      document.getElementsByTagNameNS("*", "parsererror").length) throw new Error(INVALID_ACTIVITY);
  const activities = children(root, "Activities").flatMap(group => children(group, "Activity"));
  if (activities.length !== 1) throw new Error(INVALID_ACTIVITY);

  const activity = activities[0];
  const laps = children(activity, "Lap");
  const id = children(activity, "Id")[0]?.textContent.trim();
  if (!laps.length || !id || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(id) ||
      !Number.isFinite(Date.parse(id))) throw new Error(INVALID_ACTIVITY);
  const totals = (field) => {
    let total = 0;
    for (const lap of laps) {
      const value = children(lap, field)[0]?.textContent.trim();
      if (!value || !/^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value)) return null;
      total += Number(value);
    }
    return total;
  };
  return {
    startedAt: new Date(id).toISOString(),
    sport: ({ Running: "running", Biking: "cycling", Swimming: "swimming", Walking: "walking" })[activity.getAttribute("Sport")] || "other",
    durationSeconds: totals("TotalTimeSeconds"),
    distanceMeters: totals("DistanceMeters"),
  };
}

export async function readWorkoutFile(file, collector) {
  const extension = file.name.split(".").at(-1).toLowerCase();
  if (!["fit", "tcx"].includes(extension) || !file.size) throw new Error(INVALID_ACTIVITY);
  if (file.size > MAX_FILE_BYTES) throw new Error("Escolha um arquivo de até 12 MB.");

  const buffer = await file.arrayBuffer();
  let activity;
  try {
    const text = extension === "tcx" ? new TextDecoder("utf-8", { fatal:true }).decode(buffer) : null;
    activity = extension === "fit" ? readFit(buffer, collector) : readTcx(text);
  } catch {
    throw new Error(INVALID_ACTIVITY);
  }
  if (!(activity.durationSeconds > 0 && activity.durationSeconds <= 86400) ||
      (activity.distanceMeters !== null && !(activity.distanceMeters >= 0 && activity.distanceMeters <= 1e6))) {
    throw new Error(INVALID_ACTIVITY);
  }
  if (Date.parse(activity.startedAt) > Date.now()) throw new Error("O arquivo informa uma atividade no futuro. Confira a data no relógio.");
  return { ...activity, format: extension };
}
