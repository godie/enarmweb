import { useState, useEffect, useRef } from 'react';

const formatTime = (seconds) => {
  const safeSeconds = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

const V2ExamTimerInner = ({
  isRunning,
  elapsedRef,
  warningThresholdSeconds,
  ariaLabelPrefix,
}) => {
  const [timeElapsed, setTimeElapsed] = useState(0);
  const secondsRef = useRef(0);

  useEffect(() => {
    secondsRef.current = 0;
    if (elapsedRef) {
      elapsedRef.current = 0;
    }
  }, [elapsedRef]);

  useEffect(() => {
    if (!isRunning) return undefined;

    const intervalId = setInterval(() => {
      const next = secondsRef.current + 1;
      secondsRef.current = next;
      if (elapsedRef) {
        elapsedRef.current = next;
      }
      setTimeElapsed(next);
    }, 1000);

    return () => clearInterval(intervalId);
  }, [isRunning, elapsedRef]);

  const formattedTime = formatTime(timeElapsed);
  const hasWarningThreshold = typeof warningThresholdSeconds === 'number';
  const isWarning = hasWarningThreshold && timeElapsed > warningThresholdSeconds;

  const iconStyle = hasWarningThreshold
    ? { fontSize: '18px', color: isWarning ? 'var(--md-sys-color-error)' : 'inherit' }
    : { fontSize: '18px' };

  const textStyle = hasWarningThreshold
    ? {
        color: isWarning ? 'var(--md-sys-color-error)' : 'inherit',
        fontWeight: isWarning ? 'bold' : 'normal',
      }
    : undefined;

  return (
    <div
      className='v2-flex-align-center v2-gap-4'
      aria-label={ariaLabelPrefix ? `${ariaLabelPrefix}: ${formattedTime}` : undefined}
    >
      <i className='material-icons' style={iconStyle} aria-hidden='true'>timer</i>
      <span className='v2-label-large' style={textStyle}>
        {formattedTime}
      </span>
    </div>
  );
};

const V2ExamTimer = ({
  isRunning = false,
  resetKey,
  elapsedRef,
  warningThresholdSeconds,
  ariaLabelPrefix,
}) => (
  <V2ExamTimerInner
    key={resetKey ?? 'default'}
    isRunning={isRunning}
    elapsedRef={elapsedRef}
    warningThresholdSeconds={warningThresholdSeconds}
    ariaLabelPrefix={ariaLabelPrefix}
  />
);

export default V2ExamTimer;
