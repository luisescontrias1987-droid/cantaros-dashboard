// Usuarios básicos del panel, definidos en el código (igual que el PIN
// 2026 de antes). NO es seguridad real: solo una guarda contra miradas
// accidentales en el dispositivo. Para cuentas por persona se usa
// Supabase Auth. La sesión vive en sessionStorage (por pestaña).
export const SESSION_KEY = 'cantaros-usuario';

// Llave vieja del PIN único: si existe sin usuario, se ignora y se pide
// login de nuevo.
export const LEGACY_SESSION_KEY = 'cantaros-pin-ok';

export const USERS = [
  {
    id: 'admin',
    name: 'Admin',
    subtitle: 'Luis Escontrias',
    role: 'admin',
    roleLabel: 'Administrador',
    pin: '2026',
  },
  {
    id: 'luis-medellin',
    name: 'Luis Medellín',
    subtitle: 'Dueño de la empresa',
    role: 'admin',
    roleLabel: 'Administrador · Dueño',
    pin: '2026',
  },
  {
    id: 'hostess',
    name: 'Hostess',
    subtitle: 'Solo reservaciones',
    role: 'hostess',
    roleLabel: 'Solo reservaciones',
    pin: null,
  },
];

// Vistas que cada rol puede abrir. Hostess solo ve Reservaciones.
export const ALLOWED_VIEWS = {
  admin: ['panel', 'vendedores', 'captura', 'horarios', 'inventario', 'cocina', 'documentos', 'reservaciones'],
  hostess: ['reservaciones'],
};

export const DEFAULT_VIEW = {
  admin: 'panel',
  hostess: 'reservaciones',
};

export function getUserById(id) {
  return USERS.find((u) => u.id === id) || null;
}

export function getSessionUser() {
  try {
    const id = sessionStorage.getItem(SESSION_KEY);
    return id ? getUserById(id) : null;
  } catch (e) {
    return null;
  }
}

export function saveSessionUser(id) {
  try {
    sessionStorage.setItem(SESSION_KEY, id);
  } catch (e) {
    // Sin almacenamiento: la sesión solo vive hasta recargar.
  }
}

export function clearSessionUser() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(LEGACY_SESSION_KEY);
  } catch (e) {
    // Sin almacenamiento: nada que limpiar.
  }
}
