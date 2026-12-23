import BaseService from "./BaseService";

class PasswordService extends BaseService {
  // Solicita el envio del correo de recuperacion.
  // Sin headers de auth: el usuario todavia no puede iniciar sesion.
  static requestReset(email) {
    return this.post("users/password/forgot", { email }, { auth: false });
  }

  // Comprueba si el token del link sigue siendo valido mediante POST JSON (sin token en URL).
  static validateToken(token) {
    return this.post("users/password/reset/validate", { token }, { auth: false });
  }

  // Aplica la nueva contrasena.
  static resetPassword(payload) {
    return this.post("users/password/reset", payload, { auth: false });
  }
}

export default PasswordService;
