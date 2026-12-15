import '../styles/v2-theme.css';

/**
 * V2UnderConstruction - estado "en construccion" para funciones que todavia
 * no estan disponibles (IA, pagos). Deja el cascaron visible para que se vea
 * como quedara, pero sin prometer nada que no ocurra.
 */
const V2UnderConstruction = ({
    icon = 'construction',
    title = 'En construcción',
    description = 'Esta función todavía no está disponible.',
    children
}) => (
    <div className='v2-card v2-card-elevated v2-text-center v2-p-40'>
        <div className='v2-icon-box-xl v2-icon-box-primary v2-mx-auto v2-mb-16'>
            <i className="material-icons" style={{ fontSize: '40px' }} aria-hidden='true'>{icon}</i>
        </div>
        <h2 className='v2-title-large v2-mb-8'>{title}</h2>
        <p className='v2-body-medium v2-opacity-70 v2-mb-24'>{description}</p>
        {children}
    </div>
);

export default V2UnderConstruction;
