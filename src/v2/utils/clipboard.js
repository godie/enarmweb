import { showSnackbar } from '../../services/feedbackBus';

export const copyTextWithFeedback = async (
    text,
    {
        successMessage = 'Copiado al portapapeles',
        errorMessage = 'Error al copiar al portapapeles',
    } = {}
) => {
    if (!text || !navigator.clipboard?.writeText) {
        showSnackbar(errorMessage, { variant: 'error' });
        return false;
    }

    try {
        await navigator.clipboard.writeText(text);
        showSnackbar(successMessage, { variant: 'success' });
        return true;
    } catch {
        showSnackbar(errorMessage, { variant: 'error' });
        return false;
    }
};
