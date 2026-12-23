import BaseService from "./BaseService";

export default class MessageService extends BaseService {
  static getConversations() {
    return this.get("messages");
  }

  static getConversation(userId) {
    return this.get(`messages/${userId}`);
  }

  static sendMessage(message) {
    return this.post("messages", { message });
  }
}
