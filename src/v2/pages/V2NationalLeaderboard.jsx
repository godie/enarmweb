import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import LeaderboardService from '../../services/LeaderboardService';
import '../styles/v2-theme.css';

const PlayerAvatar = ({ player, size = 48 }) => {
  const [failed, setFailed] = useState(false);
  const nickname = player?.nickname || '?';
  const initial = nickname.trim().charAt(0).toUpperCase();
  const avatar = player?.avatar;
  const isPlaceholder = typeof avatar === 'string' && /via\.placeholder\.com/i.test(avatar);

  if (!avatar || isPlaceholder || failed) {
    return (
      <div
        className='v2-icon-box v2-icon-box-md v2-icon-box-primary'
        aria-hidden='true'
        style={{
          width: `${size}px`,
          height: `${size}px`,
          minWidth: `${size}px`,
          fontSize: `${Math.round(size / 2)}px`,
          fontWeight: 'bold',
        }}
      >
        {initial}
      </div>
    );
  }

  return (
    <img
      src={avatar}
      alt={`Avatar de ${nickname}`}
      onError={() => setFailed(true)}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '50%',
        objectFit: 'cover',
        flexShrink: 0,
      }}
    />
  );
};

const V2NationalLeaderboard = () => {
  const [currentUser, setCurrentUser] = useState(null);
  const [topPlayers, setTopPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await LeaderboardService.getNationalLeaderboard();
      const payload = res.data || {};
      setCurrentUser(payload.currentUser || null);
      setTopPlayers(Array.isArray(payload.topPlayers) ? payload.topPlayers : []);
    } catch (err) {
      console.error('Error loading national leaderboard:', err);
      setCurrentUser(null);
      setTopPlayers([]);
      setError('No se pudo cargar el ranking. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  return (
    <div className='v2-page-medium'>
      <header className='v2-mb-32 v2-text-center'>
        <h1 className='v2-headline-medium'>Ranking Nacional</h1>
        <p className='v2-body-large v2-opacity-70'>Compite con médicos de todo el país</p>
      </header>

      {loading && (
        <div className='v2-card v2-text-center' role='status' aria-live='polite'>
          <p className='v2-body-large v2-opacity-70'>Cargando ranking…</p>
        </div>
      )}

      {!loading && error && (
        <div className='v2-error-state'>
          <div className='v2-icon-box-md v2-icon-box-error'>
            <i className='material-icons' style={{ fontSize: '40px' }} aria-hidden='true'>error_outline</i>
          </div>
          <h2 className='v2-title-large'>No se pudo cargar el ranking</h2>
          <p className='v2-body-large v2-opacity-70'>{error}</p>
          <button className='v2-btn-filled' onClick={loadLeaderboard}>
            <i className='material-icons' aria-hidden='true'>refresh</i>
            Reintentar
          </button>
        </div>
      )}

      {!loading && !error && !currentUser && topPlayers.length === 0 && (
        <div className='v2-empty-state'>
          <div className='v2-icon-box-3xl v2-icon-box-primary'>
            <i className='material-icons' style={{ fontSize: '56px' }} aria-hidden='true'>leaderboard</i>
          </div>
          <h2 className='v2-headline-medium'>Aún no hay participantes en el ranking</h2>
          <p className='v2-body-large v2-opacity-70'>Completa una sesión de práctica para aparecer en el ranking.</p>
        </div>
      )}

      {!loading && !error && currentUser && (
        <section className='v2-card-tonal v2-flex-align-center v2-gap-16 v2-mb-24' style={{ padding: '20px' }}>
          <div className='v2-title-large v2-text-bold' style={{ width: '40px' }}>#{currentUser.rank}</div>
          <PlayerAvatar player={currentUser} size={48} />
          <div className='v2-flex-1'>
            <div className='v2-title-large'>{currentUser.nickname}</div>
            <div className='v2-label-large v2-opacity-80'>Tu posición actual</div>
          </div>
          <div className='v2-title-large v2-text-primary'>{currentUser.points} XP</div>
        </section>
      )}

      {!loading && !error && topPlayers.length > 0 && (
        <section className='v2-card' style={{ padding: '8px' }}>
          {topPlayers.map((player, index) => {
            const rowStyle = {
              borderBottom: index === topPlayers.length - 1 ? 'none' : '1px solid var(--md-sys-color-outline-variant)',
            };
            const rowContent = (
              <>
                <div style={{ width: '40px' }} className='v2-flex v2-flex-justify-center'>
                  {player.rank <= 3 ? (
                    <i
                      className={`material-icons ${
                        player.rank === 1 ? 'v2-medal-gold' : player.rank === 2 ? 'v2-medal-silver' : 'v2-medal-bronze'
                      }`}
                      aria-hidden='true'
                    >
                      emoji_events
                    </i>
                  ) : (
                    <span className='v2-label-large'>{player.rank}</span>
                  )}
                </div>
                <PlayerAvatar player={player} size={40} />
                <div className='v2-flex-1 v2-body-large'>{player.nickname}</div>
                <div className='v2-label-large v2-text-bold'>{player.points} XP</div>
              </>
            );

            if (player.id != null) {
              return (
                <Link
                  key={player.id}
                  to={`/perfil/publico/${player.id}`}
                  className='v2-leaderboard-row-link'
                  style={rowStyle}
                  aria-label={`Ver perfil público de ${player.nickname}`}
                >
                  {rowContent}
                </Link>
              );
            }

            return (
              <div
                key={player.rank}
                className='v2-flex-align-center v2-gap-16 v2-p-16'
                style={rowStyle}
              >
                {rowContent}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
};

export default V2NationalLeaderboard;
