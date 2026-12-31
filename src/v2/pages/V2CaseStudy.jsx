import { useReducer, useEffect, useCallback } from 'react';
import { Link, useParams, useHistory } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import V2Spinner from '../components/V2Spinner';
import V2ClinicalVignette from '../components/V2ClinicalVignette';
import { goBackOrFallback } from '../utils/navigation';
import '../styles/v2-theme.css';

const initialState = {
    loading: true,
    error: null,
    caseData: null,
};

function reducer(state, action) {
    switch (action.type) {
        case 'FETCH_START':
            return { ...state, loading: true, error: null };
        case 'FETCH_SUCCESS':
            return { ...state, loading: false, caseData: action.payload, error: null };
        case 'FETCH_ERROR':
            return { ...state, loading: false, error: action.payload, caseData: null };
        default:
            return state;
    }
}

const V2CaseStudy = ({ adminMode = false }) => {
    const { id } = useParams();
    const history = useHistory();
    const [state, dispatch] = useReducer(reducer, initialState);

    const fetchCase = useCallback(async () => {
        dispatch({ type: 'FETCH_START' });
        try {
            const response = await ExamService.getCaso(id);
            if (!response.data) throw new Error('Caso vacío');
            dispatch({ type: 'FETCH_SUCCESS', payload: response.data });
        } catch (err) {
            console.error("Error fetching case study:", err);
            dispatch({ type: 'FETCH_ERROR', payload: "No se pudo cargar el caso clínico." });
        }
    }, [id]);

    useEffect(() => {
        fetchCase();
    }, [fetchCase]);

    const { loading, error, caseData } = state;

    if (loading) return <div className='v2-center-state v2-p-40'><V2Spinner /></div>;
    if (error) {
        return (
            <div className='v2-error-state v2-p-40' role='alert'>
                <p className='v2-body-large'>{error}</p>
                <button className='v2-btn-tonal v2-mt-16' onClick={fetchCase}>
                    Reintentar
                </button>
            </div>
        );
    }
    if (!caseData) return null;

    const questions = Array.isArray(caseData.questions) ? caseData.questions : [];
    const hasRevealedSolution = questions.some((question) => (
        Array.isArray(question.answers)
        && question.answers.some((answer) => (
            typeof answer.is_correct === 'boolean'
            || (typeof answer.description === 'string' && answer.description !== '')
        ))
    ));

    return (
        <div className='v2-page-container'>
            {/* Header */}
            <header className='v2-page-header-back v2-case-study-header v2-gap-16'>
                <div className='v2-case-study-header-main'>
                    <button
                        type='button'
                        className='v2-btn-icon'
                        onClick={() => goBackOrFallback(history, adminMode ? '/admin/casos/1' : '/practica')}
                        aria-label='Volver'
                    >
                        <i className='material-icons' aria-hidden='true'>arrow_back</i>
                    </button>
                    <div className='v2-case-study-header-title'>
                        <div className='v2-label-large v2-text-primary'>Caso clínico</div>
                        <h1 className='v2-headline-small v2-m-0'>{caseData.name}</h1>
                    </div>
                </div>
                {adminMode && (
                    <Link
                        to={`/admin/edit/caso/${id}`}
                        className='v2-btn-filled v2-case-study-edit-btn'
                    >
                        <i className='material-icons' aria-hidden='true'>edit</i>
                        Editar caso
                    </Link>
                )}
            </header>

            <div className='v2-grid v2-case-study-grid'>
                {/* Main Content */}
                <div className='v2-flex-col v2-gap-24'>
                    <V2ClinicalVignette
                        title='Presentación del Caso'
                        description={caseData.description || 'Sin descripción disponible.'}
                        imageUrl={caseData.image_url}
                        imageAlt={caseData.name ? `Imagen clínica: ${caseData.name}` : undefined}
                        titleClassName='v2-title-large v2-m-0'
                    />

                    <section>
                        <h2 className='v2-title-large v2-mb-16'>Revisión de Preguntas</h2>
                        {questions.length > 0 && !hasRevealedSolution && (
                            <p className='v2-body-medium v2-opacity-70 v2-mb-16'>
                                Las respuestas correctas y explicaciones se revelan después de responder cada pregunta en práctica o simulacro.
                            </p>
                        )}
                        {questions.length === 0 ? (
                            <div className='v2-card v2-text-center'>
                                <p className='v2-body-medium v2-opacity-70 v2-m-0'>Este caso aún no tiene preguntas.</p>
                            </div>
                        ) : (
                            <div className='v2-flex-col v2-gap-16'>
                                {questions.map((q, index) => {
                                    const answers = Array.isArray(q.answers) ? q.answers : [];
                                    return (
                                        <div key={q.id} className="v2-card-tonal">
                                            <div className="v2-label-medium v2-opacity-70" style={{ marginBottom: '8px' }}>Pregunta {index + 1}</div>
                                            <div className="v2-title-medium" style={{ marginBottom: '12px' }}>{q.text}</div>

                                            {answers.length === 0 ? (
                                                <p className='v2-body-medium v2-opacity-70 v2-m-0'>Sin respuestas registradas.</p>
                                            ) : (
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                                    {answers.map((answer) => {
                                                        const isRevealedCorrect = answer.is_correct === true;
                                                        return (
                                                            <div
                                                                key={answer.id}
                                                                style={{
                                                                    padding: '8px 12px',
                                                                    borderRadius: '8px',
                                                                    backgroundColor: isRevealedCorrect ? 'var(--v2-primary-tint)' : 'transparent',
                                                                    border: '1px solid var(--md-sys-color-outline-variant)'
                                                                }}
                                                            >
                                                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'center' }}>
                                                                    <span className="v2-body-medium">{answer.text}</span>
                                                                    {isRevealedCorrect && (
                                                                        <span className="v2-label-small v2-text-primary v2-flex-align-center v2-gap-4">
                                                                            <i className="material-icons" style={{ fontSize: '18px' }} aria-hidden='true'>check_circle</i>
                                                                            Respuesta correcta
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                {isRevealedCorrect && answer.description && (
                                                                    <div className="v2-card" style={{ backgroundColor: 'var(--md-sys-color-surface-variant)', padding: '12px', marginTop: '8px' }}>
                                                                        <div className="v2-label-small" style={{ marginBottom: '4px', fontWeight: 'bold' }}>EXPLICACIÓN</div>
                                                                        <p className="v2-body-small" style={{ margin: 0 }}>{answer.description}</p>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </section>
                </div>

                {/* Sidebar */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                    <section className='v2-card-elevated v2-bg-primary-container v2-text-center'>
                        <i className='material-icons' style={{ fontSize: '48px', marginBottom: '12px' }} aria-hidden='true'>quiz</i>
                        <h2 className="v2-title-large">Preguntas</h2>
                        <div className="v2-headline-medium">{questions.length}</div>
                    </section>

                    <div className='v2-flex-col v2-gap-12'>
                        {!adminMode && (
                            <>
                                <button
                                    type='button'
                                    className='v2-btn-filled v2-btn-h-56'
                                    onClick={() => history.push(`/caso/${caseData.id ?? id}`)}
                                >
                                    <i className='material-icons' aria-hidden='true'>play_arrow</i>
                                    Practicar este caso
                                </button>
                                {caseData.status !== 'pending' && caseData.status !== 'rejected' && (
                                    <button
                                        type='button'
                                        className='v2-btn-tonal v2-btn-h-56 v2-btn-justify-center'
                                        onClick={() => history.push(`/contribuir?mode=question&caseId=${caseData.id}`, {
                                            prefill: {
                                                mode: 'question',
                                                clinicalCaseId: caseData.id,
                                                clinicalCaseName: caseData.name || '',
                                                clinicalCaseDescription: caseData.description || '',
                                            },
                                        })}
                                    >
                                        <i className='material-icons' aria-hidden='true'>add_circle_outline</i>
                                        Aportar pregunta
                                    </button>
                                )}
                            </>
                        )}
                        <button
                            type='button'
                            className={`${adminMode ? 'v2-btn-filled' : 'v2-btn-tonal'} v2-btn-h-56`}
                            onClick={() => history.push(adminMode ? '/admin/casos/1' : '/practica')}
                        >
                            {adminMode ? 'Volver a casos' : 'Volver a práctica'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default V2CaseStudy;
