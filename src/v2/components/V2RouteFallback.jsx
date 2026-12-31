import V2Spinner from './V2Spinner';

const V2RouteFallback = ({ label = 'Cargando página' }) => (
  <div
    className="v2-center-state v2-min-h-60vh"
    role="status"
    aria-live="polite"
    aria-label={label}
  >
    <V2Spinner size="big" label={label} />
  </div>
);

export default V2RouteFallback;
