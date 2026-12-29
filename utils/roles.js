/** Normaliza nombre de rol del backend (JEFE_DE_CORRALES, etc.). */
export function normalizeRolName(rol) {
  return String(rol || "")
    .trim()
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toUpperCase()
    .replace(/\s+/g, "_");
}

/** Staff del panel: ADMIN / COLABORADOR / SUPER_USUARIO (ids históricos 2/3/4). */
export function isStaffRolId(rolId) {
  const n = Number(rolId);
  return n === 2 || n === 3 || n === 4;
}

export function isJefeRolName(rolName) {
  const n = normalizeRolName(rolName);
  return n === "JEFE_DE_CORRALES" || n.includes("JEFE_DE_CORRAL");
}

export function isAdminCabanaRolName(rolName) {
  const n = normalizeRolName(rolName);
  return (
    n === "ADMINISTRADOR_DE_CABANA" ||
    n === "ADMIN_CABANA" ||
    n === "ADMINISTRADOR_CABANA"
  );
}

export function isAyudanteCabanaRolName(rolName) {
  const n = normalizeRolName(rolName);
  return n === "AYUDANTE_DE_CABANA" || n === "AYUDANTE_CABANA";
}

export function isCabaneroRolName(rolName) {
  return normalizeRolName(rolName) === "CABANERO";
}

export function isPersonalCabanaRolName(rolName) {
  return isAdminCabanaRolName(rolName) || isAyudanteCabanaRolName(rolName) || isCabaneroRolName(rolName);
}

/** Dueño o administrador de cabaña. El ayudante no ve la liquidación. */
export function puedeVerLiquidacion(rolName) {
  return isCabaneroRolName(rolName) || isAdminCabanaRolName(rolName);
}

export function rolePriority(rol) {
  const name = normalizeRolName(rol?.name ?? rol);
  if (name === "SUPER_USUARIO") return 4;
  if (name === "ADMIN") return 3;
  if (name === "COLABORADOR") return 2;
  if (isJefeRolName(name) || isPersonalCabanaRolName(name)) return 1.5;
  return 1; // CLIENTE / CABAÑERO / otros
}

export function canOpenAdminPanel({ rolId, rolName } = {}) {
  return (
    isStaffRolId(rolId) ||
    isJefeRolName(rolName) ||
    isPersonalCabanaRolName(rolName)
  );
}

export function etiquetaUsuario(u) {
  if (!u) return "—";
  return u.nombre?.trim() || u.username || `Usuario #${u.id}`;
}
