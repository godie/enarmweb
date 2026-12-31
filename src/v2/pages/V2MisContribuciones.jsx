import { useState, useEffect, useCallback, useRef } from 'react';
import { useHistory, Link } from 'react-router-dom';
import UserService from '../../services/UserService';
import { getErrorMessage } from '../utils/errorMessages';
import V2AlertBanner from '../components/V2AlertBanner';
import V2Spinner from '../components/V2Spinner';
import '../styles/v2-theme.css';

const formatContributionDate = (dateValue) => {
    if (!dateValue) return '—';
    const parsed = new Date(dateValue);
    if (Number.isNaN(parsed.getTime())) return '—';
    return parsed.toLocaleDateString('es-MX');
};

// El backend expone status como pending/published/rejected.
const getStatusStyle = (status) => {
    switch (status) {
        case 'published': return { badgeClass: 'v2-badge v2-badge-primary v2-contrib-badge', label: 'Aprobado', icon: 'check_circle' };
        case 'pending': return { badgeClass: 'v2-badge v2-badge-secondary v2-contrib-badge', label: 'En Revisión', icon: 'schedule' };
        case 'rejected': return { badgeClass: 'v2-badge v2-badge-error v2-contrib-badge', label: 'Rechazado', icon: 'cancel' };
        default: return { badgeClass: 'v2-badge v2-bg-surface-variant v2-contrib-badge', label: 'Sin estado', icon: 'help' };
    }
};

const V2MisContribuciones = () => {
    const history = useHistory();
    const [contributions, setContributions] = useState([]);
    const [questionContributions, setQuestionContributions] = useState([]);
    const [activeTab, setActiveTab] = useState('cases');
    const [selectedItemId, setSelectedItemId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const detailPanelRef = useRef(null);
    const lastTriggerRef = useRef(null);

    const fetchContributions = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const response = await UserService.getContributions();
            const cases = Array.isArray(response.data?.contributions) ? response.data.contributions : [];
            const questions = Array.isArray(response.data?.question_contributions) ? response.data.question_contributions : [];
            setContributions(cases);
            setQuestionContributions(questions);
        } catch (err) {
            console.error('Error loading contributions:', { status: err?.response?.status ?? 'network_error' });
            setError(getErrorMessage(err, 'No se pudieron cargar tus contribuciones.'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchContributions();
    }, [fetchContributions]);

    const activeItems = activeTab === 'cases' ? contributions : questionContributions;
    const selectedItem = selectedItemId != null
        ? activeItems.find((item) => item.id === selectedItemId) || null
        : null;

    useEffect(() => {
        if (selectedItem && detailPanelRef.current) {
            detailPanelRef.current.focus();
        }
    }, [selectedItem]);

    const handleTabChange = (nextTab) => {
        setActiveTab(nextTab);
        setSelectedItemId(null);
        lastTriggerRef.current = null;
    };

    const handleSelectItem = (itemId, triggerElement) => {
        lastTriggerRef.current = triggerElement || null;
        setSelectedItemId(itemId);
    };

    const handleCloseDetail = () => {
        setSelectedItemId(null);
        if (lastTriggerRef.current) {
            lastTriggerRef.current.focus();
        }
    };

    const handleCreateCorrectedVersion = (caseItem) => {
        history.push('/contribuir', {
            prefill: {
                mode: 'case',
                name: caseItem.name || '',
                description: caseItem.description || '',
                categoryId: caseItem.category_id ?? null,
                categoryName: caseItem.category_name || '',
                imageUrl: caseItem.image_url || null,
                questions: Array.isArray(caseItem.questions) ? caseItem.questions : [],
                rejectionReason: caseItem.rejection_reason || '',
                sourceContributionId: caseItem.id,
            },
        });
    };

    const handleCreateCorrectedQuestion = (questionItem) => {
        const query = questionItem.clinical_case_id
            ? `/contribuir?mode=question&caseId=${questionItem.clinical_case_id}`
            : '/contribuir?mode=question';
        history.push(query, {
            prefill: {
                mode: 'question',
                clinicalCaseId: questionItem.clinical_case_id ?? null,
                clinicalCaseName: questionItem.clinical_case_name || '',
                questionText: questionItem.question_text || '',
                answers: Array.isArray(questionItem.answers) ? questionItem.answers : [],
                rejectionReason: questionItem.rejection_reason || '',
                sourceContributionId: questionItem.id,
            },
        });
    };

    const selectedStatusStyle = selectedItem ? getStatusStyle(selectedItem.status) : null;

    return (
        <div className='v2-page-wide'>
            <header className='v2-page-header-row v2-mb-32'>
                <div>
                    <h1 className="v2-headline-medium">Mis Contribuciones</h1>
                    <p className='v2-body-large v2-opacity-70'>Tu historial académico y aportes a la comunidad.</p>
                </div>
                <button
                    type="button"
                    className="v2-btn-filled"
                    onClick={() => history.push('/contribuir')}
                    aria-label="Crear nueva contribución de caso clínico"
                >
                    Nueva Contribución
                    <i className="material-icons" aria-hidden="true">add</i>
                </button>
            </header>

            {error && (
                <V2AlertBanner
                    variant="error"
                    message={error}
                    onRetry={fetchContributions}
                    className="v2-mb-24"
                />
            )}

            {loading ? (
                <div className="v2-contrib-loading" role="status" aria-live="polite">
                    <V2Spinner label="Cargando tus contribuciones" />
                    <p className="v2-body-medium v2-opacity-70 v2-m-0">Cargando tus contribuciones...</p>
                </div>
            ) : (
                <>
                    <div className="v2-contrib-tabs" role="tablist" aria-label="Tipo de contribuciones">
                        <button
                            id="tab-cases"
                            type="button"
                            role="tab"
                            aria-selected={activeTab === 'cases'}
                            aria-controls="panel-cases"
                            className={`v2-contrib-tab ${activeTab === 'cases' ? 'v2-contrib-tab--active' : ''}`}
                            onClick={() => handleTabChange('cases')}
                        >
                            Casos Clínicos ({contributions.length})
                        </button>
                        <button
                            id="tab-questions"
                            type="button"
                            role="tab"
                            aria-selected={activeTab === 'questions'}
                            aria-controls="panel-questions"
                            className={`v2-contrib-tab ${activeTab === 'questions' ? 'v2-contrib-tab--active' : ''}`}
                            onClick={() => handleTabChange('questions')}
                        >
                            Preguntas ({questionContributions.length})
                        </button>
                    </div>

                    <div
                        id={activeTab === 'cases' ? 'panel-cases' : 'panel-questions'}
                        role="tabpanel"
                        aria-labelledby={activeTab === 'cases' ? 'tab-cases' : 'tab-questions'}
                    >
                        {activeItems.length > 0 ? (
                            <div className={`v2-contrib-layout ${selectedItem ? 'v2-contrib-layout--with-detail' : ''}`}>
                                <div className='v2-contrib-list'>
                                    {activeItems.map((item) => {
                                        const style = getStatusStyle(item.status);
                                        const isSelected = selectedItem?.id === item.id;
                                        const itemTitle = activeTab === 'cases'
                                            ? (item.name || 'Caso clínico sin título')
                                            : (item.question_text || 'Pregunta sin texto');
                                        const metaPrimary = activeTab === 'cases'
                                            ? (item.category_name || 'General')
                                            : (item.clinical_case_name || (item.clinical_case_id ? `Caso #${item.clinical_case_id}` : 'Pregunta'));
                                        const formattedDate = formatContributionDate(item.created_at);
                                        const hasRejectionReason = item.status === 'rejected' && Boolean(item.rejection_reason);

                                        const handleKeyDown = (e) => {
                                            if (e.target.closest('a, button')) return;
                                            if (e.key === 'Enter' || e.key === ' ') {
                                                e.preventDefault();
                                                handleSelectItem(item.id, e.currentTarget);
                                            }
                                        };
                                        const handleClick = (e) => {
                                            if (e.target.closest('a, button')) return;
                                            handleSelectItem(item.id, e.currentTarget);
                                        };

                                        return (
                                            <article
                                                key={`${activeTab}-${item.id}`}
                                                tabIndex={0}
                                                role="button"
                                                aria-expanded={isSelected}
                                                aria-label={`Ver detalles de contribución: ${itemTitle}, estado: ${style.label}`}
                                                onClick={handleClick}
                                                onKeyDown={handleKeyDown}
                                                className={`v2-contrib-card v2-selectable-card ${isSelected ? 'v2-contrib-card--selected' : ''}`}
                                            >
                                                <div className="v2-contrib-card-top">
                                                    <div className="v2-contrib-card-info">
                                                        <h2 className="v2-contrib-card-title">{itemTitle}</h2>
                                                        <div className="v2-contrib-card-meta">
                                                            {activeTab === 'questions' && item.clinical_case_id ? (
                                                                <Link
                                                                    to={`/caso-estudio/${item.clinical_case_id}`}
                                                                    className="v2-contrib-case-link"
                                                                    onClick={(e) => e.stopPropagation()}
                                                                >
                                                                    <i className="material-icons" style={{ fontSize: '15px' }} aria-hidden="true">open_in_new</i>
                                                                    <span>{metaPrimary}</span>
                                                                </Link>
                                                            ) : (
                                                                <span>{metaPrimary}</span>
                                                            )}
                                                            <span aria-hidden="true">·</span>
                                                            <span>{formattedDate}</span>
                                                        </div>
                                                    </div>
                                                    <span className={style.badgeClass}>
                                                        <i className="material-icons" style={{ fontSize: '16px' }} aria-hidden="true">{style.icon}</i>
                                                        {style.label}
                                                    </span>
                                                </div>
                                                {hasRejectionReason && (
                                                    <p className="v2-contrib-rejection-preview">
                                                        Motivo: {item.rejection_reason}
                                                    </p>
                                                )}
                                            </article>
                                        );
                                    })}
                                </div>

                                {selectedItem && selectedStatusStyle && (
                                    <section
                                        ref={detailPanelRef}
                                        tabIndex={-1}
                                        aria-label="Detalle de contribución"
                                        className="v2-contrib-detail-panel"
                                        onKeyDown={(e) => {
                                            if (e.key === 'Escape') {
                                                e.preventDefault();
                                                handleCloseDetail();
                                            }
                                        }}
                                    >
                                        <div className="v2-contrib-detail-header">
                                            <div className="v2-contrib-card-info">
                                                <h2 className="v2-title-large v2-m-0 v2-text-semibold">
                                                    {activeTab === 'cases'
                                                        ? (selectedItem.name || 'Caso clínico sin título')
                                                        : 'Pregunta contribuida'}
                                                </h2>
                                                <div className="v2-contrib-card-meta">
                                                    {activeTab === 'cases' ? (
                                                        <span>{selectedItem.category_name || 'General'}</span>
                                                    ) : selectedItem.clinical_case_id ? (
                                                        <Link
                                                            to={`/caso-estudio/${selectedItem.clinical_case_id}`}
                                                            className="v2-contrib-case-link"
                                                        >
                                                            <i className="material-icons" style={{ fontSize: '15px' }} aria-hidden="true">open_in_new</i>
                                                            <span>{selectedItem.clinical_case_name || `Caso clínico #${selectedItem.clinical_case_id}`}</span>
                                                        </Link>
                                                    ) : (
                                                        <span>Pregunta</span>
                                                    )}
                                                    <span aria-hidden="true">·</span>
                                                    <span>{formatContributionDate(selectedItem.created_at)}</span>
                                                </div>
                                            </div>
                                            <div className="v2-contrib-detail-header-actions">
                                                <span className={selectedStatusStyle.badgeClass}>
                                                    <i className="material-icons" style={{ fontSize: '16px' }} aria-hidden="true">{selectedStatusStyle.icon}</i>
                                                    {selectedStatusStyle.label}
                                                </span>
                                                <button
                                                    type="button"
                                                    className="v2-contrib-detail-close"
                                                    onClick={handleCloseDetail}
                                                    aria-label="Cerrar detalle"
                                                >
                                                    <i className="material-icons" style={{ fontSize: '20px' }} aria-hidden="true">close</i>
                                                </button>
                                            </div>
                                        </div>

                                        {selectedItem.rejection_reason && (
                                            <div className="v2-contrib-rejection-box" role="note" aria-label="Motivo de rechazo">
                                                <i className="material-icons" style={{ fontSize: '20px', flexShrink: 0, marginTop: '1px' }} aria-hidden="true">error</i>
                                                <div>
                                                    <h3 className="v2-contrib-rejection-box-title">Motivo de rechazo</h3>
                                                    <p className="v2-contrib-rejection-box-text">{selectedItem.rejection_reason}</p>
                                                </div>
                                            </div>
                                        )}

                                        <div>
                                            <h3 className="v2-contrib-section-label">
                                                {activeTab === 'cases' ? 'Escenario Clínico' : 'Pregunta'}
                                            </h3>
                                            <div className="v2-contrib-scenario-box">
                                                <p className="v2-contrib-scenario-text">
                                                    {activeTab === 'cases'
                                                        ? (selectedItem.description || 'Sin descripción disponible.')
                                                        : (selectedItem.question_text || 'Sin texto de pregunta disponible.')}
                                                </p>
                                            </div>
                                        </div>

                                        {activeTab === 'questions' && Array.isArray(selectedItem.answers) && selectedItem.answers.length > 0 && (
                                            <div>
                                                <h3 className="v2-contrib-section-label">Opciones enviadas</h3>
                                                <ul className="v2-contrib-options-list">
                                                    {selectedItem.answers.map((answerText, idx) => (
                                                        <li key={idx} className="v2-contrib-option-item">
                                                            <span className="v2-contrib-option-letter">{String.fromCharCode(65 + idx)}.</span>
                                                            <span>{answerText}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}

                                        {activeTab === 'cases' && selectedItem.status === 'rejected' && (
                                            <button
                                                type="button"
                                                className="v2-btn-filled v2-btn-full v2-btn-justify-center"
                                                onClick={() => handleCreateCorrectedVersion(selectedItem)}
                                            >
                                                Crear versión corregida
                                            </button>
                                        )}

                                        {activeTab === 'questions' && selectedItem.status === 'rejected' && (
                                            <button
                                                type="button"
                                                className="v2-btn-filled v2-btn-full v2-btn-justify-center"
                                                onClick={() => handleCreateCorrectedQuestion(selectedItem)}
                                            >
                                                Crear versión corregida
                                            </button>
                                        )}
                                    </section>
                                )}
                            </div>
                        ) : !error && (
                            <div className='v2-text-center v2-mt-48 v2-opacity-50'>
                                <i className="material-icons" style={{ fontSize: '64px', marginBottom: '16px' }} aria-hidden="true">
                                    {activeTab === 'cases' ? 'history_edu' : 'quiz'}
                                </i>
                                {activeTab === 'cases' ? (
                                    <>
                                        <p className="v2-headline-medium">Aún no has contribuido casos clínicos.</p>
                                        <p className="v2-body-large">Comparte tus conocimientos y gana reputación académica.</p>
                                    </>
                                ) : (
                                    <>
                                        <p className="v2-headline-medium">Aún no has contribuido preguntas.</p>
                                        <p className="v2-body-large">Agrega preguntas a casos publicados para enriquecer el banco de estudio.</p>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
};

export default V2MisContribuciones;

