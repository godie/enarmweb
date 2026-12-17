import axios from "axios";
import BaseService from "./BaseService";

class PasswordService extends BaseService {
  // Solicita el envio del correo de recuperacion.
  // Sin headers de auth: el usuario todavia no puede iniciar sesion.
  static requestReset(email) {
    return axios.post(BaseService.getURL("users/password/forgot"), { email });
  }

  // Comprueba si el token del link sigue siendo valido.
  // Usa POST por defecto y hace fallback a GET solo ante 404/405 durante el despliegue coordinado con enarmapi.
  static async validateToken(token) {
    const url = BaseService.getURL("users/password/reset/validate");
    try {
      return await axios.post(url, { token });
    } catch (err) {
      const status = err?.response?.status;
      if (status === 404 || status === 405) {
        return axios.get(url, { params: { token } });
      }
      throw err;
    }
  }

  // Aplica la nueva contrasena.
  static resetPassword(payload) {
    return axios.post(BaseService.getURL("users/password/reset"), payload);
  }
}

export default PasswordService;
