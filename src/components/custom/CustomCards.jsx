const CustomCard = ({ title, children, className = "", actions, icon }) => (
    <div className={`card ${className}`}>
        <div className="card-content">
            {title && (
                <span className="card-title valign-wrapper">
                    {icon && <i className="material-icons left" aria-hidden="true">{icon}</i>}
                    {title}
                </span>
            )}
            {children}
        </div>
        {actions && <div className="card-action">{actions}</div>}
    </div>
);

export { CustomCard };