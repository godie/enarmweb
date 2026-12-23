import { useState } from 'react';
import { useHistory } from 'react-router-dom';
import AIService from '../../services/AIService';
import { resolveApiError } from '../utils/errorMessages';
import { FLASHCARD_COPY } from '../constants/copy';
import V2AlertBanner from '../components/V2AlertBanner';
import V2UnderConstruction from '../components/V2UnderConstruction';
import '../styles/v2-theme.css';

const V2AIFlashcardGenerator = () => {
    const history = useHistory();
    const [topic, setTopic] = useState('');
    const [count, setCount] = useState(5);
    const [generating, setGenerating] = useState(false);
    const [suggestions, setSuggestions] = useState([]);
    const [notAvailable, setNotAvailable] = useState(false);
    const [generateError, setGenerateError] = useState(null);

    const generateSuggestions = async () => {
        if (generating) return;
        setGenerating(true);
        setGenerateError(null);
        try {
            // El backend guarda las flashcards (status "waiting_approval") y
            // devuelve las ya guardadas: no hay que volver a guardarlas aqui.
            const response = await AIService.generateFlashcards({ topic, count });
            setSuggestions(response.data || []);
        } catch (err) {
            console.error('Error generating flashcards:', err?.response?.status ?? 'sin estado');
            // 503 = el servicio de IA no esta configurado todavia.
            if (err.response?.status === 503) {
                setNotAvailable(true);
            } else {
                setGenerateError(
                    resolveApiError(err, 'Error al generar sugerencias. Por favor, intenta de nuevo.')
                );
            }
        } finally {
            setGenerating(false);
        }
    };

    const handleGenerate = async (e) => {
        e.preventDefault();
        await generateSuggestions();
    };

    return (
        <div className="v2-page-container">
            <header className='v2-page-header-back v2-gap-16'>
                <button className='v2-btn-icon' onClick={() => history.goBack()} aria-label='Volver'>
                    <i className="material-icons">arrow_back</i>
                </button>
                <h1 className="v2-headline-small">Generador de Flashcards con IA</h1>
            </header>

            {notAvailable ? (
                <V2UnderConstruction
                    icon='auto_awesome'
                    title='Generación con IA en construcción'
                    description='El generador con inteligencia artificial todavía no está disponible. Mientras tanto puedes crear tus flashcards manualmente.'
                >
                    <button className='v2-btn-primary' onClick={() => history.push('/flashcards/crear')}>
                        Crear flashcard manualmente
                    </button>
                </V2UnderConstruction>
            ) : (
            <div className={suggestions.length > 0 ? 'v2-split-grid-sidebar' : 'v2-grid v2-gap-32'}>
                <section>
                    <form className="v2-card" onSubmit={handleGenerate}>
                        <h2 className='v2-title-large v2-mb-16'>Configuración</h2>
                        {generateError && (
                            <V2AlertBanner
                                variant='error'
                                message={generateError}
                                onRetry={generateSuggestions}
                                onDismiss={() => setGenerateError(null)}
                                className='v2-mb-20'
                            />
                        )}
                        <div className='v2-mb-24'>
                            <label htmlFor='topic-input' className='v2-label-large v2-mb-8' style={{ display: 'block' }}>Tema o Concepto Médico</label>
                            <input
                                id="topic-input"
                                className="v2-input"
                                type="text"
                                placeholder="Ej: Diabetes Mellitus Tipo 2"
                                value={topic}
                                onChange={(e) => setTopic(e.target.value)}
                                required
                                style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--md-sys-color-outline-variant)', backgroundColor: 'transparent', color: 'inherit' }}
                            />
                        </div>
                        <div className='v2-mb-24'>
                            <label htmlFor='count-input' className='v2-label-large v2-mb-8' style={{ display: 'block' }}>Número de Cartas</label>
                            <input
                                id="count-input"
                                className="v2-input"
                                type="number"
                                min="1"
                                max="20"
                                value={count}
                                onChange={(e) => setCount(parseInt(e.target.value))}
                                style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--md-sys-color-outline-variant)', backgroundColor: 'transparent', color: 'inherit' }}
                            />
                        </div>
                        <button className='v2-btn-primary v2-btn-full' disabled={generating}>
                            {generating ? 'Generando...' : 'Generar Sugerencias'}
                        </button>
                    </form>
                </section>

                {suggestions.length > 0 && (
                    <section>
                        <h2 className='v2-title-large v2-mb-16'>Flashcards Generadas</h2>
                        <div className='v2-label-medium v2-opacity-70 v2-mb-16'>
                            Guardadas y en espera de aprobación por un administrador.
                        </div>
                        <div className='v2-flex-col v2-gap-16 v2-overflow-y-auto' style={{ maxHeight: '600px', paddingRight: '8px' }}>
                            {suggestions.map((s, idx) => (
                                <div key={idx} className="v2-card-tonal" style={{ position: 'relative' }}>
                                <div className='v2-label-medium v2-opacity-70 v2-mb-8'>Flashcard {idx + 1}</div>
                                <div className='v2-body-large v2-text-bold v2-mb-8'>{FLASHCARD_COPY.questionPrefix} {s.front}</div>
                                    <div className="v2-body-medium">{FLASHCARD_COPY.answerPrefix} {s.back}</div>
                                </div>
                            ))}
                        </div>
                        <button
                            className='v2-btn-primary v2-btn-full v2-mt-24'
                            onClick={() => history.push('/flashcards/repaso')}
                        >
                            Ir al repaso
                        </button>
                    </section>
                )}
            </div>
            )}
        </div>
    );
};

export default V2AIFlashcardGenerator;
