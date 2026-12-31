import BaseService from "./BaseService";

export default class FlashcardService extends BaseService {
  static getFlashcards(optionsOrCategoryId) {
    if (optionsOrCategoryId && typeof optionsOrCategoryId === "object") {
      const params = {};
      Object.entries(optionsOrCategoryId).forEach(([key, value]) => {
        if (value === undefined || value === null || value === "") return;
        if (Array.isArray(value) && value.length === 0) return;
        params[key] = value;
      });
      return this.get("flashcards", Object.keys(params).length > 0 ? { params } : undefined);
    }

    return this.get(
      "flashcards",
      optionsOrCategoryId ? { params: { category_id: optionsOrCategoryId } } : undefined
    );
  }

  static getFlashcard(id) {
    return this.get(`flashcards/${id}`);
  }

  static getDueSummary() {
    return this.get("flashcards/due_summary");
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
