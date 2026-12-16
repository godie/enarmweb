import { useState, useEffect } from 'react';
import { useHistory } from 'react-router-dom';
import FlashcardService from '../../services/FlashcardService';
import '../styles/v2-theme.css';

// Moderación de flashcards generadas por IA (status "waiting_approval").
// Stitch: "Flashcard Management Desktop View" / "Mobile Flashcard Creator View".
const V2AdminFlashcardModeration = () => {
    const history = useHistory();
    const [cards, setCards] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        FlashcardService.getPendingFlashcards()
            .then((res) => setCards(Array.isArray(res.data) ? res.data : []))
            .catch((err) => {
                console.error("Error fetching pending flashcards:", err);
                setError("No se pudieron cargar las flashcards pendientes.");
            })
            .finally(() => setLoading(false));
    }, []);

    const moderate = async (id, action) => {
        try {
            if (action === 'approve') await FlashcardService.approveFlashcard(id);
            else await FlashcardService.rejectFlashcard(id);
            setCards((prev) => prev.filter((c) => c.id !== id));
        } catch (err) {
            console.error("Error moderating flashcard:", err);
            setError("No se pudo guardar la moderación. Reintenta.");
        }
    };

    return (
        <div className="v2-page-container" aria-live="polite" aria-busy={loading}>
            <header className='v2-page-header-back'>
                <button className="v2-btn-icon" onClick={() => history.push('/admin')} aria-label='Volver al panel'>
                    <i className="material-icons">arrow_back</i>
                </button>
                <h1 className="v2-headline-small">Moderación de Flashcards</h1>
            </header>
            <p className="v2-body-medium v2-opacity-70 v2-mb-24">Flashcards generadas por IA en espera de aprobación.</p>

            {error && (
                <div className="v2-card v2-bg-error-container v2-mb-24" role="alert">
                    <p className="v2-body-medium">{error}</p>
                </div>
            )}

            <div className="v2-card v2-p-0 v2-overflow-hidden">
                <table className="highlight responsive-table v2-table">
                    <thead className="v2-bg-surface-variant">
                        <tr>
                            <th className="v2-label-medium v2-px-24 v2-py-16">Frente</th>
                            <th className="v2-label-medium">Reverso</th>
                            <th className="v2-label-medium v2-text-right">Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan="3" className="v2-text-center v2-p-40" role="status" aria-label="Cargando flashcards pendientes">Cargando…</td></tr>
                        ) : cards.length === 0 ? (
                            <tr><td colSpan="3" className="v2-text-center v2-p-40"><p className="v2-body-medium v2-opacity-70">No hay flashcards pendientes de aprobación.</p></td></tr>
                        ) : cards.map((card) => (
                            <tr key={card.id}>
                                <td className="v2-body-medium v2-px-24">{card.front}</td>
                                <td className="v2-body-medium">{card.back}</td>
                                <td className="v2-text-right v2-px-24">
                                    <button className="v2-btn-tonal" onClick={() => moderate(card.id, 'approve')} aria-label={`Aprobar flashcard ${card.front}`}>Aprobar</button>{' '}
                                    <button className="v2-btn-tonal" onClick={() => moderate(card.id, 'reject')} aria-label={`Rechazar flashcard ${card.front}`}>Rechazar</button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default V2AdminFlashcardModeration;
