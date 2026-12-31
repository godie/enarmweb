import BaseService from "./BaseService";

const DEFAULT_POLL_INTERVAL_MS = 1500;
const DEFAULT_POLL_TIMEOUT_MS = 90000;

function createAbortError() {
  const err = new Error("Solicitud cancelada");
  err.name = "AbortError";
  return err;
}

function isAbortError(err) {
  return (
    err?.name === "AbortError" ||
    err?.name === "CanceledError" ||
    err?.code === "ERR_CANCELED"
  );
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

  static getJobStatus(jobId, { signal } = {}) {
    return signal !== undefined
      ? this.get(`v2/ai/jobs/${jobId}`, { signal })
      : this.get(`v2/ai/jobs/${jobId}`);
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

      let response;
      try {
        response = await this.getJobStatus(jobId, signal !== undefined ? { signal } : undefined);
      } catch (err) {
        if (isAbortError(err) || signal?.aborted) {
          throw createAbortError();
        }
        throw err;
      }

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

  static async postAndPoll(path, payload, pollOptions, requestOptions) {
    const signal = pollOptions?.signal ?? requestOptions?.signal;
    if (signal?.aborted) {
      throw createAbortError();
    }

    const mergedRequestOptions =
      signal !== undefined
        ? { ...requestOptions, signal }
        : requestOptions;

    let response;
    try {
      response = await this.post(path, payload, mergedRequestOptions);
    } catch (err) {
      if (isAbortError(err) || signal?.aborted) {
        throw createAbortError();
      }
      throw err;
    }

    if (signal?.aborted) {
      throw createAbortError();
    }

    if (response?.status === 202 && response?.data?.job_id) {
      const mergedPollOptions =
        signal !== undefined
          ? { ...pollOptions, signal }
          : pollOptions;
      return this.pollJob(response.data.job_id, mergedPollOptions);
    }
    return response;
  }

  static generateQuestion(prompt, pollOptions) {
    return this.postAndPoll("ai/generate_question", { prompt }, pollOptions);
  }

  static generateClinicalCase(prompt, pollOptions) {
    return this.postAndPoll("ai/generate_clinical_case", { prompt }, pollOptions);
  }

  static bulkCreateExam(formData, pollOptions) {
    return this.postAndPoll("ai/bulk_create_exam", formData, pollOptions, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  }

  static generateFlashcards(payload, pollOptions) {
    return this.postAndPoll("v2/ai/generate-flashcards", payload, pollOptions);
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
