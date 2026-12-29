import BaseService from "./BaseService";

const DEFAULT_POLL_INTERVAL_MS = 1500;
const DEFAULT_POLL_TIMEOUT_MS = 90000;

function createAbortError() {
  const err = new Error("Solicitud cancelada");
  err.name = "AbortError";
  return err;
}

function createJobError(status, message, extra = {}) {
  const err = new Error(message || "No se pudo completar la generación con IA.");
  err.response = {
    status,
    data: {
      error: message,
      ...extra,
    },
  };
  return err;
}

function sleep(ms, signal) {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export default class AIService extends BaseService {
  static DEFAULT_POLL_INTERVAL_MS = DEFAULT_POLL_INTERVAL_MS;
  static DEFAULT_POLL_TIMEOUT_MS = DEFAULT_POLL_TIMEOUT_MS;

  static getJobStatus(jobId) {
    return this.get(`v2/ai/jobs/${jobId}`);
  }

  static async pollJob(
    jobId,
    {
      intervalMs = this.DEFAULT_POLL_INTERVAL_MS,
      timeoutMs = this.DEFAULT_POLL_TIMEOUT_MS,
      signal,
    } = {}
  ) {
    const deadline = Date.now() + timeoutMs;

    while (true) {
      if (signal?.aborted) {
        throw createAbortError();
      }

      const response = await this.getJobStatus(jobId);
      if (signal?.aborted) {
        throw createAbortError();
      }
      const job = response?.data;

      if (job?.status === "completed") {
        return {
          status: 200,
          data: job.result,
          job,
        };
      }

      if (job?.status === "failed") {
        const status = job.error_status || (job.available === false ? 503 : 422);
        const extra = job.available === false ? { available: false } : {};
        throw createJobError(status, job.error, extra);
      }

      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        const timeoutErr = createJobError(
          504,
          "La generación con IA tardó demasiado. Intenta de nuevo."
        );
        timeoutErr.code = "AI_JOB_TIMEOUT";
        throw timeoutErr;
      }

      await sleep(Math.min(intervalMs, remaining), signal);
    }
  }

  static async generateFlashcards(payload, pollOptions) {
    const response = await this.post("v2/ai/generate-flashcards", payload);
    if (response?.status === 202 && response?.data?.job_id) {
      return this.pollJob(response.data.job_id, pollOptions);
    }
    return response;
  }

  // Configuracion admin de IA. La clave es write-only: nunca se lee de vuelta.
  static getAdminAISettings() {
    return this.get("v2/admin/ai_settings");
  }

  static updateAdminAISettings(payload) {
    return this.put("v2/admin/ai_settings", payload);
  }

  static testAdminAIConnection() {
    return this.post("v2/admin/ai_settings/test", {});
  }
}
