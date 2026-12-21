import styles from './DeeDee.module.css';

const artwork = {
  hello: '01-hello', survey: '02-survey', reward: '03-reward', news: '04-news',
  rest: '05-rest', success: '06-success', peek: '07-peek', side: '08-side',
  sit: '09-sit', point: '10-point', thumb: '11-thumb', search: '12-search',
  map: '13-map', sleep: '14-sleep', read: '15-read', heart: '16-heart',
};

type Placement = 'faq' | 'auth' | 'footer' | 'intro' | 'prompt' | 'inline' |
  'empty' | 'history' | 'surveyList' | 'submitted' | 'loading' | 'lost';

export function DeeDee({ pose, placement }: { pose: keyof typeof artwork; placement: Placement }) {
  return (
    // Pre-sized WebP assets also render in the standalone survey editor.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      data-deedee={pose}
      className={`${styles.art} ${styles[placement]}`}
      src={`/brand/deedee/${artwork[pose]}.webp`}
      width={320}
      height={320}
      loading="lazy"
      decoding="async"
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}
