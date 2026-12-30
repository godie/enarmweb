import BaseService from "./BaseService";

export default class MessageService extends BaseService {
  static getConversations() {
    return this.get("messages");
  }

  static getUnreadSummary() {
    return this.get("messages/unread_summary");
  }

  static getConversation(userId, params) {
    return this.get(
      `messages/${userId}`,
      params && Object.keys(params).length > 0 ? { params } : undefined
    );
  }

  static sendMessage(message) {
    return this.post("messages", { message });
  }
}
