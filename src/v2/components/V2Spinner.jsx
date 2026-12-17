const V2Spinner = ({ size = 'md', label = 'Cargando', className = '', ...props }) => {
    const sizeClass = size === 'small' ? 'v2-spinner-sm' : size === 'big' ? 'v2-spinner-lg' : '';
    return (
        <span
            className={`v2-spinner ${sizeClass} ${className}`.trim()}
            role='progressbar'
            aria-label={label}
            aria-busy='true'
            {...props}
        />
    );
};

export default V2Spinner;
