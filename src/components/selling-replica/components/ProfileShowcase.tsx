import { respondentSteps } from '../data/tobdeeLanding';

export function ProfileShowcase() {
  return (
    <section className="tb-container tb-steps" id="showcase" aria-labelledby="steps-title">
      <h2 id="steps-title">เริ่มตอบแบบสอบถามอย่างไร?</h2>
      <ol>
        {respondentSteps.map(({ title, body }, index) => (
          <li key={title}>
            <span aria-hidden="true">{index + 1}</span>
            <h3>{title}</h3>
            <p>{body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
