import BaseService from "./BaseService";
import Auth from "../modules/Auth";

class UserService extends BaseService {
  // Login unificado para Administradores y Jugadores
  static login(user) {
    return this.post(
      "users/login",
      {
        email: user.email,
        password: user.password,
      },
      { auth: false }
    );
  }

  // Registro de usuarios. Con token admin el backend acepta role.
  static createUser(params) {
    const token = Auth.getToken();
    return this.post(
      "users",
      { user: params },
      token ? { auth: false, headers: { Authorization: `bearer ${token}` } } : { auth: false }
    );
  }

  // Google Login unificado
  static googleLogin(params) {
    return this.post("users/google_login", params, { auth: false });
  }

  // Estadísticas del usuario
  static getUserStats() {
    return this.get("users/me/stats");
  }

  // Logros unificados
  static getAchievements(userId) {
    return this.get(`users/${userId}/achievements`);
  }

  // V2: Buscar usuarios para mensajería directa
  static searchUsers(query) {
    const headers = this.getHeaders();
    headers.params = { q: query };
    return axios.get(BaseService.getURL("v2/users/search"), headers);
  }

  // V2: Obtener perfil público
  static getPublicProfile(userId) {
    return this.get(`v2/users/${userId}/public-profile`);
  }

  // Contribuciones del usuario (casos clínicos que ha creado)
  static getContributions() {
    return this.get("users/me/contributions");
  }

  // Admin: Listar usuarios (nueva API paginada; la vieja devuelve array plano)
  static getUsers(params = {}) {
    return this.get("users", { params });
  }

  // Actualizar usuario/preferencias (PATCH /users/:id)
  static updateUser(id, params) {
    return this.patch(`users/${id}`, { user: params });
  }

  // Perfil propio: datos actuales, incluido username/cooldown (GET /users/:id)
  static getUser(id) {
    return this.get(`users/${id}`);
  }

  // Cambiar contraseña propia: POST /users/me/password (params top-level)
  static changePassword({ current_password, password, password_confirmation }) {
    return this.post("users/me/password", {
      current_password,
      password,
      password_confirmation,
    });
  }

  // Cambiar username propio: PATCH /users/me/username (body top-level)
  static changeUsername(username) {
    return this.patch("users/me/username", { username });
  }

  // Admin: Eliminar usuario
  static deleteUser(id) {
    return this.delete(`users/${id}`);
  }

  // Admin V2: Estadísticas globales
  static getAdminStats() {
    return this.get("v2/admin/stats");
  }

  // Aliases para compatibilidad durante la transición si es necesario
  static createPlayer(params) {
    return this.createUser(params);
  }

  static loginPlayer(params) {
    return this.login({ email: params.email, password: params.password });
  }
}

export default UserService;
