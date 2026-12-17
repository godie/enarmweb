import axios from "axios";
import BaseService from "./BaseService";

class PasswordService extends BaseService {
  // Solicita el envio del correo de recuperacion.
  // Sin headers de auth: el usuario todavia no puede iniciar sesion.
  static requestReset(email) {
    return axios.post(BaseService.getURL("users/password/forgot"), { email });
  }

  // Comprueba si el token del link sigue siendo valido mediante POST JSON (sin token en URL).
  static validateToken(token) {
    return axios.post(BaseService.getURL("users/password/reset/validate"), { token });
  }

  // Aplica la nueva contrasena.
  static resetPassword(payload) {
    return axios.post(BaseService.getURL("users/password/reset"), payload);
  }
}

export default PasswordService;
