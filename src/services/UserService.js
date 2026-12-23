import axios from "axios";
import BaseService from "./BaseService";
import Auth from "../modules/Auth";

class UserService extends BaseService {
  // Login unificado para Administradores y Jugadores
  static login(user) {
    return axios.post(BaseService.getURL("users/login"), {
      email: user.email,
      password: user.password,
    });
  }

  // Registro de usuarios. Con token admin el backend acepta role.
  static createUser(params) {
    const token = Auth.getToken();
    const url = BaseService.getURL("users");
    if (token) {
      return axios.post(url, { user: params }, { headers: { Authorization: `bearer ${token}` } });
    }
    return axios.post(url, { user: params });
  }

  // Google Login unificado
  static googleLogin(params) {
    return axios.post(BaseService.getURL("users/google_login"), params);
  }

  // Estadísticas del usuario
  static getUserStats() {
    const headers = this.getHeaders();
    return axios.get(BaseService.getURL("users/me/stats"), headers);
  }

  // Logros unificados
  static getAchievements(userId) {
    const headers = this.getHeaders();
    return axios.get(BaseService.getURL(`users/${userId}/achievements`), headers);
  }

  // V2: Buscar usuarios para mensajería directa
  static searchUsers(query) {
    const headers = this.getHeaders();
    headers.params = { q: query };
    return axios.get(BaseService.getURL("v2/users/search"), headers);
  }

  // V2: Obtener perfil público
  static getPublicProfile(userId) {
    const headers = this.getHeaders();
    return axios.get(BaseService.getURL(`v2/users/${userId}/public-profile`), headers);
  }

  // Contribuciones del usuario (casos clínicos que ha creado)
  static getContributions() {
    const headers = this.getHeaders();
    return axios.get(BaseService.getURL("users/me/contributions"), headers);
  }

  // Admin: Listar usuarios (nueva API paginada; la vieja devuelve array plano)
  static getUsers(params = {}) {
    const headers = this.getHeaders();
    headers.params = params;
    return axios.get(BaseService.getURL("users"), headers);
  }

  // Actualizar usuario/preferencias (PATCH /users/:id)
  static updateUser(id, params) {
    const headers = this.getHeaders();
    return axios.patch(BaseService.getURL(`users/${id}`), { user: params }, headers);
  }

  // Perfil propio: datos actuales, incluido username/cooldown (GET /users/:id)
  static getUser(id) {
    const headers = this.getHeaders();
    return axios.get(BaseService.getURL(`users/${id}`), headers);
  }

  // Cambiar contraseña propia: POST /users/me/password (params top-level)
  static changePassword({ current_password, password, password_confirmation }) {
    const headers = this.getHeaders();
    return axios.post(
      BaseService.getURL("users/me/password"),
      { current_password, password, password_confirmation },
      headers
    );
  }

  // Cambiar username propio: PATCH /users/me/username (body top-level)
  static changeUsername(username) {
    const headers = this.getHeaders();
    return axios.patch(BaseService.getURL("users/me/username"), { username }, headers);
  }

  // Admin: Eliminar usuario
  static deleteUser(id) {
    const headers = this.getHeaders();
    return axios.delete(BaseService.getURL(`users/${id}`), headers);
  }

  // Admin V2: Estadísticas globales
  static getAdminStats() {
    const headers = this.getHeaders();
    return axios.get(BaseService.getURL("v2/admin/stats"), headers);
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
