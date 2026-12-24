const V2PixcompBadge = ({ tone = 'default' }) => (
  <div className={`v2-pixcomp-badge ${tone === 'inverse' ? 'v2-pixcomp-badge--inverse' : ''}`.trim()}>
    <a
      href='https://pixcomp.com'
      target='_blank'
      rel='noreferrer noopener'
      aria-label='Pixcomp'
      className='v2-pixcomp-badge-logo'
    >
      <img src='/img/powered-pixcomp.png' alt='Pixcomp' />
    </a>
    <span className='v2-pixcomp-badge-copy'>© 2026</span>
    <a
      href='https://www.facebook.com/PixcompStudio/'
      target='_blank'
      rel='noreferrer noopener'
      aria-label='Pixcomp on Facebook'
      className='v2-pixcomp-badge-social'
    >
      FB
    </a>
    <a
      href='https://www.instagram.com/pixcompstudio'
      target='_blank'
      rel='noreferrer noopener'
      aria-label='Pixcomp on Instagram'
      className='v2-pixcomp-badge-social'
    >
      IG
    </a>
  </div>
);

export default V2PixcompBadge;
