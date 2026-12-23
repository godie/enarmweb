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
    const headers = this.getHeaders();
    return axios.get(
      BaseService.getURL(`v2/knowledge-base/articles/${encodeURIComponent(articleId)}`),
      headers
    );
  }
}
