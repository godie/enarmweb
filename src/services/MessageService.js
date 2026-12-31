import BaseService from "./BaseService";

export default class MessageService extends BaseService {
  static getConversations() {
    return this.get("messages");
  }

  static getUnreadSummary() {
    return this.get("messages/unread_summary");
  }

  static getConversation(userId, params, options) {
    const requestOptions = {};
    if (params && Object.keys(params).length > 0) {
      requestOptions.params = params;
    }
    if (options?.signal !== undefined) {
      requestOptions.signal = options.signal;
    }
    return this.get(
      `messages/${userId}`,
      Object.keys(requestOptions).length > 0 ? requestOptions : undefined
    );
  }

  static sendMessage(message) {
    return this.post("messages", { message });
  }
}
