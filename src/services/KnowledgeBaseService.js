import BaseService from './BaseService';

export default class KnowledgeBaseService extends BaseService {
  static getTopics() {
    return this.get('v2/knowledge-base');
  }

  static searchTopics(search) {
    return this.get('v2/knowledge-base', {
      params: { search }
    });
  }

  static getArticle(articleId) {
    return this.get(`v2/knowledge-base/articles/${encodeURIComponent(articleId)}`);
  }
}
