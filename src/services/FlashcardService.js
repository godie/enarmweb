import BaseService from "./BaseService";

export default class FlashcardService extends BaseService {
  static getFlashcards(categoryId) {
    return this.get("flashcards", categoryId ? { params: { category_id: categoryId } } : undefined);
  }

  static getFlashcard(id) {
    return this.get(`flashcards/${id}`);
  }

  static getDueFlashcards(categoryId) {
    return this.get("flashcards/due", categoryId ? { params: { category_id: categoryId } } : undefined);
  }

  static reviewFlashcard(id, quality) {
    return this.post(`flashcards/${id}/review`, { quality });
  }

  static enrollFlashcard(id) {
    return this.post(`flashcards/${id}/enroll`, {});
  }

  static enrollDeck(categoryId) {
    return this.post("flashcards/enroll_deck", { category_id: categoryId });
  }

  // Moderation (admin): AI-generated cards waiting approval
  static getPendingFlashcards() {
    return this.get("v2/admin/flashcards/pending");
  }

  static approveFlashcard(id) {
    return this.post(`v2/admin/flashcards/${id}/approve`, {});
  }

  static rejectFlashcard(id, rejectionReason) {
    return this.post(`v2/admin/flashcards/${id}/reject`, {
      rejection_reason: String(rejectionReason || "").trim(),
    });
  }

  static createFlashcard(payload) {
    return this.post("v2/flashcards", payload);
  }

  static createFlashcardsBatch(payload) {
    return this.post("v2/flashcards/batch", payload);
  }

  // Admin moderation/edit/delete endpoints (V2)
  static updateFlashcard(id, flashcard) {
    return this.patch(`v2/admin/flashcards/${id}`, { flashcard });
  }

  static deleteFlashcard(id) {
    return this.delete(`v2/admin/flashcards/${id}`);
  }
}
