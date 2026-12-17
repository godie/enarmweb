import axios from "axios";
import BaseService from "./BaseService";

export default class FlashcardService extends BaseService {
  static getFlashcards(categoryId) {
    const headers = this.getHeaders();
    if (categoryId) headers.params = { category_id: categoryId };
    return axios.get(BaseService.getURL("flashcards"), headers);
  }

  static getFlashcard(id) {
    const headers = this.getHeaders();
    return axios.get(BaseService.getURL(`flashcards/${id}`), headers);
  }

  static getDueFlashcards() {
    const headers = this.getHeaders();
    return axios.get(BaseService.getURL("flashcards/due"), headers);
  }

  static reviewFlashcard(id, quality) {
    const headers = this.getHeaders();
    return axios.post(BaseService.getURL(`flashcards/${id}/review`), { quality }, headers);
  }

  // Moderation (admin): AI-generated cards waiting approval
  static getPendingFlashcards() {
    const headers = this.getHeaders();
    return axios.get(BaseService.getURL("v2/admin/flashcards/pending"), headers);
  }

  static approveFlashcard(id) {
    const headers = this.getHeaders();
    return axios.post(BaseService.getURL(`v2/admin/flashcards/${id}/approve`), {}, headers);
  }

  static rejectFlashcard(id) {
    const headers = this.getHeaders();
    return axios.post(BaseService.getURL(`v2/admin/flashcards/${id}/reject`), {}, headers);
  }

  static createFlashcard(payload) {
    const headers = this.getHeaders();
    return axios.post(BaseService.getURL("v2/flashcards"), payload, headers);
  }

  // Admin moderation/edit/delete endpoints (V2)
  static updateFlashcard(id, flashcard) {
    const headers = this.getHeaders();
    return axios.patch(BaseService.getURL(`v2/admin/flashcards/${id}`), { flashcard }, headers);
  }

  static deleteFlashcard(id) {
    const headers = this.getHeaders();
    return axios.delete(BaseService.getURL(`v2/admin/flashcards/${id}`), headers);
  }
}
