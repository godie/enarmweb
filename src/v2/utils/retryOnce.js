// Reintenta una vez tras una espera corta (p. ej. cold start de Render).
export const retryOnce = async (fn, delayMs = 800) => {
    try {
        return await fn();
    } catch (firstError) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        try {
            return await fn();
        } catch (secondError) {
            throw secondError;
        }
    }
};

export default retryOnce;
