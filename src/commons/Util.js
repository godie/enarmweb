
import { showSnackbar } from '../v2/services/feedbackBus';

const stripHtmlTags = (value) => String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

class Util {

  static isEmpty(obj) {
    for (const prop in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, prop)) return false;
    }
    return JSON.stringify(obj) === JSON.stringify({});
  }

  /**
  * Randomize array element order in-place.
  * Using Durstenfeld shuffle algorithm.
  */
  static shuffleArray(array) {
    const suffle = array.slice(0);
    for (let i = suffle.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const temp = suffle[i];
      suffle[i] = suffle[j];
      suffle[j] = temp;
    }
    return suffle;
  }

  static showToast(message) {
    const cleanMessage = stripHtmlTags(message);
    if (cleanMessage) {
      showSnackbar(cleanMessage);
    }
  }


}

export default Util;
